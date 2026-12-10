import type {
  DepartureDataSource,
  LiveBusVehicle,
  StopDeparture,
  StopDeparturesResponse,
  TransitRouteSummary,
} from '../../types/transit.ts';
import type { DecodedTripUpdate } from './GtfsRealtimeDecoder.ts';
import {
  formatSecondsToGtfsHhMm,
  type GtfsStaticService,
} from './GtfsStaticService.ts';
import type { RouteGeometryService } from './RouteGeometryService.ts';
import { buildLogicalRouteKey } from './VehiclePositionNormalizer.ts';

/**
 * Compute Amsterdam local YYYYMMDD and midnight UTC epoch ms for a given instant,
 * handling CET/CEST daylight saving transitions accurately via Intl.DateTimeFormat.
 */
export function getAmsterdamServiceDayContext(nowMs: number): {
  serviceDate: string;
  yesterdayDate: string;
  serviceMidnightEpochMs: number;
  yesterdayMidnightEpochMs: number;
  secondsSinceMidnight: number;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Amsterdam',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(nowMs));

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const y = get('year');
  const m = get('month');
  const d = get('day');
  const hh = Number(get('hour'));
  const mm = Number(get('minute'));
  const ss = Number(get('second'));
  const secondsSinceMidnight = hh * 3600 + mm * 60 + ss;
  const serviceMidnightEpochMs = nowMs - secondsSinceMidnight * 1000;

  const yesterdayMs = nowMs - 86_400_000;
  const yParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Amsterdam',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(yesterdayMs));
  const yGet = (type: string) => yParts.find((p) => p.type === type)?.value ?? '00';
  const yesterdayDate = `${yGet('year')}${yGet('month')}${yGet('day')}`;

  return {
    serviceDate: `${y}${m}${d}`,
    yesterdayDate,
    serviceMidnightEpochMs,
    yesterdayMidnightEpochMs: serviceMidnightEpochMs - 86_400_000,
    secondsSinceMidnight,
  };
}

/**
 * Computes upcoming departures for a Maastricht bus stop (covering all directional
 * quays in a stop area like Maastricht, Kapittellaan) and explicitly distinguishes:
 * - observed_vehicle (live GPS bus operating this trip)
 * - realtime_prediction (OVapi TripUpdate arrival/departure estimate)
 * - scheduled_only (static GTFS timetable without live prediction)
 * Never fabricates arrival countdowns when real-time predictions are absent.
 */
export class StopDepartureService {
  private readonly staticService: GtfsStaticService;
  private readonly routeGeometryService: RouteGeometryService;

  constructor(
    staticService: GtfsStaticService,
    routeGeometryService: RouteGeometryService
  ) {
    this.staticService = staticService;
    this.routeGeometryService = routeGeometryService;
  }

  public getDeparturesForStop(
    stopId: string,
    tripUpdateByTripId: ReadonlyMap<string, DecodedTripUpdate>,
    liveVehicles: ReadonlyArray<LiveBusVehicle>,
    feedTimestampMs: number | null,
    nowMs: number = Date.now(),
    limit = 20
  ): StopDeparturesResponse | null {
    const index = this.staticService.getIndex();
    if (!index) return null;

    const stopSummary = this.staticService.getStopSummaryById(stopId);
    if (!stopSummary) return null;

    const memberStopSet = new Set(stopSummary.memberStopIds);
    const liveVehicleByTripId = new Map<string, LiveBusVehicle>();
    const activeCountByLogical = new Map<string, number>();

    for (const v of liveVehicles) {
      if (v.tripId) {
        liveVehicleByTripId.set(v.tripId, v);
      }
      if (v.realtimeTripId) {
        liveVehicleByTripId.set(v.realtimeTripId, v);
      }
      if (v.routeId) {
        activeCountByLogical.set(v.routeId, (activeCountByLogical.get(v.routeId) ?? 0) + 1);
      }
    }

    const dayCtx = getAmsterdamServiceDayContext(nowMs);
    const activeToday = new Set(index.activeServicesByDate[dayCtx.serviceDate] ?? []);
    const activeYesterday = new Set(index.activeServicesByDate[dayCtx.yesterdayDate] ?? []);

    const windowStartMs = nowMs - 2 * 60 * 1000;
    const windowEndMs = nowMs + 180 * 60 * 1000; // Next 3 hours

    const departures: StopDeparture[] = [];

    for (const trip of Object.values(index.trips)) {
      const runsToday = activeToday.size === 0 || activeToday.has(trip.serviceId);
      const runsYesterday = activeYesterday.has(trip.serviceId);
      if (!runsToday && !runsYesterday) continue;

      for (const [stStopId, stSeq, arrSec, depSec] of trip.stopTimes) {
        if (!memberStopSet.has(stStopId)) continue;
        const baseSec = depSec >= 0 ? depSec : arrSec;
        if (baseSec < 0) continue;

        const candidateDays: Array<{ midnightMs: number }> = [];
        if (runsToday) candidateDays.push({ midnightMs: dayCtx.serviceMidnightEpochMs });
        if (runsYesterday && baseSec >= 86400) {
          candidateDays.push({ midnightMs: dayCtx.yesterdayMidnightEpochMs });
        }

        for (const day of candidateDays) {
          const scheduledDepMs = day.midnightMs + baseSec * 1000;

          const tu =
            tripUpdateByTripId.get(trip.tripId) ??
            (trip.realtimeTripId ? tripUpdateByTripId.get(trip.realtimeTripId) : undefined);

          const stu = tu?.stopTimeUpdates.find(
            (u) =>
              (u.stopId && u.stopId === stStopId) ||
              (u.stopSequence !== null && u.stopSequence === stSeq)
          );

          const cancelled =
            tu?.trip?.scheduleRelationship === 'CANCELED' ||
            stu?.scheduleRelationship === 'SKIPPED';

          let predictedArrivalEpochMs: number | null = null;
          let predictedDepartureEpochMs: number | null = null;
          let delaySeconds: number | null = null;

          if (stu) {
            if (stu.arrivalTimeSeconds && stu.arrivalTimeSeconds > 1_000_000_000) {
              predictedArrivalEpochMs = stu.arrivalTimeSeconds * 1000;
            } else if (stu.arrivalDelaySeconds !== null) {
              predictedArrivalEpochMs = day.midnightMs + (arrSec >= 0 ? arrSec : baseSec) * 1000 + stu.arrivalDelaySeconds * 1000;
            }

            if (stu.departureTimeSeconds && stu.departureTimeSeconds > 1_000_000_000) {
              predictedDepartureEpochMs = stu.departureTimeSeconds * 1000;
            } else if (stu.departureDelaySeconds !== null) {
              predictedDepartureEpochMs = scheduledDepMs + stu.departureDelaySeconds * 1000;
            }

            delaySeconds = stu.departureDelaySeconds ?? stu.arrivalDelaySeconds ?? null;
          } else if (tu && tu.delaySeconds !== null) {
            delaySeconds = tu.delaySeconds;
            predictedDepartureEpochMs = scheduledDepMs + tu.delaySeconds * 1000;
            predictedArrivalEpochMs = predictedDepartureEpochMs;
          }

          const effectiveMs = predictedDepartureEpochMs ?? predictedArrivalEpochMs ?? scheduledDepMs;
          if (effectiveMs < windowStartMs || effectiveMs > windowEndMs) {
            continue;
          }

          const liveVeh =
            liveVehicleByTripId.get(trip.tripId) ??
            (trip.realtimeTripId ? liveVehicleByTripId.get(trip.realtimeTripId) : undefined) ??
            null;

          if (delaySeconds === null && liveVeh?.delaySeconds !== null && liveVeh?.delaySeconds !== undefined) {
            delaySeconds = liveVeh.delaySeconds;
          }

          const predictionAvailable =
            predictedArrivalEpochMs !== null || predictedDepartureEpochMs !== null;
          const liveVehicleAvailable = Boolean(liveVeh);

          let dataSource: DepartureDataSource = 'scheduled_only';
          if (liveVehicleAvailable) {
            dataSource = 'observed_vehicle';
          } else if (predictionAvailable) {
            dataSource = 'realtime_prediction';
          }

          let status: StopDeparture['status'] = 'scheduled';
          if (cancelled) {
            status = 'cancelled';
          } else if (delaySeconds !== null) {
            if (delaySeconds >= 60) status = 'delayed';
            else if (delaySeconds <= -60) status = 'early';
            else status = 'on_time';
          }

          const route = index.routes[trip.routeId];
          if (!route) continue;

          const logicalRouteId = buildLogicalRouteKey(route.agencyId, route.shortName);
          departures.push({
            tripId: trip.tripId,
            routeId: logicalRouteId,
            routeShortName: route.shortName,
            routeColor: route.color,
            operatorName: this.staticService.getOperatorName(route.agencyId),
            directionId: trip.directionId,
            destination: stu?.stopHeadsign ?? tu?.tripHeadsign ?? trip.headsign,
            stopId: stStopId,
            platformCode: index.stops[stStopId]?.platformCode,
            scheduledDepartureTime: formatSecondsToGtfsHhMm(baseSec),
            scheduledDepartureEpochMs: scheduledDepMs,
            predictedArrivalEpochMs,
            predictedDepartureEpochMs,
            delaySeconds,
            predictionAvailable,
            liveVehicleAvailable,
            vehicleId: liveVeh?.vehicleLabel ?? liveVeh?.vehicleId ?? null,
            dataSource,
            status,
          });
        }
      }
    }

    departures.sort((a, b) => {
      const aTime = a.predictedDepartureEpochMs ?? a.scheduledDepartureEpochMs;
      const bTime = b.predictedDepartureEpochMs ?? b.scheduledDepartureEpochMs;
      return aTime - bTime;
    });

    // Resolve logical routes serving this stop
    const logicalRouteIds = new Set(
      stopSummary.routeIds
        .map((rid) => {
          const r = index.routes[rid];
          return r ? buildLogicalRouteKey(r.agencyId, r.shortName) : rid;
        })
    );
    const routes: TransitRouteSummary[] = this.routeGeometryService
      .listLogicalRoutes(activeCountByLogical)
      .filter((g) => logicalRouteIds.has(g.logicalRouteId))
      .map((g) => g.summary);

    const normalizedStop = {
      ...stopSummary,
      routeIds: Array.from(logicalRouteIds),
    };

    return {
      stop: normalizedStop,
      routes,
      departures: departures.slice(0, limit),
      feedTimestampIso: feedTimestampMs ? new Date(feedTimestampMs).toISOString() : null,
      dataFreshnessSeconds: feedTimestampMs
        ? Math.max(0, Math.round((nowMs - feedTimestampMs) / 1000))
        : null,
      generatedAtIso: new Date(nowMs).toISOString(),
    };
  }
}
