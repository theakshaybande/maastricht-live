import type { MapStyleDefinition, MapThemeId } from '../types/map';
import { createArchitecturalWhiteStyle } from './styles/architecturalWhite';
import { createGoldenHourStyle } from './styles/goldenHour';
import { createMaastrichtIllustratedStyle } from './styles/maastrichtIllustrated';

export const MAP_STYLES: ReadonlyArray<MapStyleDefinition> = [
  {
    id: 'maastricht-illustrated',
    name: 'Maastricht Illustrated',
    shortLabel: 'Illustrated',
    description:
      'Sunlit illustrated miniature city with pastel & terracotta architecture, sage parks, and a turquoise Maas.',
    uiSurface: 'light',
    supports3DBuildings: true,
    attribution: '© OpenFreeMap · © OpenStreetMap contributors',
    attributionUrl: 'https://www.openstreetmap.org/copyright',
    provider: 'OpenFreeMap / OpenStreetMap (Dutch BAG footprints)',
    buildStyle: createMaastrichtIllustratedStyle,
  },
  {
    id: 'golden-hour',
    name: 'Golden Hour',
    shortLabel: 'Golden',
    description:
      'Late-afternoon warm honey sunlight with dusty terracotta roofs, olive-sage parks, and serene teal water.',
    uiSurface: 'light',
    supports3DBuildings: true,
    attribution: '© OpenFreeMap · © OpenStreetMap contributors',
    attributionUrl: 'https://www.openstreetmap.org/copyright',
    provider: 'OpenFreeMap / OpenStreetMap (Dutch BAG footprints)',
    buildStyle: createGoldenHourStyle,
  },
  {
    id: 'paper-model',
    name: 'Paper Model',
    shortLabel: 'Paper',
    description:
      'Clean ivory architectural scale-model aesthetic with soft stone streets and cerulean Maas river.',
    uiSurface: 'light',
    supports3DBuildings: true,
    attribution: '© OpenFreeMap · © OpenStreetMap contributors',
    attributionUrl: 'https://www.openstreetmap.org/copyright',
    provider: 'OpenFreeMap / OpenStreetMap (Dutch BAG footprints)',
    buildStyle: createArchitecturalWhiteStyle,
  },
];

export const DEFAULT_MAP_THEME: MapThemeId = 'maastricht-illustrated';

export function getMapStyleById(id: MapThemeId): MapStyleDefinition {
  return MAP_STYLES.find((style) => style.id === id) ?? MAP_STYLES[0];
}
