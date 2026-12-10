import type { StyleSpecification } from 'maplibre-gl';
import {
  BUILDINGS_3D_LAYER_ID,
  BUILDINGS_OUTLINE_LAYER_ID,
  OPENFREEMAP_GLYPHS_URL,
  OPENFREEMAP_PLANET_URL,
} from './maastrichtIllustrated';

/**
 * Paper Model (Architectural White) Theme
 * Gallery-grade architectural scale-model aesthetic: pure white & warm ivory
 * extruded buildings, crisp studio daylight shading, soft stone-gray roads,
 * refined cerulean Maas river, and whisper-clean typographic hierarchy.
 */
export function createArchitecturalWhiteStyle(): StyleSpecification {
  return {
    version: 8,
    name: 'Maastricht Live — Paper Model',
    glyphs: OPENFREEMAP_GLYPHS_URL,
    light: {
      anchor: 'map',
      color: '#FFFDF7',
      intensity: 0.68,
      position: [1.35, 155, 48],
    },
    sky: {
      'sky-color': '#DCE5EF',
      'horizon-color': '#F1F4F8',
      'fog-color': '#EAEEF3',
      'sky-horizon-blend': 0.55,
      'horizon-fog-blend': 0.75,
      'fog-ground-blend': 0.6,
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
          'background-color': '#ECEEEB',
        },
      },
      {
        id: 'landuse-urban',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['residential', 'commercial', 'retail', 'industrial', 'university', 'hospital']]],
        paint: {
          'fill-color': '#E6E9E5',
          'fill-opacity': 0.85,
        },
      },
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
            '#D4E0D8',
            'grass',
            '#DDE7E0',
            '#E3E9E2',
          ],
          'fill-opacity': 0.9,
        },
      },
      {
        id: 'parks',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'park',
        paint: {
          'fill-color': '#D0DFD6',
          'fill-opacity': 0.85,
        },
      },
      {
        id: 'landuse-plaza',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['pedestrian', 'pitch', 'stadium']]],
        paint: {
          'fill-color': '#E2E4E0',
          'fill-opacity': 0.85,
        },
      },
      // Refined cerulean-slate Maas River & Jeker
      {
        id: 'waterway-streams',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        paint: {
          'line-color': '#7BAAD0',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.2, 16, 4.0],
        },
      },
      {
        id: 'water-fill',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        paint: {
          'fill-color': '#8CB8DA',
          'fill-opacity': 1,
        },
      },
      {
        id: 'water-shoreline',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'water',
        paint: {
          'line-color': '#6495BD',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.8, 16, 1.8],
          'line-opacity': 0.78,
        },
      },
      // Rail tracks
      {
        id: 'rail-tracks',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'rail'],
        paint: {
          'line-color': '#94A3B8',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.8, 16, 1.9],
          'line-dasharray': [4, 2],
          'line-opacity': 0.8,
        },
      },
      // Soft architectural gray road network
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
          'line-color': '#D8DCE2',
          'line-width': ['interpolate', ['linear'], ['zoom'], 13.5, 0.6, 17, 2.0],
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
        minzoom: 12.5,
        paint: {
          'line-color': '#CFD5DD',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12.5, 0.7, 15, 2.2, 17.5, 5.2],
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
        paint: {
          'line-color': '#BCC4CE',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.8, 15, 2.8, 17.5, 6.4],
        },
      },
      {
        id: 'road-primary',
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
          'line-color': '#A4B0BF',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.1, 15, 3.4, 17.5, 7.6],
        },
      },
      {
        id: 'road-motorway',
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
          'line-color': '#8C99AB',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.5, 15, 4.0, 17.5, 8.6],
        },
      },
      {
        id: 'road-tunnels',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'brunnel'], 'tunnel'],
        paint: {
          'line-color': '#94A3B8',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.4, 16, 3.4],
          'line-dasharray': [3, 2],
          'line-opacity': 0.55,
        },
      },
      // Architectural white-stone bridges spanning the blue Maas
      {
        id: 'bridges-shadow',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'brunnel'], 'bridge'],
        paint: {
          'line-color': '#64748B',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 3.2, 15, 7.2, 17.5, 13.5],
          'line-opacity': 0.55,
        },
      },
      {
        id: 'bridges-deck',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'brunnel'], 'bridge'],
        paint: {
          'line-color': '#FFFFFF',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 2.0, 15, 4.8, 17.5, 9.6],
          'line-opacity': 0.98,
        },
      },
      // Building footprints & crisp architectural model outlines
      {
        id: 'building-footprint',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 12,
        paint: {
          'fill-color': '#F2F0EB',
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0.45, 13.2, 0.92],
        },
      },
      {
        id: BUILDINGS_OUTLINE_LAYER_ID,
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 13.5,
        paint: {
          'line-color': '#B8C1CC',
          'line-width': ['interpolate', ['linear'], ['zoom'], 13.5, 0.45, 17, 1.0],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 13.5, 0.35, 16, 0.65],
        },
      },
      // Ivory & Pure White Sculpted 3D Architectural Maquette Buildings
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
            '#F4F2EC',
            12,
            '#F9F8F4',
            25,
            '#FCFBF8',
            45,
            '#FFFFFF',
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
          'fill-extrusion-opacity': 0.96,
        },
      },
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
          'text-color': '#2B5B84',
          'text-halo-color': '#B6D3EA',
          'text-halo-width': 1.4,
        },
      },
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
          'symbol-spacing': 360,
        },
        paint: {
          'text-color': '#475569',
          'text-halo-color': '#F8FAFC',
          'text-halo-width': 1.6,
        },
      },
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
          'text-color': '#334155',
          'text-halo-color': '#FFFFFF',
          'text-halo-width': 2.0,
          'text-opacity': 0.85,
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
          'text-color': '#0F172A',
          'text-halo-color': '#FFFFFF',
          'text-halo-width': 2.2,
        },
      },
    ],
  };
}
