import type { GeoJsonFeatureCollection } from '../types/adapter';
import type {
  CoordinateOverlaySpec,
  GeoOverlaySourceSpec,
  MapPopupContent,
  MarkerLayerSpec,
  RouteLayerSpec,
  SelectedMapFeature,
} from '../types/overlay';

/**
 * Pure, MapLibre-independent registry holding dynamic GeoJSON sources,
 * route line layers, marker layers, coordinate overlays, active selection,
 * and popup state. Designed so future live bus feeds and route networks
 * survive style theme switches and remain fully unit-testable.
 */
export class OverlayRegistry {
  private readonly sources = new Map<string, GeoOverlaySourceSpec>();
  private readonly routes = new Map<string, RouteLayerSpec>();
  private readonly markers = new Map<string, MarkerLayerSpec>();
  private readonly coordinateOverlays = new Map<string, CoordinateOverlaySpec>();
  private selectedFeature: SelectedMapFeature | null = null;
  private activePopup: MapPopupContent | null = null;

  public registerSource(spec: GeoOverlaySourceSpec): void {
    this.sources.set(spec.id, { ...spec });
  }

  public updateSourceData(sourceId: string, data: GeoJsonFeatureCollection): boolean {
    const existing = this.sources.get(sourceId);
    if (!existing) {
      this.sources.set(sourceId, { id: sourceId, data });
      return false;
    }
    this.sources.set(sourceId, { ...existing, data });
    return true;
  }

  public removeSource(sourceId: string): void {
    this.sources.delete(sourceId);
    for (const [id, route] of this.routes) {
      if (route.sourceId === sourceId) {
        this.routes.delete(id);
      }
    }
    for (const [id, marker] of this.markers) {
      if (marker.sourceId === sourceId) {
        this.markers.delete(id);
      }
    }
  }

  public getSource(sourceId: string): GeoOverlaySourceSpec | undefined {
    return this.sources.get(sourceId);
  }

  public listSources(): GeoOverlaySourceSpec[] {
    return Array.from(this.sources.values());
  }

  public upsertRouteLayer(spec: RouteLayerSpec): void {
    this.routes.set(spec.id, { visible: true, interactive: true, ...spec });
  }

  public removeRouteLayer(layerId: string): void {
    this.routes.delete(layerId);
  }

  public listRouteLayers(): RouteLayerSpec[] {
    return Array.from(this.routes.values());
  }

  public upsertMarkerLayer(spec: MarkerLayerSpec): void {
    this.markers.set(spec.id, { visible: true, interactive: true, ...spec });
  }

  public removeMarkerLayer(layerId: string): void {
    this.markers.delete(layerId);
  }

  public listMarkerLayers(): MarkerLayerSpec[] {
    return Array.from(this.markers.values());
  }

  public setCoordinateOverlay(spec: CoordinateOverlaySpec): void {
    this.coordinateOverlays.set(spec.id, { ...spec });
  }

  public removeCoordinateOverlay(id: string): void {
    this.coordinateOverlays.delete(id);
  }

  public listCoordinateOverlays(): CoordinateOverlaySpec[] {
    return Array.from(this.coordinateOverlays.values());
  }

  public setSelectedFeature(selection: SelectedMapFeature | null): void {
    this.selectedFeature = selection;
  }

  public getSelectedFeature(): SelectedMapFeature | null {
    return this.selectedFeature;
  }

  public setPopup(popup: MapPopupContent | null): void {
    this.activePopup = popup;
  }

  public getPopup(): MapPopupContent | null {
    return this.activePopup;
  }

  public getInteractiveLayerIds(): string[] {
    const ids: string[] = [];
    for (const route of this.routes.values()) {
      if (route.interactive) {
        ids.push(route.id);
      }
    }
    for (const marker of this.markers.values()) {
      if (marker.interactive) {
        ids.push(marker.id);
      }
    }
    return ids;
  }
}
