import type {
  LiveBusVehicle,
  LiveVehiclesResponse,
  StopDeparturesResponse,
  TransitHealthStatus,
  TransitRouteGeometry,
  TransitRouteSummary,
  TransitServiceAlert,
  TransitStopSummary,
} from '../../types/transit.ts';
import {
  GtfsRealtimeDecoder,
  type DecodedTripUpdate,
} from './GtfsRealtimeDecoder.ts';
import { GtfsStaticService, OVAPI_USER_AGENT } from './GtfsStaticService.ts';
import { distanceMeters, isValidGpsCoordinate } from './MaastrichtGeographicFilter.ts';
import { RouteGeometryService } from './RouteGeometryService.ts';
import { StopDepartureService } from './StopDepartureService.ts';
import { TransitHealthMonitor, type RealtimeMetricsSnapshot } from './TransitHealthMonitor.ts';
import {
  buildLogicalRouteKey,
  resolveStaticTrip,
  STALE_VEHICLE_AGE_MS,
  VehiclePositionNormalizer,
} from './VehiclePositionNormalizer.ts';

export const OVAPI_VEHICLE_POSITIONS_URL = 'https://gtfs.ovapi.nl/nl/vehiclePositions.pb';
export const OVAPI_TRIP_UPDATES_URL = 'https://gtfs.ovapi.nl/nl/tripUpdates.pb';
export const OVAPI_ALERTS_URL = 'https://gtfs.ovapi.nl/nl/alerts.pb';

const MIN_POLL_INTERVAL_SECONDS = 30;
const DEFAULT_POLL_INTERVAL_SECONDS = 60;
const MAX_BACKOFF_MS = 5 * 60 * 1000;

interface ConditionalCacheEntry {
  etag: string | null;
  lastModified: string | null;
  buffer: Uint8Array | null;
}

/**
 * Centralized OVapi GTFS-Realtime polling & caching coordinator.
 * Ensures all browser visitors share one server-side in-memory cache,
 * never polling OVapi more frequently than every 30s (60s default),
 * with conditional ETag requests, request deduplication, exponential backoff,
 * and graceful provider outage degradation.
 */
export class OvapiRealtimeService {
  public readonly staticService: GtfsStaticService;
  public readonly decoder: GtfsRealtimeDecoder;
  public readonly normalizer: VehiclePositionNormalizer;
  public readonly routeGeometryService: RouteGeometryService;
  public readonly stopDepartureService: StopDepartureService;
  public readonly healthMonitor: TransitHealthMonitor;

  private readonly pollingIntervalSeconds: number;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private inFlightPoll: Promise<void> | null = null;
  private started = false;

  private readonly httpCache: Record<'vehicles' | 'tripUpdates' | 'alerts', ConditionalCacheEntry> = {
    vehicles: { etag: null, lastModified: null, buffer: null },
    tripUpdates: { etag: null, lastModified: null, buffer: null },
    alerts: { etag: null, lastModified: null, buffer: null },
  };

  private liveVehicles: LiveBusVehicle[] = [];
  private tripUpdatesByTripId = new Map<string, DecodedTripUpdate>();
  private alerts: TransitServiceAlert[] = [];

  private metrics: RealtimeMetricsSnapshot;

  constructor(pollingIntervalSeconds = DEFAULT_POLL_INTERVAL_SECONDS) {
    this.pollingIntervalSeconds = Math.max(
      MIN_POLL_INTERVAL_SECONDS,
      Math.round(pollingIntervalSeconds)
    );
    this.staticService = new GtfsStaticService();
    this.decoder = new GtfsRealtimeDecoder();
    this.normalizer = new VehiclePositionNormalizer();
    this.routeGeometryService = new RouteGeometryService(this.staticService);
    this.stopDepartureService = new StopDepartureService(
      this.staticService,
      this.routeGeometryService
    );
    this.healthMonitor = new TransitHealthMonitor();
    this.metrics = {
      totalNationalVehicles: 0,
      maastrichtVehicles: 0,
      maastrichtValidGps: 0,
      maastrichtTripUpdates: 0,
      maastrichtAlerts: 0,
      lastVehiclePollMs: null,
      lastTripUpdatePollMs: null,
      lastAlertPollMs: null,
      vehicleFeedTimestampMs: null,
      lastError: null,
      consecutiveFailures: 0,
      pollingIntervalSeconds: this.pollingIntervalSeconds,
    };
  }

  public start(): void {
    if (this.started) return;
    this.started = true;
    // Boot static index & run initial realtime poll in background without blocking HTTP startup
    void this.pollOnce().finally(() => {
      this.scheduleNextPoll();
    });
  }

  public stop(): void {
    this.started = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private scheduleNextPoll(): void {
    if (!this.started) return;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
    }
    const baseMs = this.pollingIntervalSeconds * 1000;
    const backoffMs =
      this.metrics.consecutiveFailures > 0
        ? Math.min(MAX_BACKOFF_MS, baseMs * Math.pow(2, this.metrics.consecutiveFailures - 1))
        : baseMs;

    this.pollTimer = setTimeout(() => {
      void this.pollOnce().finally(() => {
        this.scheduleNextPoll();
      });
    }, backoffMs);
    this.pollTimer.unref?.();
  }

  private async fetchWithConditionalCache(
    url: string,
    cacheKey: 'vehicles' | 'tripUpdates' | 'alerts'
  ): Promise<{ buffer: Uint8Array; fromCache: boolean }> {
    const entry = this.httpCache[cacheKey];
    const headers: Record<string, string> = {
      'User-Agent': OVAPI_USER_AGENT,
      Accept: 'application/x-protobuf, application/octet-stream',
    };
    if (entry.etag) {
      headers['If-None-Match'] = entry.etag;
    } else if (entry.lastModified) {
      headers['If-Modified-Since'] = entry.lastModified;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 18_000);
    try {
      const res = await fetch(url, { headers, signal: controller.signal });
      if (res.status === 304 && entry.buffer) {
        return { buffer: entry.buffer, fromCache: true };
      }
      if (!res.ok) {
        throw new Error(`OVapi ${cacheKey} returned HTTP ${res.status}`);
      }
      const buffer = new Uint8Array(await res.arrayBuffer());
      entry.etag = res.headers.get('etag');
      entry.lastModified = res.headers.get('last-modified');
      entry.buffer = buffer;
      return { buffer, fromCache: false };
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Deduplicated single poll cycle updating trip updates, vehicles, and alerts.
   */
  public async pollOnce(): Promise<void> {
    if (this.inFlightPoll) {
      return this.inFlightPoll;
    }
    this.inFlightPoll = this.executePollCycle().finally(() => {
      this.inFlightPoll = null;
    });
    return this.inFlightPoll;
  }

  private async executePollCycle(): Promise<void> {
    try {
      const index = await this.staticService.ensureLoaded();
      const nowMs = Date.now();

      const [vpFetch, tuFetch, alFetch] = await Promise.all([
        this.fetchWithConditionalCache(OVAPI_VEHICLE_POSITIONS_URL, 'vehicles'),
        this.fetchWithConditionalCache(OVAPI_TRIP_UPDATES_URL, 'tripUpdates'),
        this.fetchWithConditionalCache(OVAPI_ALERTS_URL, 'alerts'),
      ]);

      const [vpFeed, tuFeed, alFeed] = await Promise.all([
        this.decoder.decodeVehiclePositions(vpFetch.buffer),
        this.decoder.decodeTripUpdates(tuFetch.buffer),
        this.decoder.decodeAlerts(alFetch.buffer),
      ]);

      // Index Maastricht-relevant TripUpdates first so VehiclePositionNormalizer can join them
      const nextTripUpdates = new Map<string, DecodedTripUpdate>();
      let maastrichtTripUpdates = 0;

      for (const tu of tuFeed.entities) {
        const staticTrip = resolveStaticTrip(
          index,
          tu.trip?.tripId,
          tu.trip?.realtimeTripId
        );
        const routeMatch =
          staticTrip !== null ||
          Boolean(tu.trip?.routeId && index.routes[tu.trip.routeId]);

        if (!routeMatch) continue;
        maastrichtTripUpdates += 1;

        if (staticTrip?.tripId) {
          nextTripUpdates.set(staticTrip.tripId, tu);
        }
        if (tu.trip?.tripId) {
          nextTripUpdates.set(tu.trip.tripId, tu);
        }
        if (tu.trip?.realtimeTripId) {
          nextTripUpdates.set(tu.trip.realtimeTripId, tu);
        }
      }

      const feedTimestampMs = vpFeed.feedTimestampSeconds
        ? vpFeed.feedTimestampSeconds * 1000
        : nowMs;

      const normalized = this.normalizer.normalize(
        vpFeed.entities,
        nextTripUpdates,
        index,
        feedTimestampMs,
        nowMs
      );

      // Filter & normalize Maastricht alerts
      const nextAlerts: TransitServiceAlert[] = [];
      const seenHeaders = new Set<string>();
      for (const al of alFeed.entities) {
        const matchedRoutes = al.routeIds
          .map((rid) => {
            const r = index.routes[rid];
            return r ? buildLogicalRouteKey(r.agencyId, r.shortName) : null;
          })
          .filter((x): x is string => Boolean(x));
        const matchedStops = al.stopIds.filter((sid) => Boolean(index.stops[sid]));
        if (matchedRoutes.length === 0 && matchedStops.length === 0) continue;

        const dedupKey = `${al.headerText}|${al.descriptionText}`;
        if (seenHeaders.has(dedupKey)) continue;
        seenHeaders.add(dedupKey);

        const firstPeriod = al.activePeriods[0];
        nextAlerts.push({
          id: al.entityId,
          headerText: al.headerText || 'Service update',
          descriptionText: al.descriptionText,
          effect: al.effect,
          cause: al.cause,
          routeIds: Array.from(new Set(matchedRoutes)),
          stopIds: matchedStops,
          activeFromIso: firstPeriod?.startSeconds
            ? new Date(firstPeriod.startSeconds * 1000).toISOString()
            : null,
          activeUntilIso: firstPeriod?.endSeconds
            ? new Date(firstPeriod.endSeconds * 1000).toISOString()
            : null,
        });
      }

      this.tripUpdatesByTripId = nextTripUpdates;
      this.liveVehicles = normalized.vehicles;
      this.alerts = nextAlerts;

      this.metrics = {
        totalNationalVehicles: vpFeed.entities.length,
        bboxTotalVehicles: normalized.bboxTotalCount,
        bboxNonMaastrichtVehicles: normalized.bboxNonMaastrichtCount,
        maastrichtVehicles: normalized.vehicles.length,
        uniqueArrivaVehicles: normalized.uniqueArrivaCount,
        maastrichtValidGps: normalized.validGpsCount,
        maastrichtTripUpdates,
        maastrichtAlerts: nextAlerts.length,
        lastVehiclePollMs: nowMs,
        lastTripUpdatePollMs: nowMs,
        lastAlertPollMs: nowMs,
        vehicleFeedTimestampMs: feedTimestampMs,
        lastError: null,
        consecutiveFailures: 0,
        pollingIntervalSeconds: this.pollingIntervalSeconds,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.metrics = {
        ...this.metrics,
        lastError: msg,
        consecutiveFailures: this.metrics.consecutiveFailures + 1,
      };
      console.warn(`[Maastricht Transit] Poll failed (attempt ${this.metrics.consecutiveFailures}): ${msg}`);
    }
  }

  public getHealth(): TransitHealthStatus {
    const index = this.staticService.getIndex();
    const logicalRoutes = this.routeGeometryService.listLogicalRoutes();
    const groupedStops = this.staticService.getGroupedStops();
    return this.healthMonitor.buildHealthReport(
      index,
      logicalRoutes.length,
      groupedStops.length,
      this.metrics
    );
  }

  public getVehiclesResponse(routeFilter?: string): LiveVehiclesResponse {
    const nowMs = Date.now();
    const feedAgeSeconds = this.metrics.vehicleFeedTimestampMs
      ? Math.max(0, Math.round((nowMs - this.metrics.vehicleFeedTimestampMs) / 1000))
      : null;

    let vehicles = this.liveVehicles.map((v) => {
      const freshStale = v.isStale || nowMs - v.reportedEpochMs > STALE_VEHICLE_AGE_MS;
      return freshStale === v.isStale ? v : { ...v, isStale: freshStale };
    });
    if (routeFilter && routeFilter.trim().length > 0) {
      const resolved = this.routeGeometryService.resolveLogicalRoute(routeFilter);
      const targetId = resolved?.logicalRouteId ?? routeFilter.trim();
      vehicles = vehicles.filter(
        (v) =>
          v.routeId?.toLowerCase() === targetId.toLowerCase() ||
          v.routeShortName.toLowerCase() === routeFilter.trim().toLowerCase()
      );
    }

    return {
      vehicles,
      feedTimestampIso: this.metrics.vehicleFeedTimestampMs
        ? new Date(this.metrics.vehicleFeedTimestampMs).toISOString()
        : null,
      feedAgeSeconds,
      isStale: feedAgeSeconds === null || feedAgeSeconds > 180,
      pollingIntervalSeconds: this.pollingIntervalSeconds,
      totalNationalVehicles: this.metrics.totalNationalVehicles,
      alertsCount: this.alerts.length,
    };
  }

  public listRoutes(): TransitRouteSummary[] {
    const counts = new Map<string, number>();
    for (const v of this.liveVehicles) {
      if (v.routeId) {
        counts.set(v.routeId, (counts.get(v.routeId) ?? 0) + 1);
      }
    }
    return this.routeGeometryService.listLogicalRoutes(counts).map((g) => g.summary);
  }

  public getRouteGeometry(routeKey: string): TransitRouteGeometry | null {
    return this.routeGeometryService.getRouteGeometry(routeKey);
  }

  public searchStops(query: string, limit = 12): TransitStopSummary[] {
    const index = this.staticService.getIndex();
    if (!index) return [];
    return this.staticService.searchStops(query, limit).map((s) => ({
      ...s,
      routeIds: Array.from(
        new Set(
          s.routeIds.map((rid) => {
            const r = index.routes[rid];
            return r ? buildLogicalRouteKey(r.agencyId, r.shortName) : rid;
          })
        )
      ),
    }));
  }

  public findNearbyStops(lat: number, lng: number, radiusMeters = 900, limit = 8): Array<TransitStopSummary & { distanceMeters: number }> {
    const index = this.staticService.getIndex();
    if (!index || !isValidGpsCoordinate(lat, lng)) return [];
    const origin = { lat, lng };
    const grouped = this.staticService.getGroupedStops();

    return grouped
      .map((s) => ({
        ...s,
        routeIds: Array.from(
          new Set(
            s.routeIds.map((rid) => {
              const r = index.routes[rid];
              return r ? buildLogicalRouteKey(r.agencyId, r.shortName) : rid;
            })
          )
        ),
        distanceMeters: Math.round(distanceMeters(origin, s.coordinates)),
      }))
      .filter((s) => s.distanceMeters <= radiusMeters)
      .sort((a, b) => a.distanceMeters - b.distanceMeters)
      .slice(0, limit);
  }

  public getStopDepartures(stopId: string): StopDeparturesResponse | null {
    return this.stopDepartureService.getDeparturesForStop(
      stopId,
      this.tripUpdatesByTripId,
      this.liveVehicles,
      this.metrics.vehicleFeedTimestampMs
    );
  }

  public getAlerts(): TransitServiceAlert[] {
    return this.alerts;
  }
}

let singletonService: OvapiRealtimeService | null = null;

export function getOvapiRealtimeService(): OvapiRealtimeService {
  if (!singletonService) {
    const envInterval = Number(process.env.TRANSIT_POLL_INTERVAL_SECONDS);
    const interval =
      Number.isFinite(envInterval) && envInterval >= MIN_POLL_INTERVAL_SECONDS
        ? envInterval
        : DEFAULT_POLL_INTERVAL_SECONDS;
    singletonService = new OvapiRealtimeService(interval);
    singletonService.start();
  }
  return singletonService;
}
