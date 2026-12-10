import type { LayerDefinition, LayerId, LayerVisibilityState } from '../types/layers';

export const LAYER_DEFINITIONS: ReadonlyArray<LayerDefinition> = [
  {
    id: 'live-buses',
    name: 'Live Buses',
    shortName: 'Buses',
    description: 'Real-time Arriva Limburg city & regional bus positions across Maastricht.',
    category: 'mobility',
    iconName: 'bus',
    availability: 'coming-soon',
    defaultEnabled: false,
    adapterId: 'live-buses',
    accentColor: '#06B6D4',
    plannedProvider: 'NDOV Loket / GTFS-RT',
    geojsonSpec: {
      sourceId: 'maastricht-layer-live-buses',
      geometryHint: 'Point',
      clusterRecommended: false,
      targetRefreshIntervalMs: 10_000,
    },
  },
  {
    id: 'trains',
    name: 'Trains',
    shortName: 'Trains',
    description: 'NS & Arriva rail movements serving Maastricht Centraal, Noord, and Randwyck.',
    category: 'mobility',
    iconName: 'train',
    availability: 'coming-soon',
    defaultEnabled: false,
    adapterId: 'trains',
    accentColor: '#10B981',
    plannedProvider: 'NS / ProRail Open Data',
    geojsonSpec: {
      sourceId: 'maastricht-layer-trains',
      geometryHint: 'Point',
      clusterRecommended: false,
      targetRefreshIntervalMs: 15_000,
    },
  },
  {
    id: 'traffic',
    name: 'Traffic',
    shortName: 'Traffic',
    description: 'Live arterial flow, bridge throughput, and A2 tunnel corridor conditions.',
    category: 'mobility',
    iconName: 'car',
    availability: 'coming-soon',
    defaultEnabled: false,
    adapterId: 'traffic',
    accentColor: '#F59E0B',
    plannedProvider: 'NDW Open Traffic Feed',
    geojsonSpec: {
      sourceId: 'maastricht-layer-traffic',
      geometryHint: 'LineString',
      clusterRecommended: false,
      targetRefreshIntervalMs: 60_000,
    },
  },
  {
    id: 'roadworks',
    name: 'Roadworks',
    shortName: 'Roadworks',
    description: 'Scheduled closures, bridge maintenance, and municipal detour zones.',
    category: 'mobility',
    iconName: 'construction',
    availability: 'coming-soon',
    defaultEnabled: false,
    adapterId: 'roadworks',
    accentColor: '#EF4444',
    plannedProvider: 'NDW Melvin',
    geojsonSpec: {
      sourceId: 'maastricht-layer-roadworks',
      geometryHint: 'Mixed',
      clusterRecommended: true,
      targetRefreshIntervalMs: 300_000,
    },
  },
  {
    id: 'aircraft',
    name: 'Aircraft',
    shortName: 'Aircraft',
    description: 'Regional airspace tracking around Maastricht Aachen Airport (MST/EHBK).',
    category: 'mobility',
    iconName: 'plane',
    availability: 'coming-soon',
    defaultEnabled: false,
    adapterId: 'aircraft',
    accentColor: '#38BDF8',
    plannedProvider: 'OpenSky ADS-B',
    geojsonSpec: {
      sourceId: 'maastricht-layer-aircraft',
      geometryHint: 'Point',
      clusterRecommended: false,
      targetRefreshIntervalMs: 10_000,
    },
  },
  {
    id: 'river-vessels',
    name: 'River Vessels',
    shortName: 'Maas Vessels',
    description: 'Inland commercial barges and passenger craft navigating the Maas & Julianakanaal.',
    category: 'mobility',
    iconName: 'ship',
    availability: 'coming-soon',
    defaultEnabled: false,
    adapterId: 'river-vessels',
    accentColor: '#22D3EE',
    plannedProvider: 'Rijkswaterstaat AIS',
    geojsonSpec: {
      sourceId: 'maastricht-layer-river-vessels',
      geometryHint: 'Point',
      clusterRecommended: false,
      targetRefreshIntervalMs: 30_000,
    },
  },
  {
    id: 'weather',
    name: 'Weather',
    shortName: 'Weather',
    description: 'Meteorological station readings, wind vectors, and precipitation radar.',
    category: 'environment',
    iconName: 'cloud-sun',
    availability: 'coming-soon',
    defaultEnabled: false,
    adapterId: 'weather',
    accentColor: '#60A5FA',
    plannedProvider: 'KNMI Open Data',
    geojsonSpec: {
      sourceId: 'maastricht-layer-weather',
      geometryHint: 'Point',
      clusterRecommended: false,
      targetRefreshIntervalMs: 300_000,
    },
  },
  {
    id: 'parking',
    name: 'Parking',
    shortName: 'Parking',
    description: 'Live municipal garage occupancy (Vrijthof, Mosae Forum, Sphinx, P+R Noord).',
    category: 'infrastructure',
    iconName: 'parking-square',
    availability: 'coming-soon',
    defaultEnabled: false,
    adapterId: 'parking',
    accentColor: '#34D399',
    plannedProvider: 'RDW Open Parking',
    geojsonSpec: {
      sourceId: 'maastricht-layer-parking',
      geometryHint: 'Point',
      clusterRecommended: true,
      targetRefreshIntervalMs: 60_000,
    },
  },
  {
    id: 'city-infrastructure',
    name: 'City Infrastructure',
    shortName: 'Infrastructure',
    description: 'Municipal assets, bridges, EV charging hubs, locks, and sensor boundaries.',
    category: 'infrastructure',
    iconName: 'building-2',
    availability: 'coming-soon',
    defaultEnabled: false,
    adapterId: 'city-infrastructure',
    accentColor: '#94A3B8',
    plannedProvider: 'PDOK / Gemeente Maastricht',
    geojsonSpec: {
      sourceId: 'maastricht-layer-city-infrastructure',
      geometryHint: 'Mixed',
      clusterRecommended: true,
      targetRefreshIntervalMs: 3_600_000,
    },
  },
];

export function createInitialLayerVisibility(): LayerVisibilityState {
  return LAYER_DEFINITIONS.reduce((acc, layer) => {
    acc[layer.id] = layer.defaultEnabled;
    return acc;
  }, {} as LayerVisibilityState);
}

export function getLayerById(id: LayerId): LayerDefinition | undefined {
  return LAYER_DEFINITIONS.find((layer) => layer.id === id);
}

export function toggleLayerVisibility(
  current: LayerVisibilityState,
  id: LayerId
): LayerVisibilityState {
  return {
    ...current,
    [id]: !current[id],
  };
}
