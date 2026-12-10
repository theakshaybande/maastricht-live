import type { GeocodingResponse } from '../types/geocoding';
import { RequestDeduplicator } from '../utilities/requestDeduplicator';

const deduplicator = new RequestDeduplicator();
const clientCache = new Map<string, { expiresAt: number; payload: GeocodingResponse }>();
const CLIENT_CACHE_TTL_MS = 120_000;

export async function searchMaastrichtLocations(
  rawQuery: string,
  signal?: AbortSignal
): Promise<GeocodingResponse> {
  const query = rawQuery.trim();
  if (query.length < 2) {
    return {
      configured: true,
      provider: 'OpenStreetMap Nominatim',
      query,
      results: [],
      cached: false,
      attribution: '© OpenStreetMap contributors',
    };
  }

  const normalizedKey = query.toLowerCase();
  const cachedEntry = clientCache.get(normalizedKey);
  if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
    return { ...cachedEntry.payload, cached: true };
  }

  return deduplicator.run(`geocode:${normalizedKey}`, async () => {
    const params = new URLSearchParams({ q: query });
    const response = await fetch(`/api/geocode?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });

    if (!response.ok) {
      throw new Error(`Location lookup unavailable (HTTP ${response.status}).`);
    }

    const data = (await response.json()) as GeocodingResponse;
    clientCache.set(normalizedKey, {
      expiresAt: Date.now() + CLIENT_CACHE_TTL_MS,
      payload: data,
    });
    return data;
  });
}
