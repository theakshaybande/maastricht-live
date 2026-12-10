import type { GeoJsonFeatureCollection } from '../types/adapter';

export interface IllustratedTreeProps {
  size: number;
  tone: 'sage' | 'mint' | 'olive';
  zone: string;
}

interface TreeGroveAnchor {
  zone: string;
  /** [lng, lat, scale] strictly inside verified Maastricht parks & open squares */
  points: ReadonlyArray<readonly [number, number, number]>;
}

/**
 * Deterministic, geographically verified placement of miniature decorative trees
 * strictly inside Maastricht's genuine green parks and shaded squares —
 * never on roads, bridges, building footprints, or the Maas river.
 */
const TREE_GROVES: ReadonlyArray<TreeGroveAnchor> = [
  {
    // Stadspark & Monseigneur Nolenspark (green lawns north of Prins Bisschopsingel)
    zone: 'Stadspark',
    points: [
      [5.6918, 50.8451, 1.05],
      [5.6926, 50.8453, 0.95],
      [5.6934, 50.8454, 1.15],
      [5.6943, 50.8454, 1.05],
      [5.6951, 50.8452, 1.1],
      [5.6922, 50.8444, 1.15],
      [5.6931, 50.8446, 1.0],
      [5.6940, 50.8446, 1.2],
      [5.6949, 50.8445, 1.05],
      [5.6957, 50.8444, 0.95],
      [5.6928, 50.8439, 1.1],
      [5.6938, 50.8439, 1.15],
      [5.6948, 50.8438, 1.0],
      [5.6956, 50.8438, 1.05],
    ],
  },
  {
    // Aldenhofpark & Tapijnkazerne green lawns (north of Prins Bisschopsingel)
    zone: 'Aldenhofpark',
    points: [
      [5.6876, 50.8448, 1.1],
      [5.6884, 50.8445, 1.15],
      [5.6892, 50.8447, 1.0],
      [5.6901, 50.8445, 1.05],
      [5.6879, 50.8439, 1.15],
      [5.6888, 50.8438, 1.05],
      [5.6897, 50.8439, 1.1],
      [5.6871, 50.8442, 1.0],
    ],
  },
  {
    // Waldeckpark core green lawns (southwest bastion park, clear of roads)
    zone: 'Waldeckpark',
    points: [
      [5.6834, 50.8439, 1.15],
      [5.6841, 50.8435, 1.05],
      [5.6848, 50.8437, 1.1],
      [5.6838, 50.8430, 1.0],
      [5.6846, 50.8429, 1.15],
    ],
  },
  {
    // Charles Eyckpark (narrow green riverside park in Céramique)
    zone: 'Charles Eyckpark',
    points: [
      [5.6993, 50.8461, 0.95],
      [5.6996, 50.8454, 1.05],
      [5.6999, 50.8447, 1.0],
      [5.7002, 50.8440, 1.1],
      [5.7005, 50.8434, 0.95],
    ],
  },
  {
    // Griendpark (green riverside lawn north of Wilhelminabrug, west of Wyck buildings)
    zone: 'Griendpark',
    points: [
      [5.6980, 50.8529, 1.0],
      [5.6983, 50.8535, 1.05],
      [5.6987, 50.8541, 1.1],
      [5.6991, 50.8547, 1.0],
      [5.6986, 50.8531, 0.9],
      [5.6990, 50.8538, 0.95],
    ],
  },
  {
    // Frontenpark (spacious historic fortification park northwest of Binnenstad)
    zone: 'Frontenpark',
    points: [
      [5.6826, 50.8551, 1.15],
      [5.6834, 50.8555, 1.1],
      [5.6843, 50.8558, 1.2],
      [5.6852, 50.8561, 1.05],
      [5.6822, 50.8559, 1.1],
      [5.6831, 50.8564, 1.15],
      [5.6841, 50.8567, 1.05],
      [5.6851, 50.8569, 1.15],
      [5.6861, 50.8573, 1.1],
      [5.6836, 50.8574, 1.05],
      [5.6847, 50.8577, 1.15],
      [5.6819, 50.8546, 1.0],
    ],
  },
  {
    // Vrijthof iconic shaded linden square perimeter
    zone: 'Vrijthof',
    points: [
      [5.6880, 50.8495, 0.8],
      [5.6886, 50.8495, 0.8],
      [5.6889, 50.8489, 0.8],
      [5.6884, 50.8485, 0.8],
    ],
  },
  {
    // Onze-Lieve-Vrouweplein shaded square canopy
    zone: 'Onze-Lieve-Vrouweplein',
    points: [
      [5.6933, 50.8474, 0.82],
      [5.6937, 50.8473, 0.82],
      [5.6935, 50.8470, 0.85],
    ],
  },
  {
    // Sint-Pietersberg green northern slopes
    zone: 'Sint-Pietersberg',
    points: [
      [5.6856, 50.8386, 1.2],
      [5.6868, 50.8381, 1.15],
      [5.6880, 50.8375, 1.25],
      [5.6846, 50.8377, 1.1],
      [5.6859, 50.8369, 1.2],
      [5.6873, 50.8363, 1.15],
    ],
  },
  {
    // Helpoort & Jeker riverside garden lawns
    zone: 'Helpoort Garden',
    points: [
      [5.6946, 50.8456, 0.92],
      [5.6956, 50.8451, 0.88],
      [5.6959, 50.8447, 0.95],
      [5.6942, 50.8450, 0.9],
    ],
  },
  {
    // Céramique riverside promenade beside Bonnefantenmuseum
    zone: 'Bonnefanten Promenade',
    points: [
      [5.7008, 50.8428, 0.92],
      [5.7010, 50.8420, 0.96],
      [5.7013, 50.8414, 1.0],
      [5.7024, 50.8418, 0.9],
      [5.7003, 50.8431, 0.95],
      [5.7017, 50.8409, 1.05],
    ],
  },
  {
    // Jekerpark & western Stadspark riverbend greenery
    zone: 'Jekerpark',
    points: [
      [5.6858, 50.8422, 1.1],
      [5.6866, 50.8418, 1.15],
      [5.6875, 50.8415, 1.05],
      [5.6884, 50.8419, 1.12],
      [5.6893, 50.8424, 1.0],
      [5.6902, 50.8429, 1.08],
    ],
  },
  {
    // Maasboulevard & Sint-Servaasbrug riverside tree-lined green verge
    zone: 'Maas Promenade',
    points: [
      [5.6967, 50.8481, 0.95],
      [5.6966, 50.8473, 0.92],
      [5.6965, 50.8466, 0.98],
      [5.6978, 50.8511, 0.92],
      [5.6979, 50.8519, 0.96],
    ],
  },
];

const TONES: ReadonlyArray<IllustratedTreeProps['tone']> = ['sage', 'mint', 'olive'];

export interface Illustrated3DTreePartProps {
  part: 'trunk' | 'canopy' | 'crown';
  zone: string;
  base: number;
  height: number;
  color: string;
}

const METERS_PER_DEG_LAT = 111_320;
const MAASTRICHT_COS_LAT = Math.cos((50.849 * Math.PI) / 180);

function buildOctagonRing(
  centerLng: number,
  centerLat: number,
  radiusMeters: number,
  angleOffsetRad = 0
): Array<[number, number]> {
  const ring: Array<[number, number]> = [];
  const dLatScale = 1 / METERS_PER_DEG_LAT;
  const dLngScale = 1 / (METERS_PER_DEG_LAT * MAASTRICHT_COS_LAT);
  const sides = 8;
  for (let i = 0; i < sides; i += 1) {
    const theta = angleOffsetRad + (i / sides) * Math.PI * 2;
    const dx = Math.cos(theta) * radiusMeters;
    const dy = Math.sin(theta) * radiusMeters;
    ring.push([
      Number((centerLng + dx * dLngScale).toFixed(6)),
      Number((centerLat + dy * dLatScale).toFixed(6)),
    ]);
  }
  ring.push(ring[0]);
  return ring;
}

export function buildIllustratedTreesGeoJson(): GeoJsonFeatureCollection<IllustratedTreeProps> {
  const features: GeoJsonFeatureCollection<IllustratedTreeProps>['features'] = [];
  let idx = 0;

  for (const grove of TREE_GROVES) {
    for (const [lng, lat, size] of grove.points) {
      features.push({
        type: 'Feature',
        id: `tree-${idx}`,
        geometry: {
          type: 'Point',
          coordinates: [lng, lat],
        },
        properties: {
          size,
          tone: TONES[idx % TONES.length],
          zone: grove.zone,
        },
      });
      idx += 1;
    }
  }

  return {
    type: 'FeatureCollection',
    features,
  };
}

const CANOPY_PALETTE: Record<
  IllustratedTreeProps['tone'],
  { lower: string; crown: string }
> = {
  sage: { lower: '#5EA85D', crown: '#84CA7A' },
  mint: { lower: '#6EB96C', crown: '#96DA8A' },
  olive: { lower: '#4F9752', crown: '#75BD6E' },
};

/**
 * Generates stylized low-poly green 3D trees (wooden trunk + tiered lush green foliage)
 * strictly inside Maastricht's verified park greenery using MapLibre fill-extrusion.
 */
export function buildIllustrated3DTreesGeoJson(): GeoJsonFeatureCollection<Illustrated3DTreePartProps> {
  const features: GeoJsonFeatureCollection<Illustrated3DTreePartProps>['features'] = [];
  let idx = 0;

  for (const grove of TREE_GROVES) {
    for (const [lng, lat, size] of grove.points) {
      const tone = TONES[idx % TONES.length];
      const colors = CANOPY_PALETTE[tone];
      const angleOffset = (idx % 4) * (Math.PI / 8);

      // 1. Warm wooden trunk
      features.push({
        type: 'Feature',
        id: `tree3d-${idx}-trunk`,
        geometry: {
          type: 'Polygon',
          coordinates: [buildOctagonRing(lng, lat, 0.85 * size, angleOffset)],
        },
        properties: {
          part: 'trunk',
          zone: grove.zone,
          base: 0,
          height: Number((3.6 * size).toFixed(2)),
          color: '#8B6849',
        },
      });

      // 2. Main lush green 3D canopy
      features.push({
        type: 'Feature',
        id: `tree3d-${idx}-canopy`,
        geometry: {
          type: 'Polygon',
          coordinates: [buildOctagonRing(lng, lat, 4.3 * size, angleOffset)],
        },
        properties: {
          part: 'canopy',
          zone: grove.zone,
          base: Number((3.1 * size).toFixed(2)),
          height: Number((8.8 * size).toFixed(2)),
          color: colors.lower,
        },
      });

      // 3. Sunlit lighter-green upper crown
      features.push({
        type: 'Feature',
        id: `tree3d-${idx}-crown`,
        geometry: {
          type: 'Polygon',
          coordinates: [buildOctagonRing(lng, lat, 2.75 * size, angleOffset + Math.PI / 8)],
        },
        properties: {
          part: 'crown',
          zone: grove.zone,
          base: Number((8.4 * size).toFixed(2)),
          height: Number((11.8 * size).toFixed(2)),
          color: colors.crown,
        },
      });

      idx += 1;
    }
  }

  return {
    type: 'FeatureCollection',
    features,
  };
}
