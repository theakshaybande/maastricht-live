import type { Coordinates } from './map';

export interface TransitAgency {
  agencyId: string;
  name: string;
  url?: string;
}

export interface TransitRouteDirection {
  directionId: number;
  headsign: string;
  shapeId: string | null;
  stopIds: string[];
  tripCount: number;
}

export interface TransitRouteSummary {
  routeId: string;
  agencyId: string;
  operatorName: string;
  shortName: string;
  longName: string;
  routeType: number;
  color: string;
  textColor: string;
  directions: TransitRouteDirection[];
  activeVehicleCount: number;
}

export interface TransitRouteGeometry {
  routeId: string;
  shortName: string;
  longName: string;
  operatorName: string;
  color: string;
  directions: Array<{
    directionId: number;
    headsign: string;
    shapeId: string | null;
    coordinates: Array<[number, number]>;
    stops: TransitStopSummary[];
  }>;
}

export interface TransitStopSummary {
  stopId: string;
  stopCode?: string;
  name: string;
  platformCode?: string;
  parentStation?: string;
  coordinates: Coordinates;
  routeIds: string[];
  routeShortNames: string[];
  /** Grouped child quay stop IDs when representing a parent/named stop area */
  memberStopIds: string[];
}

export type DepartureDataSource = 'observed_vehicle' | 'realtime_prediction' | 'scheduled_only';

export interface StopDeparture {
  tripId: string;
  routeId: string;
  routeShortName: string;
  routeColor: string;
  operatorName: string;
  directionId: number;
  destination: string;
  stopId: string;
  platformCode?: string;
  scheduledDepartureTime: string;
  scheduledDepartureEpochMs: number;
  predictedArrivalEpochMs: number | null;
  predictedDepartureEpochMs: number | null;
  delaySeconds: number | null;
  predictionAvailable: boolean;
  liveVehicleAvailable: boolean;
  vehicleId: string | null;
  dataSource: DepartureDataSource;
  status: 'scheduled' | 'on_time' | 'delayed' | 'early' | 'cancelled';
}

export interface StopDeparturesResponse {
  stop: TransitStopSummary;
  routes: TransitRouteSummary[];
  departures: StopDeparture[];
  feedTimestampIso: string | null;
  dataFreshnessSeconds: number | null;
  generatedAtIso: string;
}

export interface LiveBusVehicle {
  vehicleKey: string;
  vehicleId: string | null;
  vehicleLabel: string | null;
  tripId: string | null;
  realtimeTripId: string | null;
  routeId: string | null;
  routeShortName: string;
  routeLongName: string;
  routeColor: string;
  operatorName: string;
  directionId: number | null;
  destination: string;
  coordinates: Coordinates;
  bearing: number | null;
  speedKmh: number | null;
  currentStatus: 'INCOMING_AT' | 'STOPPED_AT' | 'IN_TRANSIT_TO' | 'UNKNOWN';
  currentStopSequence: number | null;
  nextStopId: string | null;
  nextStopName: string | null;
  nextStopExpectedArrivalIso: string | null;
  delaySeconds: number | null;
  routeProgressPct: number | null;
  wheelchairAccessible: boolean | null;
  reportedAtIso: string;
  reportedEpochMs: number;
  isStale: boolean;
}

export interface TransitServiceAlert {
  id: string;
  headerText: string;
  descriptionText: string;
  effect: string;
  cause: string;
  routeIds: string[];
  stopIds: string[];
  activeFromIso: string | null;
  activeUntilIso: string | null;
}

export interface TransitHealthStatus {
  status: 'healthy' | 'degraded' | 'initializing' | 'offline';
  staticIndexReady: boolean;
  staticFeedVersion: string | null;
  staticLastModified: string | null;
  maastrichtRouteCount: number;
  maastrichtStopCount: number;
  maastrichtShapeCount: number;
  maastrichtTripCount: number;
  liveVehiclesTotalNational: number;
  liveVehiclesInsideBboxTotal: number;
  liveVehiclesInsideBboxNonMaastricht: number;
  liveVehiclesMaastricht: number;
  uniqueArrivaVehicles: number;
  liveVehiclesWithValidGps: number;
  tripUpdatesMaastricht: number;
  alertsMaastricht: number;
  pollingIntervalSeconds: number;
  lastVehiclePollIso: string | null;
  lastTripUpdatePollIso: string | null;
  lastAlertPollIso: string | null;
  vehicleFeedTimestampIso: string | null;
  feedAgeSeconds: number | null;
  isStale: boolean;
  lastError: string | null;
}

export interface LiveVehiclesResponse {
  vehicles: LiveBusVehicle[];
  feedTimestampIso: string | null;
  feedAgeSeconds: number | null;
  isStale: boolean;
  pollingIntervalSeconds: number;
  totalNationalVehicles: number;
  alertsCount: number;
}
