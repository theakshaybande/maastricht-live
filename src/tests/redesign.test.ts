import test from 'node:test';
import assert from 'node:assert/strict';
import { getLandmarkById, MAASTRICHT_LANDMARKS } from '../configuration/landmarks';
import {
  MAASTRICHT_CENTER,
  MAASTRICHT_DEFAULT_VIEWPORT,
  MAASTRICHT_OPERATIONAL_BOUNDS,
} from '../configuration/maastrichtConfig';
import { buildMaastricht3DLandmarksGeoJson } from '../map/landmarks3D';
import { buildIllustratedTreesGeoJson } from '../map/illustratedTrees';
import { DEFAULT_MAP_THEME, getMapStyleById, MAP_STYLES } from '../map/mapStyles';
import { OverlayRegistry } from '../map/overlayRegistry';
import {
  BUILDINGS_3D_LAYER_ID,
  BUILDINGS_OUTLINE_LAYER_ID,
  BUILDINGS_SHADOW_LAYER_ID,
} from '../map/styles/maastrichtIllustrated';
import { isWithinBounds } from '../utilities/coordinates';

test('default opening camera focuses on central Maastricht & Maas riverfront at elevated isometric perspective', () => {
  assert.deepEqual(MAASTRICHT_DEFAULT_VIEWPORT.center, { lat: 50.8492, lng: 5.6942 });
  assert.equal(MAASTRICHT_CENTER.lat, 50.8514);
  assert.equal(MAASTRICHT_CENTER.lng, 5.691);
  assert.ok(
    MAASTRICHT_DEFAULT_VIEWPORT.zoom >= 14 && MAASTRICHT_DEFAULT_VIEWPORT.zoom <= 14.8,
    `Expected zoom ~14.3, got ${MAASTRICHT_DEFAULT_VIEWPORT.zoom}`
  );
  assert.ok(
    MAASTRICHT_DEFAULT_VIEWPORT.pitch >= 42 && MAASTRICHT_DEFAULT_VIEWPORT.pitch <= 50,
    `Expected elevated isometric pitch ~45 deg, got ${MAASTRICHT_DEFAULT_VIEWPORT.pitch}`
  );
  assert.equal(
    isWithinBounds(MAASTRICHT_DEFAULT_VIEWPORT.center, MAASTRICHT_OPERATIONAL_BOUNDS),
    true
  );
});

test('all 3 illustrated themes build valid sprite-free MapLibre StyleSpecifications with 3D buildings', () => {
  assert.equal(DEFAULT_MAP_THEME, 'maastricht-illustrated');
  assert.deepEqual(
    MAP_STYLES.map((s) => s.id),
    ['maastricht-illustrated', 'golden-hour', 'paper-model']
  );

  for (const theme of MAP_STYLES) {
    const spec = theme.buildStyle();
    assert.equal(spec.version, 8);
    assert.equal(spec.sprite, undefined, `${theme.id} should not declare broken sprite URLs`);
    assert.ok(spec.light, `${theme.id} should configure directional lighting`);
    assert.ok(spec.sky, `${theme.id} should configure atmospheric sky`);

    const layerIds = spec.layers.map((layer) => layer.id);
    assert.ok(
      layerIds.includes(BUILDINGS_3D_LAYER_ID),
      `${theme.id} missing 3D buildings layer`
    );
    assert.ok(
      layerIds.includes(BUILDINGS_OUTLINE_LAYER_ID),
      `${theme.id} missing building outline layer`
    );

    // Ensure only verified OpenFreeMap Noto Sans Regular / Bold font faces are referenced
    for (const layer of spec.layers) {
      if (layer.type === 'symbol' && layer.layout && 'text-font' in layer.layout) {
        const fonts = layer.layout['text-font'];
        if (Array.isArray(fonts)) {
          for (const f of fonts) {
            assert.ok(
              f === 'Noto Sans Regular' || f === 'Noto Sans Bold',
              `Unexpected font ${String(f)} in ${theme.id}/${layer.id}`
            );
          }
        }
      }
    }
  }
});

test('Maastricht Illustrated theme uses warm ivory land, turquoise Maas water, and gentle building shadows', () => {
  const spec = getMapStyleById('maastricht-illustrated').buildStyle();
  const bg = spec.layers.find((l) => l.id === 'background');
  const water = spec.layers.find((l) => l.id === 'water-fill');
  const shadow = spec.layers.find((l) => l.id === BUILDINGS_SHADOW_LAYER_ID);

  assert.ok(bg && bg.type === 'background');
  assert.equal(bg.paint?.['background-color'], '#F8F3E6');

  assert.ok(water && water.type === 'fill');
  assert.equal(water.paint?.['fill-color'], '#6CC3C9');

  assert.ok(shadow && shadow.type === 'fill', 'Expected gentle building drop shadow layer');
});

test('all 11 OSM-verified Maastricht landmarks (including separate Sint-Janskerk) plus Overview are present', () => {
  const requiredIds = [
    'overview',
    'sint-servaasbrug',
    'hoge-brug',
    'basilica-saint-servatius',
    'sint-janskerk',
    'vrijthof',
    'maastricht-station',
    'bonnefantenmuseum',
    'onze-lieve-vrouweplein',
    'markt',
    'helpoort',
    'maastricht-university',
  ];

  assert.equal(MAASTRICHT_LANDMARKS.length, requiredIds.length);
  for (const id of requiredIds) {
    const landmark = getLandmarkById(id);
    assert.ok(landmark, `Missing landmark preset: ${id}`);
    assert.equal(
      isWithinBounds(landmark.coordinates, MAASTRICHT_OPERATIONAL_BOUNDS),
      true,
      `Landmark ${id} coordinates out of Maastricht bounds`
    );
    assert.ok(landmark.pitch >= 35 && landmark.pitch <= 55, `Landmark ${id} pitch should be gentle 3D`);
  }

  // Ensure Saint Servatius Basilica does not claim Sint-Janskerk's red tower
  const basilica = getLandmarkById('basilica-saint-servatius')!;
  const sintJans = getLandmarkById('sint-janskerk')!;
  assert.equal(basilica.subtitle.toLowerCase().includes('red tower'), false);
  assert.equal(sintJans.subtitle.toLowerCase().includes('red tower'), true);
});

test('buildMaastricht3DLandmarksGeoJson builds valid stylized 3D extrusions for all 11 landmarks across all 3 themes and separates Sint-Janskerk red tower', () => {
  const expected3DLandmarkIds = [
    'sint-servaasbrug',
    'hoge-brug',
    'basilica-saint-servatius',
    'sint-janskerk',
    'vrijthof',
    'maastricht-station',
    'bonnefantenmuseum',
    'onze-lieve-vrouweplein',
    'markt',
    'helpoort',
    'maastricht-university',
  ];

  for (const theme of MAP_STYLES) {
    const fc = buildMaastricht3DLandmarksGeoJson(theme.id);
    assert.equal(fc.type, 'FeatureCollection');
    assert.ok(fc.features.length >= 65, `Expected multi-part stylized extrusions for ${theme.id}`);

    const coveredIds = new Set<string>();
    let sintJansHasRedTower = false;

    for (const feature of fc.features) {
      assert.equal(feature.geometry.type, 'Polygon');
      const ring = feature.geometry.coordinates[0] as Array<[number, number]>;
      assert.ok(ring.length >= 4, 'Polygon ring must have at least 4 vertices');
      assert.deepEqual(ring[0], ring[ring.length - 1], 'Polygon ring must be closed');

      const [lng, lat] = ring[0];
      assert.equal(
        isWithinBounds({ lat, lng }, MAASTRICHT_OPERATIONAL_BOUNDS),
        true,
        `3D landmark part ${String(feature.id)} outside Maastricht bounds`
      );

      const props = feature.properties as {
        landmarkId?: string;
        part?: string;
        base?: number;
        height?: number;
        color?: string;
      };
      assert.ok(typeof props.landmarkId === 'string' && props.landmarkId.length > 0);
      assert.ok(typeof props.base === 'number' && props.base >= 0);
      assert.ok(typeof props.height === 'number' && props.height > props.base);
      assert.ok(typeof props.color === 'string' && props.color.startsWith('#'));

      if (props.landmarkId === 'basilica-saint-servatius') {
        assert.equal(
          props.part?.includes('red-tower') ?? false,
          false,
          'Saint Servatius Basilica must NOT contain the red Sint-Janskerk tower'
        );
      }
      if (props.landmarkId === 'sint-janskerk' && props.part === 'red-tower') {
        sintJansHasRedTower = true;
      }

      coveredIds.add(props.landmarkId);
    }

    assert.equal(sintJansHasRedTower, true, `Theme ${theme.id} missing Sint-Janskerk red tower`);
    for (const id of expected3DLandmarkIds) {
      assert.ok(coveredIds.has(id), `Theme ${theme.id} missing 3D extrusion for landmark ${id}`);
    }
  }
});

test('buildIllustratedTreesGeoJson places decorative trees strictly inside Maastricht bounds', () => {
  const collection = buildIllustratedTreesGeoJson();
  assert.equal(collection.type, 'FeatureCollection');
  assert.ok(collection.features.length >= 60, `Expected rich park canopy dataset, got ${collection.features.length}`);

  for (const feature of collection.features) {
    assert.equal(feature.geometry.type, 'Point');
    const [lng, lat] = feature.geometry.coordinates;
    assert.equal(
      isWithinBounds({ lat, lng }, MAASTRICHT_OPERATIONAL_BOUNDS),
      true,
      `Tree feature ${String(feature.id)} outside Maastricht bounds`
    );
    assert.ok(typeof feature.properties?.size === 'number' && feature.properties.size > 0);
  }
});

test('OverlayRegistry manages reusable GeoJSON sources, routes, markers, coordinate overlays, and popups', () => {
  const registry = new OverlayRegistry();

  registry.registerSource({
    id: 'bus-routes',
    data: { type: 'FeatureCollection', features: [] },
  });
  registry.registerSource({
    id: 'live-buses',
    data: { type: 'FeatureCollection', features: [] },
  });

  registry.upsertRouteLayer({
    id: 'bus-line-1',
    sourceId: 'bus-routes',
    color: '#D97B66',
    width: 4,
    interactive: true,
  });
  registry.upsertMarkerLayer({
    id: 'bus-markers',
    sourceId: 'live-buses',
    color: '#4BAAB5',
    strokeColor: '#FFFFFF',
    radius: 6,
    interactive: true,
  });

  assert.deepEqual(registry.getInteractiveLayerIds().sort(), ['bus-line-1', 'bus-markers']);

  const updated = registry.updateSourceData('live-buses', {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        id: 'bus-101',
        geometry: { type: 'Point', coordinates: [5.7056, 50.8503] },
        properties: { route: 'Line 1', destination: 'Malberg' },
      },
    ],
  });
  assert.equal(updated, true);
  assert.equal(registry.getSource('live-buses')?.data.features.length, 1);

  registry.setCoordinateOverlay({
    id: 'stop-central',
    coordinates: { lat: 50.8503, lng: 5.7056 },
    label: 'Maastricht Station',
  });
  assert.equal(registry.listCoordinateOverlays().length, 1);

  registry.setSelectedFeature({
    layerId: 'bus-markers',
    sourceId: 'live-buses',
    featureId: 'bus-101',
    coordinates: { lat: 50.8503, lng: 5.7056 },
    properties: { route: 'Line 1' },
  });
  registry.setPopup({
    id: 'popup-bus-101',
    coordinates: { lat: 50.8503, lng: 5.7056 },
    title: 'Line 1',
    subtitle: 'Malberg',
  });
  assert.equal(registry.getSelectedFeature()?.featureId, 'bus-101');
  assert.equal(registry.getPopup()?.title, 'Line 1');

  registry.removeSource('live-buses');
  assert.equal(registry.getSource('live-buses'), undefined);
  assert.deepEqual(registry.getInteractiveLayerIds(), ['bus-line-1']);
});
