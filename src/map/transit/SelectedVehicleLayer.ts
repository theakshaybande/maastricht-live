import type { GeoJSONSource, GeoJSONSourceSpecification, Map as MapLibreMap } from 'maplibre-gl';
import type { GeoJsonFeatureCollection } from '../../types/adapter';
import type { Coordinates } from '../../types/map';

export const SELECTED_VEHICLE_SOURCE_ID = 'maastricht-selected-vehicle-source';
export const SELECTED_VEHICLE_RING_LAYER_ID = 'maastricht-selected-vehicle-ring';
export const SELECTED_VEHICLE_HALO_LAYER_ID = 'maastricht-selected-vehicle-halo';

/**
 * Renders a gentle warm sunlit animated focus ring beneath the currently selected
 * or followed live bus on the illustrated map.
 */
export class SelectedVehicleLayer {
  private coordinates: Coordinates | null = null;
  private color = '#C95D48';
  private following = false;
  private pulsePhase = 0;

  public setTarget(
    map: MapLibreMap,
    coordinates: Coordinates | null,
    color: string,
    following: boolean,
    pulsePhase = 0
  ): void {
    this.coordinates = coordinates;
    this.color = color;
    this.following = following;
    this.pulsePhase = pulsePhase;
    this.sync(map);
  }

  public sync(map: MapLibreMap): void {
    if (!map.getStyle()) return;

    const pulseWave = Math.sin(this.pulsePhase * Math.PI * 2) * 0.5 + 0.5;
    const haloRadius = (this.following ? 28 : 24) + pulseWave * 7;
    const haloOpacity = (this.following ? 0.26 : 0.2) * (1 - pulseWave * 0.45);
    const ringRadius = (this.following ? 22 : 19) + pulseWave * 2.5;

    const fc: GeoJsonFeatureCollection = this.coordinates
      ? {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              id: 'selected-bus',
              geometry: {
                type: 'Point',
                coordinates: [this.coordinates.lng, this.coordinates.lat],
              },
              properties: {
                color: this.color,
                following: this.following,
                haloRadius,
                haloOpacity,
                ringRadius,
              },
            },
          ],
        }
      : { type: 'FeatureCollection', features: [] };

    const data = fc as unknown as GeoJSONSourceSpecification['data'];
    const existing = map.getSource(SELECTED_VEHICLE_SOURCE_ID) as GeoJSONSource | undefined;
    if (existing) {
      existing.setData(data as Parameters<GeoJSONSource['setData']>[0]);
    } else {
      map.addSource(SELECTED_VEHICLE_SOURCE_ID, {
        type: 'geojson',
        data,
      });
    }

    if (!map.getLayer(SELECTED_VEHICLE_HALO_LAYER_ID)) {
      map.addLayer({
        id: SELECTED_VEHICLE_HALO_LAYER_ID,
        type: 'circle',
        source: SELECTED_VEHICLE_SOURCE_ID,
        paint: {
          'circle-radius': ['get', 'haloRadius'],
          'circle-color': ['get', 'color'],
          'circle-opacity': ['get', 'haloOpacity'],
        },
      });
    }

    if (!map.getLayer(SELECTED_VEHICLE_RING_LAYER_ID)) {
      map.addLayer({
        id: SELECTED_VEHICLE_RING_LAYER_ID,
        type: 'circle',
        source: SELECTED_VEHICLE_SOURCE_ID,
        paint: {
          'circle-radius': ['get', 'ringRadius'],
          'circle-color': 'transparent',
          'circle-stroke-width': 2.5,
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-opacity': 0.86,
        },
      });
    }
  }
}
