import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LAYER_DEFINITIONS,
  createInitialLayerVisibility,
  getLayerById,
  toggleLayerVisibility,
} from '../layers/layerRegistry';
import type { LayerId } from '../types/layers';

const REQUIRED_LAYER_IDS: LayerId[] = [
  'live-buses',
  'trains',
  'traffic',
  'roadworks',
  'aircraft',
  'river-vessels',
  'weather',
  'parking',
  'city-infrastructure',
];

test('layerRegistry includes all 9 required Phase 1 layers with unique IDs and coming-soon status', () => {
  assert.equal(LAYER_DEFINITIONS.length, 9);

  const ids = LAYER_DEFINITIONS.map((layer) => layer.id);
  assert.equal(new Set(ids).size, 9);

  for (const requiredId of REQUIRED_LAYER_IDS) {
    const def = getLayerById(requiredId);
    assert.ok(def, `Missing required layer: ${requiredId}`);
    assert.equal(def.availability, 'coming-soon');
    assert.ok(def.geojsonSpec.sourceId.startsWith('maastricht-layer-'));
  }
});

test('toggleLayerVisibility toggles a single layer immutably', () => {
  const initial = createInitialLayerVisibility();
  assert.equal(initial['live-buses'], false);
  assert.equal(initial.trains, false);

  const next = toggleLayerVisibility(initial, 'live-buses');
  assert.equal(next['live-buses'], true);
  assert.equal(next.trains, false);
  assert.equal(initial['live-buses'], false);
});
