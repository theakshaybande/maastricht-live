import type { BoundingBox, Coordinates } from '../../types/map';

/**
 * Generous Maastricht & Heuvelland/Maasdal bus operational bounding box
 * Covers all Arriva Limburg Maastricht city lines (including Line 5 Daalhof <-> Heugem)
 * and direct Maastricht suburban approaches (Meerssen, Bunde, Eijsden, Cadier en Keer,
 * Gronsveld, Borgharen, Itteren).
 */
export const MAASTRICHT_TRANSIT_BOUNDS: BoundingBox = {
  south: 50.785,
  north: 50.915,
  west: 5.605,
  east: 5.795,
};

/**
 * Core urban Maastricht bounding box for ranking & relevance scoring.
 */
export const MAASTRICHT_CORE_BOUNDS: BoundingBox = {
  south: 50.815,
  north: 50.89,
  west: 5.645,
  east: 5.745,
};

export function isValidGpsCoordinate(lat: unknown, lng: unknown): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return false;
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return false;
  }
  // Reject classic Null Island (0, 0) and out-of-range coordinates
  if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) {
    return false;
  }
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

export function isWithinMaastrichtTransitBounds(
  lat: number,
  lng: number,
  bounds: BoundingBox = MAASTRICHT_TRANSIT_BOUNDS
): boolean {
  if (!isValidGpsCoordinate(lat, lng)) {
    return false;
  }
  return (
    lat >= bounds.south &&
    lat <= bounds.north &&
    lng >= bounds.west &&
    lng <= bounds.east
  );
}

/**
 * Haversine distance in meters between two WGS84 coordinates.
 */
export function distanceMeters(a: Coordinates, b: Coordinates): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Compute compass bearing (0..360 deg clockwise from North) from point A to B.
 */
export function computeBearingDegrees(from: Coordinates, to: Coordinates): number | null {
  if (distanceMeters(from, to) < 3) {
    return null;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Compute reliable route completion percentage (0..100) by snapping a vehicle's
 * GPS coordinate onto its GTFS shape polyline. Returns null if the vehicle is
 * more than maxSnapDistanceMeters off-route so we never report bogus progress.
 */
export function computeRouteProgressPct(
  position: Coordinates,
  shapeCoords: ReadonlyArray<readonly [number, number]>,
  maxSnapDistanceMeters = 180
): number | null {
  if (shapeCoords.length < 2) {
    return null;
  }

  let totalLength = 0;
  const cumulative: number[] = [0];
  for (let i = 1; i < shapeCoords.length; i += 1) {
    const prev = { lng: shapeCoords[i - 1][0], lat: shapeCoords[i - 1][1] };
    const curr = { lng: shapeCoords[i][0], lat: shapeCoords[i][1] };
    totalLength += distanceMeters(prev, curr);
    cumulative.push(totalLength);
  }

  if (totalLength < 20) {
    return null;
  }

  let bestDist = Infinity;
  let bestAlong = 0;

  for (let i = 0; i < shapeCoords.length; i += 1) {
    const d = distanceMeters(position, {
      lng: shapeCoords[i][0],
      lat: shapeCoords[i][1],
    });
    if (d < bestDist) {
      bestDist = d;
      bestAlong = cumulative[i];
    }
  }

  if (bestDist > maxSnapDistanceMeters) {
    return null;
  }

  return Math.max(0, Math.min(100, Math.round((bestAlong / totalLength) * 100)));
}

/**
 * Compute travel direction bearing (0..360 deg) along the nearest GTFS shape segment
 * when the upstream GPS feed omits heading.
 */
export function computeShapeTangentBearing(
  position: Coordinates,
  shapeCoords: ReadonlyArray<readonly [number, number]>,
  maxSnapDistanceMeters = 180
): number | null {
  if (shapeCoords.length < 2) {
    return null;
  }

  let bestIdx = -1;
  let bestDist = Infinity;

  for (let i = 0; i < shapeCoords.length; i += 1) {
    const d = distanceMeters(position, {
      lng: shapeCoords[i][0],
      lat: shapeCoords[i][1],
    });
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }

  if (bestIdx < 0 || bestDist > maxSnapDistanceMeters) {
    return null;
  }

  const fromIdx = Math.max(0, bestIdx === shapeCoords.length - 1 ? bestIdx - 1 : bestIdx);
  const toIdx = Math.min(shapeCoords.length - 1, fromIdx + 1);
  return computeBearingDegrees(
    { lng: shapeCoords[fromIdx][0], lat: shapeCoords[fromIdx][1] },
    { lng: shapeCoords[toIdx][0], lat: shapeCoords[toIdx][1] }
  );
}

