import type { GeoJSONSource, GeoJSONSourceSpecification, Map as MapLibreMap } from 'maplibre-gl';
import type { GeoJsonFeatureCollection } from '../../types/adapter';
import {
  ensureBusBadgeIcon,
  ensureBusVehicleSprite,
  ensureDirectionArrowIcon,
} from './busIconRenderer';
import type { AnimatedVehicleState } from './vehicleAnimator';

export const BUS_MARKERS_SOURCE_ID = 'maastricht-live-buses-source';
export const BUS_VEHICLE_BODY_LAYER_ID = 'maastricht-live-buses-body';
export const BUS_BADGE_LAYER_ID = 'maastricht-live-buses-badges';

export const BUS_MARKER_INTERACTIVE_LAYERS = [
  BUS_VEHICLE_BODY_LAYER_ID,
  BUS_BADGE_LAYER_ID,
] as const;

/**
 * Renders live Arriva & regional Maastricht buses as charming road-aligned miniature
 * cartoon buses (windshield, windows, headlights, subtle rolling wheels, ground shadow)
 * topped by a crisp, always-upright route number badge.
 */
export class BusMarkerLayer {
  private lastStates: AnimatedVehicleState[] = [];
  private focusedRouteId: string | null = null;
  private selectedVehicleKey: string | null = null;

  public update(
    map: MapLibreMap,
    states: AnimatedVehicleState[],
    focusedRouteId: string | null,
    selectedVehicleKey: string | null
  ): void {
    this.lastStates = states;
    this.focusedRouteId = focusedRouteId;
    this.selectedVehicleKey = selectedVehicleKey;
    this.sync(map);
  }

  public sync(map: MapLibreMap): void {
    if (!map.getStyle()) return;
    ensureDirectionArrowIcon(map);

    const features: GeoJsonFeatureCollection['features'] = [];

    // Paint subdued buses first, then emphasized/selected buses cleanly on top
    const ordered = [...this.lastStates].sort((a, b) => {
      const aRank = this.getSortRank(a);
      const bRank = this.getSortRank(b);
      return aRank - bRank;
    });

    for (const item of ordered) {
      const v = item.vehicle;
      const isSelected = v.vehicleKey === this.selectedVehicleKey;
      const isFocusedRoute =
        this.focusedRouteId === null || v.routeId === this.focusedRouteId;
      const emphasized = isSelected || isFocusedRoute;
      const bodyIconId = ensureBusVehicleSprite(
        map,
        v.routeColor,
        emphasized,
        item.isMoving ? item.wheelPhase : 0
      );
      const badgeIconId = ensureBusBadgeIcon(map, v.routeColor, v.routeShortName, emphasized);

      features.push({
        type: 'Feature',
        id: v.vehicleKey,
        geometry: {
          type: 'Point',
          coordinates: [item.current.lng, item.current.lat],
        },
        properties: {
          vehicleKey: v.vehicleKey,
          routeId: v.routeId ?? '',
          routeShortName: v.routeShortName,
          destination: v.destination,
          bodyIconId,
          badgeIconId,
          bearing: item.currentBearing ?? 0,
          emphasized,
          isSelected,
          isStale: Boolean(v.isStale),
          sortKey: this.getSortRank(item),
        },
      });
    }

    const fc: GeoJsonFeatureCollection = {
      type: 'FeatureCollection',
      features,
    };
    const data = fc as unknown as GeoJSONSourceSpecification['data'];

    const existing = map.getSource(BUS_MARKERS_SOURCE_ID) as GeoJSONSource | undefined;
    if (existing) {
      existing.setData(data as Parameters<GeoJSONSource['setData']>[0]);
    } else {
      map.addSource(BUS_MARKERS_SOURCE_ID, {
        type: 'geojson',
        data,
      });
    }

    // 1. Road-aligned illustrated miniature cartoon bus body (rotates along streets!)
    if (!map.getLayer(BUS_VEHICLE_BODY_LAYER_ID)) {
      map.addLayer({
        id: BUS_VEHICLE_BODY_LAYER_ID,
        type: 'symbol',
        source: BUS_MARKERS_SOURCE_ID,
        layout: {
          'icon-image': ['get', 'bodyIconId'],
          'icon-rotate': ['get', 'bearing'],
          'icon-rotation-alignment': 'map',
          'icon-pitch-alignment': 'map',
          'icon-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12,
            [
              'case',
              ['==', ['get', 'isSelected'], true],
              0.78,
              ['==', ['get', 'emphasized'], true],
              0.62,
              0.45,
            ],
            14.5,
            [
              'case',
              ['==', ['get', 'isSelected'], true],
              1.0,
              ['==', ['get', 'emphasized'], true],
              0.84,
              0.58,
            ],
            16.8,
            [
              'case',
              ['==', ['get', 'isSelected'], true],
              1.16,
              ['==', ['get', 'emphasized'], true],
              1.0,
              0.72,
            ],
          ],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['get', 'sortKey'],
        },
        paint: {
          'icon-opacity': [
            'case',
            ['==', ['get', 'isSelected'], true],
            1,
            ['==', ['get', 'isStale'], true],
            0.52,
            ['==', ['get', 'emphasized'], true],
            0.98,
            0.34,
          ],
        },
      });
    }

    // 2. Upright readable route-number pill floating cleanly above the miniature bus
    if (!map.getLayer(BUS_BADGE_LAYER_ID)) {
      map.addLayer({
        id: BUS_BADGE_LAYER_ID,
        type: 'symbol',
        source: BUS_MARKERS_SOURCE_ID,
        layout: {
          'icon-image': ['get', 'badgeIconId'],
          'icon-offset': [0, -24],
          'icon-rotation-alignment': 'viewport',
          'icon-pitch-alignment': 'viewport',
          'icon-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12,
            [
              'case',
              ['==', ['get', 'isSelected'], true],
              0.92,
              ['==', ['get', 'emphasized'], true],
              0.76,
              0.58,
            ],
            14.5,
            [
              'case',
              ['==', ['get', 'isSelected'], true],
              1.02,
              ['==', ['get', 'emphasized'], true],
              0.86,
              0.66,
            ],
            16.5,
            [
              'case',
              ['==', ['get', 'isSelected'], true],
              1.08,
              ['==', ['get', 'emphasized'], true],
              0.94,
              0.74,
            ],
          ],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['get', 'sortKey'],
        },
        paint: {
          'icon-opacity': [
            'case',
            ['==', ['get', 'isSelected'], true],
            1,
            ['==', ['get', 'isStale'], true],
            0.56,
            ['==', ['get', 'emphasized'], true],
            0.98,
            0.32,
          ],
        },
      });
    }
  }

  private getSortRank(item: AnimatedVehicleState): number {
    if (item.vehicle.vehicleKey === this.selectedVehicleKey) return 3;
    if (this.focusedRouteId !== null && item.vehicle.routeId === this.focusedRouteId) return 2;
    if (this.focusedRouteId === null) return 1;
    return 0;
  }
}
