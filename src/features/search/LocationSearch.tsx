import { useEffect, useMemo, useRef, useState } from 'react';
import { Bus, LocateFixed, Loader2, MapPin, Search, X } from 'lucide-react';
import { MAASTRICHT_LANDMARKS } from '../../configuration/landmarks';
import { searchMaastrichtLocations } from '../../services/geocodingService';
import {
  fetchNearbyBusStops,
  searchBusStops,
  type NearbyBusStop,
} from '../../services/transitService';
import type { GeocodingResult } from '../../types/geocoding';
import type { Coordinates, LandmarkPreset, MapCameraTarget } from '../../types/map';
import type { TransitRouteSummary, TransitStopSummary } from '../../types/transit';

interface LocationSearchProps {
  enabled: boolean;
  routes: TransitRouteSummary[];
  mapCenter: Coordinates;
  onSelectLocation: (target: MapCameraTarget) => void;
  onSelectLandmark?: (landmark: LandmarkPreset) => void;
  onSelectBusStop: (stop: TransitStopSummary) => void;
  onSelectBusRoute: (route: TransitRouteSummary) => void;
  onClearFocus: () => void;
}

export function LocationSearch({
  enabled,
  routes,
  mapCenter,
  onSelectLocation,
  onSelectLandmark,
  onSelectBusStop,
  onSelectBusRoute,
  onClearFocus,
}: LocationSearchProps) {
  const [query, setQuery] = useState('');
  const [stopResults, setStopResults] = useState<TransitStopSummary[]>([]);
  const [nearbyStops, setNearbyStops] = useState<NearbyBusStop[]>([]);
  const [loadingNearby, setLoadingNearby] = useState(false);
  const [remoteResults, setRemoteResults] = useState<GeocodingResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const suppressSearchForQueryRef = useRef<string | null>(null);

  // Quick-access top Maastricht city lines for 1-tap selection when opening search
  const featuredRoutes = useMemo(() => {
    const preferred = ['1', '2', '3', '4', '5', '6', '7', '10'];
    const byShort = new Map<string, TransitRouteSummary>();
    for (const r of routes) {
      if (!byShort.has(r.shortName)) {
        byShort.set(r.shortName, r);
      }
    }
    const list: TransitRouteSummary[] = [];
    for (const num of preferred) {
      const found = byShort.get(num);
      if (found) list.push(found);
    }
    return list.length > 0 ? list : routes.slice(0, 8);
  }, [routes]);

  // Instant matching against Maastricht bus routes (e.g. "5", "bus 5", "Daalhof", "Heugem")
  const routeMatches = useMemo(() => {
    const raw = query.trim().toLowerCase();
    if (!raw) return [];
    const cleaned = raw.replace(/^(bus|lijn|line)\s+/i, '').trim();
    if (!cleaned) return [];
    return routes
      .filter(
        (r) =>
          r.shortName.toLowerCase() === cleaned ||
          r.shortName.toLowerCase().startsWith(cleaned) ||
          r.longName.toLowerCase().includes(cleaned) ||
          r.directions.some((d) => d.headsign.toLowerCase().includes(cleaned))
      )
      .slice(0, 4);
  }, [query, routes]);

  // Instant local matches against Maastricht's curated landmarks
  const landmarkMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) {
      return [];
    }
    return MAASTRICHT_LANDMARKS.filter(
      (item) =>
        item.id !== 'overview' &&
        (item.name.toLowerCase().includes(q) ||
          item.shortName.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q))
    ).slice(0, 3);
  }, [query]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, []);

  // Debounced search across Maastricht GTFS bus stops + Nominatim street geocoder
  useEffect(() => {
    const trimmed = query.trim();
    if (suppressSearchForQueryRef.current && suppressSearchForQueryRef.current === trimmed) {
      return;
    }
    if (trimmed.length < 2) {
      setStopResults([]);
      setRemoteResults([]);
      setErrorMessage(null);
      setIsLoading(false);
      setHasSearched(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const [stopsRes, geoRes] = await Promise.allSettled([
          searchBusStops(trimmed, controller.signal),
          enabled
            ? searchMaastrichtLocations(trimmed, controller.signal)
            : Promise.resolve({ query: trimmed, results: [] as GeocodingResult[] }),
        ]);

        if (controller.signal.aborted) return;

        if (stopsRes.status === 'fulfilled') {
          setStopResults(stopsRes.value.slice(0, 6));
        } else {
          setStopResults([]);
        }

        if (geoRes.status === 'fulfilled') {
          setRemoteResults(geoRes.value.results.slice(0, 4));
        } else {
          setRemoteResults([]);
        }

        setHasSearched(true);
        setDropdownOpen(true);
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to complete search.'
        );
        setHasSearched(true);
        setDropdownOpen(true);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, enabled]);

  const handleFindNearbyStops = async () => {
    setLoadingNearby(true);
    setDropdownOpen(true);
    try {
      let target = mapCenter;
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              timeout: 3500,
              maximumAge: 60_000,
            });
          });
          // Only use device GPS if user is actually within the Maastricht area
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          if (lat >= 50.78 && lat <= 50.92 && lng >= 5.60 && lng <= 5.80) {
            target = { lat, lng };
          }
        } catch {
          // Fall back gracefully to current map center
        }
      }
      const found = await fetchNearbyBusStops(target.lat, target.lng, 1000);
      setNearbyStops(found.slice(0, 6));
    } catch {
      setNearbyStops([]);
    } finally {
      setLoadingNearby(false);
    }
  };

  const handleSelectStopItem = (stop: TransitStopSummary) => {
    suppressSearchForQueryRef.current = stop.name.trim();
    setQuery(stop.name);
    setDropdownOpen(false);
    onSelectBusStop(stop);
  };

  const handleSelectRouteItem = (route: TransitRouteSummary) => {
    const label = `Bus ${route.shortName}`;
    suppressSearchForQueryRef.current = label;
    setQuery(label);
    setDropdownOpen(false);
    onSelectBusRoute(route);
  };

  const handleSelectRemote = (item: GeocodingResult) => {
    suppressSearchForQueryRef.current = item.name.trim();
    setQuery(item.name);
    setDropdownOpen(false);
    onSelectLocation({
      center: item.coordinates,
      zoom: 16.2,
      label: item.name,
    });
  };

  const handleSelectLocal = (landmark: LandmarkPreset) => {
    suppressSearchForQueryRef.current = landmark.name.trim();
    setQuery(landmark.name);
    setDropdownOpen(false);
    if (onSelectLandmark) {
      onSelectLandmark(landmark);
    } else {
      onSelectLocation({
        center: landmark.coordinates,
        zoom: landmark.zoom,
        bearing: landmark.bearing,
        pitch: landmark.pitch,
        label: landmark.name,
      });
    }
  };

  const handleClear = () => {
    suppressSearchForQueryRef.current = null;
    setQuery('');
    setStopResults([]);
    setRemoteResults([]);
    setNearbyStops([]);
    setErrorMessage(null);
    setHasSearched(false);
    setDropdownOpen(false);
    onClearFocus();
  };

  const hasQuery = query.trim().length > 0;
  const hasAnySearchResults =
    stopResults.length > 0 ||
    routeMatches.length > 0 ||
    landmarkMatches.length > 0 ||
    remoteResults.length > 0;

  return (
    <div
      ref={containerRef}
      data-hud-chrome="true"
      className="pointer-events-auto relative w-[min(285px,calc(100vw-24px))] sm:w-[300px]"
    >
      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#8A7765]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => {
            suppressSearchForQueryRef.current = null;
            setQuery(event.target.value);
            setNearbyStops([]);
            setDropdownOpen(true);
          }}
          onFocus={() => {
            if (!suppressSearchForQueryRef.current) {
              setDropdownOpen(true);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setDropdownOpen(false);
            } else if (event.key === 'Enter') {
              if (stopResults.length > 0) {
                event.preventDefault();
                handleSelectStopItem(stopResults[0]);
              } else if (routeMatches.length > 0) {
                event.preventDefault();
                handleSelectRouteItem(routeMatches[0]);
              } else if (landmarkMatches.length > 0) {
                event.preventDefault();
                handleSelectLocal(landmarkMatches[0]);
              } else if (remoteResults.length > 0) {
                event.preventDefault();
                handleSelectRemote(remoteResults[0]);
              }
            }
          }}
          placeholder="Search stop, bus, or place…"
          aria-label="Search bus stops, routes, or locations in Maastricht"
          autoComplete="off"
          className="h-9 w-full rounded-xl border border-[#DDD2BE]/90 bg-[#FBF7EE]/94 pl-8.5 pr-8 text-xs text-[#3B3027] placeholder:text-[#8E7B69] shadow-md shadow-[#6C5842]/10 backdrop-blur-sm transition-[border-color] focus:border-[#D2745E] focus:outline-none"
        />

        {isLoading ? (
          <Loader2
            className="absolute right-2.5 h-3.5 w-3.5 animate-spin text-[#C8644D]"
            aria-label="Searching Maastricht"
          />
        ) : query.length > 0 ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear search"
            className="absolute right-2 flex h-5 w-5 items-center justify-center rounded text-[#8A7765] hover:text-[#2E241C]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Quick Bus Lines & Nearby Stops drawer when input is focused & empty */}
      {dropdownOpen && !hasQuery && (
        <div className="mt-1.5 overflow-hidden rounded-xl border border-[#DDD2BE] bg-[#FBF7EE]/98 p-2.5 shadow-xl shadow-[#6C5842]/15 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-[#8A7562]">
              Maastricht Bus Lines
            </span>
            <button
              type="button"
              onClick={handleFindNearbyStops}
              className="inline-flex items-center gap-1 rounded-lg bg-[#EFE6D4] px-2 py-1 text-[10px] font-semibold text-[#4B3C30] hover:bg-[#E5D8C1]"
            >
              {loadingNearby ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : (
                <LocateFixed className="h-3 w-3 text-[#C95D48]" aria-hidden="true" />
              )}
              Nearby stops
            </button>
          </div>

          {featuredRoutes.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {featuredRoutes.map((route) => (
                <button
                  key={route.routeId}
                  type="button"
                  onClick={() => handleSelectRouteItem(route)}
                  title={`Bus ${route.shortName} — ${route.longName}`}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-[#FFFDF9] shadow-xs transition-transform active:scale-95"
                  style={{ backgroundColor: route.color }}
                >
                  <span>{route.shortName}</span>
                  {route.activeVehicleCount > 0 && (
                    <span className="rounded bg-white/22 px-1 text-[9px] font-medium">
                      {route.activeVehicleCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          {nearbyStops.length > 0 && (
            <div className="mt-2.5 border-t border-[#ECE2CE] pt-2">
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[#8A7562]">
                Stops nearby
              </div>
              <ul className="max-h-40 space-y-0.5 overflow-y-auto panel-scroll">
                {nearbyStops.map((stop) => (
                  <li key={stop.stopId}>
                    <button
                      type="button"
                      onClick={() => handleSelectStopItem(stop)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-[#F1E8D7]"
                    >
                      <span className="truncate font-medium text-[#2E241C]">
                        {stop.name}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-[#8C7765]">
                        {stop.distanceMeters}m
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Active search results dropdown */}
      {dropdownOpen &&
        hasQuery &&
        (hasAnySearchResults || errorMessage || (hasSearched && !isLoading)) && (
          <div
            role="listbox"
            aria-label="Maastricht search results"
            className="mt-1.5 overflow-hidden rounded-xl border border-[#DDD2BE] bg-[#FBF7EE]/98 shadow-xl shadow-[#6C5842]/15 backdrop-blur-md"
          >
            {errorMessage && !hasAnySearchResults ? (
              <div className="px-3 py-2.5 text-xs text-[#A84D38]">{errorMessage}</div>
            ) : !hasAnySearchResults ? (
              <div className="px-3 py-2.5 text-xs text-[#7B6958]">
                No bus stops or places found for &ldquo;{query.trim()}&rdquo;.
              </div>
            ) : (
              <ul className="max-h-72 divide-y divide-[#ECE3D2] overflow-y-auto panel-scroll">
                {/* 1. Bus Stops (e.g., Maastricht, Kapittellaan) */}
                {stopResults.map((stop) => (
                  <li key={`stop-${stop.stopId}`}>
                    <button
                      type="button"
                      role="option"
                      aria-selected="false"
                      onClick={() => handleSelectStopItem(stop)}
                      className="flex w-full items-start gap-2.5 px-3 py-2 text-left transition-[background-color] hover:bg-[#F1E8D7] focus-visible:bg-[#F1E8D7] focus-visible:outline-none"
                    >
                      <Bus
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C95D48]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-[#2E241C]">
                          {stop.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-[#7A6857]">
                          <span>Bus stop</span>
                          {stop.routeShortNames.length > 0 && (
                            <span>· Lines {stop.routeShortNames.slice(0, 6).join(', ')}</span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                ))}

                {/* 2. Bus Routes (e.g., Bus 5 Daalhof - Heugem) */}
                {routeMatches.map((route) => (
                  <li key={`route-${route.routeId}`}>
                    <button
                      type="button"
                      role="option"
                      aria-selected="false"
                      onClick={() => handleSelectRouteItem(route)}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-[background-color] hover:bg-[#F1E8D7] focus-visible:bg-[#F1E8D7] focus-visible:outline-none"
                    >
                      <span
                        className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md px-1.5 text-[11px] font-bold text-[#FFFDF9]"
                        style={{ backgroundColor: route.color }}
                      >
                        {route.shortName}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-[#2E241C]">
                          Bus {route.shortName} · {route.longName}
                        </div>
                        <div className="text-[10px] text-[#7A6857]">
                          {route.operatorName}
                          {route.activeVehicleCount > 0
                            ? ` · ${route.activeVehicleCount} live right now`
                            : ''}
                        </div>
                      </div>
                    </button>
                  </li>
                ))}

                {/* 3. Maastricht Landmarks */}
                {landmarkMatches.map((landmark) => (
                  <li key={`lm-${landmark.id}`}>
                    <button
                      type="button"
                      role="option"
                      aria-selected="false"
                      onClick={() => handleSelectLocal(landmark)}
                      className="flex w-full items-start gap-2.5 px-3 py-2 text-left transition-[background-color] hover:bg-[#F1E8D7] focus-visible:bg-[#F1E8D7] focus-visible:outline-none"
                    >
                      <MapPin
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C8644D]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-[#2E241C]">
                          {landmark.name}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#7A6857]">
                          {landmark.subtitle}
                        </div>
                      </div>
                    </button>
                  </li>
                ))}

                {/* 4. Streets / Places */}
                {remoteResults.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected="false"
                      onClick={() => handleSelectRemote(item)}
                      className="flex w-full items-start gap-2.5 px-3 py-2 text-left transition-[background-color] hover:bg-[#F1E8D7] focus-visible:bg-[#F1E8D7] focus-visible:outline-none"
                    >
                      <MapPin
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#58A7B0]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium text-[#2E241C]">
                          {item.name}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#7A6857]">
                          {item.displayName}
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
    </div>
  );
}
