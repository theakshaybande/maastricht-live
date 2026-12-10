import type { BoundingBox, Coordinates, MapViewportState } from '../types/map';

/**
 * Geographic heart of Maastricht, Netherlands (Markt / Binnenstad / Maas corridor).
 */
export const MAASTRICHT_CENTER: Coordinates = {
  lat: 50.8514,
  lng: 5.691,
};

/**
 * Default opening camera: central Maastricht at zoom 14 with a gentle,
 * slightly elevated 3D perspective showcasing the Maas, bridges, parks, and historic core.
 */
export const MAASTRICHT_DEFAULT_VIEWPORT: MapViewportState = {
  center: { lat: 50.8492, lng: 5.6942 },
  zoom: 14.3,
  bearing: -16,
  pitch: 45,
};

/**
 * Configurable geographical operational envelope covering Maastricht,
 * the Maas river corridor, Sint-Pietersberg, Randwyck, Bunde, Meerssen,
 * and cross-border approaches toward Lanaken (BE) and Eijsden.
 */
export const MAASTRICHT_OPERATIONAL_BOUNDS: BoundingBox = {
  west: 5.56,
  south: 50.77,
  east: 5.83,
  north: 50.94,
};

export const SOUTH_LIMBURG_BOUNDS: BoundingBox = {
  west: 5.35,
  south: 50.68,
  east: 6.15,
  north: 51.08,
};

export const MAP_ZOOM_LIMITS = {
  minZoom: 11.5,
  maxZoom: 18.5,
  minZoomUnbounded: 4,
  threeDPitchDegrees: 42,
  twoDPitchDegrees: 0,
  maxPitchDegrees: 58,
} as const;
