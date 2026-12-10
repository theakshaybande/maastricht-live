import type { Coordinates } from './map';

export interface GeocodingResult {
  id: string;
  name: string;
  displayName: string;
  category: string;
  type: string;
  coordinates: Coordinates;
  boundingBox?: [number, number, number, number];
}

export interface GeocodingResponse {
  configured: boolean;
  provider: string;
  query: string;
  results: GeocodingResult[];
  cached: boolean;
  attribution: string;
}

export interface SystemHealthResponse {
  status: 'ok';
  application: string;
  brand: string;
  version: string;
  phase: string;
  timestamp: string;
  geocoding: {
    enabled: boolean;
    provider: string;
  };
}
