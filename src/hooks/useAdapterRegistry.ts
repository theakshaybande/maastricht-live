import { useSyncExternalStore } from 'react';
import {
  adapterManager,
  type AggregateConnectionHealth,
} from '../services/adapterManager';
import type { AdapterSnapshot } from '../types/adapter';

export function useAdapterRegistry(): {
  snapshots: ReadonlyArray<AdapterSnapshot>;
  health: AggregateConnectionHealth;
} {
  const snapshots = useSyncExternalStore(
    (listener) => adapterManager.subscribe(listener),
    () => adapterManager.getAllSnapshots(),
    () => adapterManager.getAllSnapshots()
  );

  const health = adapterManager.getAggregateHealth();

  return { snapshots, health };
}
