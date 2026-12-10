import type { GeoJsonFeatureCollection } from './adapter';
import type { Coordinates } from './map';

export interface GeoOverlaySourceSpec {
  id: string;
  data: GeoJsonFeatureCollection;
  cluster?: boolean;
  clusterRadius?: number;
  clusterMaxZoom?: number;
}

export interface RouteLayerSpec {
  id: string;
  sourceId: string;
  color: string;
  casingColor?: string;
  width?: number;
  opacity?: number;
  dashArray?: number[];
  minZoom?: number;
  visible?: boolean;
  interactive?: boolean;
}

export interface MarkerLayerSpec {
  id: string;
  sourceId: string;
  color: string;
  strokeColor?: string;
  radius?: number;
  labelField?: string;
  labelColor?: string;
  minZoom?: number;
  visible?: boolean;
  interactive?: boolean;
}

export interface CoordinateOverlaySpec {
  id: string;
  coordinates: Coordinates;
  label: string;
  subtitle?: string;
  category?: string;
  accentColor?: string;
}

export interface SelectedMapFeature {
  layerId: string;
  sourceId: string;
  featureId: string | number | null;
  coordinates: Coordinates;
  properties: Record<string, unknown>;
}

export interface MapPopupContent {
  id: string;
  coordinates: Coordinates;
  title: string;
  subtitle?: string;
  categoryLabel?: string;
  accentColor?: string;
}
