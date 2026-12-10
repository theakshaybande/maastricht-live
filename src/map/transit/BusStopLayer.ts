import type { GeoJSONSource, GeoJSONSourceSpecification, Map as MapLibreMap } from 'maplibre-gl';
import type { GeoJsonFeatureCollection } from '../../types/adapter';
import type { TransitRouteGeometry, TransitStopSummary } from '../../types/transit';

export const BUS_STOPS_SOURCE_ID = 'maastricht-bus-stops-source';
export const BUS_STOP_HALO_LAYER_ID = 'maastricht-bus-stops-halo';
export const BUS_STOP_DOT_LAYER_ID = 'maastricht-bus-stops-dot';
export const BUS_STOP_LABEL_LAYER_ID = 'maastricht-bus-stops-label';

export const BUS_STOP_INTERACTIVE_LAYERS = [
  BUS_STOP_DOT_LAYER_ID,
  BUS_STOP_LABEL_LAYER_ID,
] as const;

/**
 * Displays clickable bus stops along the active route, plus the currently selected
 * bus stop (e.g. Maastricht, Kapittellaan) and the next upcoming stop of a selected bus.
 */
export class BusStopLayer {
  private route: TransitRouteGeometry | null = null;
  private focusedDirectionId: number | null = null;
  private selectedStop: TransitStopSummary | null = null;
  private nextStopId: string | null = null;

  public setState(
    map: MapLibreMap,
    route: TransitRouteGeometry | null,
    focusedDirectionId: number | null,
    selectedStop: TransitStopSummary | null,
    nextStopId: string | null
  ): void {
    this.route = route;
    this.focusedDirectionId = focusedDirectionId;
    this.selectedStop = selectedStop;
    this.nextStopId = nextStopId;
    this.sync(map);
  }

  public sync(map: MapLibreMap): void {
    if (!map.getStyle()) return;

    const data = this.buildGeoJson() as unknown as GeoJSONSourceSpecification['data'];
    const existing = map.getSource(BUS_STOPS_SOURCE_ID) as GeoJSONSource | undefined;

    if (existing) {
      existing.setData(data as Parameters<GeoJSONSource['setData']>[0]);
    } else {
      map.addSource(BUS_STOPS_SOURCE_ID, {
        type: 'geojson',
        data,
      });
    }

    if (!map.getLayer(BUS_STOP_HALO_LAYER_ID)) {
      map.addLayer({
        id: BUS_STOP_HALO_LAYER_ID,
        type: 'circle',
        source: BUS_STOPS_SOURCE_ID,
        filter: ['any', ['==', ['get', 'isSelected'], true], ['==', ['get', 'isNextStop'], true]],
        paint: {
          'circle-radius': ['case', ['==', ['get', 'isSelected'], true], 14, 12],
          'circle-color': ['case', ['==', ['get', 'isSelected'], true], '#C95D48', '#2E8A99'],
          'circle-opacity': 0.24,
        },
      });
    }

    if (!map.getLayer(BUS_STOP_DOT_LAYER_ID)) {
      map.addLayer({
        id: BUS_STOP_DOT_LAYER_ID,
        type: 'circle',
        source: BUS_STOPS_SOURCE_ID,
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12.5,
            [
              'case',
              ['==', ['get', 'isSelected'], true],
              7.2,
              ['==', ['get', 'isNextStop'], true],
              6.5,
              3.6,
            ],
            15.5,
            [
              'case',
              ['==', ['get', 'isSelected'], true],
              7.8,
              ['==', ['get', 'isNextStop'], true],
              7.0,
              5.4,
            ],
          ],
          'circle-color': [
            'case',
            ['==', ['get', 'isSelected'], true],
            '#C95D48',
            ['==', ['get', 'isNextStop'], true],
            '#2E8A99',
            '#FFFDF8',
          ],
          'circle-stroke-width': [
            'case',
            ['==', ['get', 'isSelected'], true],
            2.6,
            ['==', ['get', 'isNextStop'], true],
            2.4,
            2,
          ],
          'circle-stroke-color': [
            'case',
            ['==', ['get', 'isSelected'], true],
            '#FFFDF8',
            ['==', ['get', 'isNextStop'], true],
            '#FFFDF8',
            ['get', 'routeColor'],
          ],
        },
      });
    }

    if (!map.getLayer(BUS_STOP_LABEL_LAYER_ID)) {
      map.addLayer({
        id: BUS_STOP_LABEL_LAYER_ID,
        type: 'symbol',
        source: BUS_STOPS_SOURCE_ID,
        layout: {
          'text-field': ['get', 'shortLabel'],
          'text-font': ['Noto Sans Bold'],
          'text-size': [
            'case',
            ['any', ['==', ['get', 'isSelected'], true], ['==', ['get', 'isNextStop'], true]],
            11.5,
            10,
          ],
          'text-offset': [0, 1.35],
          'text-anchor': 'top',
          'text-optional': true,
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': [
            'case',
            ['==', ['get', 'isSelected'], true],
            '#9A3E2C',
            ['==', ['get', 'isNextStop'], true],
            '#1F6470',
            '#4B3C30',
          ],
          'text-halo-color': '#FBF7EE',
          'text-halo-width': 1.8,
          'text-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            13.8,
            [
              'case',
              ['any', ['==', ['get', 'isSelected'], true], ['==', ['get', 'isNextStop'], true]],
              1,
              0,
            ],
            14.5,
            [
              'case',
              ['any', ['==', ['get', 'isSelected'], true], ['==', ['get', 'isNextStop'], true]],
              1,
              0.92,
            ],
          ],
        },
      });
    }
  }

  private buildGeoJson(): GeoJsonFeatureCollection {
    const features: GeoJsonFeatureCollection['features'] = [];
    const seenKeys = new Set<string>();
    const selectedMemberIds = new Set(
      this.selectedStop
        ? [this.selectedStop.stopId, ...this.selectedStop.memberStopIds]
        : []
    );

    const routeColor = this.route?.color ?? '#C95D48';

    if (this.route) {
      const dirs = this.route.directions.filter(
        (d) => this.focusedDirectionId === null || d.directionId === this.focusedDirectionId
      );

      for (const dir of dirs) {
        for (const stop of dir.stops) {
          const dedupKey = stop.parentStation || stop.name.toLowerCase();
          if (seenKeys.has(dedupKey)) continue;
          seenKeys.add(dedupKey);

          const isSelected =
            selectedMemberIds.has(stop.stopId) ||
            (stop.parentStation ? selectedMemberIds.has(stop.parentStation) : false);
          const isNextStop =
            this.nextStopId !== null &&
            (stop.stopId === this.nextStopId ||
              stop.memberStopIds.includes(this.nextStopId));

          features.push({
            type: 'Feature',
            id: stop.stopId,
            geometry: {
              type: 'Point',
              coordinates: [stop.coordinates.lng, stop.coordinates.lat],
            },
            properties: {
              stopId: stop.parentStation ?? stop.stopId,
              name: stop.name,
              shortLabel: stop.name.replace(/^Maastricht,\s*/i, ''),
              routeColor,
              isSelected,
              isNextStop,
            },
          });
        }
      }
    }

    // Always render the explicitly selected bus stop even if no route is focused yet
    if (this.selectedStop) {
      const key = this.selectedStop.parentStation || this.selectedStop.name.toLowerCase();
      if (!seenKeys.has(key)) {
        features.push({
          type: 'Feature',
          id: this.selectedStop.stopId,
          geometry: {
            type: 'Point',
            coordinates: [
              this.selectedStop.coordinates.lng,
              this.selectedStop.coordinates.lat,
            ],
          },
          properties: {
            stopId: this.selectedStop.stopId,
            name: this.selectedStop.name,
            shortLabel: this.selectedStop.name.replace(/^Maastricht,\s*/i, ''),
            routeColor,
            isSelected: true,
            isNextStop: false,
          },
        });
      }
    }

    return {
      type: 'FeatureCollection',
      features,
    };
  }
}
