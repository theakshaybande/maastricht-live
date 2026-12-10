import type { GeoJSONSource, GeoJSONSourceSpecification, Map as MapLibreMap } from 'maplibre-gl';
import type { GeoJsonFeatureCollection } from '../../types/adapter';
import {
  ensureBusBadgeIcon,
  ensureBusVehicleSprite,
  ensureDirectionArrowIcon,
} from './busIconRenderer';
import type { AnimatedVehicleState } from './vehicleAnimator';

export const BUS_MARKERS_SOURCE_ID = 'maastricht-live-buses-source';
export const BUS_3D_SOURCE_ID = 'maastricht-live-buses-3d-source';
export const BUS_3D_BODY_LAYER_ID = 'maastricht-live-buses-3d';
export const BUS_VEHICLE_BODY_LAYER_ID = 'maastricht-live-buses-body';
export const BUS_BADGE_LAYER_ID = 'maastricht-live-buses-badges';

export const BUS_MARKER_INTERACTIVE_LAYERS = [
  BUS_3D_BODY_LAYER_ID,
  BUS_VEHICLE_BODY_LAYER_ID,
  BUS_BADGE_LAYER_ID,
] as const;

const METERS_PER_DEG_LAT = 111_320;
const MAASTRICHT_COS_LAT = Math.cos((50.849 * Math.PI) / 180);

/**
 * Projects a local vehicle-space rectangle (x = right/left meters, y = forward/rear meters)
 * rotated clockwise by `bearingDeg` around `[lng, lat]` into a closed GeoJSON Polygon ring.
 */
function buildOrientedBusBox(
  centerLng: number,
  centerLat: number,
  bearingDeg: number,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number
): Array<[number, number]> {
  const rad = (bearingDeg * Math.PI) / 180;
  // Forward unit vector (bearing clockwise from North): (sin θ, cos θ)
  // Right unit vector (90° clockwise from forward): (cos θ, -sin θ)
  const sinB = Math.sin(rad);
  const cosB = Math.cos(rad);
  const dLatScale = 1 / METERS_PER_DEG_LAT;
  const dLngScale = 1 / (METERS_PER_DEG_LAT * MAASTRICHT_COS_LAT);

  const corners: ReadonlyArray<readonly [number, number]> = [
    [xMin, yMin],
    [xMax, yMin],
    [xMax, yMax],
    [xMin, yMax],
    [xMin, yMin],
  ];

  return corners.map(([lx, ly]) => {
    const eastM = lx * cosB + ly * sinB;
    const northM = -lx * sinB + ly * cosB;
    return [
      Number((centerLng + eastM * dLngScale).toFixed(7)),
      Number((centerLat + northM * dLatScale).toFixed(7)),
    ];
  });
}

/**
 * Renders live Arriva & regional Maastricht buses as oriented 3D miniature coaches
 * (chassis, route-colored body, panoramic glass windows, front windshield, headlights,
 * warm-ivory roof cap, and HVAC pod) topped by an always-upright route number pill.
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

    const pointFeatures: GeoJsonFeatureCollection['features'] = [];
    const bus3DFeatures: GeoJsonFeatureCollection['features'] = [];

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
      const isStale = Boolean(v.isStale);
      const bearing = item.currentBearing ?? 0;

      const bodyIconId = ensureBusVehicleSprite(
        map,
        v.routeColor,
        emphasized,
        item.isMoving ? item.wheelPhase : 0
      );
      const badgeIconId = ensureBusBadgeIcon(map, v.routeColor, v.routeShortName, emphasized);

      pointFeatures.push({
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
          bearing,
          emphasized,
          isSelected,
          isStale,
          sortKey: this.getSortRank(item),
        },
      });

      // Multi-part 3D miniature coach geometry oriented along street heading
      const scale = isSelected ? 1.18 : emphasized ? 1.0 : 0.84;
      const halfL = 7.4 * scale;
      const halfW = 2.25 * scale;
      const bodyColor = isStale
        ? '#B79C79'
        : emphasized
          ? v.routeColor || '#1E8A96'
          : '#A7B1B0';
      const windowColor = isStale ? '#D8D4CC' : emphasized ? '#C9E7F0' : '#D6DFDF';
      const windshieldColor = isStale ? '#E3DED6' : emphasized ? '#E2F5FC' : '#DFE7E7';
      const roofColor = isSelected ? '#FFFDF7' : emphasized ? '#FAF5E9' : '#EAE4D8';
      const hvacColor = isSelected ? '#EFE5D1' : '#DFD5C0';

      const sharedProps = {
        vehicleKey: v.vehicleKey,
        routeId: v.routeId ?? '',
        routeShortName: v.routeShortName,
        isSelected,
        emphasized,
        isStale,
      };

      const addPart = (
        suffix: string,
        xMin: number,
        xMax: number,
        yMin: number,
        yMax: number,
        base: number,
        height: number,
        color: string
      ) => {
        bus3DFeatures.push({
          type: 'Feature',
          id: `${v.vehicleKey}-${suffix}`,
          geometry: {
            type: 'Polygon',
            coordinates: [
              buildOrientedBusBox(
                item.current.lng,
                item.current.lat,
                bearing,
                xMin,
                xMax,
                yMin,
                yMax
              ),
            ],
          },
          properties: {
            ...sharedProps,
            base: Number(base.toFixed(2)),
            height: Number(height.toFixed(2)),
            color,
          },
        });
      };

      // 1. Dark undercarriage & wheels base
      addPart(
        'chassis',
        -halfW * 0.9,
        halfW * 0.9,
        -halfL * 0.94,
        halfL * 0.94,
        0,
        0.95 * scale,
        '#38322E'
      );

      // 2. Main route-colored lower coach body
      addPart(
        'body',
        -halfW,
        halfW,
        -halfL,
        halfL,
        0.9 * scale,
        3.15 * scale,
        bodyColor
      );

      // 3. Panoramic passenger window band
      addPart(
        'windows',
        -halfW * 0.95,
        halfW * 0.95,
        -halfL * 0.94,
        halfL * 0.88,
        3.1 * scale,
        4.6 * scale,
        windowColor
      );

      // 4. Forward panoramic windshield (clearly shows bus travel direction)
      addPart(
        'windshield',
        -halfW * 0.9,
        halfW * 0.9,
        halfL * 0.85,
        halfL * 1.02,
        2.35 * scale,
        4.6 * scale,
        windshieldColor
      );

      // 5. Warm ivory roof cap
      addPart(
        'roof',
        -halfW * 0.96,
        halfW * 0.96,
        -halfL * 0.98,
        halfL * 0.97,
        4.6 * scale,
        5.25 * scale,
        roofColor
      );

      // 6. Roof HVAC climate pod
      addPart(
        'hvac',
        -halfW * 0.56,
        halfW * 0.56,
        -halfL * 0.44,
        halfL * 0.24,
        5.25 * scale,
        5.9 * scale,
        hvacColor
      );

      // 7. Twin warm headlights on front bumper
      addPart(
        'headlight-l',
        -halfW * 0.84,
        -halfW * 0.44,
        halfL * 0.96,
        halfL * 1.05,
        1.1 * scale,
        1.85 * scale,
        '#FFF4BF'
      );
      addPart(
        'headlight-r',
        halfW * 0.44,
        halfW * 0.84,
        halfL * 0.96,
        halfL * 1.05,
        1.1 * scale,
        1.85 * scale,
        '#FFF4BF'
      );
    }

    const pointFc: GeoJsonFeatureCollection = {
      type: 'FeatureCollection',
      features: pointFeatures,
    };
    const pointData = pointFc as unknown as GeoJSONSourceSpecification['data'];

    const existingPoint = map.getSource(BUS_MARKERS_SOURCE_ID) as GeoJSONSource | undefined;
    if (existingPoint) {
      existingPoint.setData(pointData as Parameters<GeoJSONSource['setData']>[0]);
    } else {
      map.addSource(BUS_MARKERS_SOURCE_ID, {
        type: 'geojson',
        data: pointData,
      });
    }

    const bus3DFc: GeoJsonFeatureCollection = {
      type: 'FeatureCollection',
      features: bus3DFeatures,
    };
    const bus3DData = bus3DFc as unknown as GeoJSONSourceSpecification['data'];

    const existing3D = map.getSource(BUS_3D_SOURCE_ID) as GeoJSONSource | undefined;
    if (existing3D) {
      existing3D.setData(bus3DData as Parameters<GeoJSONSource['setData']>[0]);
    } else {
      map.addSource(BUS_3D_SOURCE_ID, {
        type: 'geojson',
        data: bus3DData,
      });
    }

    // 1. Oriented 3D miniature Arriva buses (active at city/neighborhood zooms)
    if (!map.getLayer(BUS_3D_BODY_LAYER_ID)) {
      map.addLayer({
        id: BUS_3D_BODY_LAYER_ID,
        type: 'fill-extrusion',
        source: BUS_3D_SOURCE_ID,
        minzoom: 12.4,
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-base': ['get', 'base'],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-vertical-gradient': true,
          'fill-extrusion-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12.4,
            0.0,
            13.0,
            0.96,
          ],
        },
      });
    }

    // 2. Fallback 2D miniature bus sprite at far-out overview zooms (< 13.0)
    if (!map.getLayer(BUS_VEHICLE_BODY_LAYER_ID)) {
      map.addLayer({
        id: BUS_VEHICLE_BODY_LAYER_ID,
        type: 'symbol',
        source: BUS_MARKERS_SOURCE_ID,
        maxzoom: 13.1,
        layout: {
          'icon-image': ['get', 'bodyIconId'],
          'icon-rotate': ['get', 'bearing'],
          'icon-rotation-alignment': 'map',
          'icon-pitch-alignment': 'map',
          'icon-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            11.5,
            [
              'case',
              ['==', ['get', 'isSelected'], true],
              0.74,
              ['==', ['get', 'emphasized'], true],
              0.58,
              0.44,
            ],
            13.0,
            [
              'case',
              ['==', ['get', 'isSelected'], true],
              0.84,
              ['==', ['get', 'emphasized'], true],
              0.68,
              0.5,
            ],
          ],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['get', 'sortKey'],
        },
        paint: {
          'icon-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12.5,
            [
              'case',
              ['==', ['get', 'isSelected'], true],
              1,
              ['==', ['get', 'isStale'], true],
              0.52,
              ['==', ['get', 'emphasized'], true],
              0.96,
              0.34,
            ],
            13.0,
            0,
          ],
        },
      });
    }

    // 3. Upright readable route-number pill floating cleanly above the 3D miniature bus
    if (!map.getLayer(BUS_BADGE_LAYER_ID)) {
      map.addLayer({
        id: BUS_BADGE_LAYER_ID,
        type: 'symbol',
        source: BUS_MARKERS_SOURCE_ID,
        layout: {
          'icon-image': ['get', 'badgeIconId'],
          'icon-offset': [0, -30],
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
