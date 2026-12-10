import type { StyleSpecification } from 'maplibre-gl';
import {
  BUILDINGS_3D_LAYER_ID,
  BUILDINGS_OUTLINE_LAYER_ID,
  OPENFREEMAP_GLYPHS_URL,
  OPENFREEMAP_PLANET_URL,
} from './midnightCity';

/**
 * Genuine Dutch Government 8cm High-Resolution Aerial Orthoimagery (PDOK Luchtfoto HR).
 * Licensed under CC BY 4.0 (© Kadaster / PDOK), CORS-enabled, zero API keys required.
 */
export const PDOK_LUCHTFOTO_HR_TILES =
  'https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg';

/**
 * Satellite Theme
 * Genuine PDOK Luchtfoto HR aerial photography of Maastricht paired with
 * subtle vector backdrop outside Dutch borders, optional translucent 3D building
 * overlays, and clean haloed district labels.
 */
export function createSatelliteStyle(): StyleSpecification {
  return {
    version: 8,
    name: 'Maastricht Live — Satellite (PDOK Luchtfoto HR)',
    glyphs: OPENFREEMAP_GLYPHS_URL,
    light: {
      anchor: 'map',
      color: '#FFFFFF',
      intensity: 0.45,
      position: [1.4, 195, 45],
    },
    sky: {
      'sky-color': '#08111F',
      'horizon-color': '#18283F',
      'fog-color': '#0E1A2B',
      'sky-horizon-blend': 0.55,
      'horizon-fog-blend': 0.7,
      'fog-ground-blend': 0.5,
    },
    sources: {
      'pdok-luchtfoto': {
        type: 'raster',
        tiles: [PDOK_LUCHTFOTO_HR_TILES],
        tileSize: 256,
        minzoom: 6,
        maxzoom: 19,
        attribution: '© Kadaster / PDOK Luchtfoto HR',
      },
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
          'background-color': '#09101A',
        },
      },
      // Subtle vector fallback outside Dutch national boundary (e.g. Lanaken BE)
      {
        id: 'fallback-water',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        paint: {
          'fill-color': '#0C2138',
        },
      },
      // Genuine Dutch Government 8cm Aerial Imagery
      {
        id: 'pdok-satellite-imagery',
        type: 'raster',
        source: 'pdok-luchtfoto',
        paint: {
          'raster-opacity': 1,
          'raster-saturation': -0.05,
          'raster-contrast': 0.06,
          'raster-fade-duration': 200,
        },
      },
      // Optional Architectural 3D Building Glass Overlays over Satellite Imagery
      {
        id: BUILDINGS_OUTLINE_LAYER_ID,
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 14,
        paint: {
          'line-color': '#38BDF8',
          'line-width': 0.7,
          'line-opacity': 0.25,
        },
      },
      {
        id: BUILDINGS_3D_LAYER_ID,
        type: 'fill-extrusion',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 13.2,
        filter: ['!=', ['get', 'hide_3d'], true],
        paint: {
          'fill-extrusion-color': '#DCEEFF',
          'fill-extrusion-height': [
            'interpolate',
            ['linear'],
            ['zoom'],
            13.2,
            0,
            14.0,
            ['coalesce', ['get', 'render_height'], 8],
          ],
          'fill-extrusion-base': [
            'interpolate',
            ['linear'],
            ['zoom'],
            13.2,
            0,
            14.0,
            ['coalesce', ['get', 'render_min_height'], 0],
          ],
          'fill-extrusion-vertical-gradient': true,
          'fill-extrusion-opacity': 0.34,
        },
      },
      // High-legibility labels over aerial photography
      {
        id: 'water-label',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'water_name',
        minzoom: 12.5,
        layout: {
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Bold'],
          'text-size': 11.5,
          'text-letter-spacing': 0.24,
          'symbol-placement': 'line',
        },
        paint: {
          'text-color': '#BAE6FD',
          'text-halo-color': 'rgba(7, 11, 19, 0.85)',
          'text-halo-width': 2.0,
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
          'text-size': 10.5,
          'text-letter-spacing': 0.16,
          'text-padding': 16,
        },
        paint: {
          'text-color': '#FFFFFF',
          'text-halo-color': 'rgba(7, 11, 19, 0.88)',
          'text-halo-width': 2.2,
        },
      },
    ],
  };
}
