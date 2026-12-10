import type { StyleSpecification } from 'maplibre-gl';
import {
  BUILDINGS_3D_LAYER_ID,
  BUILDINGS_OUTLINE_LAYER_ID,
  BUILDINGS_SHADOW_LAYER_ID,
  createMaastrichtIllustratedStyle,
} from './maastrichtIllustrated';

/**
 * Golden Hour Illustrated Theme
 * Late-afternoon warm sunlit variation of Maastricht Illustrated with
 * honey-cream streets, dusty rose & warm terracotta rooftops, olive-sage parks,
 * and calm deep-turquoise Maas water.
 */
export function createGoldenHourStyle(): StyleSpecification {
  const base = createMaastrichtIllustratedStyle();

  return {
    ...base,
    name: 'Maastricht Golden Hour',
    light: {
      anchor: 'map',
      color: '#FFE9C6',
      intensity: 0.4,
      position: [1.45, 240, 44],
    },
    sky: {
      'sky-color': '#EED7C4',
      'horizon-color': '#FCE9D2',
      'fog-color': '#F5E4CF',
      'sky-horizon-blend': 0.55,
      'horizon-fog-blend': 0.7,
      'fog-ground-blend': 0.52,
    },
    layers: base.layers.map((layer) => {
      if (layer.id === 'background' && layer.type === 'background') {
        return { ...layer, paint: { 'background-color': '#F5E8D6' } };
      }
      if (layer.id === 'landuse-residential' && layer.type === 'fill') {
        return { ...layer, paint: { 'fill-color': '#F1E2CC', 'fill-opacity': 0.9 } };
      }
      if (layer.id === 'parks-fill' && layer.type === 'fill') {
        return { ...layer, paint: { 'fill-color': '#BDD2AA', 'fill-opacity': 0.94 } };
      }
      if (layer.id === 'water-fill' && layer.type === 'fill') {
        return { ...layer, paint: { 'fill-color': '#5CAAB4', 'fill-opacity': 1 } };
      }
      if (layer.id === 'water-edge-outer' && layer.type === 'line') {
        return {
          ...layer,
          paint: {
            ...layer.paint,
            'line-color': '#3E8490',
          },
        };
      }
      if (layer.id === 'road-main-core' && layer.type === 'line') {
        return {
          ...layer,
          paint: {
            ...layer.paint,
            'line-color': [
              'match',
              ['get', 'class'],
              ['motorway', 'trunk'],
              '#D47362',
              '#E18C7A',
            ],
          },
        };
      }
      if (layer.id === BUILDINGS_SHADOW_LAYER_ID && layer.type === 'fill') {
        return {
          ...layer,
          paint: {
            ...layer.paint,
            'fill-color': '#A88E76',
            'fill-translate': [4, 3.5],
          },
        };
      }
      if (layer.id === BUILDINGS_OUTLINE_LAYER_ID && layer.type === 'line') {
        return {
          ...layer,
          paint: {
            ...layer.paint,
            'line-color': '#B89B82',
          },
        };
      }
      if (layer.id === BUILDINGS_3D_LAYER_ID && layer.type === 'fill-extrusion') {
        return {
          ...layer,
          paint: {
            ...layer.paint,
            'fill-extrusion-color': [
              'case',
              ['>=', ['coalesce', ['get', 'render_height'], 8], 28],
              '#DCD0C3',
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
                '#C9735B',
                1,
                '#BE6854',
                '#D58D70',
              ],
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
                '#F7E6D0',
                1,
                '#F5DBB2',
                2,
                '#F0C5A8',
                3,
                '#F3D2B8',
                4,
                '#E0D5C8',
                5,
                '#D6886E',
                6,
                '#F6E0BE',
                '#EFCDB4',
              ],
            ],
          },
        };
      }
      return layer;
    }),
  };
}
