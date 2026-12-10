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
    ],
  },
];

const TONES: ReadonlyArray<IllustratedTreeProps['tone']> = ['sage', 'mint', 'olive'];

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
