import type { BoundingBox, Coordinates } from '../types/map';
import type { CoordinateFormat } from '../types/settings';

const EARTH_RADIUS_KM = 6371;

export function toDegreesMinutesSeconds(decimal: number, isLatitude: boolean): string {
  const absolute = Math.abs(decimal);
  const degrees = Math.floor(absolute);
  const minutesFloat = (absolute - degrees) * 60;
  const minutes = Math.floor(minutesFloat);
  const seconds = ((minutesFloat - minutes) * 60).toFixed(1);

  const hemisphere = isLatitude
    ? decimal >= 0
      ? 'N'
      : 'S'
    : decimal >= 0
      ? 'E'
      : 'W';

  return `${degrees}°${String(minutes).padStart(2, '0')}'${seconds.padStart(4, '0')}"${hemisphere}`;
}

export function formatCoordinates(
  coords: Coordinates,
  format: CoordinateFormat = 'decimal'
): string {
  if (format === 'dms') {
    return `${toDegreesMinutesSeconds(coords.lat, true)} ${toDegreesMinutesSeconds(coords.lng, false)}`;
  }

  const latDir = coords.lat >= 0 ? 'N' : 'S';
  const lngDir = coords.lng >= 0 ? 'E' : 'W';
  return `${Math.abs(coords.lat).toFixed(4)}° ${latDir}, ${Math.abs(coords.lng).toFixed(4)}° ${lngDir}`;
}

export function isWithinBounds(coords: Coordinates, bounds: BoundingBox): boolean {
  return (
    coords.lng >= bounds.west &&
    coords.lng <= bounds.east &&
    coords.lat >= bounds.south &&
    coords.lat <= bounds.north
  );
}

export function clampCoordinatesToBounds(coords: Coordinates, bounds: BoundingBox): Coordinates {
  return {
    lat: Math.min(Math.max(coords.lat, bounds.south), bounds.north),
    lng: Math.min(Math.max(coords.lng, bounds.west), bounds.east),
  };
}

export function boundingBoxToMapLibreTuple(
  bounds: BoundingBox
): [[number, number], [number, number]] {
  return [
    [bounds.west, bounds.south],
    [bounds.east, bounds.north],
  ];
}

export function calculateHaversineKm(a: Coordinates, b: Coordinates): number {
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}
