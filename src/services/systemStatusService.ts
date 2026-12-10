import type { SystemHealthResponse } from '../types/geocoding';
import { RequestDeduplicator } from '../utilities/requestDeduplicator';

const deduplicator = new RequestDeduplicator();

export async function fetchSystemHealth(signal?: AbortSignal): Promise<SystemHealthResponse> {
  return deduplicator.run('system:health', async () => {
    const response = await fetch('/api/health', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });

    if (!response.ok) {
      throw new Error(`Health endpoint returned HTTP ${response.status}`);
    }

    return (await response.json()) as SystemHealthResponse;
  });
}
