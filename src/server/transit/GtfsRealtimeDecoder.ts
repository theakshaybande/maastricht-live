import path from 'node:path';
import { fileURLToPath } from 'node:url';
import protobuf from 'protobufjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface DecodedTripDescriptor {
  tripId: string | null;
  routeId: string | null;
  directionId: number | null;
  startTime: string | null;
  startDate: string | null;
  scheduleRelationship: string;
  realtimeTripId: string | null;
  tripShortName: string | null;
  commercialModeId: string | null;
}

export interface DecodedVehiclePosition {
  entityId: string;
  trip: DecodedTripDescriptor | null;
  vehicleId: string | null;
  vehicleLabel: string | null;
  licensePlate: string | null;
  wheelchairAccessible: boolean | null;
  vehicleType: string | null;
  vehicleHeadsign: string | null;
  latitude: number | null;
  longitude: number | null;
  bearing: number | null;
  speedMps: number | null;
  currentStopSequence: number | null;
  stopId: string | null;
  currentStatus: 'INCOMING_AT' | 'STOPPED_AT' | 'IN_TRANSIT_TO' | 'UNKNOWN';
  timestampSeconds: number | null;
  ovapiDelaySeconds: number | null;
}

export interface DecodedStopTimeUpdate {
  stopSequence: number | null;
  stopId: string | null;
  arrivalTimeSeconds: number | null;
  arrivalDelaySeconds: number | null;
  departureTimeSeconds: number | null;
  departureDelaySeconds: number | null;
  scheduleRelationship: string;
  stopHeadsign: string | null;
  scheduledTrack: string | null;
  actualTrack: string | null;
}

export interface DecodedTripUpdate {
  entityId: string;
  trip: DecodedTripDescriptor | null;
  vehicleId: string | null;
  vehicleLabel: string | null;
  tripHeadsign: string | null;
  timestampSeconds: number | null;
  delaySeconds: number | null;
  stopTimeUpdates: DecodedStopTimeUpdate[];
}

export interface DecodedAlert {
  entityId: string;
  headerText: string;
  descriptionText: string;
  effect: string;
  cause: string;
  routeIds: string[];
  stopIds: string[];
  activePeriods: Array<{ startSeconds: number | null; endSeconds: number | null }>;
}

export interface DecodedFeed<T> {
  feedTimestampSeconds: number | null;
  gtfsRealtimeVersion: string | null;
  entities: T[];
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (value && typeof value === 'object' && 'toNumber' in value && typeof (value as { toNumber: () => number }).toNumber === 'function') {
    const n = (value as { toNumber: () => number }).toNumber();
    return Number.isFinite(n) ? n : null;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function toNonEmptyString(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

function extractTranslatedText(translated: unknown): string {
  if (!translated || typeof translated !== 'object') {
    return '';
  }
  const translations = (translated as { translation?: Array<{ text?: string; language?: string }> }).translation;
  if (!Array.isArray(translations) || translations.length === 0) {
    return '';
  }
  const preferred =
    translations.find((t) => t.language?.toLowerCase().startsWith('en')) ??
    translations.find((t) => t.language?.toLowerCase().startsWith('nl')) ??
    translations[0];
  return (preferred?.text ?? '').trim();
}

function normalizeVehicleStatus(raw: unknown): DecodedVehiclePosition['currentStatus'] {
  if (raw === 0 || raw === 'INCOMING_AT') return 'INCOMING_AT';
  if (raw === 1 || raw === 'STOPPED_AT') return 'STOPPED_AT';
  if (raw === 2 || raw === 'IN_TRANSIT_TO') return 'IN_TRANSIT_TO';
  return 'UNKNOWN';
}

function getExtension(obj: Record<string, unknown> | null | undefined, ...names: string[]): Record<string, unknown> | null {
  if (!obj) return null;
  for (const name of names) {
    const val = obj[name];
    if (val && typeof val === 'object') {
      return val as Record<string, unknown>;
    }
  }
  return null;
}

function parseTripDescriptor(raw: Record<string, unknown> | null | undefined): DecodedTripDescriptor | null {
  if (!raw) return null;
  const ovapiExt = getExtension(
    raw,
    '.transit_realtime.ovapiTripdescriptor',
    '.transit_realtime.ovapi_tripdescriptor',
    'ovapiTripdescriptor',
    'ovapi_tripdescriptor'
  );
  const dirRaw = toFiniteNumber(raw.directionId ?? raw.direction_id);
  return {
    tripId: toNonEmptyString(raw.tripId ?? raw.trip_id),
    routeId: toNonEmptyString(raw.routeId ?? raw.route_id),
    directionId: dirRaw !== null ? Math.trunc(dirRaw) : null,
    startTime: toNonEmptyString(raw.startTime ?? raw.start_time),
    startDate: toNonEmptyString(raw.startDate ?? raw.start_date),
    scheduleRelationship: String(raw.scheduleRelationship ?? raw.schedule_relationship ?? 'SCHEDULED'),
    realtimeTripId: toNonEmptyString(ovapiExt?.realtimeTripId ?? ovapiExt?.realtime_trip_id),
    tripShortName: toNonEmptyString(ovapiExt?.tripShortName ?? ovapiExt?.trip_short_name),
    commercialModeId: toNonEmptyString(ovapiExt?.commercialModeId ?? ovapiExt?.commercial_mode_id),
  };
}

/**
 * Server-side GTFS-Realtime Protocol Buffers decoder using official OVapi
 * gtfs-realtime.proto and gtfs-realtime-OVapi.proto schema definitions.
 */
export class GtfsRealtimeDecoder {
  private feedMessageType: protobuf.Type | null = null;
  private initPromise: Promise<protobuf.Type> | null = null;

  public async ensureInitialized(): Promise<protobuf.Type> {
    if (this.feedMessageType) {
      return this.feedMessageType;
    }
    if (!this.initPromise) {
      this.initPromise = (async () => {
        const protoDir = path.resolve(__dirname, 'proto');
        const root = new protobuf.Root();
        root.resolvePath = (_origin, target) => {
          if (path.isAbsolute(target)) {
            return target;
          }
          return path.join(protoDir, path.basename(target));
        };
        await root.load([
          path.join(protoDir, 'gtfs-realtime.proto'),
          path.join(protoDir, 'gtfs-realtime-OVapi.proto'),
        ]);
        root.resolveAll();
        const type = root.lookupType('transit_realtime.FeedMessage');
        this.feedMessageType = type;
        return type;
      })();
    }
    return this.initPromise;
  }

  private async decodeRawFeed(buffer: Uint8Array): Promise<Record<string, unknown>> {
    const FeedMessage = await this.ensureInitialized();
    const message = FeedMessage.decode(buffer);
    return FeedMessage.toObject(message, {
      longs: Number,
      enums: String,
      defaults: false,
      arrays: true,
      objects: false,
    }) as Record<string, unknown>;
  }

  public async decodeVehiclePositions(buffer: Uint8Array): Promise<DecodedFeed<DecodedVehiclePosition>> {
    const raw = await this.decodeRawFeed(buffer);
    const header = (raw.header ?? {}) as Record<string, unknown>;
    const entitiesRaw = Array.isArray(raw.entity) ? (raw.entity as Array<Record<string, unknown>>) : [];
    const entities: DecodedVehiclePosition[] = [];

    for (const ent of entitiesRaw) {
      const vp = ent.vehicle as Record<string, unknown> | undefined;
      if (!vp) continue;
      const pos = (vp.position ?? {}) as Record<string, unknown>;
      const veh = (vp.vehicle ?? {}) as Record<string, unknown>;
      const ovapiVp = getExtension(
        vp,
        '.transit_realtime.ovapiVehiclePosition',
        '.transit_realtime.ovapi_vehicle_position',
        'ovapiVehiclePosition',
        'ovapi_vehicle_position'
      );
      const ovapiVeh = getExtension(
        veh,
        '.transit_realtime.ovapiVehicleDescriptor',
        '.transit_realtime.ovapi_vehicle_descriptor',
        'ovapiVehicleDescriptor',
        'ovapi_vehicle_descriptor'
      );

      entities.push({
        entityId: toNonEmptyString(ent.id) ?? '',
        trip: parseTripDescriptor(vp.trip as Record<string, unknown> | undefined),
        vehicleId: toNonEmptyString(veh.id),
        vehicleLabel: toNonEmptyString(veh.label),
        licensePlate: toNonEmptyString(veh.licensePlate ?? veh.license_plate),
        wheelchairAccessible:
          typeof ovapiVeh?.wheelchairAccessible === 'boolean'
            ? ovapiVeh.wheelchairAccessible
            : typeof ovapiVeh?.wheelchair_accessible === 'boolean'
            ? ovapiVeh.wheelchair_accessible
            : null,
        vehicleType: toNonEmptyString(ovapiVeh?.vehicleType ?? ovapiVeh?.vehicle_type),
        vehicleHeadsign: toNonEmptyString(ovapiVeh?.vehicleHeadsign ?? ovapiVeh?.vehicle_headsign),
        latitude: toFiniteNumber(pos.latitude),
        longitude: toFiniteNumber(pos.longitude),
        bearing: toFiniteNumber(pos.bearing),
        speedMps: toFiniteNumber(pos.speed),
        currentStopSequence: toFiniteNumber(vp.currentStopSequence ?? vp.current_stop_sequence),
        stopId: toNonEmptyString(vp.stopId ?? vp.stop_id),
        currentStatus: normalizeVehicleStatus(vp.currentStatus ?? vp.current_status),
        timestampSeconds: toFiniteNumber(vp.timestamp),
        ovapiDelaySeconds: toFiniteNumber(ovapiVp?.delay),
      });
    }

    return {
      feedTimestampSeconds: toFiniteNumber(header.timestamp),
      gtfsRealtimeVersion: toNonEmptyString(header.gtfsRealtimeVersion ?? header.gtfs_realtime_version),
      entities,
    };
  }

  public async decodeTripUpdates(buffer: Uint8Array): Promise<DecodedFeed<DecodedTripUpdate>> {
    const raw = await this.decodeRawFeed(buffer);
    const header = (raw.header ?? {}) as Record<string, unknown>;
    const entitiesRaw = Array.isArray(raw.entity) ? (raw.entity as Array<Record<string, unknown>>) : [];
    const entities: DecodedTripUpdate[] = [];

    for (const ent of entitiesRaw) {
      const tu = ent.tripUpdate as Record<string, unknown> | undefined;
      if (!tu) continue;
      const veh = (tu.vehicle ?? {}) as Record<string, unknown>;
      const ovapiTu = getExtension(
        tu,
        '.transit_realtime.ovapiTripUpdate',
        '.transit_realtime.ovapi_trip_update',
        'ovapiTripUpdate',
        'ovapi_trip_update'
      );
      const stusRaw = Array.isArray(tu.stopTimeUpdate)
        ? (tu.stopTimeUpdate as Array<Record<string, unknown>>)
        : [];

      const stopTimeUpdates: DecodedStopTimeUpdate[] = stusRaw.map((stu) => {
        const arrival = (stu.arrival ?? {}) as Record<string, unknown>;
        const departure = (stu.departure ?? {}) as Record<string, unknown>;
        const ovapiStu = getExtension(
          stu,
          '.transit_realtime.ovapiStopTimeUpdate',
          '.transit_realtime.ovapi_stop_time_update',
          'ovapiStopTimeUpdate',
          'ovapi_stop_time_update'
        );
        return {
          stopSequence: toFiniteNumber(stu.stopSequence ?? stu.stop_sequence),
          stopId: toNonEmptyString(stu.stopId ?? stu.stop_id),
          arrivalTimeSeconds: toFiniteNumber(arrival.time),
          arrivalDelaySeconds: toFiniteNumber(arrival.delay),
          departureTimeSeconds: toFiniteNumber(departure.time),
          departureDelaySeconds: toFiniteNumber(departure.delay),
          scheduleRelationship: String(stu.scheduleRelationship ?? stu.schedule_relationship ?? 'SCHEDULED'),
          stopHeadsign: toNonEmptyString(ovapiStu?.stopHeadsign ?? ovapiStu?.stop_headsign),
          scheduledTrack: toNonEmptyString(ovapiStu?.scheduledTrack ?? ovapiStu?.scheduled_track),
          actualTrack: toNonEmptyString(ovapiStu?.actualTrack ?? ovapiStu?.actual_track),
        };
      });

      entities.push({
        entityId: toNonEmptyString(ent.id) ?? '',
        trip: parseTripDescriptor(tu.trip as Record<string, unknown> | undefined),
        vehicleId: toNonEmptyString(veh.id),
        vehicleLabel: toNonEmptyString(veh.label),
        tripHeadsign: toNonEmptyString(ovapiTu?.tripHeadsign ?? ovapiTu?.trip_headsign),
        timestampSeconds: toFiniteNumber(tu.timestamp),
        delaySeconds: toFiniteNumber(tu.delay),
        stopTimeUpdates,
      });
    }

    return {
      feedTimestampSeconds: toFiniteNumber(header.timestamp),
      gtfsRealtimeVersion: toNonEmptyString(header.gtfsRealtimeVersion ?? header.gtfs_realtime_version),
      entities,
    };
  }

  public async decodeAlerts(buffer: Uint8Array): Promise<DecodedFeed<DecodedAlert>> {
    const raw = await this.decodeRawFeed(buffer);
    const header = (raw.header ?? {}) as Record<string, unknown>;
    const entitiesRaw = Array.isArray(raw.entity) ? (raw.entity as Array<Record<string, unknown>>) : [];
    const entities: DecodedAlert[] = [];

    for (const ent of entitiesRaw) {
      const alert = ent.alert as Record<string, unknown> | undefined;
      if (!alert) continue;
      const informed = Array.isArray(alert.informedEntity)
        ? (alert.informedEntity as Array<Record<string, unknown>>)
        : [];
      const routeIds = new Set<string>();
      const stopIds = new Set<string>();
      for (const ie of informed) {
        const r = toNonEmptyString(ie.routeId ?? ie.route_id);
        const s = toNonEmptyString(ie.stopId ?? ie.stop_id);
        if (r) routeIds.add(r);
        if (s) stopIds.add(s);
      }
      const periodsRaw = Array.isArray(alert.activePeriod)
        ? (alert.activePeriod as Array<Record<string, unknown>>)
        : [];

      entities.push({
        entityId: toNonEmptyString(ent.id) ?? '',
        headerText: extractTranslatedText(alert.headerText ?? alert.header_text),
        descriptionText: extractTranslatedText(alert.descriptionText ?? alert.description_text),
        effect: String(alert.effect ?? 'UNKNOWN_EFFECT'),
        cause: String(alert.cause ?? 'UNKNOWN_CAUSE'),
        routeIds: Array.from(routeIds),
        stopIds: Array.from(stopIds),
        activePeriods: periodsRaw.map((p) => ({
          startSeconds: toFiniteNumber(p.start),
          endSeconds: toFiniteNumber(p.end),
        })),
      });
    }

    return {
      feedTimestampSeconds: toFiniteNumber(header.timestamp),
      gtfsRealtimeVersion: toNonEmptyString(header.gtfsRealtimeVersion ?? header.gtfs_realtime_version),
      entities,
    };
  }
}
