import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { createEmptyFeatureCollection } from '../adapters/BaseDataAdapter';
import { MAASTRICHT_LANDMARKS } from '../configuration/landmarks';
import { LAYER_DEFINITIONS } from '../layers/layerRegistry';
import type { GeoJsonFeatureCollection } from '../types/adapter';
import type { LayerId, LayerVisibilityState } from '../types/layers';
import type {
  CoordinateOverlaySpec,
  GeoOverlaySourceSpec,
  MarkerLayerSpec,
  RouteLayerSpec,
} from '../types/overlay';
import type { MapThemeId } from '../types/map';
import {
  buildMaastricht3DLandmarksGeoJson,
  LANDMARKS_3D_EXTRUSION_LAYER_ID,
  LANDMARKS_3D_SHADOW_LAYER_ID,
  LANDMARKS_3D_SOURCE_ID,
} from './landmarks3D';
import { OverlayRegistry } from './overlayRegistry';
import {
  BUILDINGS_3D_LAYER_ID,
  BUILDINGS_OUTLINE_LAYER_ID,
  BUILDINGS_SHADOW_LAYER_ID,
  ILLUSTRATED_TREES_3D_LAYER_ID,
} from './styles/maastrichtIllustrated';

const SEARCH_MARKER_SOURCE_ID = 'maastricht-search-focus';
const SEARCH_MARKER_HALO_LAYER_ID = 'maastricht-search-focus-halo';
const SEARCH_MARKER_DOT_LAYER_ID = 'maastricht-search-focus-dot';

const LANDMARK_SOURCE_ID = 'maastricht-landmarks-source';
export const LANDMARK_HALO_LAYER_ID = 'maastricht-landmarks-halo';
export const LANDMARK_DOT_LAYER_ID = 'maastricht-landmarks-dot';
export const LANDMARK_LABEL_LAYER_ID = 'maastricht-landmarks-label';
export const LANDMARK_INTERACTIVE_LAYERS: ReadonlyArray<string> = [
  LANDMARKS_3D_EXTRUSION_LAYER_ID,
  LANDMARK_HALO_LAYER_ID,
  LANDMARK_DOT_LAYER_ID,
  LANDMARK_LABEL_LAYER_ID,
];

const COORDINATE_OVERLAY_SOURCE_ID = 'maastricht-coordinate-overlays';
const COORDINATE_OVERLAY_LAYER_ID = 'maastricht-coordinate-overlays-dots';

type MapLibreGeoJsonData = Parameters<GeoJSONSource['setData']>[0];

interface LandmarkFeatureProps {
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  category: string;
  active: boolean;
}

function buildLandmarkGeoJson(
  activeLandmarkId: string | null
): GeoJsonFeatureCollection<LandmarkFeatureProps> {
  return {
    type: 'FeatureCollection',
    features: MAASTRICHT_LANDMARKS.filter((item) => item.id !== 'overview').map((item) => ({
      type: 'Feature',
      id: item.id,
      geometry: {
        type: 'Point',
        coordinates: [item.coordinates.lng, item.coordinates.lat],
      },
      properties: {
        id: item.id,
        name: item.name,
        shortName: item.shortName,
        subtitle: item.subtitle,
        category: item.category,
        active: item.id === activeLandmarkId,
      },
    })),
  };
}

/**
 * Reusable MapLibre GL geographic visualization layer host.
 * Manages GeoJSON sources, route line layers, marker layers, coordinate overlays,
 * 3D building visibility, and curated Maastricht landmarks while preserving
 * all dynamic state across visual theme switches—ready for future bus overlays.
 */
export class GeoJsonLayerHost {
  private readonly map: MapLibreMap;
  public readonly registry: OverlayRegistry;

  constructor(map: MapLibreMap, registry: OverlayRegistry = new OverlayRegistry()) {
    this.map = map;
    this.registry = registry;
  }

  /**
   * Registers a reusable GeoJSON source for future live vehicles, routes, or municipal data.
   */
  public registerSource(spec: GeoOverlaySourceSpec): void {
    this.registry.registerSource(spec);
    if (!this.map.isStyleLoaded()) {
      return;
    }
    this.applySourceToMap(spec);
  }

  /**
   * Efficiently updates an existing GeoJSON source in-place via setData() without
   * recreating layers or disturbing camera motion.
   */
  public updateSourceData(sourceId: string, data: GeoJsonFeatureCollection): void {
    this.registry.updateSourceData(sourceId, data);
    if (!this.map.isStyleLoaded()) {
      return;
    }
    const existing = this.map.getSource(sourceId) as GeoJSONSource | undefined;
    if (existing && typeof existing.setData === 'function') {
      existing.setData(data as unknown as MapLibreGeoJsonData);
    } else {
      const spec = this.registry.getSource(sourceId);
      if (spec) {
        this.applySourceToMap(spec);
      }
    }
  }

  public removeSource(sourceId: string): void {
    for (const route of this.registry.listRouteLayers()) {
      if (route.sourceId === sourceId) {
        this.removeRouteLayer(route.id);
      }
    }
    for (const marker of this.registry.listMarkerLayers()) {
      if (marker.sourceId === sourceId) {
        this.removeMarkerLayer(marker.id);
      }
    }
    this.registry.removeSource(sourceId);
    if (this.map.isStyleLoaded() && this.map.getSource(sourceId)) {
      this.map.removeSource(sourceId);
    }
  }

  /**
   * Renders or updates a reusable transit / mobility route line layer (with optional casing).
   */
  public upsertRouteLayer(spec: RouteLayerSpec): void {
    this.registry.upsertRouteLayer(spec);
    if (!this.map.isStyleLoaded()) {
      return;
    }
    this.applyRouteLayerToMap(spec);
  }

  public removeRouteLayer(layerId: string): void {
    this.registry.removeRouteLayer(layerId);
    if (!this.map.isStyleLoaded()) {
      return;
    }
    if (this.map.getLayer(layerId)) {
      this.map.removeLayer(layerId);
    }
    if (this.map.getLayer(`${layerId}-casing`)) {
      this.map.removeLayer(`${layerId}-casing`);
    }
  }

  /**
   * Renders or updates a reusable point / vehicle marker layer (plus optional labels).
   */
  public upsertMarkerLayer(spec: MarkerLayerSpec): void {
    this.registry.upsertMarkerLayer(spec);
    if (!this.map.isStyleLoaded()) {
      return;
    }
    this.applyMarkerLayerToMap(spec);
  }

  public removeMarkerLayer(layerId: string): void {
    this.registry.removeMarkerLayer(layerId);
    if (!this.map.isStyleLoaded()) {
      return;
    }
    if (this.map.getLayer(`${layerId}-label`)) {
      this.map.removeLayer(`${layerId}-label`);
    }
    if (this.map.getLayer(layerId)) {
      this.map.removeLayer(layerId);
    }
  }

  /**
   * Manages coordinate-based overlays rendered directly on the geographic canvas.
   */
  public setCoordinateOverlay(spec: CoordinateOverlaySpec): void {
    this.registry.setCoordinateOverlay(spec);
    this.syncCoordinateOverlays();
  }

  public removeCoordinateOverlay(id: string): void {
    this.registry.removeCoordinateOverlay(id);
    this.syncCoordinateOverlays();
  }

  /**
   * Re-hydrates all dynamic GeoJSON sources, routes, markers, and coordinate overlays
   * after a MapLibre visual theme change.
   */
  public rehydrateDynamicOverlays(): void {
    if (!this.map.isStyleLoaded()) {
      return;
    }
    for (const source of this.registry.listSources()) {
      this.applySourceToMap(source);
    }
    for (const route of this.registry.listRouteLayers()) {
      this.applyRouteLayerToMap(route);
    }
    for (const marker of this.registry.listMarkerLayers()) {
      this.applyMarkerLayerToMap(marker);
    }
    this.syncCoordinateOverlays();
  }

  private applySourceToMap(spec: GeoOverlaySourceSpec): void {
    const existing = this.map.getSource(spec.id) as GeoJSONSource | undefined;
    if (existing && typeof existing.setData === 'function') {
      existing.setData(spec.data as unknown as MapLibreGeoJsonData);
      return;
    }
    this.map.addSource(spec.id, {
      type: 'geojson',
      data: spec.data as unknown as MapLibreGeoJsonData,
      cluster: spec.cluster ?? false,
      clusterRadius: spec.clusterRadius ?? 42,
      clusterMaxZoom: spec.clusterMaxZoom ?? 15,
    });
  }

  private applyRouteLayerToMap(spec: RouteLayerSpec): void {
    if (!this.map.getSource(spec.sourceId)) {
      return;
    }
    const vis = spec.visible === false ? 'none' : 'visible';
    const baseWidth = spec.width ?? 3.5;
    const beforeId = this.map.getLayer(LANDMARK_HALO_LAYER_ID)
      ? LANDMARK_HALO_LAYER_ID
      : undefined;

    if (spec.casingColor) {
      const casingId = `${spec.id}-casing`;
      if (!this.map.getLayer(casingId)) {
        this.map.addLayer(
          {
            id: casingId,
            type: 'line',
            source: spec.sourceId,
            minzoom: spec.minZoom ?? 10,
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
              visibility: vis,
            },
            paint: {
              'line-color': spec.casingColor,
              'line-width': [
                'interpolate',
                ['linear'],
                ['zoom'],
                11,
                baseWidth * 0.75 + 1.5,
                16,
                baseWidth + 2.5,
              ],
              'line-opacity': (spec.opacity ?? 0.92) * 0.85,
            },
          },
          beforeId
        );
      } else {
        this.map.setLayoutProperty(casingId, 'visibility', vis);
        this.map.setPaintProperty(casingId, 'line-color', spec.casingColor);
      }
    }

    if (!this.map.getLayer(spec.id)) {
      this.map.addLayer(
        {
          id: spec.id,
          type: 'line',
          source: spec.sourceId,
          minzoom: spec.minZoom ?? 10,
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
            visibility: vis,
          },
          paint: {
            'line-color': spec.color,
            'line-width': [
              'interpolate',
              ['linear'],
              ['zoom'],
              11,
              baseWidth * 0.65,
              16,
              baseWidth,
            ],
            'line-opacity': spec.opacity ?? 0.92,
            ...(spec.dashArray ? { 'line-dasharray': spec.dashArray } : {}),
          },
        },
        beforeId
      );
    } else {
      this.map.setLayoutProperty(spec.id, 'visibility', vis);
      this.map.setPaintProperty(spec.id, 'line-color', spec.color);
    }
  }

  private applyMarkerLayerToMap(spec: MarkerLayerSpec): void {
    if (!this.map.getSource(spec.sourceId)) {
      return;
    }
    const vis = spec.visible === false ? 'none' : 'visible';

    if (!this.map.getLayer(spec.id)) {
      this.map.addLayer({
        id: spec.id,
        type: 'circle',
        source: spec.sourceId,
        minzoom: spec.minZoom ?? 10,
        layout: { visibility: vis },
        paint: {
          'circle-radius': spec.radius ?? 6,
          'circle-color': spec.color,
          'circle-stroke-width': 2,
          'circle-stroke-color': spec.strokeColor ?? '#FBF7EE',
          'circle-opacity': 0.96,
        },
      });
    } else {
      this.map.setLayoutProperty(spec.id, 'visibility', vis);
      this.map.setPaintProperty(spec.id, 'circle-color', spec.color);
    }

    if (spec.labelField) {
      const labelId = `${spec.id}-label`;
      if (!this.map.getLayer(labelId)) {
        this.map.addLayer({
          id: labelId,
          type: 'symbol',
          source: spec.sourceId,
          minzoom: Math.max(spec.minZoom ?? 10, 13.5),
          layout: {
            visibility: vis,
            'text-field': ['get', spec.labelField],
            'text-font': ['Noto Sans Bold'],
            'text-size': 10,
            'text-offset': [0, 1.3],
            'text-anchor': 'top',
          },
          paint: {
            'text-color': spec.labelColor ?? '#4A3B30',
            'text-halo-color': '#FBF7EE',
            'text-halo-width': 1.5,
          },
        });
      } else {
        this.map.setLayoutProperty(labelId, 'visibility', vis);
      }
    }
  }

  private syncCoordinateOverlays(): void {
    if (!this.map.isStyleLoaded()) {
      return;
    }
    const items = this.registry.listCoordinateOverlays();
    const fc: GeoJsonFeatureCollection<{
      id: string;
      label: string;
      subtitle: string;
      accentColor: string;
    }> = {
      type: 'FeatureCollection',
      features: items.map((item) => ({
        type: 'Feature',
        id: item.id,
        geometry: {
          type: 'Point',
          coordinates: [item.coordinates.lng, item.coordinates.lat],
        },
        properties: {
          id: item.id,
          label: item.label,
          subtitle: item.subtitle ?? '',
          accentColor: item.accentColor ?? '#D67B65',
        },
      })),
    };

    const existing = this.map.getSource(COORDINATE_OVERLAY_SOURCE_ID) as GeoJSONSource | undefined;
    if (existing) {
      existing.setData(fc as unknown as MapLibreGeoJsonData);
      return;
    }

    if (items.length === 0) {
      return;
    }

    this.map.addSource(COORDINATE_OVERLAY_SOURCE_ID, {
      type: 'geojson',
      data: fc as unknown as MapLibreGeoJsonData,
    });

    this.map.addLayer({
      id: COORDINATE_OVERLAY_LAYER_ID,
      type: 'circle',
      source: COORDINATE_OVERLAY_SOURCE_ID,
      paint: {
        'circle-radius': 6,
        'circle-color': ['get', 'accentColor'],
        'circle-stroke-width': 2,
        'circle-stroke-color': '#FBF7EE',
      },
    });
  }

  /**
   * Preserved Phase 1 adapter layer synchronization hook (no vehicles rendered until Phase 2).
   */
  public ensureFutureLayerSources(visibility: LayerVisibilityState): void {
    this.syncLayerVisibility(visibility);
  }

  public syncLayerVisibility(visibility: LayerVisibilityState): void {
    if (!this.map.isStyleLoaded()) {
      return;
    }
    for (const def of LAYER_DEFINITIONS) {
      const layerId = `${def.geojsonSpec.sourceId}-points`;
      if (this.map.getLayer(layerId)) {
        this.map.setLayoutProperty(
          layerId,
          'visibility',
          visibility[def.id] ? 'visible' : 'none'
        );
      }
    }
  }

  public updateLayerData(
    layerId: LayerId,
    data: GeoJsonFeatureCollection,
    visible: boolean = true
  ): void {
    const def = LAYER_DEFINITIONS.find((item) => item.id === layerId);
    if (!def) {
      return;
    }
    this.registerSource({
      id: def.geojsonSpec.sourceId,
      data: data ?? createEmptyFeatureCollection(),
      cluster: def.geojsonSpec.clusterRecommended,
    });
    this.upsertMarkerLayer({
      id: `${def.geojsonSpec.sourceId}-points`,
      sourceId: def.geojsonSpec.sourceId,
      color: def.accentColor,
      visible,
    });
  }

  /**
   * Toggles 3D building extrusions, subtle outlines, and ground shadows uniformly across styles.
   */
  public sync3DBuildings(enabled: boolean): void {
    if (!this.map.getStyle()) {
      return;
    }
    const vis = enabled ? 'visible' : 'none';
    if (this.map.getLayer(BUILDINGS_3D_LAYER_ID)) {
      this.map.setLayoutProperty(BUILDINGS_3D_LAYER_ID, 'visibility', vis);
    }
    if (this.map.getLayer(BUILDINGS_OUTLINE_LAYER_ID)) {
      this.map.setLayoutProperty(BUILDINGS_OUTLINE_LAYER_ID, 'visibility', vis);
    }
    if (this.map.getLayer(BUILDINGS_SHADOW_LAYER_ID)) {
      this.map.setLayoutProperty(BUILDINGS_SHADOW_LAYER_ID, 'visibility', vis);
    }
    if (this.map.getLayer(ILLUSTRATED_TREES_3D_LAYER_ID)) {
      this.map.setLayoutProperty(ILLUSTRATED_TREES_3D_LAYER_ID, 'visibility', vis);
    }
  }

  /**
   * Renders Maastricht's 11 stylized illustrative 3D landmark extrusions alongside
   * refined soft-haloed labels (avoiding generic pin clutter over landmarks).
   */
  public syncLandmarkMarkers(
    visible: boolean,
    activeLandmarkId: string | null,
    themeId: MapThemeId = 'maastricht-illustrated',
    show3D = true
  ): void {
    if (!this.map.getStyle()) {
      return;
    }

    const vis = visible ? 'visible' : 'none';
    const vis3D = visible && show3D ? 'visible' : 'none';

    // 1. Multi-part stylized illustrative 3D landmark extrusions
    const landmarks3D = buildMaastricht3DLandmarksGeoJson(themeId);
    const existing3D = this.map.getSource(LANDMARKS_3D_SOURCE_ID) as GeoJSONSource | undefined;
    if (existing3D) {
      existing3D.setData(landmarks3D as unknown as MapLibreGeoJsonData);
    } else {
      this.map.addSource(LANDMARKS_3D_SOURCE_ID, {
        type: 'geojson',
        data: landmarks3D as unknown as MapLibreGeoJsonData,
      });
    }

    const beforeLabelId = this.map.getLayer('water-label') ? 'water-label' : undefined;

    if (!this.map.getLayer(LANDMARKS_3D_SHADOW_LAYER_ID)) {
      this.map.addLayer(
        {
          id: LANDMARKS_3D_SHADOW_LAYER_ID,
          type: 'fill',
          source: LANDMARKS_3D_SOURCE_ID,
          minzoom: 12.2,
          filter: ['==', ['get', 'isShadowBase'], true],
          layout: { visibility: vis3D },
          paint: {
            'fill-color': '#5C4A39',
            'fill-translate': [3.4, 3.2],
            'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12.2, 0.08, 14.5, 0.22],
          },
        },
        beforeLabelId
      );
    } else {
      this.map.setLayoutProperty(LANDMARKS_3D_SHADOW_LAYER_ID, 'visibility', vis3D);
    }

    if (!this.map.getLayer(LANDMARKS_3D_EXTRUSION_LAYER_ID)) {
      this.map.addLayer(
        {
          id: LANDMARKS_3D_EXTRUSION_LAYER_ID,
          type: 'fill-extrusion',
          source: LANDMARKS_3D_SOURCE_ID,
          minzoom: 12.0,
          layout: { visibility: vis3D },
          paint: {
            'fill-extrusion-color': ['get', 'color'],
            'fill-extrusion-height': [
              'interpolate',
              ['linear'],
              ['zoom'],
              12.0,
              ['*', ['get', 'height'], 0.35],
              13.2,
              ['get', 'height'],
            ],
            'fill-extrusion-base': [
              'interpolate',
              ['linear'],
              ['zoom'],
              12.0,
              ['*', ['get', 'base'], 0.35],
              13.2,
              ['get', 'base'],
            ],
            'fill-extrusion-vertical-gradient': true,
            'fill-extrusion-opacity': 0.98,
          },
        },
        beforeLabelId
      );
    } else {
      this.map.setLayoutProperty(LANDMARKS_3D_EXTRUSION_LAYER_ID, 'visibility', vis3D);
    }

    // 2. Refined Landmark Labels & Active Selection Accent (no heavy generic pins)
    const data = buildLandmarkGeoJson(activeLandmarkId);
    const existing = this.map.getSource(LANDMARK_SOURCE_ID) as GeoJSONSource | undefined;

    if (existing) {
      existing.setData(data as unknown as MapLibreGeoJsonData);
    } else {
      this.map.addSource(LANDMARK_SOURCE_ID, {
        type: 'geojson',
        data: data as unknown as MapLibreGeoJsonData,
      });
    }

    if (!this.map.getLayer(LANDMARK_HALO_LAYER_ID)) {
      this.map.addLayer({
        id: LANDMARK_HALO_LAYER_ID,
        type: 'circle',
        source: LANDMARK_SOURCE_ID,
        minzoom: 12.2,
        layout: { visibility: vis },
        paint: {
          'circle-radius': ['case', ['boolean', ['get', 'active'], false], 14, 0],
          'circle-color': '#C96D56',
          'circle-opacity': ['case', ['boolean', ['get', 'active'], false], 0.22, 0],
          'circle-stroke-width': ['case', ['boolean', ['get', 'active'], false], 1.8, 0],
          'circle-stroke-color': '#C96D56',
          'circle-stroke-opacity': 0.78,
        },
      });
    } else {
      this.map.setLayoutProperty(LANDMARK_HALO_LAYER_ID, 'visibility', vis);
    }

    if (!this.map.getLayer(LANDMARK_DOT_LAYER_ID)) {
      this.map.addLayer({
        id: LANDMARK_DOT_LAYER_ID,
        type: 'circle',
        source: LANDMARK_SOURCE_ID,
        minzoom: 12.2,
        layout: { visibility: vis },
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12.2,
            ['case', ['boolean', ['get', 'active'], false], 5.4, 3.2],
            15.0,
            ['case', ['boolean', ['get', 'active'], false], 5.6, 2.2],
          ],
          'circle-color': [
            'case',
            ['boolean', ['get', 'active'], false],
            '#C85F49',
            '#8C684E',
          ],
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#FBF7EE',
          'circle-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12.5,
            ['case', ['boolean', ['get', 'active'], false], 0.96, 0.75],
            15.5,
            ['case', ['boolean', ['get', 'active'], false], 0.96, 0.35],
          ],
        },
      });
    } else {
      this.map.setLayoutProperty(LANDMARK_DOT_LAYER_ID, 'visibility', vis);
    }

    if (!this.map.getLayer(LANDMARK_LABEL_LAYER_ID)) {
      this.map.addLayer({
        id: LANDMARK_LABEL_LAYER_ID,
        type: 'symbol',
        source: LANDMARK_SOURCE_ID,
        minzoom: 13.4,
        layout: {
          visibility: vis,
          'text-field': ['get', 'shortName'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 13.4, 10, 16.5, 11.8],
          'text-offset': [0, 1.2],
          'text-anchor': 'top',
          'text-letter-spacing': 0.02,
          'text-padding': 8,
          'text-optional': true,
        },
        paint: {
          'text-color': [
            'case',
            ['boolean', ['get', 'active'], false],
            '#A64532',
            '#4F3D30',
          ],
          'text-halo-color': 'rgba(251, 247, 238, 0.96)',
          'text-halo-width': 2.0,
          'text-opacity': ['interpolate', ['linear'], ['zoom'], 13.4, 0.72, 14.3, 0.96],
        },
      });
    } else {
      this.map.setLayoutProperty(LANDMARK_LABEL_LAYER_ID, 'visibility', vis);
    }
  }

  public setSearchFocusPoint(point: { lng: number; lat: number; label: string } | null): void {
    if (!this.map.isStyleLoaded()) {
      return;
    }

    const featureCollection: GeoJsonFeatureCollection<{ label: string }> = point
      ? {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: {
                type: 'Point',
                coordinates: [point.lng, point.lat],
              },
              properties: {
                label: point.label,
              },
            },
          ],
        }
      : { type: 'FeatureCollection', features: [] };

    const existing = this.map.getSource(SEARCH_MARKER_SOURCE_ID) as GeoJSONSource | undefined;

    if (existing) {
      existing.setData(featureCollection as unknown as MapLibreGeoJsonData);
      return;
    }

    this.map.addSource(SEARCH_MARKER_SOURCE_ID, {
      type: 'geojson',
      data: featureCollection as unknown as MapLibreGeoJsonData,
    });

    this.map.addLayer({
      id: SEARCH_MARKER_HALO_LAYER_ID,
      type: 'circle',
      source: SEARCH_MARKER_SOURCE_ID,
      paint: {
        'circle-radius': 15,
        'circle-color': '#D67B65',
        'circle-opacity': 0.22,
        'circle-stroke-width': 1.5,
        'circle-stroke-color': '#C85F49',
        'circle-stroke-opacity': 0.78,
      },
    });

    this.map.addLayer({
      id: SEARCH_MARKER_DOT_LAYER_ID,
      type: 'circle',
      source: SEARCH_MARKER_SOURCE_ID,
      paint: {
        'circle-radius': 5,
        'circle-color': '#C85F49',
        'circle-stroke-width': 2,
        'circle-stroke-color': '#FBF7EE',
      },
    });
  }
}
