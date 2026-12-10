import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import yauzl from 'yauzl';
import type { TransitAgency, TransitRouteDirection, TransitRouteSummary, TransitStopSummary } from '../../types/transit.ts';
import { isWithinMaastrichtTransitBounds } from './MaastrichtGeographicFilter.ts';

export const OVAPI_USER_AGENT =
  'MaastrichtLive/1.0 (UrbanTransitViewer; +https://maastricht.live)';

export const OVAPI_STATIC_GTFS_URL = 'https://gtfs.ovapi.nl/nl/gtfs-nl.zip';

const CACHE_DIR = path.resolve(process.cwd(), '.cache/maastricht-gtfs');
const INDEX_FILE = path.join(CACHE_DIR, 'maastricht-index.json');
const TEMP_ZIP_FILE = path.join(CACHE_DIR, 'gtfs-nl.tmp.zip');

/** Harmonious, clearly readable route palette tuned for Maastricht Illustrated ivory canvas */
const ILLUSTRATED_ROUTE_PALETTE = [
  '#C95D48', // warm terracotta (classic Arriva city warmth)
  '#2E8A99', // deep Maas teal
  '#D48A3B', // sunlit ochre
  '#5A78A8', // slate cobalt
  '#4F8F6D', // botanical emerald
  '#B85D78', // dusty berry
  '#7D64A6', // soft plum
  '#C4724E', // burnt sienna
  '#3A7E8C', // river petrol
  '#9C7A3C', // warm bronze
];

/** Distinct signature color for Maastricht reference line 5 (Daalhof <-> Heugem) */
const SIGNATURE_LINE_COLORS: Record<string, string> = {
  '1': '#2E8A99',
  '2': '#5A78A8',
  '3': '#4F8F6D',
  '4': '#D48A3B',
  '5': '#C95D48', // Rich terracotta red-coral — unmistakable against ivory & turquoise Maas
  '6': '#7D64A6',
  '7': '#B85D78',
  '8': '#3A7E8C',
  '9': '#9C7A3C',
  '10': '#C4724E',
};

export interface CompactStopRecord {
  stopId: string;
  stopCode?: string;
  name: string;
  lat: number;
  lng: number;
  locationType: number;
  parentStation?: string;
  platformCode?: string;
}

export interface CompactRouteRecord {
  routeId: string;
  agencyId: string;
  shortName: string;
  longName: string;
  routeType: number;
  color: string;
  textColor: string;
  directions: TransitRouteDirection[];
}

export interface CompactTripRecord {
  tripId: string;
  realtimeTripId?: string;
  routeId: string;
  serviceId: string;
  directionId: number;
  headsign: string;
  shapeId?: string;
  /** Compact tuples: [stopId, stopSequence, arrivalSeconds, departureSeconds] */
  stopTimes: Array<[string, number, number, number]>;
}

export interface CompactMaastrichtIndex {
  schemaVersion: number;
  builtAtIso: string;
  sourceEtag: string | null;
  sourceLastModified: string | null;
  feedVersion: string | null;
  feedStartDate: string | null;
  feedEndDate: string | null;
  agencies: Record<string, TransitAgency>;
  allOperatorsInArea: string[];
  stops: Record<string, CompactStopRecord>;
  routes: Record<string, CompactRouteRecord>;
  trips: Record<string, CompactTripRecord>;
  /** Map from OVapi realtime_trip_id -> static trip_id */
  realtimeTripIndex: Record<string, string>;
  /** Active YYYYMMDD -> list of active service_ids */
  activeServicesByDate: Record<string, string[]>;
  /** shapeId -> ordered [lng, lat] points */
  shapes: Record<string, Array<[number, number]>>;
  /** stopId -> list of routeIds serving this stop */
  stopRouteIds: Record<string, string[]>;
}

const INDEX_SCHEMA_VERSION = 2;

export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === ',') {
      result.push(current);
      current = '';
    } else if (ch === '"') {
      inQuotes = true;
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

export function parseGtfsTimeToSeconds(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return -1;
  const parts = trimmed.split(':');
  if (parts.length < 2) return -1;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  const s = parts.length >= 3 ? Number(parts[2]) : 0;
  if (!Number.isFinite(h) || !Number.isFinite(m) || !Number.isFinite(s)) {
    return -1;
  }
  return h * 3600 + m * 60 + s;
}

export function formatSecondsToGtfsHhMm(totalSeconds: number): string {
  const normalized = ((totalSeconds % 86400) + 86400) % 86400;
  const h = Math.floor(normalized / 3600);
  const m = Math.floor((normalized % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isBusRouteType(routeType: number): boolean {
  return routeType === 3 || (routeType >= 700 && routeType < 800);
}

function pickRouteColor(shortName: string, routeId: string): string {
  const clean = shortName.trim().toUpperCase();
  if (SIGNATURE_LINE_COLORS[clean]) {
    return SIGNATURE_LINE_COLORS[clean];
  }
  let hash = 0;
  const key = clean || routeId;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return ILLUSTRATED_ROUTE_PALETTE[hash % ILLUSTRATED_ROUTE_PALETTE.length];
}

function formatYyyymmdd(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Amsterdam',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}${m}${d}`;
}

function getRelevantServiceDates(): Set<string> {
  const dates = new Set<string>();
  const now = Date.now();
  for (let offset = -1; offset <= 7; offset += 1) {
    dates.add(formatYyyymmdd(new Date(now + offset * 86_400_000)));
  }
  return dates;
}

async function openZipCatalog(
  zipPath: string
): Promise<{ zip: yauzl.ZipFile; entries: Map<string, yauzl.Entry> }> {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true, autoClose: false }, (err, zip) => {
      if (err || !zip) {
        reject(err ?? new Error('Unable to open GTFS zip archive.'));
        return;
      }
      const entries = new Map<string, yauzl.Entry>();
      zip.on('entry', (entry: yauzl.Entry) => {
        entries.set(entry.fileName, entry);
        zip.readEntry();
      });
      zip.on('end', () => resolve({ zip, entries }));
      zip.on('error', reject);
      zip.readEntry();
    });
  });
}

async function streamZipCsv(
  zip: yauzl.ZipFile,
  entry: yauzl.Entry | undefined,
  onRow: (row: string[], colIndex: Record<string, number>) => void
): Promise<void> {
  if (!entry) return;
  const stream = await new Promise<NodeJS.ReadableStream>((resolve, reject) => {
    zip.openReadStream(entry, (err, readStream) => {
      if (err || !readStream) {
        reject(err ?? new Error(`Failed reading ${entry.fileName}`));
        return;
      }
      resolve(readStream);
    });
  });

  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let colIndex: Record<string, number> | null = null;

  for await (const rawLine of rl) {
    const line = colIndex === null ? rawLine.replace(/^\uFEFF/, '') : rawLine;
    if (!line) continue;
    if (colIndex === null) {
      const headers = parseCsvLine(line);
      colIndex = {};
      headers.forEach((h, idx) => {
        colIndex![h.trim()] = idx;
      });
      continue;
    }
    onRow(parseCsvLine(line), colIndex);
  }
}

/**
 * Manages the static Dutch GTFS archive efficiently by extracting a compact,
 * versioned Maastricht-only index on disk and refreshing only when OVapi
 * publishes a newer timetable ETag / Last-Modified version.
 */
export class GtfsStaticService {
  private index: CompactMaastrichtIndex | null = null;
  private loadingPromise: Promise<CompactMaastrichtIndex> | null = null;
  private groupedStopsCache: TransitStopSummary[] | null = null;
  private lastError: string | null = null;

  public getIndex(): CompactMaastrichtIndex | null {
    return this.index;
  }

  public getLastError(): string | null {
    return this.lastError;
  }

  public async ensureLoaded(forceRefresh = false): Promise<CompactMaastrichtIndex> {
    if (this.index && !forceRefresh) {
      return this.index;
    }
    if (this.loadingPromise) {
      return this.loadingPromise;
    }
    this.loadingPromise = this.loadOrBuildIndex(forceRefresh).finally(() => {
      this.loadingPromise = null;
    });
    return this.loadingPromise;
  }

  private async fetchUpstreamMetadata(): Promise<{
    etag: string | null;
    lastModified: string | null;
  } | null> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      const res = await fetch(OVAPI_STATIC_GTFS_URL, {
        method: 'HEAD',
        headers: { 'User-Agent': OVAPI_USER_AGENT },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) return null;
      return {
        etag: res.headers.get('etag'),
        lastModified: res.headers.get('last-modified'),
      };
    } catch {
      return null;
    }
  }

  private async tryReadDiskCache(): Promise<CompactMaastrichtIndex | null> {
    try {
      const raw = await fsp.readFile(INDEX_FILE, 'utf8');
      const parsed = JSON.parse(raw) as CompactMaastrichtIndex;
      if (parsed && parsed.schemaVersion === INDEX_SCHEMA_VERSION && parsed.routes && parsed.stops) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }

  private async loadOrBuildIndex(forceRefresh: boolean): Promise<CompactMaastrichtIndex> {
    await fsp.mkdir(CACHE_DIR, { recursive: true });
    const cached = await this.tryReadDiskCache();
    const upstreamMeta = await this.fetchUpstreamMetadata();

    if (cached && !forceRefresh) {
      const versionMatches =
        !upstreamMeta ||
        (upstreamMeta.etag && cached.sourceEtag === upstreamMeta.etag) ||
        (!upstreamMeta.etag &&
          upstreamMeta.lastModified &&
          cached.sourceLastModified === upstreamMeta.lastModified);

      if (versionMatches) {
        this.index = cached;
        this.groupedStopsCache = null;
        this.lastError = null;
        return cached;
      }
    }

    try {
      const fresh = await this.downloadAndExtractMaastrichtIndex(upstreamMeta);
      this.index = fresh;
      this.groupedStopsCache = null;
      this.lastError = null;
      return fresh;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.lastError = message;
      if (cached) {
        this.index = cached;
        this.groupedStopsCache = null;
        return cached;
      }
      throw err;
    }
  }

  private async downloadAndExtractMaastrichtIndex(
    meta: { etag: string | null; lastModified: string | null } | null
  ): Promise<CompactMaastrichtIndex> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 180_000);
    let responseEtag = meta?.etag ?? null;
    let responseLastModified = meta?.lastModified ?? null;

    try {
      const res = await fetch(OVAPI_STATIC_GTFS_URL, {
        headers: { 'User-Agent': OVAPI_USER_AGENT },
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        throw new Error(`Failed downloading OVapi static GTFS (${res.status})`);
      }
      responseEtag = res.headers.get('etag') ?? responseEtag;
      responseLastModified = res.headers.get('last-modified') ?? responseLastModified;

      const bodyStream = Readable.fromWeb(res.body as unknown as Parameters<typeof Readable.fromWeb>[0]);
      await pipeline(bodyStream, fs.createWriteStream(TEMP_ZIP_FILE));
    } finally {
      clearTimeout(timeout);
    }

    try {
      const built = await this.extractCompactIndexFromZip(
        TEMP_ZIP_FILE,
        responseEtag,
        responseLastModified
      );
      const tmpJson = `${INDEX_FILE}.tmp`;
      await fsp.writeFile(tmpJson, JSON.stringify(built), 'utf8');
      await fsp.rename(tmpJson, INDEX_FILE);
      return built;
    } finally {
      // Remove the 278 MB zip immediately after creating our compact Maastricht index
      await fsp.unlink(TEMP_ZIP_FILE).catch(() => undefined);
    }
  }

  private async extractCompactIndexFromZip(
    zipPath: string,
    sourceEtag: string | null,
    sourceLastModified: string | null
  ): Promise<CompactMaastrichtIndex> {
    const { zip, entries } = await openZipCatalog(zipPath);

    try {
      // 1. feed_info.txt
      let feedVersion: string | null = null;
      let feedStartDate: string | null = null;
      let feedEndDate: string | null = null;
      await streamZipCsv(zip, entries.get('feed_info.txt'), (row, col) => {
        feedVersion = row[col.feed_version] || feedVersion;
        feedStartDate = row[col.feed_start_date] || feedStartDate;
        feedEndDate = row[col.feed_end_date] || feedEndDate;
      });

      // 2. agency.txt
      const agencies: Record<string, TransitAgency> = {};
      await streamZipCsv(zip, entries.get('agency.txt'), (row, col) => {
        const agencyId = row[col.agency_id];
        if (!agencyId) return;
        agencies[agencyId] = {
          agencyId,
          name: row[col.agency_name] || agencyId,
          url: row[col.agency_url] || undefined,
        };
      });

      // 3. routes.txt (all routes in memory for fast filtering)
      const allRoutes = new Map<
        string,
        {
          routeId: string;
          agencyId: string;
          shortName: string;
          longName: string;
          routeType: number;
        }
      >();
      await streamZipCsv(zip, entries.get('routes.txt'), (row, col) => {
        const routeId = row[col.route_id];
        if (!routeId) return;
        allRoutes.set(routeId, {
          routeId,
          agencyId: row[col.agency_id] || '',
          shortName: (row[col.route_short_name] || '').trim(),
          longName: (row[col.route_long_name] || '').trim(),
          routeType: Number(row[col.route_type] ?? 3),
        });
      });

      // 4. stops.txt — filter to Maastricht & immediate surrounding operational bounds
      const stops: Record<string, CompactStopRecord> = {};
      const neededParentStations = new Set<string>();
      const parentCandidates = new Map<string, CompactStopRecord>();

      await streamZipCsv(zip, entries.get('stops.txt'), (row, col) => {
        const stopId = row[col.stop_id];
        const lat = Number(row[col.stop_lat]);
        const lng = Number(row[col.stop_lon]);
        if (!stopId || !Number.isFinite(lat) || !Number.isFinite(lng)) return;

        const locationType = Number(row[col.location_type] || 0);
        const parentStation = (row[col.parent_station] || '').trim() || undefined;
        const record: CompactStopRecord = {
          stopId,
          stopCode: (row[col.stop_code] || '').trim() || undefined,
          name: (row[col.stop_name] || '').trim(),
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          locationType,
          parentStation,
          platformCode: (row[col.platform_code] || '').trim() || undefined,
        };

        if (isWithinMaastrichtTransitBounds(lat, lng)) {
          stops[stopId] = record;
          if (parentStation) {
            neededParentStations.add(parentStation);
          }
        } else if (locationType === 1) {
          parentCandidates.set(stopId, record);
        }
      });

      for (const parentId of neededParentStations) {
        if (!stops[parentId] && parentCandidates.has(parentId)) {
          stops[parentId] = parentCandidates.get(parentId)!;
        }
      }

      const maastrichtStopIds = new Set(Object.keys(stops));

      // 5. stop_times.txt — stream and keep rows touching Maastricht stops
      const tripStopTimes = new Map<string, Array<[string, number, number, number]>>();
      await streamZipCsv(zip, entries.get('stop_times.txt'), (row, col) => {
        const stopId = row[col.stop_id];
        if (!stopId || !maastrichtStopIds.has(stopId)) return;
        const tripId = row[col.trip_id];
        if (!tripId) return;
        const seq = Number(row[col.stop_sequence] || 0);
        const arr = parseGtfsTimeToSeconds(row[col.arrival_time] || '');
        const dep = parseGtfsTimeToSeconds(row[col.departure_time] || '');
        let list = tripStopTimes.get(tripId);
        if (!list) {
          list = [];
          tripStopTimes.set(tripId, list);
        }
        list.push([stopId, seq, arr >= 0 ? arr : dep, dep >= 0 ? dep : arr]);
      });

      // 6. calendar_dates.txt — active service_ids for [-1 .. +7] days
      const relevantDates = getRelevantServiceDates();
      const activeServicesByDate: Record<string, string[]> = {};
      const activeServicesAnyRelevantDay = new Set<string>();
      await streamZipCsv(zip, entries.get('calendar_dates.txt'), (row, col) => {
        const date = (row[col.date] || '').trim();
        if (!relevantDates.has(date)) return;
        const exceptionType = Number(row[col.exception_type] || 1);
        if (exceptionType !== 1) return;
        const serviceId = (row[col.service_id] || '').trim();
        if (!serviceId) return;
        if (!activeServicesByDate[date]) {
          activeServicesByDate[date] = [];
        }
        activeServicesByDate[date].push(serviceId);
        activeServicesAnyRelevantDay.add(serviceId);
      });

      // 7. trips.txt — join Maastricht stop_times with bus routes active in the current timetable window
      const trips: Record<string, CompactTripRecord> = {};
      const realtimeTripIndex: Record<string, string> = {};
      const maastrichtRouteIds = new Set<string>();
      const maastrichtShapeIds = new Set<string>();
      const allOperatorsInArea = new Set<string>();
      const usedStopIds = new Set<string>();

      // Track direction stats per route to select canonical shape + ordered stops
      const routeDirectionStats = new Map<
        string,
        Map<
          number,
          {
            headsigns: Map<string, number>;
            shapes: Map<string, number>;
            longestStopSeq: Array<[string, number]>;
            tripCount: number;
          }
        >
      >();

      await streamZipCsv(zip, entries.get('trips.txt'), (row, col) => {
        const tripId = row[col.trip_id];
        if (!tripId || !tripStopTimes.has(tripId)) return;
        const routeId = row[col.route_id];
        const routeMeta = allRoutes.get(routeId);
        if (!routeMeta) return;

        const agency = agencies[routeMeta.agencyId];
        if (agency) {
          allOperatorsInArea.add(agency.name);
        }

        // Focus our bus tracking index on actual bus routes (GTFS route_type 3 or 700-799)
        if (!isBusRouteType(routeMeta.routeType)) {
          return;
        }

        const serviceId = (row[col.service_id] || '').trim();
        // Keep trips active within our rolling 9-day window (or all if calendar_dates is empty)
        if (activeServicesAnyRelevantDay.size > 0 && !activeServicesAnyRelevantDay.has(serviceId)) {
          return;
        }

        const directionId = Number(row[col.direction_id] || 0);
        const headsign = (row[col.trip_headsign] || '').trim() || routeMeta.longName || routeMeta.shortName;
        const shapeId = (row[col.shape_id] || '').trim() || undefined;
        const realtimeTripId =
          col.realtime_trip_id !== undefined
            ? (row[col.realtime_trip_id] || '').trim() || undefined
            : undefined;

        const st = tripStopTimes.get(tripId)!;
        st.sort((a, b) => a[1] - b[1]);

        trips[tripId] = {
          tripId,
          realtimeTripId,
          routeId,
          serviceId,
          directionId,
          headsign,
          shapeId,
          stopTimes: st,
        };

        if (realtimeTripId) {
          realtimeTripIndex[realtimeTripId] = tripId;
        }

        maastrichtRouteIds.add(routeId);
        if (shapeId) {
          maastrichtShapeIds.add(shapeId);
        }
        for (const [sid] of st) {
          usedStopIds.add(sid);
        }

        let dirMap = routeDirectionStats.get(routeId);
        if (!dirMap) {
          dirMap = new Map();
          routeDirectionStats.set(routeId, dirMap);
        }
        let dirStat = dirMap.get(directionId);
        if (!dirStat) {
          dirStat = {
            headsigns: new Map(),
            shapes: new Map(),
            longestStopSeq: [],
            tripCount: 0,
          };
          dirMap.set(directionId, dirStat);
        }
        dirStat.tripCount += 1;
        dirStat.headsigns.set(headsign, (dirStat.headsigns.get(headsign) ?? 0) + 1);
        if (shapeId) {
          dirStat.shapes.set(shapeId, (dirStat.shapes.get(shapeId) ?? 0) + 1);
        }
        if (st.length > dirStat.longestStopSeq.length) {
          dirStat.longestStopSeq = st.map(([sid, seq]) => [sid, seq]);
        }
      });

      // Prune unused stops (keep bus-served stops + their parent stations)
      const prunedStops: Record<string, CompactStopRecord> = {};
      for (const sid of usedStopIds) {
        const rec = stops[sid];
        if (!rec) continue;
        prunedStops[sid] = rec;
        if (rec.parentStation && stops[rec.parentStation]) {
          prunedStops[rec.parentStation] = stops[rec.parentStation];
        }
      }

      // Build compact route records & stopRouteIds index
      const routes: Record<string, CompactRouteRecord> = {};
      const stopRouteMap = new Map<string, Set<string>>();
      const canonicalShapeIds = new Set<string>();

      for (const routeId of maastrichtRouteIds) {
        const meta = allRoutes.get(routeId);
        if (!meta) continue;
        const dirMap = routeDirectionStats.get(routeId);
        const directions: TransitRouteDirection[] = [];

        if (dirMap) {
          for (const [directionId, stat] of Array.from(dirMap.entries()).sort((a, b) => a[0] - b[0])) {
            let bestHeadsign = meta.longName || meta.shortName;
            let bestHeadsignCount = -1;
            for (const [hs, count] of stat.headsigns) {
              if (count > bestHeadsignCount) {
                bestHeadsign = hs;
                bestHeadsignCount = count;
              }
            }
            let bestShapeId: string | null = null;
            let bestShapeCount = -1;
            for (const [sh, count] of stat.shapes) {
              if (count > bestShapeCount) {
                bestShapeId = sh;
                bestShapeCount = count;
              }
            }
            if (bestShapeId) {
              canonicalShapeIds.add(bestShapeId);
            }
            const stopIds = stat.longestStopSeq.map(([sid]) => sid);
            directions.push({
              directionId,
              headsign: bestHeadsign,
              shapeId: bestShapeId,
              stopIds,
              tripCount: stat.tripCount,
            });
          }
        }

        const color = pickRouteColor(meta.shortName, meta.routeId);
        routes[routeId] = {
          routeId: meta.routeId,
          agencyId: meta.agencyId,
          shortName: meta.shortName || meta.routeId,
          longName: meta.longName || directions.map((d) => d.headsign).join(' ↔ '),
          routeType: meta.routeType,
          color,
          textColor: '#FFFDF9',
          directions,
        };
      }

      for (const trip of Object.values(trips)) {
        for (const [sid] of trip.stopTimes) {
          let rSet = stopRouteMap.get(sid);
          if (!rSet) {
            rSet = new Set();
            stopRouteMap.set(sid, rSet);
          }
          rSet.add(trip.routeId);
          const parent = prunedStops[sid]?.parentStation;
          if (parent) {
            let pSet = stopRouteMap.get(parent);
            if (!pSet) {
              pSet = new Set();
              stopRouteMap.set(parent, pSet);
            }
            pSet.add(trip.routeId);
          }
        }
      }

      const stopRouteIds: Record<string, string[]> = {};
      for (const [sid, rSet] of stopRouteMap) {
        stopRouteIds[sid] = Array.from(rSet);
      }

      // Filter activeServicesByDate to only service_ids actually used in Maastricht trips
      const usedServiceIds = new Set(Object.values(trips).map((t) => t.serviceId));
      const filteredActiveServices: Record<string, string[]> = {};
      for (const [date, sids] of Object.entries(activeServicesByDate)) {
        const kept = sids.filter((id) => usedServiceIds.has(id));
        if (kept.length > 0) {
          filteredActiveServices[date] = kept;
        }
      }

      // 8. shapes.txt — stream and keep all Maastricht canonical + active route shapes
      // Keep canonical shapes first (plus any shape used by Maastricht trips, up to a generous ceiling)
      const shapesToKeep = new Set<string>([...canonicalShapeIds, ...maastrichtShapeIds]);
      const rawShapes = new Map<string, Array<[number, number, number]>>();
      await streamZipCsv(zip, entries.get('shapes.txt'), (row, col) => {
        const shapeId = row[col.shape_id];
        if (!shapeId || !shapesToKeep.has(shapeId)) return;
        const lat = Number(row[col.shape_pt_lat]);
        const lng = Number(row[col.shape_pt_lon]);
        const seq = Number(row[col.shape_pt_sequence] || 0);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        let pts = rawShapes.get(shapeId);
        if (!pts) {
          pts = [];
          rawShapes.set(shapeId, pts);
        }
        pts.push([seq, Number(lng.toFixed(5)), Number(lat.toFixed(5))]);
      });

      const shapes: Record<string, Array<[number, number]>> = {};
      for (const [shapeId, pts] of rawShapes) {
        pts.sort((a, b) => a[0] - b[0]);
        // Deduplicate consecutive identical vertices while preserving exact street curves
        const deduped: Array<[number, number]> = [];
        for (const [, lng, lat] of pts) {
          const prev = deduped[deduped.length - 1];
          if (!prev || prev[0] !== lng || prev[1] !== lat) {
            deduped.push([lng, lat]);
          }
        }
        if (deduped.length >= 2) {
          shapes[shapeId] = deduped;
        }
      }

      // Keep only agencies referenced by Maastricht bus routes
      const usedAgencies: Record<string, TransitAgency> = {};
      for (const route of Object.values(routes)) {
        if (agencies[route.agencyId]) {
          usedAgencies[route.agencyId] = agencies[route.agencyId];
        }
      }

      return {
        schemaVersion: INDEX_SCHEMA_VERSION,
        builtAtIso: new Date().toISOString(),
        sourceEtag,
        sourceLastModified,
        feedVersion,
        feedStartDate,
        feedEndDate,
        agencies: usedAgencies,
        allOperatorsInArea: Array.from(allOperatorsInArea).sort(),
        stops: prunedStops,
        routes,
        trips,
        realtimeTripIndex,
        activeServicesByDate: filteredActiveServices,
        shapes,
        stopRouteIds,
      };
    } finally {
      zip.close();
    }
  }

  public getOperatorName(agencyId: string): string {
    return this.index?.agencies[agencyId]?.name ?? 'Arriva';
  }

  public listRoutes(activeCountByRoute?: Map<string, number>): TransitRouteSummary[] {
    if (!this.index) return [];
    const routes = Object.values(this.index.routes).map((r) => ({
      routeId: r.routeId,
      agencyId: r.agencyId,
      operatorName: this.getOperatorName(r.agencyId),
      shortName: r.shortName,
      longName: r.longName,
      routeType: r.routeType,
      color: r.color,
      textColor: r.textColor,
      directions: r.directions,
      activeVehicleCount: activeCountByRoute?.get(r.routeId) ?? 0,
    }));

    return routes.sort((a, b) => {
      const aNum = Number(a.shortName);
      const bNum = Number(b.shortName);
      if (Number.isFinite(aNum) && Number.isFinite(bNum) && aNum !== bNum) {
        return aNum - bNum;
      }
      return a.shortName.localeCompare(b.shortName, 'nl', { numeric: true });
    });
  }

  /**
   * Groups directional quays belonging to the same stop area (via parentStation or identical stop name
   * within Maastricht) so a commuter searching "Maastricht, Kapittellaan" sees one clean stop entry
   * covering BOTH directions (e.g., Daalhof and Heugem).
   */
  public getGroupedStops(): TransitStopSummary[] {
    if (!this.index) return [];
    if (this.groupedStopsCache) return this.groupedStopsCache;

    const groups = new Map<
      string,
      {
        primary: CompactStopRecord;
        members: CompactStopRecord[];
        routeIds: Set<string>;
      }
    >();

    for (const stop of Object.values(this.index.stops)) {
      if (stop.locationType === 1) continue; // Wait — link via children below
      const groupKey = stop.parentStation || `name:${stop.name.toLowerCase()}`;
      let entry = groups.get(groupKey);
      if (!entry) {
        const parentRec = stop.parentStation ? this.index.stops[stop.parentStation] : undefined;
        entry = {
          primary: parentRec ?? stop,
          members: [],
          routeIds: new Set(),
        };
        groups.set(groupKey, entry);
      }
      entry.members.push(stop);
      for (const rId of this.index.stopRouteIds[stop.stopId] ?? []) {
        entry.routeIds.add(rId);
      }
    }

    const result: TransitStopSummary[] = [];
    for (const [, entry] of groups) {
      const avgLat =
        entry.members.reduce((acc, s) => acc + s.lat, 0) / Math.max(1, entry.members.length);
      const avgLng =
        entry.members.reduce((acc, s) => acc + s.lng, 0) / Math.max(1, entry.members.length);

      const routeIds = Array.from(entry.routeIds);
      const shortNames = Array.from(
        new Set(
          routeIds
            .map((rid) => this.index!.routes[rid]?.shortName)
            .filter((n): n is string => Boolean(n))
        )
      ).sort((a, b) => a.localeCompare(b, 'nl', { numeric: true }));

      result.push({
        stopId: entry.primary.stopId,
        stopCode: entry.primary.stopCode,
        name: entry.primary.name,
        platformCode: entry.members.length === 1 ? entry.members[0].platformCode : undefined,
        parentStation: entry.primary.parentStation,
        coordinates: { lat: Number(avgLat.toFixed(6)), lng: Number(avgLng.toFixed(6)) },
        routeIds,
        routeShortNames: shortNames,
        memberStopIds: entry.members.map((m) => m.stopId),
      });
    }

    result.sort((a, b) => a.name.localeCompare(b.name, 'nl'));
    this.groupedStopsCache = result;
    return result;
  }

  public getStopSummaryById(stopId: string): TransitStopSummary | null {
    if (!this.index) return null;
    const grouped = this.getGroupedStops();
    const exactGroup = grouped.find(
      (g) => g.stopId === stopId || g.memberStopIds.includes(stopId)
    );
    if (exactGroup) return exactGroup;

    const raw = this.index.stops[stopId];
    if (!raw) return null;
    const routeIds = this.index.stopRouteIds[stopId] ?? [];
    return {
      stopId: raw.stopId,
      stopCode: raw.stopCode,
      name: raw.name,
      platformCode: raw.platformCode,
      parentStation: raw.parentStation,
      coordinates: { lat: raw.lat, lng: raw.lng },
      routeIds,
      routeShortNames: Array.from(
        new Set(
          routeIds
            .map((rid) => this.index!.routes[rid]?.shortName)
            .filter((n): n is string => Boolean(n))
        )
      ).sort((a, b) => a.localeCompare(b, 'nl', { numeric: true })),
      memberStopIds: [raw.stopId],
    };
  }

  public searchStops(query: string, limit = 12): TransitStopSummary[] {
    if (!this.index) return [];
    const normalized = query.trim().toLowerCase();
    if (!normalized) return [];
    const tokens = normalized.split(/[\s,]+/).filter(Boolean);
    const grouped = this.getGroupedStops();

    const scored: Array<{ stop: TransitStopSummary; score: number }> = [];
    for (const stop of grouped) {
      const nameLower = stop.name.toLowerCase();
      const codeLower = (stop.stopCode ?? '').toLowerCase();
      const allMatch = tokens.every(
        (tok) => nameLower.includes(tok) || codeLower.includes(tok) || stop.stopId.toLowerCase() === tok
      );
      if (!allMatch) continue;

      let score = 0;
      if (nameLower === normalized) score += 100;
      else if (nameLower.startsWith(normalized)) score += 60;
      else if (nameLower.includes(normalized)) score += 40;
      if (nameLower.includes('maastricht')) score += 15;
      score += Math.min(20, stop.routeShortNames.length * 2);
      scored.push({ stop, score });
    }

    scored.sort((a, b) => b.score - a.score || a.stop.name.localeCompare(b.stop.name, 'nl'));
    return scored.slice(0, limit).map((s) => s.stop);
  }
}
