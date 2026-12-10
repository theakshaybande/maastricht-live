import type {
  LiveVehiclesResponse,
  StopDeparturesResponse,
  TransitHealthStatus,
  TransitRouteGeometry,
  TransitRouteSummary,
  TransitServiceAlert,
  TransitStopSummary,
} from '../types/transit';

export interface NearbyBusStop extends TransitStopSummary {
  distanceMeters: number;
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw new Error(`Transit API request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export function fetchTransitHealth(signal?: AbortSignal): Promise<TransitHealthStatus> {
  return fetchJson<TransitHealthStatus>('/api/transit/health', signal);
}

export function fetchLiveVehicles(
  routeId?: string,
  signal?: AbortSignal
): Promise<LiveVehiclesResponse> {
  const query = routeId ? `?routeId=${encodeURIComponent(routeId)}` : '';
  return fetchJson<LiveVehiclesResponse>(`/api/transit/vehicles${query}`, signal);
}

export async function fetchTransitRoutes(
  signal?: AbortSignal
): Promise<{ routes: TransitRouteSummary[]; health: TransitHealthStatus }> {
  return fetchJson<{ routes: TransitRouteSummary[]; health: TransitHealthStatus }>(
    '/api/transit/routes',
    signal
  );
}

export function fetchRouteGeometry(
  routeId: string,
  signal?: AbortSignal
): Promise<TransitRouteGeometry> {
  return fetchJson<TransitRouteGeometry>(
    `/api/transit/routes/${encodeURIComponent(routeId)}`,
    signal
  );
}

export async function searchBusStops(
  query: string,
  signal?: AbortSignal
): Promise<TransitStopSummary[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const data = await fetchJson<{ stops: TransitStopSummary[] }>(
    `/api/transit/stops/search?q=${encodeURIComponent(trimmed)}`,
    signal
  );
  return data.stops ?? [];
}

export async function fetchNearbyBusStops(
  lat: number,
  lng: number,
  radius = 900,
  signal?: AbortSignal
): Promise<NearbyBusStop[]> {
  const data = await fetchJson<{ stops: NearbyBusStop[] }>(
    `/api/transit/stops/nearby?lat=${encodeURIComponent(lat.toFixed(6))}&lng=${encodeURIComponent(
      lng.toFixed(6)
    )}&radius=${encodeURIComponent(String(radius))}`,
    signal
  );
  return data.stops ?? [];
}

export function fetchStopDepartures(
  stopId: string,
  signal?: AbortSignal
): Promise<StopDeparturesResponse> {
  return fetchJson<StopDeparturesResponse>(
    `/api/transit/stops/${encodeURIComponent(stopId)}/departures`,
    signal
  );
}

export async function fetchTransitAlerts(
  signal?: AbortSignal
): Promise<TransitServiceAlert[]> {
  const data = await fetchJson<{ alerts: TransitServiceAlert[] }>(
    '/api/transit/alerts',
    signal
  );
  return data.alerts ?? [];
}
