import type { Coordinates } from '../../types/map';
import type { LiveBusVehicle } from '../../types/transit';

export interface AnimatedVehicleState {
  vehicle: LiveBusVehicle;
  from: Coordinates;
  to: Coordinates;
  current: Coordinates;
  fromBearing: number | null;
  toBearing: number | null;
  currentBearing: number | null;
  /** Optional street-following GTFS sub-polyline between `from` and `to`. */
  path: Coordinates[];
  /** Cumulative distances (meters) along `path`. */
  cumulativeMeters: number[];
  totalPathMeters: number;
  isMoving: boolean;
  wheelPhase: 0 | 1;
  startedAtMs: number;
  durationMs: number;
}

const DEFAULT_ANIMATION_MS = 3200;
const JITTER_GUARD_METERS = 6;
const TELEPORT_SNAP_METERS = 1800;
const SHAPE_SNAP_MAX_METERS = 95;

function haversineMeters(a: Coordinates, b: Coordinates): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const h = s1 * s1 + Math.cos(lat1) * Math.cos(lat2) * s2 * s2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function computeBearingDegrees(from: Coordinates, to: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

export function interpolateAngleDegrees(
  from: number | null,
  to: number | null,
  t: number
): number | null {
  if (to === null) return from;
  if (from === null) return to;
  const delta = ((to - from + 540) % 360) - 180;
  if (Math.abs(delta) < 0.5) return to;
  return (((from + delta * t) % 360) + 360) % 360;
}

function findNearestVertexIndex(
  point: Coordinates,
  shape: ReadonlyArray<readonly [number, number]>
): { idx: number; distM: number } {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < shape.length; i++) {
    const [lng, lat] = shape[i];
    const d = haversineMeters(point, { lat, lng });
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return { idx: bestIdx, distM: bestDist };
}

/**
 * Extracts a road-aligned sub-polyline from a GTFS shape between two successive
 * valid GPS positions. Falls back to the direct 2-point segment if the vehicle
 * is off-shape or moving backwards/jumping.
 */
export function buildRoadAlignedPath(
  from: Coordinates,
  to: Coordinates,
  shape?: ReadonlyArray<readonly [number, number]>
): { path: Coordinates[]; cumulativeMeters: number[]; totalPathMeters: number } {
  let path: Coordinates[] = [from, to];

  if (shape && shape.length >= 2) {
    const startHit = findNearestVertexIndex(from, shape);
    const endHit = findNearestVertexIndex(to, shape);

    if (
      startHit.distM <= SHAPE_SNAP_MAX_METERS &&
      endHit.distM <= SHAPE_SNAP_MAX_METERS &&
      endHit.idx > startHit.idx &&
      endHit.idx - startHit.idx <= 120
    ) {
      const midPoints: Coordinates[] = [from];
      for (let i = startHit.idx + 1; i < endHit.idx; i++) {
        const [lng, lat] = shape[i];
        midPoints.push({ lat, lng });
      }
      midPoints.push(to);
      path = midPoints;
    }
  }

  const cumulativeMeters: number[] = [0];
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    total += haversineMeters(path[i - 1], path[i]);
    cumulativeMeters.push(total);
  }

  return { path, cumulativeMeters, totalPathMeters: total };
}

function sampleAlongPath(
  path: ReadonlyArray<Coordinates>,
  cumulativeMeters: ReadonlyArray<number>,
  totalMeters: number,
  fraction: number
): { coord: Coordinates; segmentBearing: number | null } {
  if (path.length === 0) {
    return { coord: { lat: 0, lng: 0 }, segmentBearing: null };
  }
  if (path.length === 1 || totalMeters <= 0.01) {
    return { coord: { ...path[path.length - 1] }, segmentBearing: null };
  }

  const targetDist = Math.max(0, Math.min(totalMeters, fraction * totalMeters));
  for (let i = 1; i < path.length; i++) {
    const segEnd = cumulativeMeters[i];
    if (targetDist <= segEnd || i === path.length - 1) {
      const segStart = cumulativeMeters[i - 1];
      const segLen = Math.max(0.001, segEnd - segStart);
      const localT = Math.max(0, Math.min(1, (targetDist - segStart) / segLen));
      const a = path[i - 1];
      const b = path[i];
      const coord: Coordinates = {
        lat: a.lat + (b.lat - a.lat) * localT,
        lng: a.lng + (b.lng - a.lng) * localT,
      };
      const segmentBearing = segLen >= 1 ? computeBearingDegrees(a, b) : null;
      return { coord, segmentBearing };
    }
  }

  return { coord: { ...path[path.length - 1] }, segmentBearing: null };
}

/**
 * Pure, unit-testable road-aligned smooth vehicle interpolator.
 * - Eases bus coordinates along actual GTFS route geometry when available.
 * - Rotates smoothly around turns according to road travel direction.
 * - Ignores tiny GPS jitter (<6m) to avoid twitching at stops.
 * - Snaps cleanly on large discontinuities (>1.8km).
 * - Never extrapolates beyond the last valid reported GPS coordinate.
 */
export class VehicleAnimator {
  private readonly states = new Map<string, AnimatedVehicleState>();
  private readonly routeShapes = new Map<string, ReadonlyArray<readonly [number, number]>>();

  /**
   * Registers a genuine GTFS shapes.txt polyline for road-aligned vehicle animation.
   */
  public registerRouteShape(
    routeId: string,
    directionId: number | null,
    coordinates: ReadonlyArray<readonly [number, number]>
  ): void {
    if (coordinates.length < 2) return;
    const key = `${routeId}:${directionId ?? 'any'}`;
    this.routeShapes.set(key, coordinates);
  }

  private lookupShape(
    routeId: string | null,
    directionId: number | null
  ): ReadonlyArray<readonly [number, number]> | undefined {
    if (!routeId) return undefined;
    if (directionId !== null) {
      const exact = this.routeShapes.get(`${routeId}:${directionId}`);
      if (exact) return exact;
    }
    return this.routeShapes.get(`${routeId}:any`);
  }

  public ingestSnapshot(
    vehicles: ReadonlyArray<LiveBusVehicle>,
    nowMs: number = Date.now(),
    durationMs: number = DEFAULT_ANIMATION_MS
  ): boolean {
    const incomingKeys = new Set<string>();
    let needsAnimation = false;

    for (const vehicle of vehicles) {
      incomingKeys.add(vehicle.vehicleKey);
      const existing = this.states.get(vehicle.vehicleKey);

      if (!existing) {
        this.states.set(vehicle.vehicleKey, {
          vehicle,
          from: { ...vehicle.coordinates },
          to: { ...vehicle.coordinates },
          current: { ...vehicle.coordinates },
          fromBearing: vehicle.bearing,
          toBearing: vehicle.bearing,
          currentBearing: vehicle.bearing,
          path: [{ ...vehicle.coordinates }],
          cumulativeMeters: [0],
          totalPathMeters: 0,
          isMoving: false,
          wheelPhase: 0,
          startedAtMs: nowMs,
          durationMs: 0,
        });
        continue;
      }

      const dist = haversineMeters(existing.current, vehicle.coordinates);

      // Jitter guard: keep current resting position if GPS moved < 6 meters
      if (dist < JITTER_GUARD_METERS) {
        this.states.set(vehicle.vehicleKey, {
          ...existing,
          vehicle,
          fromBearing: existing.currentBearing,
          toBearing: vehicle.bearing ?? existing.currentBearing,
          currentBearing: vehicle.bearing ?? existing.currentBearing,
          isMoving: false,
          durationMs: 0,
        });
        continue;
      }

      // Large jump guard: snap directly if distance > 1.8km (e.g. reassigned trip)
      if (dist > TELEPORT_SNAP_METERS || durationMs <= 0) {
        this.states.set(vehicle.vehicleKey, {
          vehicle,
          from: { ...vehicle.coordinates },
          to: { ...vehicle.coordinates },
          current: { ...vehicle.coordinates },
          fromBearing: vehicle.bearing,
          toBearing: vehicle.bearing,
          currentBearing: vehicle.bearing,
          path: [{ ...vehicle.coordinates }],
          cumulativeMeters: [0],
          totalPathMeters: 0,
          isMoving: false,
          wheelPhase: 0,
          startedAtMs: nowMs,
          durationMs: 0,
        });
        continue;
      }

      const shape = this.lookupShape(vehicle.routeId, vehicle.directionId);
      const aligned = buildRoadAlignedPath(existing.current, vehicle.coordinates, shape);
      const travelBearing =
        aligned.totalPathMeters <= TELEPORT_SNAP_METERS * 1.4
          ? computeBearingDegrees(existing.current, vehicle.coordinates)
          : vehicle.bearing;

      const useAligned = aligned.totalPathMeters <= TELEPORT_SNAP_METERS * 1.4;
      const finalPath = useAligned
        ? aligned
        : buildRoadAlignedPath(existing.current, vehicle.coordinates);

      needsAnimation = true;
      this.states.set(vehicle.vehicleKey, {
        vehicle,
        from: { ...existing.current },
        to: { ...vehicle.coordinates },
        current: { ...existing.current },
        fromBearing: existing.currentBearing,
        toBearing: vehicle.bearing ?? travelBearing ?? existing.currentBearing,
        currentBearing: existing.currentBearing,
        path: finalPath.path,
        cumulativeMeters: finalPath.cumulativeMeters,
        totalPathMeters: finalPath.totalPathMeters,
        isMoving: true,
        wheelPhase: existing.wheelPhase,
        startedAtMs: nowMs,
        durationMs,
      });
    }

    // Remove vehicles no longer present in the live feed
    for (const key of this.states.keys()) {
      if (!incomingKeys.has(key)) {
        this.states.delete(key);
      }
    }

    return needsAnimation;
  }

  /**
   * Advances all active transitions to `nowMs`. Never extrapolates past `t = 1`.
   * Returns `true` if any vehicle is still actively animating.
   */
  public step(nowMs: number): boolean {
    let anyActive = false;

    for (const state of this.states.values()) {
      if (state.durationMs <= 0) {
        state.current = { ...state.to };
        state.currentBearing = state.toBearing;
        state.isMoving = false;
        continue;
      }
      const rawT = (nowMs - state.startedAtMs) / state.durationMs;
      if (rawT >= 1) {
        state.current = { ...state.to };
        state.currentBearing = state.toBearing;
        state.isMoving = false;
        state.durationMs = 0;
        continue;
      }

      anyActive = true;
      state.isMoving = true;
      const eased = easeOutCubic(rawT);
      const sampled = sampleAlongPath(
        state.path,
        state.cumulativeMeters,
        state.totalPathMeters,
        eased
      );
      state.current = sampled.coord;

      // Rotate smoothly along road curve tangent when following a multi-point street path
      const targetHeading = sampled.segmentBearing ?? state.toBearing;
      state.currentBearing = interpolateAngleDegrees(
        state.currentBearing ?? state.fromBearing,
        targetHeading,
        state.path.length > 2 ? 0.25 : eased
      );

      // Subtle wheel tread alternation while driving (~5.5 Hz)
      state.wheelPhase = Math.floor((nowMs - state.startedAtMs) / 180) % 2 === 0 ? 0 : 1;
    }

    return anyActive;
  }

  public getCurrentStates(): AnimatedVehicleState[] {
    return Array.from(this.states.values());
  }

  public getVehicleCoordinates(vehicleKey: string): Coordinates | null {
    return this.states.get(vehicleKey)?.current ?? null;
  }
}
