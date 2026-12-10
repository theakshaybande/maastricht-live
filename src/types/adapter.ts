import type { LayerId } from './layers';

export type AdapterAvailabilityStatus =
  | 'not_connected'
  | 'connecting'
  | 'connected'
  | 'degraded'
  | 'stale'
  | 'error';

export interface GeoJsonPointGeometry {
  type: 'Point';
  coordinates: [number, number] | [number, number, number];
}

export interface GeoJsonLineStringGeometry {
  type: 'LineString';
  coordinates: Array<[number, number]>;
}

export interface GeoJsonPolygonGeometry {
  type: 'Polygon';
  coordinates: Array<Array<[number, number]>>;
}

export type GeoJsonGeometry =
  | GeoJsonPointGeometry
  | GeoJsonLineStringGeometry
  | GeoJsonPolygonGeometry;

export interface GeoJsonFeature<TProperties = Record<string, unknown>> {
  type: 'Feature';
  id?: string | number;
  geometry: GeoJsonGeometry;
  properties: TProperties;
}

export interface GeoJsonFeatureCollection<TProperties = Record<string, unknown>> {
  type: 'FeatureCollection';
  features: Array<GeoJsonFeature<TProperties>>;
}

export interface AdapterSourceMetadata {
  id: LayerId;
  name: string;
  provider: string;
  protocol: 'GTFS-RT' | 'REST' | 'WebSocket' | 'NDW-DATEX2' | 'AIS' | 'ADS-B' | 'WFS' | 'Pending';
  license: string;
  documentationUrl?: string;
  refreshIntervalMs: number;
  staleAfterMs: number;
}

export interface AdapterErrorState {
  code: string;
  message: string;
  timestamp: string;
  recoverable: boolean;
}

export interface AdapterSnapshot<TProperties = Record<string, unknown>> {
  id: LayerId;
  metadata: AdapterSourceMetadata;
  status: AdapterAvailabilityStatus;
  lastSuccessfulUpdate: string | null;
  lastAttemptedUpdate: string | null;
  isStale: boolean;
  error: AdapterErrorState | null;
  featureCount: number;
  data: GeoJsonFeatureCollection<TProperties>;
}

export interface DataAdapter<TRaw = unknown, TProperties = Record<string, unknown>> {
  readonly id: LayerId;
  readonly metadata: AdapterSourceMetadata;
  getStatus(): AdapterAvailabilityStatus;
  getLastSuccessfulUpdate(): string | null;
  getError(): AdapterErrorState | null;
  isStale(referenceTimeMs?: number): boolean;
  fetchRaw(signal?: AbortSignal): Promise<TRaw>;
  normalize(raw: TRaw): GeoJsonFeatureCollection<TProperties>;
  refresh(signal?: AbortSignal): Promise<AdapterSnapshot<TProperties>>;
  getSnapshot(referenceTimeMs?: number): AdapterSnapshot<TProperties>;
}
