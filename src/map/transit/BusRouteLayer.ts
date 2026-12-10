import type { GeoJSONSource, GeoJSONSourceSpecification, Map as MapLibreMap } from 'maplibre-gl';
import type { GeoJsonFeatureCollection } from '../../types/adapter';
import type { TransitRouteGeometry } from '../../types/transit';
import { ensureDirectionArrowIcon, ROUTE_ARROW_ICON_ID } from './busIconRenderer';

export const BUS_ROUTE_SOURCE_ID = 'maastricht-bus-route-source';
export const BUS_ROUTE_SHADOW_LAYER_ID = 'maastricht-bus-route-shadow';
export const BUS_ROUTE_CASING_LAYER_ID = 'maastricht-bus-route-casing';
export const BUS_ROUTE_LINE_LAYER_ID = 'maastricht-bus-route-line';
export const BUS_ROUTE_ARROWS_LAYER_ID = 'maastricht-bus-route-arrows';

const EMPTY_FC: GeoJsonFeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

/**
 * Renders genuine GTFS shapes.txt street-following bus route geometry on top of
 * the Maastricht Illustrated map, with clean lateral separation for overlapping
 * outbound/inbound directions and subtle directional chevrons.
 */
export class BusRouteLayer {
  private route: TransitRouteGeometry | null = null;
  private focusedDirectionId: number | null = null;

  public setRoute(
    map: MapLibreMap,
    route: TransitRouteGeometry | null,
    focusedDirectionId: number | null
  ): void {
    this.route = route;
    this.focusedDirectionId = focusedDirectionId;
    this.sync(map);
  }

  public sync(map: MapLibreMap): void {
    if (!map.getStyle()) return;
    ensureDirectionArrowIcon(map);

    const data = this.buildGeoJson() as unknown as GeoJSONSourceSpecification['data'];
    const existing = map.getSource(BUS_ROUTE_SOURCE_ID) as GeoJSONSource | undefined;

    if (existing) {
      existing.setData(data as Parameters<GeoJSONSource['setData']>[0]);
    } else {
      map.addSource(BUS_ROUTE_SOURCE_ID, {
        type: 'geojson',
        data,
      });
    }

    if (!map.getLayer(BUS_ROUTE_SHADOW_LAYER_ID)) {
      map.addLayer({
        id: BUS_ROUTE_SHADOW_LAYER_ID,
        type: 'line',
        source: BUS_ROUTE_SOURCE_ID,
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#4B3A2C',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 5.5, 15, 9.5, 17, 13],
          'line-offset': ['get', 'lateralOffset'],
          'line-translate': [0, 2.2],
          'line-opacity': ['case', ['==', ['get', 'emphasized'], true], 0.16, 0.06],
        },
      });
    }

    if (!map.getLayer(BUS_ROUTE_CASING_LAYER_ID)) {
      map.addLayer({
        id: BUS_ROUTE_CASING_LAYER_ID,
        type: 'line',
        source: BUS_ROUTE_SOURCE_ID,
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#FFFDF8',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 5.2, 15, 8.8, 17, 12],
          'line-offset': ['get', 'lateralOffset'],
          'line-opacity': ['case', ['==', ['get', 'emphasized'], true], 0.94, 0.45],
        },
      });
    }

    if (!map.getLayer(BUS_ROUTE_LINE_LAYER_ID)) {
      map.addLayer({
        id: BUS_ROUTE_LINE_LAYER_ID,
        type: 'line',
        source: BUS_ROUTE_SOURCE_ID,
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 3.2, 15, 5.6, 17, 7.8],
          'line-offset': ['get', 'lateralOffset'],
          'line-opacity': ['case', ['==', ['get', 'emphasized'], true], 0.95, 0.42],
        },
      });
    }

    if (!map.getLayer(BUS_ROUTE_ARROWS_LAYER_ID)) {
      map.addLayer({
        id: BUS_ROUTE_ARROWS_LAYER_ID,
        type: 'symbol',
        source: BUS_ROUTE_SOURCE_ID,
        filter: ['==', ['get', 'emphasized'], true],
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 95,
          'icon-image': ROUTE_ARROW_ICON_ID,
          'icon-size': ['interpolate', ['linear'], ['zoom'], 12.5, 0.55, 16, 0.85],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'icon-rotation-alignment': 'map',
          'icon-keep-upright': false,
        },
        paint: {
          'icon-opacity': 0.88,
        },
      });
    }
  }

  private buildGeoJson(): GeoJsonFeatureCollection {
    if (!this.route) {
      return EMPTY_FC;
    }

    const dirsWithShapes = this.route.directions.filter((d) => d.coordinates.length >= 2);
    const hasBothDirections = dirsWithShapes.length >= 2;
    const features: GeoJsonFeatureCollection['features'] = [];

    // Sort secondary direction first so emphasized direction always paints cleanly on top
    const ordered = [...dirsWithShapes].sort((a, b) => {
      const aEmph =
        this.focusedDirectionId === null || a.directionId === this.focusedDirectionId ? 1 : 0;
      const bEmph =
        this.focusedDirectionId === null || b.directionId === this.focusedDirectionId ? 1 : 0;
      return aEmph - bEmph;
    });

    for (const dir of ordered) {
      const emphasized =
        this.focusedDirectionId === null || dir.directionId === this.focusedDirectionId;
      // Clean lateral offset when both outbound & inbound overlap on the same street
      const lateralOffset =
        hasBothDirections && this.focusedDirectionId === null
          ? dir.directionId === 0
            ? -2.2
            : 2.2
          : 0;

      // Give the second direction a harmonious companion shade when viewing both simultaneously
      const dirColor =
        hasBothDirections && dir.directionId === 1 && this.focusedDirectionId === null
          ? '#2E8A99'
          : this.route.color;

      features.push({
        type: 'Feature',
        id: `${this.route.routeId}-dir-${dir.directionId}`,
        geometry: {
          type: 'LineString',
          coordinates: dir.coordinates,
        },
        properties: {
          routeId: this.route.routeId,
          shortName: this.route.shortName,
          directionId: dir.directionId,
          headsign: dir.headsign,
          color: dirColor,
          emphasized,
          lateralOffset,
        },
      });
    }

    return {
      type: 'FeatureCollection',
      features,
    };
  }
}
