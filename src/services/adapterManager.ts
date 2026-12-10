import type {
  AdapterAvailabilityStatus,
  AdapterSnapshot,
  DataAdapter,
} from '../types/adapter';
import type { LayerId } from '../types/layers';
import { createPhase1Adapters } from '../adapters';

export interface AggregateConnectionHealth {
  overallStatus: AdapterAvailabilityStatus;
  connectedCount: number;
  degradedCount: number;
  staleCount: number;
  errorCount: number;
  notConnectedCount: number;
  totalCount: number;
  lastSuccessfulUpdate: string | null;
}

type RegistryListener = () => void;

export class AdapterManager {
  private readonly adapters = new Map<LayerId, DataAdapter>();
  private readonly listeners = new Set<RegistryListener>();
  private cachedSnapshots: ReadonlyArray<AdapterSnapshot> | null = null;

  constructor(initialAdapters: ReadonlyArray<DataAdapter> = createPhase1Adapters()) {
    for (const adapter of initialAdapters) {
      this.adapters.set(adapter.id, adapter);
    }
  }

  public register(adapter: DataAdapter): void {
    this.adapters.set(adapter.id, adapter);
    this.invalidateAndNotify();
  }

  public getAdapter(id: LayerId): DataAdapter | undefined {
    return this.adapters.get(id);
  }

  public getSnapshot(id: LayerId): AdapterSnapshot | undefined {
    return this.adapters.get(id)?.getSnapshot();
  }

  public getAllSnapshots(): ReadonlyArray<AdapterSnapshot> {
    if (!this.cachedSnapshots) {
      this.cachedSnapshots = Array.from(this.adapters.values()).map((adapter) =>
        adapter.getSnapshot()
      );
    }
    return this.cachedSnapshots;
  }

  public getAggregateHealth(): AggregateConnectionHealth {
    const snapshots = this.getAllSnapshots();
    let connectedCount = 0;
    let degradedCount = 0;
    let staleCount = 0;
    let errorCount = 0;
    let notConnectedCount = 0;
    let latestUpdateMs = -1;
    let latestUpdateIso: string | null = null;

    for (const snap of snapshots) {
      switch (snap.status) {
        case 'connected':
          connectedCount += 1;
          break;
        case 'degraded':
          degradedCount += 1;
          break;
        case 'stale':
          staleCount += 1;
          break;
        case 'error':
          errorCount += 1;
          break;
        case 'not_connected':
        case 'connecting':
          notConnectedCount += 1;
          break;
      }

      if (snap.lastSuccessfulUpdate) {
        const ms = Date.parse(snap.lastSuccessfulUpdate);
        if (!Number.isNaN(ms) && ms > latestUpdateMs) {
          latestUpdateMs = ms;
          latestUpdateIso = snap.lastSuccessfulUpdate;
        }
      }
    }

    let overallStatus: AdapterAvailabilityStatus = 'not_connected';
    if (connectedCount > 0 && degradedCount === 0 && errorCount === 0 && staleCount === 0) {
      overallStatus = 'connected';
    } else if (connectedCount > 0 || degradedCount > 0 || staleCount > 0) {
      overallStatus = 'degraded';
    } else if (errorCount > 0) {
      overallStatus = 'error';
    }

    return {
      overallStatus,
      connectedCount,
      degradedCount,
      staleCount,
      errorCount,
      notConnectedCount,
      totalCount: snapshots.length,
      lastSuccessfulUpdate: latestUpdateIso,
    };
  }

  public async refreshAdapter(id: LayerId, signal?: AbortSignal): Promise<AdapterSnapshot | null> {
    const adapter = this.adapters.get(id);
    if (!adapter) {
      return null;
    }
    const snapshot = await adapter.refresh(signal);
    this.invalidateAndNotify();
    return snapshot;
  }

  public subscribe(listener: RegistryListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private invalidateAndNotify(): void {
    this.cachedSnapshots = null;
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const adapterManager = new AdapterManager();
