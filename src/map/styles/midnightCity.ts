import type { StyleSpecification } from 'maplibre-gl';

export const OPENFREEMAP_PLANET_URL = 'https://tiles.openfreemap.org/planet';
export const OPENFREEMAP_GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const BUILDINGS_3D_LAYER_ID = 'maastricht-buildings-3d';
export const BUILDINGS_OUTLINE_LAYER_ID = 'maastricht-buildings-outline';

/**
 * Midnight City (Default Theme)
 * Deep navy/charcoal urban digital twin with dark satin Maas water,
 * sculpted directional-lit 3D buildings, subtle cyan & warm amber illuminated
 * arteries, crisp elevated bridge decks, and restrained neighborhood typography.
 */
export function createMidnightCityStyle(): StyleSpecification {
  return {
    version: 8,
    name: 'Maastricht Live — Midnight City',
    glyphs: OPENFREEMAP_GLYPHS_URL,
    light: {
      anchor: 'map',
      color: '#D8E6F8',
      intensity: 0.58,
      position: [1.45, 205, 42],
    },
    sky: {
      'sky-color': '#050811',
      'horizon-color': '#0E1A2D',
      'fog-color': '#09111E',
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.72,
      'fog-ground-blend': 0.65,
    },
    sources: {
      openmaptiles: {
        type: 'vector',
        url: OPENFREEMAP_PLANET_URL,
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: {
          'background-color': '#070B13',
        },
      },
      // Subtle urban land fabric
      {
        id: 'landuse-residential',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['residential', 'neighbourhood', 'suburb', 'commercial', 'retail']]],
        paint: {
          'fill-color': '#0A101B',
          'fill-opacity': 0.85,
        },
      },
      {
        id: 'landuse-industrial',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['industrial', 'railway', 'hospital', 'school', 'university']]],
        paint: {
          'fill-color': '#0D1422',
          'fill-opacity': 0.75,
        },
      },
      // Parks, green corridors, Stadspark, Tapijn, Frontenpark, Sint-Pietersberg
      {
        id: 'landcover-wood-grass',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landcover',
        filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass', 'farmland', 'wetland']]],
        paint: {
          'fill-color': [
            'match',
            ['get', 'class'],
            'wood',
            '#0B1E1D',
            'grass',
            '#0C2221',
            '#09181A',
          ],
          'fill-opacity': 0.85,
        },
      },
      {
        id: 'parks',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'park',
        paint: {
          'fill-color': '#0E2926',
          'fill-opacity': 0.78,
        },
      },
      {
        id: 'landuse-plaza',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['pedestrian', 'pitch', 'cemetery', 'stadium']]],
        paint: {
          'fill-color': '#101827',
          'fill-opacity': 0.7,
        },
      },
      // The Maas River, Julianakanaal, Jeker & Bassin
      {
        id: 'waterway-streams',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        paint: {
          'line-color': '#0E2F54',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.2, 16, 4.2],
          'line-opacity': 0.9,
        },
      },
      {
        id: 'water-fill',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        paint: {
          'fill-color': '#081B33',
          'fill-opacity': 1,
        },
      },
      {
        id: 'water-shoreline-glow',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'water',
        paint: {
          'line-color': '#1D4E7A',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.8, 16, 2.1],
          'line-opacity': 0.72,
          'line-blur': 0.6,
        },
      },
      // Rail corridors (Maastricht Centraal, Noord, Randwyck)
      {
        id: 'rail-tracks',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'rail'],
        paint: {
          'line-color': '#385273',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.9, 16, 2.2],
          'line-dasharray': [4, 2],
          'line-opacity': 0.75,
        },
      },
      // Pedestrian squares & historic paths (Vrijthof, Markt, Wyck alleys)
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
        paint: {
          'line-color': '#162235',
          'line-width': ['interpolate', ['linear'], ['zoom'], 13.5, 0.6, 17, 2.2],
          'line-opacity': 0.75,
        },
      },
      // Minor & residential streets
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
        minzoom: 12.5,
        paint: {
          'line-color': '#1C2B42',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12.5, 0.7, 15, 2.0, 17.5, 5.2],
          'line-opacity': 0.9,
        },
      },
      // Secondary & tertiary arterials — subtle cool cyan illumination
      {
        id: 'road-secondary-glow',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['!=', ['get', 'brunnel'], 'bridge'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
          ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]],
        ],
        paint: {
          'line-color': '#0EA5E9',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.5, 15, 5.5, 17.5, 11],
          'line-blur': 3,
          'line-opacity': 0.14,
        },
      },
      {
        id: 'road-secondary-core',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['!=', ['get', 'brunnel'], 'bridge'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
          ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]],
        ],
        paint: {
          'line-color': '#2B5B7C',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.8, 15, 2.4, 17.5, 6.0],
          'line-opacity': 0.92,
        },
      },
      // Primary arteries — crisp cyan-silver threads
      {
        id: 'road-primary-glow',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['!=', ['get', 'brunnel'], 'bridge'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
          ['==', ['get', 'class'], 'primary'],
        ],
        paint: {
          'line-color': '#22D3EE',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2.2, 15, 7.2, 17.5, 13],
          'line-blur': 3.5,
          'line-opacity': 0.18,
        },
      },
      {
        id: 'road-primary-core',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['!=', ['get', 'brunnel'], 'bridge'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
          ['==', ['get', 'class'], 'primary'],
        ],
        paint: {
          'line-color': '#56B8D6',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.1, 15, 3.0, 17.5, 7.2],
          'line-opacity': 0.9,
        },
      },
      // Motorways & trunk routes (A2, N278, Noorderbrug corridor) — warm amber glow
      {
        id: 'road-motorway-glow',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['!=', ['get', 'brunnel'], 'bridge'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
          ['in', ['get', 'class'], ['literal', ['motorway', 'trunk']]],
        ],
        paint: {
          'line-color': '#F59E0B',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3.0, 15, 9.0, 17.5, 15],
          'line-blur': 4,
          'line-opacity': 0.18,
        },
      },
      {
        id: 'road-motorway-core',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['!=', ['get', 'brunnel'], 'bridge'],
          ['!=', ['get', 'brunnel'], 'tunnel'],
          ['in', ['get', 'class'], ['literal', ['motorway', 'trunk']]],
        ],
        paint: {
          'line-color': '#D99B4E',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.4, 15, 3.6, 17.5, 8.2],
          'line-opacity': 0.9,
        },
      },
      // Tunnels (A2 Willem-Alexander Tunnel & Maasboulevard) — refined underground corridor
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
          'line-color': '#C08A45',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.9, 16, 2.0],
          'line-dasharray': [4, 3],
          'line-opacity': 0.36,
        },
      },
      // Iconic Bridges over the Maas (Sint Servaasbrug, Hoge Brug, Wilhelminabrug, Kennedybrug, Noorderbrug)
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
          'line-color': '#061121',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 3.0, 15, 6.8, 17.5, 13],
          'line-opacity': 0.95,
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
            ['motorway', 'trunk'],
            '#E6A957',
            ['primary', 'secondary'],
            '#67D4F0',
            '#7FB3D5',
          ],
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.6, 15, 3.8, 17.5, 8.2],
          'line-opacity': 0.94,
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
          'line-color': '#64A9CF',
          'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.8, 15.5, 2.0, 17.5, 4.2],
          'line-opacity': 0.72,
        },
      },
      // 2D Building footprints & crisp architectural edge definition
      {
        id: 'building-footprint',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 12,
        paint: {
          'fill-color': '#111A2B',
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0.35, 13.2, 0.85],
        },
      },
      {
        id: BUILDINGS_OUTLINE_LAYER_ID,
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 13.5,
        paint: {
          'line-color': '#38BDF8',
          'line-width': ['interpolate', ['linear'], ['zoom'], 13.5, 0.4, 17, 1.0],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 13.5, 0.09, 16, 0.25],
        },
      },
      // Sculpted 3D Buildings (Real OSM / Dutch BAG footprints & available render_height)
      {
        id: BUILDINGS_3D_LAYER_ID,
        type: 'fill-extrusion',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 12.6,
        filter: ['!=', ['get', 'hide_3d'], true],
        paint: {
          'fill-extrusion-color': [
            'interpolate',
            ['linear'],
            ['coalesce', ['get', 'render_height'], 8],
            0,
            '#152136',
            10,
            '#1D2E4A',
            20,
            '#294166',
            35,
            '#385887',
            60,
            '#517BB0',
          ],
          'fill-extrusion-height': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12.6,
            0,
            13.4,
            ['coalesce', ['get', 'render_height'], 8],
          ],
          'fill-extrusion-base': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12.6,
            0,
            13.4,
            ['coalesce', ['get', 'render_min_height'], 0],
          ],
          'fill-extrusion-vertical-gradient': true,
          'fill-extrusion-opacity': 0.94,
        },
      },
      // Restrained Water Label (Maas)
      {
        id: 'water-label',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'water_name',
        minzoom: 12.5,
        layout: {
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12.5, 10, 16, 13],
          'text-letter-spacing': 0.28,
          'symbol-placement': 'line',
        },
        paint: {
          'text-color': '#5E9AC8',
          'text-halo-color': '#071528',
          'text-halo-width': 1.5,
          'text-opacity': 0.85,
        },
      },
      // Subtle Major Street Labels (only at street zoom, zero clutter)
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
          'text-color': '#94A3B8',
          'text-halo-color': '#070B13',
          'text-halo-width': 1.6,
          'text-opacity': 0.82,
        },
      },
      // Curated Neighborhood & District Labels (Binnenstad, Wyck, Céramique, Randwyck, Sint Pieter)
      {
        id: 'place-neighbourhood',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        filter: ['in', ['get', 'class'], ['literal', ['suburb', 'quarter', 'neighbourhood']]],
        minzoom: 12.5,
        maxzoom: 16.5,
        layout: {
          'text-field': ['upcase', ['get', 'name']],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12.5, 9.5, 15.5, 11],
          'text-letter-spacing': 0.16,
          'text-padding': 16,
        },
        paint: {
          'text-color': '#CBD5E1',
          'text-halo-color': '#070B13',
          'text-halo-width': 1.8,
          'text-opacity': 0.78,
        },
      },
      {
        id: 'place-city',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]],
        maxzoom: 13.6,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 10, 12, 13.5, 15],
          'text-letter-spacing': 0.1,
        },
        paint: {
          'text-color': '#F1F5F9',
          'text-halo-color': '#070B13',
          'text-halo-width': 2,
          'text-opacity': 0.9,
        },
      },
    ],
  };
}
