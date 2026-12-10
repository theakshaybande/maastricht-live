import type { GeoJsonFeatureCollection } from '../types/adapter';
import type { MapThemeId } from '../types/map';

export const LANDMARKS_3D_SOURCE_ID = 'maastricht-landmarks-3d-source';
export const LANDMARKS_3D_SHADOW_LAYER_ID = 'maastricht-landmarks-3d-shadow';
export const LANDMARKS_3D_EXTRUSION_LAYER_ID = 'maastricht-landmarks-3d-extrusion';

export interface Landmark3DPartProps {
  landmarkId: string;
  name: string;
  part: string;
  base: number;
  height: number;
  color: string;
  isShadowBase: boolean;
}

interface LandmarkPalette {
  limestone: string;
  marlstone: string;
  terracotta: string;
  redTower: string;
  brick: string;
  slate: string;
  zinc: string;
  steel: string;
  bridgeStone: string;
  bridgeDeck: string;
  glass: string;
  goldAccent: string;
  plaza: string;
  plazaAccent: string;
}

const THEME_PALETTES: Record<MapThemeId, LandmarkPalette> = {
  'maastricht-illustrated': {
    limestone: '#F4ECDD',
    marlstone: '#EFE0C4',
    terracotta: '#CE7359',
    redTower: '#B84B3C',
    brick: '#C97B60',
    slate: '#5D6C78',
    zinc: '#A9B6BF',
    steel: '#DCE4E8',
    bridgeStone: '#D9C9B2',
    bridgeDeck: '#F7F0E3',
    glass: '#9ECFD6',
    goldAccent: '#DFA95C',
    plaza: '#EDE2CC',
    plazaAccent: '#DFCFAF',
  },
  'golden-hour': {
    limestone: '#F2E4CB',
    marlstone: '#EAD5B0',
    terracotta: '#C6664B',
    redTower: '#AD4232',
    brick: '#BE6E50',
    slate: '#5B626B',
    zinc: '#B5B4AE',
    steel: '#E5DDD0',
    bridgeStone: '#D4BE9E',
    bridgeDeck: '#F6E8D0',
    glass: '#94BDC2',
    goldAccent: '#E4A84E',
    plaza: '#E9D9BB',
    plazaAccent: '#DAC59E',
  },
  'paper-model': {
    limestone: '#FAF8F3',
    marlstone: '#F1EDE4',
    terracotta: '#D4B9A6',
    redTower: '#C49A8A',
    brick: '#DFCFC2',
    slate: '#8B959E',
    zinc: '#CFD6DC',
    steel: '#ECEFF2',
    bridgeStone: '#E4DFD5',
    bridgeDeck: '#FDFBF7',
    glass: '#BDD5DF',
    goldAccent: '#D8C299',
    plaza: '#EFECE5',
    plazaAccent: '#E2DDD2',
  },
};

const METERS_PER_DEG_LAT = 111_132;
const METERS_PER_DEG_LNG = 70_288; // cos(50.85 deg) * 111320

function offsetLngLat(
  centerLng: number,
  centerLat: number,
  eastM: number,
  northM: number
): [number, number] {
  return [
    centerLng + eastM / METERS_PER_DEG_LNG,
    centerLat + northM / METERS_PER_DEG_LAT,
  ];
}

/**
 * Creates a rotated rectangular footprint polygon centered at (centerLng, centerLat)
 * with local offset (localX, localY) in meters, width/depth in meters, and clockwise rotation in degrees.
 */
function rectPoly(
  centerLng: number,
  centerLat: number,
  localX: number,
  localY: number,
  widthM: number,
  depthM: number,
  rotDeg = 0
): [number, number][] {
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = widthM / 2;
  const hd = depthM / 2;

  const corners: [number, number][] = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
    [-hw, -hd],
  ];

  return corners.map(([cx, cy]) => {
    const px = localX + cx;
    const py = localY + cy;
    const east = px * cos + py * sin;
    const north = -px * sin + py * cos;
    return offsetLngLat(centerLng, centerLat, east, north);
  });
}

/**
 * Creates a circular or octagonal footprint polygon in meters (for domes, medieval turrets, and cupolas).
 */
function circlePoly(
  centerLng: number,
  centerLat: number,
  localX: number,
  localY: number,
  radiusM: number,
  sides = 12,
  rotDeg = 0
): [number, number][] {
  const radRot = (rotDeg * Math.PI) / 180;
  const cosR = Math.cos(radRot);
  const sinR = Math.sin(radRot);
  const ring: [number, number][] = [];

  for (let i = 0; i <= sides; i++) {
    const angle = (i / sides) * Math.PI * 2;
    const px = localX + Math.cos(angle) * radiusM;
    const py = localY + Math.sin(angle) * radiusM;
    const east = px * cosR + py * sinR;
    const north = -px * sinR + py * cosR;
    ring.push(offsetLngLat(centerLng, centerLat, east, north));
  }

  return ring;
}

type FeatureList = GeoJsonFeatureCollection<Landmark3DPartProps>['features'];

function pushPart(
  list: FeatureList,
  id: string,
  landmarkId: string,
  name: string,
  part: string,
  ring: [number, number][],
  base: number,
  height: number,
  color: string,
  isShadowBase = false
): void {
  list.push({
    type: 'Feature',
    id,
    geometry: {
      type: 'Polygon',
      coordinates: [ring],
    },
    properties: {
      landmarkId,
      name,
      part,
      base,
      height,
      color,
      isShadowBase,
    },
  });
}

/**
 * Builds stylized, illustrative 3D landmark extrusions anchored to verified
 * OpenStreetMap coordinates for Maastricht's 11 featured landmarks across all
 * 3 visual themes. These are simplified illustrative silhouettes, not measured
 * architectural CAD or 3DBAG models.
 */
export function buildMaastricht3DLandmarksGeoJson(
  themeId: MapThemeId = 'maastricht-illustrated'
): GeoJsonFeatureCollection<Landmark3DPartProps> {
  const p = THEME_PALETTES[themeId] ?? THEME_PALETTES['maastricht-illustrated'];
  const features: FeatureList = [];

  // =========================================================================
  // 1. SINT SERVAASBRUG (13th-century stone arch bridge across the Maas)
  // Verified OSM relation/9168318 midpoint: 50.84942 N, 5.69595 E
  // =========================================================================
  {
    const id = 'sint-servaasbrug';
    const name = 'Sint Servaasbrug';
    const lng = 5.69595;
    const lat = 50.84942;
    const rot = 6;

    // 7 iconic river piers rising out of the turquoise Maas
    const pierXs = [-66, -44, -22, 0, 22, 44, 66];
    pierXs.forEach((px, idx) => {
      pushPart(
        features,
        `${id}-pier-${idx}`,
        id,
        name,
        'stone-pier',
        rectPoly(lng, lat, px, 0, 5.2, 14.5, rot),
        0,
        8.5,
        p.bridgeStone,
        true
      );
      // Cutwater pointed pier noses facing upstream & downstream
      pushPart(
        features,
        `${id}-cutwater-${idx}`,
        id,
        name,
        'pier-cutwater',
        circlePoly(lng, lat, px, -7.2, 2.6, 6, rot),
        0,
        7.2,
        p.marlstone
      );
    });

    // Raised stone arches between piers (open arch clearance underneath!)
    for (let i = 0; i < pierXs.length - 1; i++) {
      const midX = (pierXs[i] + pierXs[i + 1]) / 2;
      pushPart(
        features,
        `${id}-arch-crown-${i}`,
        id,
        name,
        'stone-arch',
        rectPoly(lng, lat, midX, 0, 17.5, 11.2, rot),
        5.8,
        8.8,
        p.bridgeStone
      );
    }

    // Continuous sunlit limestone roadway deck + low stone parapet rails
    pushPart(
      features,
      `${id}-deck`,
      id,
      name,
      'bridge-deck',
      rectPoly(lng, lat, 0, 0, 152, 11.4, rot),
      8.5,
      10.2,
      p.bridgeDeck
    );
    pushPart(
      features,
      `${id}-parapet-n`,
      id,
      name,
      'parapet',
      rectPoly(lng, lat, 0, 5.1, 150, 1.1, rot),
      10.2,
      11.9,
      p.marlstone
    );
    pushPart(
      features,
      `${id}-parapet-s`,
      id,
      name,
      'parapet',
      rectPoly(lng, lat, 0, -5.1, 150, 1.1, rot),
      10.2,
      11.9,
      p.marlstone
    );
  }

  // =========================================================================
  // 2. HOGE BRUG (Arched steel pedestrian bridge linking Céramique & Binnenstad)
  // Verified OSM way/543655167: 50.84621 N, 5.69727 E
  // =========================================================================
  {
    const id = 'hoge-brug';
    const name = 'Hoge Brug';
    const lng = 5.69727;
    const lat = 50.84621;
    const rot = 10;

    // West & east riverside abutments
    pushPart(
      features,
      `${id}-abutment-w`,
      id,
      name,
      'abutment',
      rectPoly(lng, lat, -78, 0, 12, 10, rot),
      0,
      9.5,
      p.bridgeStone,
      true
    );
    pushPart(
      features,
      `${id}-abutment-e`,
      id,
      name,
      'abutment',
      rectPoly(lng, lat, 78, 0, 12, 10, rot),
      0,
      9.5,
      p.bridgeStone,
      true
    );

    // Sleek elevated timber/light-stone pedestrian deck
    pushPart(
      features,
      `${id}-deck`,
      id,
      name,
      'pedestrian-deck',
      rectPoly(lng, lat, 0, 0, 158, 7.6, rot),
      8.4,
      9.8,
      p.bridgeDeck
    );

    // Stepped parabolic steel arch bow soaring cleanly above the Maas
    const archSteps: ReadonlyArray<readonly [number, number, number]> = [
      [-60, 10, 13.5],
      [-42, 13.5, 18.5],
      [-22, 18, 22.8],
      [0, 21.5, 25.4],
      [22, 18, 22.8],
      [42, 13.5, 18.5],
      [60, 10, 13.5],
    ];
    archSteps.forEach(([ax, baseH, topH], idx) => {
      pushPart(
        features,
        `${id}-arch-${idx}`,
        id,
        name,
        'steel-arch',
        rectPoly(lng, lat, ax, 0, 21, 2.2, rot),
        baseH,
        topH,
        p.steel
      );
    });
  }

  // =========================================================================
  // 3. BASILICA OF SAINT SERVATIUS (Romanesque stone basilica — NO red tower)
  // Verified OSM relation/10150897: 50.84899 N, 5.68739 E
  // =========================================================================
  {
    const id = 'basilica-saint-servatius';
    const name = 'Basilica of Saint Servatius';
    const lng = 5.68739;
    const lat = 50.84899;
    const rot = -6;

    // Romanesque stone basilica nave & transept
    pushPart(
      features,
      `${id}-nave`,
      id,
      name,
      'basilica-nave',
      rectPoly(lng, lat, 2, 0, 44, 18, rot),
      0,
      19,
      p.marlstone,
      true
    );
    pushPart(
      features,
      `${id}-nave-roof`,
      id,
      name,
      'slate-roof',
      rectPoly(lng, lat, 2, 0, 42, 14, rot),
      19,
      24,
      p.slate
    );
    pushPart(
      features,
      `${id}-transept`,
      id,
      name,
      'transept',
      rectPoly(lng, lat, 11, 0, 14, 34, rot),
      0,
      21,
      p.limestone
    );

    // Monumental Romanesque westwork + twin slate towers
    pushPart(
      features,
      `${id}-westwork`,
      id,
      name,
      'westwork',
      rectPoly(lng, lat, -19, 0, 13, 28, rot),
      0,
      28,
      p.marlstone,
      true
    );
    for (const [label, ty] of [
      ['nw', 9],
      ['sw', -9],
    ] as const) {
      pushPart(
        features,
        `${id}-tower-${label}`,
        id,
        name,
        'westwork-tower',
        rectPoly(lng, lat, -19, ty, 7.5, 7.5, rot),
        28,
        38,
        p.limestone
      );
      pushPart(
        features,
        `${id}-spire-${label}`,
        id,
        name,
        'tower-spire',
        circlePoly(lng, lat, -19, ty, 3.2, 8, rot),
        38,
        46,
        p.slate
      );
    }

    // Flanking Romanesque east choir towers facing the Vrijthof
    for (const [label, ty] of [
      ['ne', 8],
      ['se', -8],
    ] as const) {
      pushPart(
        features,
        `${id}-east-tower-${label}`,
        id,
        name,
        'east-tower',
        rectPoly(lng, lat, 20, ty, 5.8, 5.8, rot),
        0,
        31,
        p.limestone,
        true
      );
      pushPart(
        features,
        `${id}-east-spire-${label}`,
        id,
        name,
        'east-spire',
        circlePoly(lng, lat, 20, ty, 2.6, 8, rot),
        31,
        39,
        p.slate
      );
    }
  }

  // =========================================================================
  // 4. SINT-JANSKERK (Separate Gothic church with iconic red tower beside Basilica)
  // Verified OSM way/275825565: 50.84839 N, 5.68757 E
  // =========================================================================
  {
    const id = 'sint-janskerk';
    const name = 'Sint-Janskerk';
    const lng = 5.68757;
    const lat = 50.84839;
    const rot = -6;

    // Gothic limestone nave & choir
    pushPart(
      features,
      `${id}-nave`,
      id,
      name,
      'gothic-nave',
      rectPoly(lng, lat, 5, 0, 32, 15, rot),
      0,
      16.5,
      p.limestone,
      true
    );
    pushPart(
      features,
      `${id}-nave-roof`,
      id,
      name,
      'slate-roof',
      rectPoly(lng, lat, 5, 0, 30, 11.5, rot),
      16.5,
      21,
      p.slate
    );
    // Iconic tall red Sint-Janskerk tower on the west side overlooking Vrijthof
    pushPart(
      features,
      `${id}-red-tower-base`,
      id,
      name,
      'red-tower',
      rectPoly(lng, lat, -13, 0, 9.6, 9.6, rot),
      0,
      38,
      p.redTower,
      true
    );
    pushPart(
      features,
      `${id}-red-tower-upper`,
      id,
      name,
      'red-tower-belfry',
      rectPoly(lng, lat, -13, 0, 7.6, 7.6, rot),
      38,
      50,
      p.redTower
    );
    pushPart(
      features,
      `${id}-red-tower-lantern`,
      id,
      name,
      'red-tower-lantern',
      circlePoly(lng, lat, -13, 0, 3.4, 8, rot),
      50,
      59,
      p.slate
    );
    pushPart(
      features,
      `${id}-red-tower-crown`,
      id,
      name,
      'spire-finial',
      circlePoly(lng, lat, -13, 0, 1.4, 6, rot),
      59,
      64,
      p.goldAccent
    );
  }

  // =========================================================================
  // 5. VRIJTHOF (Historic cobblestone square & graceful central pavilion)
  // Verified OSM way/649265816: 50.84907 N, 5.68863 E
  // =========================================================================
  {
    const id = 'vrijthof';
    const name = 'Vrijthof';
    const lng = 5.68863;
    const lat = 50.84907;
    const rot = -5;

    // Raised subtle sunlit limestone terrace frame
    pushPart(
      features,
      `${id}-terrace`,
      id,
      name,
      'civic-plaza',
      rectPoly(lng, lat, 0, 0, 62, 74, rot),
      0,
      0.8,
      p.plaza
    );
    // Ornamental inner cobblestone esplanade
    pushPart(
      features,
      `${id}-inner-court`,
      id,
      name,
      'inner-court',
      rectPoly(lng, lat, 0, 0, 44, 56, rot),
      0.8,
      1.3,
      p.plazaAccent
    );
    // Delicate historic Vrijthof pavilion / fountain centerpiece
    pushPart(
      features,
      `${id}-pavilion-base`,
      id,
      name,
      'pavilion-base',
      circlePoly(lng, lat, 2, -2, 5.2, 10, rot),
      1.3,
      3.4,
      p.limestone,
      true
    );
    pushPart(
      features,
      `${id}-pavilion-roof`,
      id,
      name,
      'pavilion-roof',
      circlePoly(lng, lat, 2, -2, 3.6, 10, rot),
      3.4,
      5.8,
      p.terracotta
    );
  }

  // =========================================================================
  // 6. MAASTRICHT RAILWAY STATION (1915 brick station & square clock tower)
  // Verified OSM way/276401124: 50.84972 N, 5.70545 E
  // =========================================================================
  {
    const id = 'maastricht-station';
    const name = 'Maastricht Railway Station';
    const lng = 5.70545;
    const lat = 50.84972;
    const rot = -12;

    // Main brick station concourse fronting Stationsplein
    pushPart(
      features,
      `${id}-hall`,
      id,
      name,
      'station-hall',
      rectPoly(lng, lat, -4, 0, 18, 62, rot),
      0,
      13.5,
      p.brick,
      true
    );
    pushPart(
      features,
      `${id}-hall-roof`,
      id,
      name,
      'terracotta-roof',
      rectPoly(lng, lat, -4, 0, 14, 58, rot),
      13.5,
      17.5,
      p.terracotta
    );
    // Iconic square station clock tower rising over the entrance
    pushPart(
      features,
      `${id}-tower`,
      id,
      name,
      'clock-tower',
      rectPoly(lng, lat, -8, -4, 9.5, 9.5, rot),
      0,
      31,
      p.brick,
      true
    );
    pushPart(
      features,
      `${id}-tower-clock`,
      id,
      name,
      'clock-face',
      rectPoly(lng, lat, -8, -4, 8.2, 8.2, rot),
      31,
      35,
      p.limestone
    );
    pushPart(
      features,
      `${id}-tower-spire`,
      id,
      name,
      'tower-spire',
      circlePoly(lng, lat, -8, -4, 3.8, 8, rot),
      35,
      43,
      p.slate
    );
    // Arched glass-and-steel train shed canopy behind the main hall
    pushPart(
      features,
      `${id}-canopy`,
      id,
      name,
      'platform-canopy',
      rectPoly(lng, lat, 15, 0, 22, 76, rot),
      7,
      12.5,
      p.glass
    );
  }

  // =========================================================================
  // 7. BONNEFANTENMUSEUM (Aldo Rossi riverside museum & zinc cupola)
  // Verified OSM node/2809857335: 50.84248 N, 5.70134 E
  // =========================================================================
  {
    const id = 'bonnefantenmuseum';
    const name = 'Bonnefantenmuseum';
    const lng = 5.70134;
    const lat = 50.84248;
    const rot = -18;

    // E-shaped warm terracotta/brick gallery wings facing the Maas
    pushPart(
      features,
      `${id}-spine`,
      id,
      name,
      'museum-spine',
      rectPoly(lng, lat, 14, 0, 16, 62, rot),
      0,
      16.5,
      p.brick,
      true
    );
    pushPart(
      features,
      `${id}-wing-n`,
      id,
      name,
      'gallery-wing',
      rectPoly(lng, lat, -6, 22, 34, 15, rot),
      0,
      15.5,
      p.terracotta,
      true
    );
    pushPart(
      features,
      `${id}-wing-s`,
      id,
      name,
      'gallery-wing',
      rectPoly(lng, lat, -6, -22, 34, 15, rot),
      0,
      15.5,
      p.terracotta,
      true
    );
    pushPart(
      features,
      `${id}-wing-mid`,
      id,
      name,
      'central-pavilion',
      rectPoly(lng, lat, -4, 0, 26, 16, rot),
      0,
      16.5,
      p.marlstone
    );

    // Unmistakable Aldo Rossi stepped cylindrical zinc rocket cupola facing the river!
    pushPart(
      features,
      `${id}-cupola-drum`,
      id,
      name,
      'cupola-drum',
      circlePoly(lng, lat, -22, 0, 11.2, 16, rot),
      0,
      20,
      p.limestone,
      true
    );
    pushPart(
      features,
      `${id}-cupola-mid`,
      id,
      name,
      'zinc-dome-lower',
      circlePoly(lng, lat, -22, 0, 10.6, 16, rot),
      20,
      29,
      p.zinc
    );
    pushPart(
      features,
      `${id}-cupola-upper`,
      id,
      name,
      'zinc-dome-upper',
      circlePoly(lng, lat, -22, 0, 7.6, 16, rot),
      29,
      36,
      p.zinc
    );
    pushPart(
      features,
      `${id}-cupola-crown`,
      id,
      name,
      'cupola-lantern',
      circlePoly(lng, lat, -22, 0, 3.8, 12, rot),
      36,
      42,
      p.steel
    );
  }

  // =========================================================================
  // 8. ONZE-LIEVE-VROUWEPLEIN & BASILICA OF OUR LADY (Romanesque twin-tower westwork)
  // Verified OSM way/343920568: 50.84749 N, 5.69298 E
  // =========================================================================
  {
    const id = 'onze-lieve-vrouweplein';
    const name = 'Onze-Lieve-Vrouweplein';
    const lng = 5.69298;
    const lat = 50.84749;
    const rot = -8;

    // Intimate shaded cobblestone square
    pushPart(
      features,
      `${id}-square`,
      id,
      name,
      'plaza',
      rectPoly(lng, lat, 12, 0, 34, 40, rot),
      0,
      0.8,
      p.plaza
    );
    // Basilica of Our Lady (Onze-Lieve-Vrouwebasiliek) monumental fortified stone westwork
    pushPart(
      features,
      `${id}-westwork`,
      id,
      name,
      'fortified-westwork',
      rectPoly(lng, lat, -14, -4, 14, 24, rot),
      0,
      27,
      p.bridgeStone,
      true
    );
    pushPart(
      features,
      `${id}-nave`,
      id,
      name,
      'basilica-nave',
      rectPoly(lng, lat, -28, -4, 24, 18, rot),
      0,
      19,
      p.marlstone,
      true
    );
    pushPart(
      features,
      `${id}-nave-roof`,
      id,
      name,
      'slate-roof',
      rectPoly(lng, lat, -28, -4, 22, 14, rot),
      19,
      24,
      p.slate
    );
    // Flanking twin round Romanesque stone turrets & spires
    for (const [label, ty] of [
      ['n', 9],
      ['s', -17],
    ] as const) {
      pushPart(
        features,
        `${id}-turret-${label}`,
        id,
        name,
        'round-turret',
        circlePoly(lng, lat, -14, ty, 4.6, 12, rot),
        0,
        35,
        p.bridgeStone,
        true
      );
      pushPart(
        features,
        `${id}-spire-${label}`,
        id,
        name,
        'turret-spire',
        circlePoly(lng, lat, -14, ty, 3.6, 10, rot),
        35,
        45,
        p.slate
      );
    }
  }

  // =========================================================================
  // 9. MARKT & TOWN HALL (Pieter Post's 1664 freestanding limestone Stadhuis)
  // Verified OSM node/13719180437: 50.85135 N, 5.69137 E
  // =========================================================================
  {
    const id = 'markt';
    const name = 'Markt & Town Hall';
    const lng = 5.69137;
    const lat = 50.85135;
    const rot = -6;

    // Market square paved plinth
    pushPart(
      features,
      `${id}-square`,
      id,
      name,
      'market-plaza',
      rectPoly(lng, lat, 0, 0, 56, 48, rot),
      0,
      0.8,
      p.plaza
    );
    // Freestanding classical Stadhuis body (warm limestone)
    pushPart(
      features,
      `${id}-stadhuis-body`,
      id,
      name,
      'town-hall',
      rectPoly(lng, lat, 0, 0, 26, 20, rot),
      0.8,
      16.5,
      p.limestone,
      true
    );
    // Stepped hipped slate roof
    pushPart(
      features,
      `${id}-stadhuis-roof`,
      id,
      name,
      'hipped-roof',
      rectPoly(lng, lat, 0, 0, 22, 16, rot),
      16.5,
      22,
      p.slate
    );
    // Slender classical octagonal bell cupola (carillon tower)
    pushPart(
      features,
      `${id}-cupola-base`,
      id,
      name,
      'bell-cupola',
      circlePoly(lng, lat, 0, 0, 4.4, 8, rot),
      22,
      30,
      p.limestone
    );
    pushPart(
      features,
      `${id}-cupola-dome`,
      id,
      name,
      'cupola-spire',
      circlePoly(lng, lat, 0, 0, 3.0, 8, rot),
      30,
      37,
      p.slate
    );
    pushPart(
      features,
      `${id}-cupola-finial`,
      id,
      name,
      'cupola-finial',
      circlePoly(lng, lat, 0, 0, 1.1, 6, rot),
      37,
      40.5,
      p.goldAccent
    );
  }

  // =========================================================================
  // 10. HELPOORT (1229 medieval twin-tower city gate — oldest in the Netherlands)
  // Verified OSM way/277218936: 50.84557 N, 5.69445 E
  // =========================================================================
  {
    const id = 'helpoort';
    const name = 'Helpoort';
    const lng = 5.69445;
    const lat = 50.84557;
    const rot = 18;

    // Historic city-wall stone bridge above the gate arch (open passage below!)
    pushPart(
      features,
      `${id}-gate-bridge`,
      id,
      name,
      'gatehouse-arch',
      rectPoly(lng, lat, 0, 0, 16, 8.5, rot),
      5.5,
      16.5,
      p.bridgeStone
    );
    pushPart(
      features,
      `${id}-gate-roof`,
      id,
      name,
      'gate-roof',
      rectPoly(lng, lat, 0, 0, 14, 6.2, rot),
      16.5,
      20.5,
      p.terracotta
    );
    // Flanking twin round medieval stone towers + conical slate roofs
    for (const [label, tx] of [
      ['w', -8.5],
      ['e', 8.5],
    ] as const) {
      pushPart(
        features,
        `${id}-tower-${label}`,
        id,
        name,
        'medieval-tower',
        circlePoly(lng, lat, tx, 0, 5.4, 12, rot),
        0,
        21.5,
        p.bridgeStone,
        true
      );
      pushPart(
        features,
        `${id}-cone-lower-${label}`,
        id,
        name,
        'conical-roof',
        circlePoly(lng, lat, tx, 0, 4.8, 12, rot),
        21.5,
        26.5,
        p.slate
      );
      pushPart(
        features,
        `${id}-cone-tip-${label}`,
        id,
        name,
        'conical-spire',
        circlePoly(lng, lat, tx, 0, 2.3, 10, rot),
        26.5,
        32,
        p.slate
      );
    }
  }

  // =========================================================================
  // 11. MAASTRICHT UNIVERSITY (Historic Minderbroedersberg Inner City heritage)
  // Verified OSM way/1066422998: 50.84721 N, 5.68595 E
  // =========================================================================
  {
    const id = 'maastricht-university';
    const name = 'Maastricht University';
    const lng = 5.68595;
    const lat = 50.84721;
    const rot = -8;

    // Classical courtyard quadrangle wings (warm brick & marlstone trim)
    pushPart(
      features,
      `${id}-main-hall`,
      id,
      name,
      'university-hall',
      rectPoly(lng, lat, 0, 8, 38, 14, rot),
      0,
      15.5,
      p.brick,
      true
    );
    pushPart(
      features,
      `${id}-main-roof`,
      id,
      name,
      'terracotta-roof',
      rectPoly(lng, lat, 0, 8, 35, 10.5, rot),
      15.5,
      20.2,
      p.terracotta
    );
    pushPart(
      features,
      `${id}-wing-w`,
      id,
      name,
      'courtyard-wing',
      rectPoly(lng, lat, -14, -7, 11, 24, rot),
      0,
      13.5,
      p.marlstone,
      true
    );
    pushPart(
      features,
      `${id}-wing-e`,
      id,
      name,
      'courtyard-wing',
      rectPoly(lng, lat, 14, -7, 11, 24, rot),
      0,
      13.5,
      p.marlstone,
      true
    );
    // Iconic central roof lantern cupola atop the Minderbroedersberg hall
    pushPart(
      features,
      `${id}-lantern-base`,
      id,
      name,
      'roof-lantern',
      circlePoly(lng, lat, 0, 8, 3.2, 8, rot),
      20.2,
      26.5,
      p.limestone
    );
    pushPart(
      features,
      `${id}-lantern-spire`,
      id,
      name,
      'lantern-spire',
      circlePoly(lng, lat, 0, 8, 1.9, 8, rot),
      26.5,
      31.5,
      p.slate
    );
  }

  return {
    type: 'FeatureCollection',
    features,
  };
}
