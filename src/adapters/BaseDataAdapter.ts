import type {
  AdapterAvailabilityStatus,
  AdapterErrorState,
  AdapterSnapshot,
  AdapterSourceMetadata,
  DataAdapter,
  GeoJsonFeatureCollection,
} from '../types/adapter';
import type { LayerId } from '../types/layers';

export function createEmptyFeatureCollection<
  TProperties = Record<string, unknown>,
>(): GeoJsonFeatureCollection<TProperties> {
  return {
    type: 'FeatureCollection',
    features: [],
  };
}

/**
 * Reusable base implementation for all Maastricht Live real-time data adapters.
 * Handles deduplicated refreshes, error capture, GeoJSON normalization lifecycle,
 * availability transitions, and stale-data detection.
 */
export abstract class BaseDataAdapter<
  TRaw = unknown,
  TProperties = Record<string, unknown>,
> implements DataAdapter<TRaw, TProperties>
{
  public readonly id: LayerId;
  public readonly metadata: AdapterSourceMetadata;

  protected status: AdapterAvailabilityStatus = 'not_connected';
  protected lastSuccessfulUpdate: string | null = null;
  protected lastAttemptedUpdate: string | null = null;
  protected error: AdapterErrorState | null = null;
  protected data: GeoJsonFeatureCollection<TProperties> =
    createEmptyFeatureCollection<TProperties>();

  private inFlightRefresh: Promise<AdapterSnapshot<TProperties>> | null = null;

  constructor(metadata: AdapterSourceMetadata) {
    this.id = metadata.id;
    this.metadata = metadata;
  }

  public abstract fetchRaw(signal?: AbortSignal): Promise<TRaw>;
  public abstract normalize(raw: TRaw): GeoJsonFeatureCollection<TProperties>;

  public getStatus(): AdapterAvailabilityStatus {
    if (this.status === 'connected' && this.isStale()) {
      return 'stale';
    }
    return this.status;
  }

  public getLastSuccessfulUpdate(): string | null {
    return this.lastSuccessfulUpdate;
  }

  public getError(): AdapterErrorState | null {
    return this.error;
  }

  public isStale(referenceTimeMs: number = Date.now()): boolean {
    if (!this.lastSuccessfulUpdate) {
      return false;
    }
    const updatedAtMs = Date.parse(this.lastSuccessfulUpdate);
    if (Number.isNaN(updatedAtMs)) {
      return true;
    }
    return referenceTimeMs - updatedAtMs > this.metadata.staleAfterMs;
  }

  public async refresh(signal?: AbortSignal): Promise<AdapterSnapshot<TProperties>> {
    if (this.inFlightRefresh) {
      return this.inFlightRefresh;
    }

    const execute = async (): Promise<AdapterSnapshot<TProperties>> => {
      this.lastAttemptedUpdate = new Date().toISOString();
      if (this.status === 'not_connected') {
        this.status = 'connecting';
      }

      try {
        const raw = await this.fetchRaw(signal);
        const normalized = this.normalize(raw);

        if (normalized.type !== 'FeatureCollection' || !Array.isArray(normalized.features)) {
          throw new Error('Normalized adapter payload must be a valid GeoJSON FeatureCollection.');
        }

        this.data = normalized;
        this.lastSuccessfulUpdate = new Date().toISOString();
        this.error = null;
        this.status = 'connected';
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Unexpected adapter synchronization failure.';
        const isNotConfigured =
          err instanceof AdapterNotConfiguredError;

        if (isNotConfigured) {
          this.status = 'not_connected';
          this.error = null;
        } else {
          this.status = this.lastSuccessfulUpdate ? 'degraded' : 'error';
          this.error = {
            code: err instanceof AdapterFetchError ? err.code : 'ADAPTER_SYNC_ERROR',
            message,
            timestamp: new Date().toISOString(),
            recoverable: true,
          };
        }
      }

      return this.getSnapshot();
    };

    this.inFlightRefresh = execute().finally(() => {
      this.inFlightRefresh = null;
    });

    return this.inFlightRefresh;
  }

  public getSnapshot(referenceTimeMs: number = Date.now()): AdapterSnapshot<TProperties> {
    const stale = this.isStale(referenceTimeMs);
    const effectiveStatus: AdapterAvailabilityStatus =
      this.status === 'connected' && stale ? 'stale' : this.status;

    return {
      id: this.id,
      metadata: this.metadata,
      status: effectiveStatus,
      lastSuccessfulUpdate: this.lastSuccessfulUpdate,
      lastAttemptedUpdate: this.lastAttemptedUpdate,
      isStale: stale,
      error: this.error,
      featureCount: this.data.features.length,
      data: this.data,
    };
  }
}

export class AdapterNotConfiguredError extends Error {
  constructor(adapterId: LayerId) {
    super(`Data integration for "${adapterId}" is not connected in Phase 1.`);
    this.name = 'AdapterNotConfiguredError';
  }
}

export class AdapterFetchError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'AdapterFetchError';
    this.code = code;
  }
}
