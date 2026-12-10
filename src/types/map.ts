import type { StyleSpecification } from 'maplibre-gl';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface BoundingBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface MapViewportState {
  center: Coordinates;
  zoom: number;
  bearing: number;
  pitch: number;
}

export type MapThemeId = 'maastricht-illustrated' | 'golden-hour' | 'paper-model';

/** @deprecated Alias kept for backward compatibility */
export type MapStyleId = MapThemeId;

export interface MapStyleDefinition {
  id: MapThemeId;
  name: string;
  shortLabel: string;
  description: string;
  uiSurface: 'light' | 'dark';
  supports3DBuildings: boolean;
  attribution: string;
  attributionUrl: string;
  provider: string;
  buildStyle: () => StyleSpecification;
}

export interface MapCameraTarget {
  center: Coordinates;
  zoom?: number;
  bearing?: number;
  pitch?: number;
  label?: string;
}

export interface LandmarkPreset {
  id: string;
  name: string;
  shortName: string;
  category: 'overview' | 'bridge' | 'square' | 'landmark' | 'district' | 'waterway';
  subtitle: string;
  coordinates: Coordinates;
  zoom: number;
  pitch: number;
  bearing: number;
}
