import type { Coordinates } from '../../types/map.ts';
import type { LiveBusVehicle } from '../../types/transit.ts';
import type { DecodedTripUpdate, DecodedVehiclePosition } from './GtfsRealtimeDecoder.ts';
import type { CompactMaastrichtIndex, CompactTripRecord } from './GtfsStaticService.ts';
import {
  computeBearingDegrees,
  computeRouteProgressPct,
  computeShapeTangentBearing,
  distanceMeters,
  isValidGpsCoordinate,
  isWithinMaastrichtTransitBounds,
} from './MaastrichtGeographicFilter.ts';

export interface PreviousVehicleSnapshot {
  coordinates: Coordinates;
  reportedEpochMs: number;
  bearing: number | null;
}

export interface NormalizationResult {
  vehicles: LiveBusVehicle[];
  totalMatchedMaastricht: number;
  bboxTotalCount: number;
  bboxNonMaastrichtCount: number;
  uniqueArrivaCount: number;
  validGpsCount: number;
  duplicatesSkipped: number;
  invalidCoordSkipped: number;
  expiredSkipped: number;
}

export const STALE_VEHICLE_AGE_MS = 3 * 60 * 1000; // 3 minutes (matches TransitHealthMonitor)
const MAX_VEHICLE_AGE_MS = 10 * 60 * 1000; // Drop ghost reports older than 10 minutes

export function resolveStaticTrip(
  index: CompactMaastrichtIndex,
  tripId: string | null | undefined,
  realtimeTripId: string | null | undefined
): CompactTripRecord | null {
  if (tripId && index.trips[tripId]) {
    return index.trips[tripId];
  }
  if (realtimeTripId) {
    const mapped = index.realtimeTripIndex[realtimeTripId];
    if (mapped && index.trips[mapped]) {
      return index.trips[mapped];
    }
  }
  return null;
}

export function buildLogicalRouteKey(agencyId: string, shortName: string): string {
  return `${agencyId}:${shortName.trim().toUpperCase()}`;
}

/**
 * Joins decoded OVapi GTFS-RT vehicle positions with TripUpdates and the compact
 * Maastricht static GTFS index. Filters invalid GPS coordinates, removes duplicate
 * vehicles (preferring the fresher report), infers street-aligned bearings from
 * movement or GTFS shapes, and computes reliable next-stop & progress fields.
 */
export class VehiclePositionNormalizer {
  private readonly previousByVehicle = new Map<string, PreviousVehicleSnapshot>();

  public normalize(
    decodedVehicles: ReadonlyArray<DecodedVehiclePosition>,
    tripUpdateByTripId: ReadonlyMap<string, DecodedTripUpdate>,
    index: CompactMaastrichtIndex,
    feedTimestampMs: number | null,
    nowMs: number = Date.now()
  ): NormalizationResult {
    const deduped = new Map<string, LiveBusVehicle>();
    let totalMatchedMaastricht = 0;
    let bboxTotalCount = 0;
    let bboxNonMaastrichtCount = 0;
    let validGpsCount = 0;
    let duplicatesSkipped = 0;
    let invalidCoordSkipped = 0;
    let expiredSkipped = 0;

    for (const vp of decodedVehicles) {
      const staticTrip = resolveStaticTrip(
        index,
        vp.trip?.tripId,
        vp.trip?.realtimeTripId
      );
      const rawRouteId =
        staticTrip?.routeId ??
        (vp.trip?.routeId && index.routes[vp.trip.routeId] ? vp.trip.routeId : null);
      const route = rawRouteId ? index.routes[rawRouteId] : undefined;

      const hasValidCoord = isValidGpsCoordinate(vp.latitude, vp.longitude);
      const inBbox =
        hasValidCoord && isWithinMaastrichtTransitBounds(vp.latitude!, vp.longitude!);

      if (inBbox) {
        bboxTotalCount += 1;
        if (!route) {
          bboxNonMaastrichtCount += 1;
        }
      }

      // Only track verified Maastricht bus routes (exclude trains or unrelated national fleets)
      if (!route) {
        continue;
      }

      if (!hasValidCoord) {
        invalidCoordSkipped += 1;
        continue;
      }

      const lat = vp.latitude!;
      const lng = vp.longitude!;

      // Only show vehicles operating inside the Maastricht & surrounding operational region
      if (!inBbox) {
        continue;
      }

      const reportedEpochMs =
        vp.timestampSeconds && vp.timestampSeconds > 1_000_000_000
          ? vp.timestampSeconds * 1000
          : feedTimestampMs ?? nowMs;

      // Never plot frozen/expired transponder reports older than 10 minutes
      if (nowMs - reportedEpochMs > MAX_VEHICLE_AGE_MS) {
        expiredSkipped += 1;
        continue;
      }

      totalMatchedMaastricht += 1;
      validGpsCount += 1;

      const coordinates: Coordinates = {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
      };

      const tripId = staticTrip?.tripId ?? vp.trip?.tripId ?? null;
      const tripUpdate =
        (tripId ? tripUpdateByTripId.get(tripId) : undefined) ??
        (vp.trip?.realtimeTripId ? tripUpdateByTripId.get(vp.trip.realtimeTripId) : undefined);

      const logicalRouteId = buildLogicalRouteKey(route.agencyId, route.shortName);
      // Prefer physical vehicle ID or OVapi fleet label so the same bus never duplicates across trip switches
      const physicalVehicleId = vp.vehicleId ?? vp.vehicleLabel;
      const vehicleKey =
        physicalVehicleId
          ? `veh:${route.agencyId}:${physicalVehicleId}`
          : tripId
          ? `trip:${tripId}`
          : `ent:${vp.entityId}`;

      // Deduplicate identical vehicle reports keeping the newest valid observation
      const existing = deduped.get(vehicleKey);
      if (existing) {
        duplicatesSkipped += 1;
        if (existing.reportedEpochMs >= reportedEpochMs) {
          continue;
        }
      }

      const directionId = staticTrip?.directionId ?? vp.trip?.directionId ?? null;
      const shapeId =
        staticTrip?.shapeId ??
        route.directions.find((d) => d.directionId === directionId)?.shapeId ??
        route.directions[0]?.shapeId ??
        null;
      const shapeCoords = shapeId ? index.shapes[shapeId] : undefined;

      // Determine reliable bearing: upstream > observed GPS motion > GTFS shape tangent > previous
      const prev = this.previousByVehicle.get(vehicleKey);
      let bearing: number | null =
        vp.bearing !== null && vp.bearing >= 0 && vp.bearing <= 360
          ? Math.round(vp.bearing)
          : null;

      let speedKmh: number | null =
        vp.speedMps !== null && vp.speedMps >= 0 && vp.speedMps <= 40
          ? Math.round(vp.speedMps * 3.6)
          : null;

      if (prev) {
        const dtSec = (reportedEpochMs - prev.reportedEpochMs) / 1000;
        const movedMeters = distanceMeters(prev.coordinates, coordinates);
        if (bearing === null && movedMeters >= 15) {
          const motionBearing = computeBearingDegrees(prev.coordinates, coordinates);
          if (motionBearing !== null) {
            bearing = Math.round(motionBearing);
          }
        }
        if (speedKmh === null && dtSec >= 15 && dtSec <= 180 && movedMeters >= 12) {
          const computedKmh = (movedMeters / dtSec) * 3.6;
          if (computedKmh >= 0 && computedKmh <= 95) {
            speedKmh = Math.round(computedKmh);
          }
        }
      }

      if (bearing === null && shapeCoords) {
        const shapeBearing = computeShapeTangentBearing(coordinates, shapeCoords);
        if (shapeBearing !== null) {
          bearing = Math.round(shapeBearing);
        }
      }

      if (bearing === null && prev?.bearing !== null && prev?.bearing !== undefined) {
        bearing = prev.bearing;
      }

      // Resolve next stop, expected arrival, and delay from TripUpdate + static stop sequence
      let nextStopId: string | null = vp.stopId ?? null;
      let nextStopName: string | null = nextStopId ? index.stops[nextStopId]?.name ?? null : null;
      let nextStopExpectedArrivalIso: string | null = null;
      let delaySeconds: number | null = vp.ovapiDelaySeconds ?? tripUpdate?.delaySeconds ?? null;

      if (tripUpdate && tripUpdate.stopTimeUpdates.length > 0) {
        const nowSec = Math.floor(nowMs / 1000);
        const upcomingStu =
          (vp.currentStopSequence !== null
            ? tripUpdate.stopTimeUpdates.find(
                (stu) =>
                  stu.stopSequence !== null &&
                  stu.stopSequence >= vp.currentStopSequence! &&
                  stu.scheduleRelationship !== 'SKIPPED'
              )
            : undefined) ??
          tripUpdate.stopTimeUpdates.find((stu) => {
            const t = stu.arrivalTimeSeconds ?? stu.departureTimeSeconds;
            return t !== null && t >= nowSec - 30 && stu.scheduleRelationship !== 'SKIPPED';
          });

        if (upcomingStu) {
          if (upcomingStu.stopId) {
            nextStopId = upcomingStu.stopId;
            nextStopName = index.stops[upcomingStu.stopId]?.name ?? nextStopName;
          }
          const etaSec = upcomingStu.arrivalTimeSeconds ?? upcomingStu.departureTimeSeconds;
          if (etaSec !== null && etaSec > 1_000_000_000) {
            nextStopExpectedArrivalIso = new Date(etaSec * 1000).toISOString();
          }
          const stuDelay = upcomingStu.arrivalDelaySeconds ?? upcomingStu.departureDelaySeconds;
          if (stuDelay !== null) {
            delaySeconds = stuDelay;
          }
        }
      }

      // Fallback next stop lookup from static trip sequence if stopId matches sequence
      if (!nextStopName && staticTrip && vp.currentStopSequence !== null) {
        const matchedSt = staticTrip.stopTimes.find(([, seq]) => seq >= vp.currentStopSequence!);
        if (matchedSt) {
          nextStopId = matchedSt[0];
          nextStopName = index.stops[matchedSt[0]]?.name ?? null;
        }
      }

      const routeProgressPct = shapeCoords
        ? computeRouteProgressPct(coordinates, shapeCoords)
        : null;

      const destination =
        tripUpdate?.tripHeadsign ??
        vp.vehicleHeadsign ??
        staticTrip?.headsign ??
        route.directions.find((d) => d.directionId === directionId)?.headsign ??
        route.longName;

      const operatorName = index.agencies[route.agencyId]?.name ?? 'Arriva';
      const isStale = nowMs - reportedEpochMs > STALE_VEHICLE_AGE_MS;

      const normalizedVehicle: LiveBusVehicle = {
        vehicleKey,
        vehicleId: vp.vehicleId,
        vehicleLabel: vp.vehicleLabel ?? vp.vehicleId,
        tripId,
        realtimeTripId: vp.trip?.realtimeTripId ?? staticTrip?.realtimeTripId ?? null,
        routeId: logicalRouteId,
        routeShortName: route.shortName,
        routeLongName: route.longName,
        routeColor: route.color,
        operatorName,
        directionId,
        destination,
        coordinates,
        bearing,
        speedKmh,
        currentStatus: vp.currentStatus,
        currentStopSequence: vp.currentStopSequence,
        nextStopId,
        nextStopName,
        nextStopExpectedArrivalIso,
        delaySeconds,
        routeProgressPct,
        wheelchairAccessible: vp.wheelchairAccessible,
        reportedAtIso: new Date(reportedEpochMs).toISOString(),
        reportedEpochMs,
        isStale,
      };

      deduped.set(vehicleKey, normalizedVehicle);
    }

    // Persist snapshot for next poll's motion-bearing & speed calculation
    for (const [key, veh] of deduped) {
      const prev = this.previousByVehicle.get(key);
      if (!prev || veh.reportedEpochMs > prev.reportedEpochMs) {
        this.previousByVehicle.set(key, {
          coordinates: veh.coordinates,
          reportedEpochMs: veh.reportedEpochMs,
          bearing: veh.bearing,
        });
      }
    }

    // Prune stale vehicle memory older than 20 minutes
    for (const [key, snap] of this.previousByVehicle) {
      if (nowMs - snap.reportedEpochMs > 20 * 60 * 1000) {
        this.previousByVehicle.delete(key);
      }
    }

    const vehicles = Array.from(deduped.values()).sort((a, b) =>
      a.routeShortName.localeCompare(b.routeShortName, 'nl', { numeric: true }) ||
      a.vehicleKey.localeCompare(b.vehicleKey)
    );

    const uniqueArrivaCount = vehicles.filter((v) =>
      v.operatorName.toLowerCase().includes('arriva')
    ).length;

    return {
      vehicles,
      totalMatchedMaastricht,
      bboxTotalCount,
      bboxNonMaastrichtCount,
      uniqueArrivaCount,
      validGpsCount,
      duplicatesSkipped,
      invalidCoordSkipped,
      expiredSkipped,
    };
  }
}
