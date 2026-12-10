import { Router } from 'express';
import { APP_CONFIG } from '../../configuration/appConfig.ts';
import { MAASTRICHT_OPERATIONAL_BOUNDS } from '../../configuration/maastrichtConfig.ts';
import type { GeocodingResponse, GeocodingResult } from '../../types/geocoding.ts';
import { RequestDeduplicator } from '../../utilities/requestDeduplicator.ts';

interface NominatimItem {
  place_id: number;
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  class?: string;
  type?: string;
  boundingbox?: [string, string, string, string];
}

const DEFAULT_NOMINATIM_ORIGIN = 'https://nominatim.openstreetmap.org';
const ALLOWED_GEOCODING_HOSTS = new Set<string>([
  'nominatim.openstreetmap.org',
  'photon.komoot.io',
]);
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;

const responseCache = new Map<string, { expiresAt: number; data: GeocodingResponse }>();
const deduplicator = new RequestDeduplicator();

function resolveSafeProviderOrigin(): string {
  const raw = process.env.GEOCODING_PROVIDER_URL?.trim();
  if (!raw) {
    return DEFAULT_NOMINATIM_ORIGIN;
  }

  try {
    const parsed = new URL(raw);
    const hostname = parsed.hostname.toLowerCase();
    const isPrivateOrLocal =
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname.startsWith('10.') ||
      hostname.startsWith('192.168.') ||
      hostname.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname);

    if (parsed.protocol !== 'https:' || isPrivateOrLocal || !ALLOWED_GEOCODING_HOSTS.has(hostname)) {
      return DEFAULT_NOMINATIM_ORIGIN;
    }

    return parsed.origin;
  } catch {
    return DEFAULT_NOMINATIM_ORIGIN;
  }
}

function sanitizeQuery(raw: unknown): string {
  if (typeof raw !== 'string') {
    return '';
  }
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

function mapNominatimResult(item: NominatimItem): GeocodingResult | null {
  const lat = Number.parseFloat(item.lat);
  const lng = Number.parseFloat(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  let boundingBox: [number, number, number, number] | undefined;
  if (Array.isArray(item.boundingbox) && item.boundingbox.length === 4) {
    const south = Number.parseFloat(item.boundingbox[0]);
    const north = Number.parseFloat(item.boundingbox[1]);
    const west = Number.parseFloat(item.boundingbox[2]);
    const east = Number.parseFloat(item.boundingbox[3]);
    if ([south, north, west, east].every(Number.isFinite)) {
      boundingBox = [west, south, east, north];
    }
  }

  const fallbackName = item.display_name.split(',')[0]?.trim() || item.display_name;

  return {
    id: String(item.place_id),
    name: item.name?.trim() || fallbackName,
    displayName: item.display_name,
    category: item.class ?? 'place',
    type: item.type ?? 'location',
    coordinates: { lat, lng },
    boundingBox,
  };
}

function setBoundedCache(key: string, data: GeocodingResponse): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) {
      responseCache.delete(oldestKey);
    }
  }
  responseCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data,
  });
}

export function createGeocodeRouter(): Router {
  const router = Router();

  router.get('/geocode', async (req, res) => {
    const enabled = process.env.GEOCODING_ENABLED !== 'false';
    const query = sanitizeQuery(req.query.q);

    if (!enabled) {
      const disabledPayload: GeocodingResponse = {
        configured: false,
        provider: 'Disabled',
        query,
        results: [],
        cached: false,
        attribution: '',
      };
      res.json(disabledPayload);
      return;
    }

    if (query.length < 2) {
      res.status(400).json({
        error: 'Search query must be at least 2 characters.',
      });
      return;
    }

    const cacheKey = query.toLowerCase();
    const cached = responseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ ...cached.data, cached: true });
      return;
    }

    try {
      const payload = await deduplicator.run(`nominatim:${cacheKey}`, async () => {
        const origin = resolveSafeProviderOrigin();
        const searchParams = new URLSearchParams({
          q: query,
          format: 'jsonv2',
          limit: '6',
          addressdetails: '0',
          viewbox: `${MAASTRICHT_OPERATIONAL_BOUNDS.west},${MAASTRICHT_OPERATIONAL_BOUNDS.north},${MAASTRICHT_OPERATIONAL_BOUNDS.east},${MAASTRICHT_OPERATIONAL_BOUNDS.south}`,
          bounded: '1',
          'accept-language': 'en,nl',
        });

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 6000);

        try {
          const upstream = await fetch(`${origin}/search?${searchParams.toString()}`, {
            method: 'GET',
            headers: {
              Accept: 'application/json',
              'User-Agent': `MaastrichtLive/${APP_CONFIG.version} (https://${APP_CONFIG.productionDomain})`,
            },
            signal: controller.signal,
          });

          if (!upstream.ok) {
            throw new Error(`Upstream geocoding service returned HTTP ${upstream.status}`);
          }

          const rawItems = (await upstream.json()) as NominatimItem[];
          const results = Array.isArray(rawItems)
            ? rawItems
                .map(mapNominatimResult)
                .filter((item): item is GeocodingResult => item !== null)
            : [];

          const responsePayload: GeocodingResponse = {
            configured: true,
            provider: 'OpenStreetMap Nominatim',
            query,
            results,
            cached: false,
            attribution: '© OpenStreetMap contributors',
          };

          setBoundedCache(cacheKey, responsePayload);
          return responsePayload;
        } finally {
          clearTimeout(timeout);
        }
      });

      res.json(payload);
    } catch {
      res.status(502).json({
        error: 'Location search is temporarily unavailable. Please try again shortly.',
      });
    }
  });

  return router;
}
