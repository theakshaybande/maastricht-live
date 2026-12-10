import type { GeoJSONSourceSpecification, StyleSpecification } from 'maplibre-gl';
import {
  buildIllustrated3DTreesGeoJson,
  buildIllustratedTreesGeoJson,
} from '../illustratedTrees';

export const OPENFREEMAP_PLANET_URL = 'https://tiles.openfreemap.org/planet';
export const OPENFREEMAP_GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const BUILDINGS_3D_LAYER_ID = 'maastricht-buildings-3d';
export const BUILDINGS_OUTLINE_LAYER_ID = 'maastricht-buildings-outline';
export const BUILDINGS_SHADOW_LAYER_ID = 'maastricht-buildings-shadow';
export const ILLUSTRATED_TREES_SOURCE_ID = 'maastricht-illustrated-trees';
export const ILLUSTRATED_TREES_3D_SOURCE_ID = 'maastricht-illustrated-trees-3d';
export const ILLUSTRATED_TREES_3D_LAYER_ID = 'illustrated-trees-3d';

/**
 * Maastricht Illustrated (Default Style)
 * A charming, sunlit European illustrated miniature city canvas grounded in
 * genuine OpenStreetMap / Dutch BAG geography: warm ivory land, sage & mint parks,
 * soft turquoise Maas river, muted coral main roads, pastel cream/yellow/peach
 * residential buildings, muted terracotta historic architecture, warm gray
 * commercial volumes, gentle shadows, and stylized green 3D park trees.
 */
export function createMaastrichtIllustratedStyle(): StyleSpecification {
  const treesGeoJson = buildIllustratedTreesGeoJson();
  const trees3DGeoJson = buildIllustrated3DTreesGeoJson();

  return {
    version: 8,
    name: 'Maastricht Illustrated',
    glyphs: OPENFREEMAP_GLYPHS_URL,
    light: {
      anchor: 'map',
      color: '#FFF9EC',
      intensity: 0.36,
      position: [1.35, 205, 52],
    },
    sky: {
      'sky-color': '#DFEEF1',
      'horizon-color': '#FBF6EB',
      'fog-color': '#F7F1E3',
      'sky-horizon-blend': 0.52,
      'horizon-fog-blend': 0.72,
      'fog-ground-blend': 0.55,
    },
    sources: {
      openmaptiles: {
        type: 'vector',
        url: OPENFREEMAP_PLANET_URL,
      },
      [ILLUSTRATED_TREES_SOURCE_ID]: {
        type: 'geojson',
        data: treesGeoJson as unknown as GeoJSONSourceSpecification['data'],
      },
      [ILLUSTRATED_TREES_3D_SOURCE_ID]: {
        type: 'geojson',
        data: trees3DGeoJson as unknown as GeoJSONSourceSpecification['data'],
      },
    },
    layers: [
      // Warm ivory base canvas
      {
        id: 'background',
        type: 'background',
        paint: {
          'background-color': '#F8F3E6',
        },
      },
      // Residential urban fabric
      {
        id: 'landuse-residential',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['residential', 'suburb', 'neighbourhood']]],
        paint: {
          'fill-color': '#F5EFE0',
          'fill-opacity': 0.9,
        },
      },
      // Commercial, civic & industrial urban grounds
      {
        id: 'landuse-commercial',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: [
          'in',
          ['get', 'class'],
          ['literal', ['commercial', 'retail', 'industrial', 'university', 'hospital', 'school']],
        ],
        paint: {
          'fill-color': '#EFEAE0',
          'fill-opacity': 0.85,
        },
      },
      // Sage & mint natural green cover
      {
        id: 'landcover-green',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landcover',
        filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass', 'farmland', 'wetland']]],
        paint: {
          'fill-color': [
            'match',
            ['get', 'class'],
            'wood',
            '#B3D4AC',
            'grass',
            '#C8E1C1',
            'wetland',
            '#BFDCD2',
            '#D8E8CB',
          ],
          'fill-opacity': 0.92,
        },
      },
      // Parks & gardens (Stadspark, Aldenhofpark, Frontenpark, Charles Eyckpark)
      {
        id: 'parks-fill',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'park',
        paint: {
          'fill-color': '#C2DFBA',
          'fill-opacity': 0.94,
        },
      },
      {
        id: 'parks-outline',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'park',
        paint: {
          'line-color': '#9EC397',
          'line-width': 0.9,
          'line-opacity': 0.65,
        },
      },
      // Historic plazas & public squares (Vrijthof, Markt, Onze-Lieve-Vrouweplein)
      {
        id: 'landuse-plazas',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['pedestrian', 'pitch', 'stadium', 'cemetery']]],
        paint: {
          'fill-color': [
            'match',
            ['get', 'class'],
            'cemetery',
            '#CBE1C5',
            'pitch',
            '#C7E2BF',
            '#EFE5D1',
          ],
          'fill-opacity': 0.92,
        },
      },
      {
        id: 'landuse-plazas-edge',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: ['==', ['get', 'class'], 'pedestrian'],
        paint: {
          'line-color': '#DFD3BA',
          'line-width': 0.8,
          'line-opacity': 0.75,
        },
      },
      // Soft turquoise Maas river & Jeker stream
      {
        id: 'waterway-streams',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#6EC5CB',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.4, 16, 4.4],
          'line-opacity': 0.92,
        },
      },
      {
        id: 'water-fill',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        paint: {
          'fill-color': '#6CC3C9',
          'fill-opacity': 1,
        },
      },
      // Subtle turquoise-blue river edge & gentle inner water shimmer
      {
        id: 'water-edge-outer',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'water',
        paint: {
          'line-color': '#499DA8',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.0, 16, 2.2],
          'line-opacity': 0.8,
        },
      },
      {
        id: 'water-edge-shimmer',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'water',
        paint: {
          'line-color': '#9BE0E3',
          'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.7, 16, 1.4],
          'line-offset': 2.2,
          'line-opacity': 0.55,
        },
      },
      // Rail corridors entering Maastricht Railway Station
      {
        id: 'rail-bed',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'rail'],
        paint: {
          'line-color': '#D6CFC2',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.4, 16, 3.0],
          'line-opacity': 0.75,
        },
      },
      {
        id: 'rail-ties',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'rail'],
        paint: {
          'line-color': '#A59E92',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.8, 16, 1.7],
          'line-dasharray': [3, 3],
          'line-opacity': 0.75,
        },
      },
      // Pedestrian & cobbled historic lanes
      {
        id: 'road-pedestrian',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['!=', ['get', 'brunnel'], 'bridge'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
          ['in', ['get', 'class'], ['literal', ['path', 'track', 'service']]],
        ],
        minzoom: 13.5,
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#ECE4D3',
          'line-width': ['interpolate', ['linear'], ['zoom'], 13.5, 0.7, 16.5, 2.4],
          'line-opacity': 0.9,
        },
      },
      // Minor streets — warm light gray with subtle stone edge
      {
        id: 'road-minor-casing',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['!=', ['get', 'brunnel'], 'bridge'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
          ['==', ['get', 'class'], 'minor'],
        ],
        minzoom: 13,
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#D5CFC3',
          'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1.5, 15.5, 4.2, 17.5, 7.8],
          'line-opacity': 0.72,
        },
      },
      {
        id: 'road-minor',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['!=', ['get', 'brunnel'], 'bridge'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
          ['==', ['get', 'class'], 'minor'],
        ],
        minzoom: 12.2,
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#E7E2D8',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12.2, 0.7, 15.5, 3.0, 17.5, 6.2],
        },
      },
      // Secondary & tertiary avenues — soft warm light gray/sand
      {
        id: 'road-secondary-casing',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['!=', ['get', 'brunnel'], 'bridge'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
          ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]],
        ],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#D2C8BA',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.5, 14.5, 4.6, 17.5, 9.6],
          'line-opacity': 0.75,
        },
      },
      {
        id: 'road-secondary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['!=', ['get', 'brunnel'], 'bridge'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
          ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]],
        ],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#EEE7DA',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.9, 14.5, 3.2, 17.5, 7.6],
        },
      },
      // Main roads (primary, trunk, motorway) — muted coral
      {
        id: 'road-main-casing',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['!=', ['get', 'brunnel'], 'bridge'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
          ['in', ['get', 'class'], ['literal', ['primary', 'trunk', 'motorway']]],
        ],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#C77060',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2.0, 14.5, 5.4, 17.5, 11.2],
          'line-opacity': 0.65,
        },
      },
      {
        id: 'road-main-core',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['!=', ['get', 'brunnel'], 'bridge'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
          ['in', ['get', 'class'], ['literal', ['primary', 'trunk', 'motorway']]],
        ],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': [
            'match',
            ['get', 'class'],
            ['motorway', 'trunk'],
            '#DF8472',
            '#E79A8A',
          ],
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.2, 14.5, 3.8, 17.5, 8.8],
        },
      },
      // Underground tunnels (A2 Willem-Alexander Tunnel & Maasboulevard)
      {
        id: 'road-tunnels',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['==', ['get', 'brunnel'], 'tunnel'],
          ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']]],
        ],
        paint: {
          'line-color': '#D28B7C',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.1, 16, 2.4],
          'line-dasharray': [4, 3],
          'line-opacity': 0.45,
        },
      },
      // Sculptural bridges over the turquoise Maas (Sint Servaasbrug, Hoge Brug, Wilhelminabrug, Kennedybrug)
      {
        id: 'bridges-shadow',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['==', ['get', 'brunnel'], 'bridge'],
          ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'path', 'footway', 'pedestrian']]],
        ],
        layout: {
          'line-cap': 'butt',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#387D87',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 3.0, 15, 7.2, 17.5, 13.5],
          'line-translate': [2.5, 3.5],
          'line-opacity': 0.28,
        },
      },
      {
        id: 'bridges-casing',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['==', ['get', 'brunnel'], 'bridge'],
          ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service']]],
        ],
        layout: {
          'line-cap': 'butt',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#BFA992',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 3.0, 15, 7.0, 17.5, 13.2],
          'line-opacity': 0.9,
        },
      },
      {
        id: 'bridges-deck',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['==', ['get', 'brunnel'], 'bridge'],
          ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service']]],
        ],
        layout: {
          'line-cap': 'butt',
          'line-join': 'round',
        },
        paint: {
          'line-color': [
            'match',
            ['get', 'class'],
            ['motorway', 'trunk', 'primary'],
            '#F2C5B8',
            '#FBF7EE',
          ],
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.8, 15, 4.8, 17.5, 10.2],
          'line-opacity': 0.98,
        },
      },
      {
        id: 'bridges-pedestrian',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['==', ['get', 'brunnel'], 'bridge'],
          ['in', ['get', 'class'], ['literal', ['path', 'footway', 'pedestrian']]],
        ],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#FBF6EA',
          'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1.2, 15.5, 2.8, 17.5, 5.2],
          'line-opacity': 0.95,
        },
      },
      // Miniature decorative trees strictly inside Maastricht parks & shaded squares
      // Placed beneath 3D building extrusions so foliage never overlaps rooftops at tilted angles
      {
        id: 'illustrated-trees-shadow',
        type: 'circle',
        source: ILLUSTRATED_TREES_SOURCE_ID,
        minzoom: 13.4,
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            13.4,
            ['*', ['get', 'size'], 2.4],
            16.5,
            ['*', ['get', 'size'], 6.6],
          ],
          'circle-color': '#7A9B76',
          'circle-translate': [2.0, 2.4],
          'circle-opacity': ['interpolate', ['linear'], ['zoom'], 13.4, 0, 14.2, 0.24],
        },
      },
      {
        id: 'illustrated-trees-canopy',
        type: 'circle',
        source: ILLUSTRATED_TREES_SOURCE_ID,
        minzoom: 13.4,
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            13.4,
            ['*', ['get', 'size'], 2.3],
            16.5,
            ['*', ['get', 'size'], 6.2],
          ],
          'circle-color': [
            'match',
            ['get', 'tone'],
            'sage',
            '#86BC84',
            'mint',
            '#9BCE93',
            '#77AC78',
          ],
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 13.6, 0.45, 16.5, 0.9],
          'circle-stroke-color': '#659467',
          'circle-opacity': ['interpolate', ['linear'], ['zoom'], 13.4, 0, 14.2, 0.92],
        },
      },
      {
        id: 'illustrated-trees-highlight',
        type: 'circle',
        source: ILLUSTRATED_TREES_SOURCE_ID,
        minzoom: 14.2,
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            14.2,
            ['*', ['get', 'size'], 1.0],
            16.5,
            ['*', ['get', 'size'], 2.7],
          ],
          'circle-color': '#D4EFC8',
          'circle-translate': [-1.1, -1.1],
          'circle-opacity': 0.75,
        },
      },
      // Stylized green 3D trees rising inside Maastricht parks & riverside greenery
      {
        id: ILLUSTRATED_TREES_3D_LAYER_ID,
        type: 'fill-extrusion',
        source: ILLUSTRATED_TREES_3D_SOURCE_ID,
        minzoom: 12.6,
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-base': ['get', 'base'],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-vertical-gradient': true,
          'fill-extrusion-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12.6,
            0.0,
            13.2,
            0.96,
          ],
        },
      },
      // Gentle ground shadow cast by buildings onto warm ivory ground
      {
        id: BUILDINGS_SHADOW_LAYER_ID,
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 12.6,
        paint: {
          'fill-color': '#CBBDA7',
          'fill-translate': [2.4, 2.2],
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12.6, 0.06, 14, 0.19],
        },
      },
      // Soft 2D building footprints (visible at wider zoom before 3D gently rises)
      {
        id: 'building-footprint',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 12,
        paint: {
          'fill-color': '#F5E8D3',
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0.45, 13.2, 0.92],
        },
      },
      // Whisper-fine architectural building edge (avoids thick dark borders)
      {
        id: BUILDINGS_OUTLINE_LAYER_ID,
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 13.4,
        paint: {
          'line-color': '#D7C9B4',
          'line-width': ['interpolate', ['linear'], ['zoom'], 13.4, 0.35, 17, 0.65],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 13.4, 0.14, 16, 0.28],
        },
      },
      // Pastel & Terracotta Illustrated 3D Architecture (real OSM / BAG footprints & heights)
      {
        id: BUILDINGS_3D_LAYER_ID,
        type: 'fill-extrusion',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 12.4,
        filter: ['!=', ['get', 'hide_3d'], true],
        paint: {
          'fill-extrusion-color': [
            'case',
            // Large modern/commercial/institutional volumes (> 28m): light warm gray
            ['>=', ['coalesce', ['get', 'render_height'], 8], 28],
            '#E1DBD0',
            // Historic civic, church & taller heritage buildings (14.5m–28m): muted terracotta
            ['>=', ['coalesce', ['get', 'render_height'], 8], 14.5],
            [
              'match',
              [
                '%',
                [
                  'abs',
                  [
                    '+',
                    ['round', ['*', ['coalesce', ['get', 'render_height'], 16], 10]],
                    ['to-number', ['id'], 0],
                  ],
                ],
                3,
              ],
              0,
              '#D48469',
              1,
              '#CA785F',
              '#DE9D7F',
            ],
            // Residential & neighborhood fabric: soft cream, pale yellow, warm peach, warm gray & muted terracotta roofs
            [
              'match',
              [
                '%',
                [
                  'abs',
                  [
                    '+',
                    ['round', ['*', ['coalesce', ['get', 'render_height'], 8], 10]],
                    ['to-number', ['id'], 0],
                  ],
                ],
                8,
              ],
              0,
              '#F8F0E0', // soft cream
              1,
              '#F7E8C2', // pale butter yellow
              2,
              '#F4D4BC', // warm peach
              3,
              '#F6E1C9', // soft apricot cream
              4,
              '#E6E0D5', // light warm gray (commercial/corner shopfronts)
              5,
              '#DE997D', // muted terracotta roof accent
              6,
              '#F5E5C6', // honey cream
              '#F2D9C4', // blush peach
            ],
          ],
          'fill-extrusion-height': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12.4,
            0,
            13.3,
            ['*', ['coalesce', ['get', 'render_height'], 8], 0.88],
          ],
          'fill-extrusion-base': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12.4,
            0,
            13.3,
            ['coalesce', ['get', 'render_min_height'], 0],
          ],
          'fill-extrusion-vertical-gradient': true,
          'fill-extrusion-opacity': 0.97,
        },
      },
      // Refined turquoise Maas river label
      {
        id: 'water-label',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'water_name',
        minzoom: 12.2,
        layout: {
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12.2, 10.5, 16, 13.5],
          'text-letter-spacing': 0.24,
          'symbol-placement': 'line',
        },
        paint: {
          'text-color': '#2B6E78',
          'text-halo-color': '#A7E2E5',
          'text-halo-width': 1.5,
          'text-opacity': 0.9,
        },
      },
      // Delicate street labels at close zoom only
      {
        id: 'road-label-major',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'transportation_name',
        filter: ['in', ['get', 'class'], ['literal', ['primary', 'secondary', 'trunk', 'motorway']]],
        minzoom: 14.8,
        layout: {
          'symbol-placement': 'line',
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 10.5,
          'text-max-angle': 30,
          'symbol-spacing': 360,
        },
        paint: {
          'text-color': '#6E5E4F',
          'text-halo-color': '#FBF7ED',
          'text-halo-width': 1.8,
        },
      },
      // Friendly neighborhood labels (Title Case, restrained spacing)
      {
        id: 'place-neighbourhood',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        filter: ['in', ['get', 'class'], ['literal', ['suburb', 'quarter', 'neighbourhood']]],
        minzoom: 12.8,
        maxzoom: 16.2,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12.8, 10, 15.5, 11.5],
          'text-letter-spacing': 0.08,
          'text-padding': 16,
        },
        paint: {
          'text-color': '#6A5848',
          'text-halo-color': 'rgba(251, 246, 235, 0.94)',
          'text-halo-width': 2.0,
          'text-opacity': 0.88,
        },
      },
      // City label when zoomed out
      {
        id: 'place-city',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]],
        maxzoom: 13.4,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 10.5, 12.5, 13.3, 15.5],
          'text-letter-spacing': 0.08,
        },
        paint: {
          'text-color': '#4B3C30',
          'text-halo-color': '#FBF6EB',
          'text-halo-width': 2.2,
        },
      },
    ],
  };
}
