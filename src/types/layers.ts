export type LayerId =
  | 'live-buses'
  | 'trains'
  | 'traffic'
  | 'roadworks'
  | 'aircraft'
  | 'river-vessels'
  | 'weather'
  | 'parking'
  | 'city-infrastructure';

export type LayerCategory = 'mobility' | 'environment' | 'infrastructure';

export type LayerAvailability = 'live' | 'coming-soon' | 'degraded' | 'offline';

export type GeoJsonGeometryHint = 'Point' | 'LineString' | 'Polygon' | 'Mixed';

export interface LayerDefinition {
  id: LayerId;
  name: string;
  shortName: string;
  description: string;
  category: LayerCategory;
  iconName:
    | 'bus'
    | 'train'
    | 'car'
    | 'construction'
    | 'plane'
    | 'ship'
    | 'cloud-sun'
    | 'parking-square'
    | 'building-2';
  availability: LayerAvailability;
  defaultEnabled: boolean;
  adapterId: LayerId;
  accentColor: string;
  plannedProvider: string;
  geojsonSpec: {
    sourceId: string;
    geometryHint: GeoJsonGeometryHint;
    clusterRecommended: boolean;
    targetRefreshIntervalMs: number;
  };
}

export type LayerVisibilityState = Record<LayerId, boolean>;
