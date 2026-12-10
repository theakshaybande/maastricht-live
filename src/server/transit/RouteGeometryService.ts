import type {
  TransitRouteDirection,
  TransitRouteGeometry,
  TransitRouteSummary,
  TransitStopSummary,
} from '../../types/transit.ts';
import type { CompactMaastrichtIndex, CompactRouteRecord, GtfsStaticService } from './GtfsStaticService.ts';
import { buildLogicalRouteKey } from './VehiclePositionNormalizer.ts';

export interface LogicalRouteGroup {
  logicalRouteId: string;
  memberRouteIds: string[];
  primary: CompactRouteRecord;
  summary: TransitRouteSummary;
}

/**
 * Consolidates OVapi timetable-transition duplicate route_ids (e.g., Bus 5 having
 * both 165672 and 165673 across seasonal timetable boundaries) into clean logical
 * bus lines while reconstructing genuine street-following GTFS shapes.txt geometry
 * for every available direction.
 */
export class RouteGeometryService {
  private readonly staticService: GtfsStaticService;

  constructor(staticService: GtfsStaticService) {
    this.staticService = staticService;
  }

  public listLogicalRoutes(activeCountByLogicalRoute?: Map<string, number>): LogicalRouteGroup[] {
    const index = this.staticService.getIndex();
    if (!index) return [];

    const grouped = new Map<string, CompactRouteRecord[]>();
    for (const route of Object.values(index.routes)) {
      const key = buildLogicalRouteKey(route.agencyId, route.shortName);
      let list = grouped.get(key);
      if (!list) {
        list = [];
        grouped.set(key, list);
      }
      list.push(route);
    }

    const result: LogicalRouteGroup[] = [];
    for (const [logicalRouteId, members] of grouped) {
      // Pick the member with the richest direction/trip data as primary
      const sorted = [...members].sort((a, b) => {
        const aTrips = a.directions.reduce((s, d) => s + d.tripCount, 0);
        const bTrips = b.directions.reduce((s, d) => s + d.tripCount, 0);
        return bTrips - aTrips;
      });
      const primary = sorted[0];

      // Merge directions across member routeIds so both directions are always preserved
      const dirMap = new Map<number, TransitRouteDirection>();
      for (const m of sorted) {
        for (const d of m.directions) {
          const existing = dirMap.get(d.directionId);
          const hasShape = Boolean(d.shapeId && index.shapes[d.shapeId]?.length);
          const existingHasShape = Boolean(
            existing?.shapeId && index.shapes[existing.shapeId]?.length
          );
          if (
            !existing ||
            (!existingHasShape && hasShape) ||
            (hasShape === existingHasShape && d.stopIds.length > existing.stopIds.length)
          ) {
            dirMap.set(d.directionId, {
              ...d,
              tripCount: (existing?.tripCount ?? 0) + d.tripCount,
            });
          } else {
            existing.tripCount += d.tripCount;
          }
        }
      }

      const directions = Array.from(dirMap.values()).sort(
        (a, b) => a.directionId - b.directionId
      );

      const summary: TransitRouteSummary = {
        routeId: logicalRouteId,
        agencyId: primary.agencyId,
        operatorName: this.staticService.getOperatorName(primary.agencyId),
        shortName: primary.shortName,
        longName: primary.longName,
        routeType: primary.routeType,
        color: primary.color,
        textColor: primary.textColor,
        directions,
        activeVehicleCount: activeCountByLogicalRoute?.get(logicalRouteId) ?? 0,
      };

      result.push({
        logicalRouteId,
        memberRouteIds: members.map((m) => m.routeId),
        primary,
        summary,
      });
    }

    return result.sort((a, b) => {
      // Prioritize Arriva Maastricht core city lines first, then numeric sort
      const aNum = Number(a.summary.shortName);
      const bNum = Number(b.summary.shortName);
      const aArriva = a.summary.agencyId === 'ARR' ? 0 : 1;
      const bArriva = b.summary.agencyId === 'ARR' ? 0 : 1;
      if (aArriva !== bArriva) return aArriva - bArriva;
      if (Number.isFinite(aNum) && Number.isFinite(bNum) && aNum !== bNum) {
        return aNum - bNum;
      }
      return a.summary.shortName.localeCompare(b.summary.shortName, 'nl', { numeric: true });
    });
  }

  public resolveLogicalRoute(routeKey: string): LogicalRouteGroup | null {
    const groups = this.listLogicalRoutes();
    const cleaned = routeKey.trim();
    return (
      groups.find(
        (g) =>
          g.logicalRouteId.toLowerCase() === cleaned.toLowerCase() ||
          g.memberRouteIds.includes(cleaned) ||
          g.summary.shortName.toLowerCase() === cleaned.toLowerCase()
      ) ?? null
    );
  }

  /**
   * Returns actual GTFS shapes.txt street geometry and ordered stops for each
   * direction of the requested route. Never fabricates straight-line geometry.
   */
  public getRouteGeometry(routeKey: string): TransitRouteGeometry | null {
    const index = this.staticService.getIndex();
    if (!index) return null;
    const group = this.resolveLogicalRoute(routeKey);
    if (!group) return null;

    const directions = group.summary.directions.map((dir) => {
      const coordinates =
        dir.shapeId && index.shapes[dir.shapeId] ? index.shapes[dir.shapeId] : [];
      const stops = this.resolveOrderedStops(index, dir.stopIds);
      return {
        directionId: dir.directionId,
        headsign: dir.headsign,
        shapeId: dir.shapeId,
        coordinates,
        stops,
      };
    });

    return {
      routeId: group.logicalRouteId,
      shortName: group.summary.shortName,
      longName: group.summary.longName,
      operatorName: group.summary.operatorName,
      color: group.summary.color,
      directions,
    };
  }

  private resolveOrderedStops(
    index: CompactMaastrichtIndex,
    stopIds: ReadonlyArray<string>
  ): TransitStopSummary[] {
    const result: TransitStopSummary[] = [];
    const seen = new Set<string>();
    for (const sid of stopIds) {
      if (seen.has(sid)) continue;
      seen.add(sid);
      const raw = index.stops[sid];
      if (!raw) continue;
      const routeIds = (index.stopRouteIds[sid] ?? []).map((rid) => {
        const r = index.routes[rid];
        return r ? buildLogicalRouteKey(r.agencyId, r.shortName) : rid;
      });
      const uniqueRouteIds = Array.from(new Set(routeIds));
      const shortNames = Array.from(
        new Set(
          (index.stopRouteIds[sid] ?? [])
            .map((rid) => index.routes[rid]?.shortName)
            .filter((n): n is string => Boolean(n))
        )
      ).sort((a, b) => a.localeCompare(b, 'nl', { numeric: true }));

      result.push({
        stopId: raw.stopId,
        stopCode: raw.stopCode,
        name: raw.name,
        platformCode: raw.platformCode,
        parentStation: raw.parentStation,
        coordinates: { lat: raw.lat, lng: raw.lng },
        routeIds: uniqueRouteIds,
        routeShortNames: shortNames,
        memberStopIds: [raw.stopId],
      });
    }
    return result;
  }
}
