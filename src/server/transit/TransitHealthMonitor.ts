import type { TransitHealthStatus } from '../../types/transit';
import type { CompactMaastrichtIndex } from './GtfsStaticService';

const STALE_FEED_THRESHOLD_SECONDS = 180; // 3 minutes

export interface RealtimeMetricsSnapshot {
  totalNationalVehicles: number;
  bboxTotalVehicles?: number;
  bboxNonMaastrichtVehicles?: number;
  maastrichtVehicles: number;
  uniqueArrivaVehicles?: number;
  maastrichtValidGps: number;
  maastrichtTripUpdates: number;
  maastrichtAlerts: number;
  lastVehiclePollMs: number | null;
  lastTripUpdatePollMs: number | null;
  lastAlertPollMs: number | null;
  vehicleFeedTimestampMs: number | null;
  lastError: string | null;
  consecutiveFailures: number;
  pollingIntervalSeconds: number;
}

/**
 * Monitors OVapi GTFS-RT polling health, feed freshness, stale-data thresholds,
 * and Maastricht static index readiness.
 */
export class TransitHealthMonitor {
  public buildHealthReport(
    index: CompactMaastrichtIndex | null,
    logicalRouteCount: number,
    groupedStopCount: number,
    metrics: RealtimeMetricsSnapshot,
    nowMs: number = Date.now()
  ): TransitHealthStatus {
    const feedAgeSeconds = metrics.vehicleFeedTimestampMs
      ? Math.max(0, Math.round((nowMs - metrics.vehicleFeedTimestampMs) / 1000))
      : null;
    const isStale =
      feedAgeSeconds === null || feedAgeSeconds > STALE_FEED_THRESHOLD_SECONDS;

    let status: TransitHealthStatus['status'] = 'initializing';
    if (!index) {
      status = metrics.lastError ? 'offline' : 'initializing';
    } else if (metrics.consecutiveFailures >= 3) {
      status = 'offline';
    } else if (metrics.lastError || isStale) {
      status = 'degraded';
    } else if (metrics.lastVehiclePollMs !== null) {
      status = 'healthy';
    }

    return {
      status,
      staticIndexReady: Boolean(index),
      staticFeedVersion: index?.feedVersion ?? null,
      staticLastModified: index?.sourceLastModified ?? null,
      maastrichtRouteCount: logicalRouteCount,
      maastrichtStopCount: groupedStopCount,
      maastrichtShapeCount: index ? Object.keys(index.shapes).length : 0,
      maastrichtTripCount: index ? Object.keys(index.trips).length : 0,
      liveVehiclesTotalNational: metrics.totalNationalVehicles,
      liveVehiclesInsideBboxTotal: metrics.bboxTotalVehicles ?? metrics.maastrichtVehicles,
      liveVehiclesInsideBboxNonMaastricht: metrics.bboxNonMaastrichtVehicles ?? 0,
      liveVehiclesMaastricht: metrics.maastrichtVehicles,
      uniqueArrivaVehicles: metrics.uniqueArrivaVehicles ?? 0,
      liveVehiclesWithValidGps: metrics.maastrichtValidGps,
      tripUpdatesMaastricht: metrics.maastrichtTripUpdates,
      alertsMaastricht: metrics.maastrichtAlerts,
      pollingIntervalSeconds: metrics.pollingIntervalSeconds,
      lastVehiclePollIso: metrics.lastVehiclePollMs
        ? new Date(metrics.lastVehiclePollMs).toISOString()
        : null,
      lastTripUpdatePollIso: metrics.lastTripUpdatePollMs
        ? new Date(metrics.lastTripUpdatePollMs).toISOString()
        : null,
      lastAlertPollIso: metrics.lastAlertPollMs
        ? new Date(metrics.lastAlertPollMs).toISOString()
        : null,
      vehicleFeedTimestampIso: metrics.vehicleFeedTimestampMs
        ? new Date(metrics.vehicleFeedTimestampMs).toISOString()
        : null,
      feedAgeSeconds,
      isStale,
      lastError: metrics.lastError,
    };
  }
}
