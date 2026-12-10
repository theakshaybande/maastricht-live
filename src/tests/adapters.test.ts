import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AdapterFetchError,
  BaseDataAdapter,
  createPhase1Adapters,
} from '../adapters';
import { AdapterManager } from '../services/adapterManager';
import type { GeoJsonFeatureCollection } from '../types/adapter';

class TestLiveBusAdapter extends BaseDataAdapter<
  Array<{ id: string; lng: number; lat: number }>,
  { vehicleId: string }
> {
  public fetchCount = 0;
  public shouldFail = false;

  constructor() {
    super({
      id: 'live-buses',
      name: 'Test Live Buses',
      provider: 'Unit Test Provider',
      protocol: 'GTFS-RT',
      license: 'Test',
      refreshIntervalMs: 10_000,
      staleAfterMs: 30_000,
    });
  }

  public async fetchRaw(): Promise<Array<{ id: string; lng: number; lat: number }>> {
    this.fetchCount += 1;
    await new Promise((resolve) => setTimeout(resolve, 15));
    if (this.shouldFail) {
      throw new AdapterFetchError('UPSTREAM_503', 'Feed temporarily offline');
    }
    return [{ id: 'bus-1', lng: 5.691, lat: 50.8514 }];
  }

  public normalize(
    raw: Array<{ id: string; lng: number; lat: number }>
  ): GeoJsonFeatureCollection<{ vehicleId: string }> {
    return {
      type: 'FeatureCollection',
      features: raw.map((item) => ({
        type: 'Feature',
        id: item.id,
        geometry: {
          type: 'Point',
          coordinates: [item.lng, item.lat],
        },
        properties: { vehicleId: item.id },
      })),
    };
  }
}

test('Phase 1 adapters report not_connected with zero fabricated features', async () => {
  const adapters = createPhase1Adapters();
  assert.equal(adapters.length, 9);

  for (const adapter of adapters) {
    const snap = await adapter.refresh();
    assert.equal(snap.status, 'not_connected');
    assert.equal(snap.featureCount, 0);
    assert.equal(snap.data.features.length, 0);
    assert.equal(snap.lastSuccessfulUpdate, null);
    assert.equal(snap.error, null);
  }
});

test('BaseDataAdapter supports fetch, normalization, deduplication, stale detection, and degraded recovery', async () => {
  const adapter = new TestLiveBusAdapter();
  assert.equal(adapter.getStatus(), 'not_connected');

  // Deduplicate concurrent refresh calls
  const [snapA, snapB] = await Promise.all([adapter.refresh(), adapter.refresh()]);
  assert.equal(adapter.fetchCount, 1);
  assert.equal(snapA.status, 'connected');
  assert.equal(snapB.featureCount, 1);
  assert.ok(snapA.lastSuccessfulUpdate !== null);

  // Stale detection beyond staleAfterMs (30s)
  const updatedMs = Date.parse(snapA.lastSuccessfulUpdate);
  assert.equal(adapter.isStale(updatedMs + 10_000), false);
  assert.equal(adapter.isStale(updatedMs + 35_000), true);
  assert.equal(adapter.getSnapshot(updatedMs + 35_000).status, 'stale');

  // Error handling transitions to degraded when prior valid snapshot exists
  adapter.shouldFail = true;
  const degraded = await adapter.refresh();
  assert.equal(degraded.status, 'degraded');
  assert.equal(degraded.error?.code, 'UPSTREAM_503');
  assert.equal(degraded.featureCount, 1);
});

test('AdapterManager aggregates Phase 1 health as not_connected', () => {
  const manager = new AdapterManager(createPhase1Adapters());
  const health = manager.getAggregateHealth();

  assert.equal(health.overallStatus, 'not_connected');
  assert.equal(health.connectedCount, 0);
  assert.equal(health.notConnectedCount, 9);
  assert.equal(health.totalCount, 9);
  assert.equal(health.lastSuccessfulUpdate, null);
});
