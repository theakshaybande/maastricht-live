import { Bus, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AboutModal from './components/AboutModal';
import { BottomStatusBar } from './components/BottomStatusBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopNavBar } from './components/TopNavBar';
import { getLandmarkById, MAASTRICHT_LANDMARKS } from './configuration/landmarks';
import { MAASTRICHT_DEFAULT_VIEWPORT } from './configuration/maastrichtConfig';
import { LandmarkBar } from './features/landmarks/LandmarkBar';
import { LocationSearch } from './features/search/LocationSearch';
import { ActiveRouteBar } from './features/transit/ActiveRouteBar';
import { BusStopPopup } from './features/transit/BusStopPopup';
import { VehiclePopup } from './features/transit/VehiclePopup';
import { MaastrichtMap, type MaastrichtMapHandle } from './map/MaastrichtMap';
import { MapControls } from './map/MapControls';
import { DEFAULT_MAP_THEME } from './map/mapStyles';
import { fetchSystemHealth } from './services/systemStatusService';
import {
  fetchLiveVehicles,
  fetchRouteGeometry,
  fetchStopDepartures,
  fetchTransitRoutes,
} from './services/transitService';
import type {
  LandmarkPreset,
  MapCameraTarget,
  MapThemeId,
  MapViewportState,
} from './types/map';
import type { MapPopupContent } from './types/overlay';
import type {
  LiveBusVehicle,
  StopDeparturesResponse,
  TransitRouteGeometry,
  TransitRouteSummary,
  TransitStopSummary,
} from './types/transit';

const CATEGORY_LABELS: Record<LandmarkPreset['category'], string> = {
  overview: 'Maastricht',
  bridge: 'Maas Bridge',
  square: 'Historic Square',
  landmark: 'Landmark',
  district: 'Quarter',
  waterway: 'Waterway',
};

const CLIENT_VEHICLE_POLL_MS = 30_000;

export default function App() {
  const mapRef = useRef<MaastrichtMapHandle | null>(null);
  const routeBusCycleRef = useRef<number>(0);

  const [styleId, setStyleId] = useState<MapThemeId>(DEFAULT_MAP_THEME);
  const [show3DBuildings, setShow3DBuildings] = useState<boolean>(true);
  const [showBuses, setShowBuses] = useState<boolean>(true);
  const [showLandmarks, setShowLandmarks] = useState<boolean>(true);
  const [isTourActive, setIsTourActive] = useState<boolean>(false);
  const [aboutOpen, setAboutOpen] = useState<boolean>(false);
  const [activeLandmarkId, setActiveLandmarkId] = useState<string | null>('overview');
  const [activePopup, setActivePopup] = useState<MapPopupContent | null>(null);
  const [viewport, setViewport] = useState<MapViewportState>(MAASTRICHT_DEFAULT_VIEWPORT);
  const [geocodingEnabled, setGeocodingEnabled] = useState<boolean>(true);

  // Live Maastricht Bus Tracking state (layered cleanly over the illustrated canvas)
  const [liveVehicles, setLiveVehicles] = useState<LiveBusVehicle[]>([]);
  const [feedAgeSeconds, setFeedAgeSeconds] = useState<number | null>(null);
  const [feedStatus, setFeedStatus] = useState<'healthy' | 'stale' | 'offline' | 'loading'>('loading');
  const [routes, setRoutes] = useState<TransitRouteSummary[]>([]);
  const [activeRoute, setActiveRoute] = useState<TransitRouteGeometry | null>(null);
  const [focusedDirectionId, setFocusedDirectionId] = useState<number | null>(null);
  const [selectedVehicleKey, setSelectedVehicleKey] = useState<string | null>(null);
  const [followingVehicleKey, setFollowingVehicleKey] = useState<string | null>(null);
  const [selectedStop, setSelectedStop] = useState<TransitStopSummary | null>(null);
  const [stopDepartures, setStopDepartures] = useState<StopDeparturesResponse | null>(null);
  const [stopLoading, setStopLoading] = useState<boolean>(false);
  const [stopError, setStopError] = useState<string | null>(null);

  const selectedVehicle = useMemo(
    () =>
      selectedVehicleKey
        ? liveVehicles.find((v) => v.vehicleKey === selectedVehicleKey) ?? null
        : null,
    [liveVehicles, selectedVehicleKey]
  );

  const liveBusesOnActiveRoute = useMemo(() => {
    if (!activeRoute) return [];
    return liveVehicles.filter((v) => {
      if (v.routeId !== activeRoute.routeId) return false;
      if (focusedDirectionId !== null && v.directionId !== focusedDirectionId) {
        return false;
      }
      return true;
    });
  }, [liveVehicles, activeRoute, focusedDirectionId]);

  // Ensure light document class for our sunlit illustrated city canvas
  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  // Check whether backend Nominatim geocoding proxy is active
  useEffect(() => {
    const controller = new AbortController();
    fetchSystemHealth(controller.signal)
      .then((info) => {
        setGeocodingEnabled(Boolean(info.geocoding?.enabled));
      })
      .catch(() => {
        setGeocodingEnabled(false);
      });
    return () => {
      controller.abort();
    };
  }, []);

  const lastFeedTimestampMsRef = useRef<number | null>(null);

  // Poll server-side OVapi vehicle cache every 30s (server polls OVapi every 60s)
  useEffect(() => {
    let cancelled = false;

    const loadTransit = async () => {
      try {
        const [vehRes, routesRes] = await Promise.all([
          fetchLiveVehicles(),
          fetchTransitRoutes(),
        ]);
        if (cancelled) return;
        const parsedFeedMs = vehRes.feedTimestampIso
          ? Date.parse(vehRes.feedTimestampIso)
          : Number.NaN;
        lastFeedTimestampMsRef.current = Number.isFinite(parsedFeedMs)
          ? parsedFeedMs
          : Date.now() - (vehRes.feedAgeSeconds ?? 0) * 1000;
        setLiveVehicles(vehRes.vehicles);
        setFeedAgeSeconds(vehRes.feedAgeSeconds);
        const computedStatus =
          vehRes.isStale || (vehRes.feedAgeSeconds !== null && vehRes.feedAgeSeconds > 180)
            ? 'stale'
            : 'healthy';
        setFeedStatus(
          vehRes.vehicles.length === 0 && vehRes.feedTimestampIso === null
            ? 'loading'
            : computedStatus
        );
        if (routesRes.routes.length > 0) {
          setRoutes(routesRes.routes);
        }
      } catch {
        if (!cancelled) {
          setFeedStatus('offline');
        }
      }
    };

    void loadTransit();
    const pollId = window.setInterval(() => {
      void loadTransit();
    }, CLIENT_VEHICLE_POLL_MS);

    // Quick local-cache re-check after 6s & 14s on cold load so buses show up immediately once server poll finishes
    const quickRetry1 = window.setTimeout(() => {
      if (lastFeedTimestampMsRef.current === null) {
        void loadTransit();
      }
    }, 6_000);
    const quickRetry2 = window.setTimeout(() => {
      if (lastFeedTimestampMsRef.current === null) {
        void loadTransit();
      }
    }, 14_000);

    // Tick local feed & per-vehicle GPS freshness every 15s so stale positions are never displayed as live
    const freshnessId = window.setInterval(() => {
      const feedMs = lastFeedTimestampMsRef.current;
      if (feedMs === null) return;
      const nowMs = Date.now();
      const computedFeedAge = Math.max(0, Math.round((nowMs - feedMs) / 1000));
      setFeedAgeSeconds(computedFeedAge);
      if (computedFeedAge > 180) {
        setFeedStatus((prev) => (prev === 'offline' ? prev : 'stale'));
      }
      setLiveVehicles((prev) => {
        let changed = false;
        const next = prev.map((v) => {
          const isNowStale =
            Number.isFinite(v.reportedEpochMs) && v.reportedEpochMs > 0
              ? nowMs - v.reportedEpochMs > 180_000
              : computedFeedAge > 180;
          if (isNowStale !== v.isStale) {
            changed = true;
            return { ...v, isStale: isNowStale };
          }
          return v;
        });
        return changed ? next : prev;
      });
    }, 15_000);

    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      window.clearInterval(freshnessId);
      window.clearTimeout(quickRetry1);
      window.clearTimeout(quickRetry2);
    };
  }, []);

  // Keep camera smoothly centered on a followed bus as new live GPS coordinates arrive
  useEffect(() => {
    if (!followingVehicleKey) return;
    const target = liveVehicles.find((v) => v.vehicleKey === followingVehicleKey);
    if (target) {
      mapRef.current?.easeToCenter(target.coordinates);
    }
  }, [liveVehicles, followingVehicleKey]);

  // Allow Escape key to dismiss open popups, modal, or optional tour cleanly
  useEffect(() => {
    if (!activePopup && !selectedVehicleKey && !selectedStop && !aboutOpen && !isTourActive) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAboutOpen(false);
        setIsTourActive(false);
        setActivePopup(null);
        setSelectedVehicleKey(null);
        setFollowingVehicleKey(null);
        setSelectedStop(null);
        setStopDepartures(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activePopup, selectedVehicleKey, selectedStop, aboutOpen, isTourActive]);

  // Optional cinematic landmark flyover tour (user-triggered only, never auto-starts)
  useEffect(() => {
    if (!isTourActive) return;
    const tourStops = MAASTRICHT_LANDMARKS.filter((l) => l.id !== 'overview');
    if (tourStops.length === 0) return;

    let stepIdx = Math.max(
      0,
      tourStops.findIndex((l) => l.id === activeLandmarkId)
    );

    const flyToStop = (idx: number) => {
      const stop = tourStops[idx % tourStops.length];
      setActiveLandmarkId(stop.id);
      setActivePopup({
        id: stop.id,
        coordinates: stop.coordinates,
        title: stop.name,
        subtitle: stop.subtitle,
        categoryLabel: CATEGORY_LABELS[stop.category],
      });
      mapRef.current?.flyToLocation({
        center: stop.coordinates,
        zoom: stop.zoom,
        bearing: stop.bearing,
        pitch: show3DBuildings ? stop.pitch : 0,
      });
    };

    flyToStop(stepIdx);
    const timer = window.setInterval(() => {
      stepIdx = (stepIdx + 1) % tourStops.length;
      flyToStop(stepIdx);
    }, 5200);

    return () => {
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTourActive, show3DBuildings]);

  const loadRouteGeometry = useCallback(
    async (
      routeId: string,
      directionId: number | null = null,
      fitToScreen = true
    ) => {
      try {
        const geom = await fetchRouteGeometry(routeId);
        setActiveRoute(geom);
        setFocusedDirectionId(directionId);
        routeBusCycleRef.current = 0;

        if (fitToScreen) {
          const allCoords = geom.directions
            .filter((d) => directionId === null || d.directionId === directionId)
            .flatMap((d) => d.coordinates);
          if (allCoords.length >= 2) {
            mapRef.current?.fitRouteCoordinates(allCoords);
          }
        }
      } catch {
        // Ignore if route has no geometry
      }
    },
    []
  );

  const openStopById = useCallback(
    async (stopId: string, knownStop?: TransitStopSummary) => {
      setActivePopup(null);
      setSelectedVehicleKey(null);
      setFollowingVehicleKey(null);
      setActiveLandmarkId(null);
      setStopLoading(true);
      setStopError(null);

      if (knownStop) {
        setSelectedStop(knownStop);
        mapRef.current?.flyToLocation({
          center: knownStop.coordinates,
          zoom: 15.6,
          pitch: show3DBuildings ? 42 : 0,
        });
      }

      try {
        const depData = await fetchStopDepartures(stopId);
        setStopDepartures(depData);
        setSelectedStop(depData.stop);
        if (!knownStop) {
          mapRef.current?.flyToLocation({
            center: depData.stop.coordinates,
            zoom: 15.6,
            pitch: show3DBuildings ? 42 : 0,
          });
        }

        // If this stop is served by a single primary route (e.g. Kapittellaan -> Bus 5),
        // automatically display its genuine street-following GTFS route geometry without zooming away!
        if (depData.routes.length === 1) {
          void loadRouteGeometry(depData.routes[0].routeId, null, false);
        }
      } catch (err: unknown) {
        setStopError(
          err instanceof Error ? err.message : 'Unable to load stop departures.'
        );
      } finally {
        setStopLoading(false);
      }
    },
    [show3DBuildings, loadRouteGeometry]
  );

  const handleSelectLandmark = useCallback(
    (landmark: LandmarkPreset) => {
      setIsTourActive(false);
      setActiveLandmarkId(landmark.id);
      setSelectedVehicleKey(null);
      setFollowingVehicleKey(null);
      setSelectedStop(null);
      setStopDepartures(null);

      if (landmark.id === 'overview') {
        setActivePopup(null);
      } else {
        setActivePopup({
          id: landmark.id,
          coordinates: landmark.coordinates,
          title: landmark.name,
          subtitle: landmark.subtitle,
          categoryLabel: CATEGORY_LABELS[landmark.category],
        });
      }
      mapRef.current?.flyToLocation({
        center: landmark.coordinates,
        zoom: landmark.zoom,
        bearing: landmark.bearing,
        pitch: show3DBuildings ? landmark.pitch : 0,
      });
    },
    [show3DBuildings]
  );

  const handleSelectLandmarkById = useCallback(
    (landmarkId: string) => {
      const found = getLandmarkById(landmarkId);
      if (found) {
        handleSelectLandmark(found);
      }
    },
    [handleSelectLandmark]
  );

  const handleSelectVehicle = useCallback(
    (vehicleKey: string) => {
      const found = liveVehicles.find((v) => v.vehicleKey === vehicleKey);
      if (!found) return;
      setActivePopup(null);
      setSelectedStop(null);
      setStopDepartures(null);
      setSelectedVehicleKey(vehicleKey);

      mapRef.current?.flyToLocation({
        center: found.coordinates,
        zoom: Math.max(viewport.zoom, 15.2),
        pitch: show3DBuildings ? 44 : 0,
      });

      if (found.routeId && activeRoute?.routeId !== found.routeId) {
        void loadRouteGeometry(found.routeId, found.directionId, false);
      }
    },
    [liveVehicles, viewport.zoom, show3DBuildings, activeRoute?.routeId, loadRouteGeometry]
  );

  const handleFocusLiveVehicleFromStop = useCallback(
    (tripId: string, vehicleId: string | null) => {
      const match = liveVehicles.find(
        (v) =>
          (tripId && v.tripId === tripId) ||
          (vehicleId && (v.vehicleId === vehicleId || v.vehicleLabel === vehicleId))
      );
      if (!match) return;
      setSelectedStop(null);
      setStopDepartures(null);
      setSelectedVehicleKey(match.vehicleKey);
      setFollowingVehicleKey(match.vehicleKey);
      mapRef.current?.flyToLocation({
        center: match.coordinates,
        zoom: 15.8,
        pitch: show3DBuildings ? 44 : 0,
      });
      if (match.routeId) {
        void loadRouteGeometry(match.routeId, match.directionId, false);
      }
    },
    [liveVehicles, show3DBuildings, loadRouteGeometry]
  );

  const handleCycleLiveBusOnRoute = useCallback(() => {
    if (liveBusesOnActiveRoute.length === 0) return;
    const idx = routeBusCycleRef.current % liveBusesOnActiveRoute.length;
    routeBusCycleRef.current = idx + 1;
    const bus = liveBusesOnActiveRoute[idx];
    setSelectedStop(null);
    setStopDepartures(null);
    setActivePopup(null);
    setSelectedVehicleKey(bus.vehicleKey);
    mapRef.current?.flyToLocation({
      center: bus.coordinates,
      zoom: 15.6,
      pitch: show3DBuildings ? 44 : 0,
    });
  }, [liveBusesOnActiveRoute, show3DBuildings]);

  const handleResetMaastricht = useCallback(() => {
    setIsTourActive(false);
    setActiveLandmarkId('overview');
    setActivePopup(null);
    setSelectedVehicleKey(null);
    setFollowingVehicleKey(null);
    setSelectedStop(null);
    setStopDepartures(null);
    setActiveRoute(null);
    setFocusedDirectionId(null);
    mapRef.current?.resetToMaastricht();
  }, []);

  const handleSelectSearchLocation = useCallback((target: MapCameraTarget) => {
    setActiveLandmarkId(null);
    setSelectedVehicleKey(null);
    setFollowingVehicleKey(null);
    setSelectedStop(null);
    setStopDepartures(null);
    if (target.label) {
      setActivePopup({
        id: `search-${target.center.lat}-${target.center.lng}`,
        coordinates: target.center,
        title: target.label,
        categoryLabel: 'Maastricht',
      });
    }
    mapRef.current?.flyToLocation(target);
  }, []);

  const handleClearSearchFocus = useCallback(() => {
    setActivePopup(null);
    setSelectedStop(null);
    setStopDepartures(null);
    setActiveRoute(null);
    setFocusedDirectionId(null);
    mapRef.current?.clearSearchFocus();
  }, []);

  const handleSelectBusRoute = useCallback(
    (route: TransitRouteSummary, directionId: number | null = null) => {
      setActivePopup(null);
      setActiveLandmarkId(null);
      void loadRouteGeometry(route.routeId, directionId, !selectedStop);
    },
    [loadRouteGeometry, selectedStop]
  );

  return (
    <ErrorBoundary>
      <div className="relative h-dvh w-screen overflow-hidden bg-[#F8F3E6] text-[#3B3027]">
        {/* Full-Viewport Illustrated Maastricht City Canvas + Live Buses Overlay */}
        <main className="relative h-full w-full overflow-hidden">
          <MaastrichtMap
            ref={mapRef}
            styleId={styleId}
            show3DBuildings={show3DBuildings}
            showLandmarkMarkers={showLandmarks}
            activeLandmarkId={activeLandmarkId}
            activePopup={activePopup}
            enforceBounds={true}
            liveVehicles={liveVehicles}
            activeRoute={activeRoute}
            focusedDirectionId={focusedDirectionId}
            selectedStop={selectedStop}
            selectedVehicleKey={selectedVehicleKey}
            followingVehicleKey={followingVehicleKey}
            showBuses={showBuses}
            onViewportChange={setViewport}
            onSelectLandmark={handleSelectLandmarkById}
            onSelectVehicle={(key) => {
              setIsTourActive(false);
              handleSelectVehicle(key);
            }}
            onSelectBusStop={(stopId) => {
              setIsTourActive(false);
              void openStopById(stopId);
            }}
            onCancelFollow={() => {
              setFollowingVehicleKey(null);
              setIsTourActive(false);
            }}
            onClosePopup={() => setActivePopup(null)}
          />

          {/* Almost-Invisible Floating Interface */}
          <div className="pointer-events-none absolute inset-0 z-20">
            {/* Small Maastricht Live Logo (Top-Left) + Optional Theme Selector (Top-Right) */}
            <TopNavBar
              styleId={styleId}
              onSelectStyle={setStyleId}
              onResetView={handleResetMaastricht}
            />

            {/* Compact Search (Stops, Bus Lines & Places) + Active Route Strip */}
            <div className="absolute top-14 left-3 lg:top-3 lg:left-1/2 lg:-translate-x-1/2 z-20 flex flex-col items-start lg:items-center gap-2">
              <LocationSearch
                enabled={geocodingEnabled}
                routes={routes}
                mapCenter={viewport.center}
                onSelectLocation={handleSelectSearchLocation}
                onSelectLandmark={handleSelectLandmark}
                onSelectBusStop={(stop) => void openStopById(stop.stopId, stop)}
                onSelectBusRoute={(route) => handleSelectBusRoute(route, null)}
                onClearFocus={handleClearSearchFocus}
              />

              {activeRoute && (
                <ActiveRouteBar
                  route={activeRoute}
                  focusedDirectionId={focusedDirectionId}
                  liveBusCountOnRoute={liveBusesOnActiveRoute.length}
                  onSelectDirection={setFocusedDirectionId}
                  onCycleLiveBus={handleCycleLiveBusOnRoute}
                  onClose={() => {
                    setActiveRoute(null);
                    setFocusedDirectionId(null);
                  }}
                />
              )}

              {/* Visible Loading Indicator Until Live Buses Appear On Map */}
              {showBuses && liveVehicles.length === 0 && feedStatus !== 'offline' && (
                <div
                  role="status"
                  aria-live="polite"
                  data-testid="buses-loading-indicator"
                  data-hud-chrome="true"
                  className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#DDD2BE]/95 bg-[#FBF7EE]/95 px-3.5 py-1.5 text-[11.5px] font-medium text-[#4A3B30] shadow-md shadow-[#6C5842]/12 backdrop-blur-sm"
                >
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-[#2E8A99]"
                    aria-hidden="true"
                  />
                  <Bus className="h-3.5 w-3.5 text-[#C8644D]" aria-hidden="true" />
                  <span>Loading live Maastricht buses…</span>
                </div>
              )}
            </div>

            {/* Friendly Selected Bus Information Card */}
            {selectedVehicle && (
              <div className="absolute bottom-16 left-3 sm:bottom-14 z-30">
                <VehiclePopup
                  vehicle={selectedVehicle}
                  isFollowing={followingVehicleKey === selectedVehicle.vehicleKey}
                  isRouteActive={activeRoute?.routeId === selectedVehicle.routeId}
                  onToggleFollow={() => {
                    if (followingVehicleKey === selectedVehicle.vehicleKey) {
                      setFollowingVehicleKey(null);
                    } else {
                      setFollowingVehicleKey(selectedVehicle.vehicleKey);
                      mapRef.current?.flyToLocation({
                        center: selectedVehicle.coordinates,
                        zoom: Math.max(viewport.zoom, 15.8),
                        pitch: show3DBuildings ? 44 : 0,
                      });
                    }
                  }}
                  onShowRoute={(routeId, dirId) =>
                    void loadRouteGeometry(routeId, dirId, true)
                  }
                  onSelectNextStop={(stopId) => void openStopById(stopId)}
                  onClose={() => {
                    setSelectedVehicleKey(null);
                    setFollowingVehicleKey(null);
                  }}
                />
              </div>
            )}

            {/* Mobile-First Bus Stop Departures Card (e.g. Maastricht, Kapittellaan) */}
            {selectedStop && !selectedVehicle && (
              <div className="absolute bottom-16 left-3 sm:bottom-14 z-30">
                <BusStopPopup
                  data={stopDepartures}
                  loading={stopLoading}
                  error={stopError}
                  activeRouteId={activeRoute?.routeId ?? null}
                  onSelectRoute={(route, dirId) =>
                    handleSelectBusRoute(route, dirId ?? null)
                  }
                  onFocusLiveVehicle={handleFocusLiveVehicleFromStop}
                  onRefresh={() => void openStopById(selectedStop.stopId, selectedStop)}
                  onClose={() => {
                    setSelectedStop(null);
                    setStopDepartures(null);
                  }}
                />
              </div>
            )}

            {/* Minimal Map Controls (Right Edge, cleanly above Beast Almanack corner mark) */}
            <div className="absolute right-3 bottom-16 sm:bottom-12 z-20">
              <MapControls
                bearing={viewport.bearing}
                styleId={styleId}
                show3DBuildings={show3DBuildings}
                showBuses={showBuses}
                showLandmarks={showLandmarks}
                isTourActive={isTourActive}
                onZoomIn={() => mapRef.current?.zoomIn()}
                onZoomOut={() => mapRef.current?.zoomOut()}
                onRotateRight={() => {
                  setIsTourActive(false);
                  mapRef.current?.rotateBy(30);
                }}
                onResetNorth={() => mapRef.current?.resetNorth()}
                onResetMaastricht={handleResetMaastricht}
                onToggle3D={() => setShow3DBuildings((prev) => !prev)}
                onToggleBuses={() => {
                  setShowBuses((prev) => {
                    const next = !prev;
                    if (!next) {
                      setSelectedVehicleKey(null);
                      setFollowingVehicleKey(null);
                    }
                    return next;
                  });
                }}
                onToggleLandmarks={() => setShowLandmarks((prev) => !prev)}
                onToggleTour={() => {
                  setSelectedVehicleKey(null);
                  setFollowingVehicleKey(null);
                  setSelectedStop(null);
                  setStopDepartures(null);
                  setShowLandmarks(true);
                  setIsTourActive((prev) => !prev);
                }}
              />
            </div>

            {/* Compact Collapsible Landmark Jump Bar (Bottom-Center) */}
            <div className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 flex justify-center">
              <LandmarkBar
                activeLandmarkId={activeLandmarkId}
                onSelectLandmark={handleSelectLandmark}
              />
            </div>

            {/* Quiet Map Attribution, Real-Time Bus Freshness & Data Sources (Bottom-Left) */}
            <BottomStatusBar
              styleId={styleId}
              liveBusCount={liveVehicles.length}
              feedAgeSeconds={feedAgeSeconds}
              feedStatus={feedStatus}
              onOpenAbout={() => setAboutOpen(true)}
            />

            {/* Beast Almanack Publisher Badge (Right Corner) */}
            <button
              type="button"
              onClick={() => setAboutOpen(true)}
              data-hud-chrome="true"
              data-testid="beast-almanack-badge"
              aria-label="Beast Almanack — About Maastricht Live"
              title="Maastricht Live by Beast Almanack"
              className="pointer-events-auto absolute top-14 right-3 sm:top-auto sm:bottom-3 z-20 inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#DDD2BE]/90 bg-[#FBF7EE]/92 px-2.5 text-[10.5px] font-semibold tracking-[0.04em] uppercase text-[#5A493B] shadow-sm shadow-[#6C5842]/10 backdrop-blur-sm transition-colors hover:bg-[#EFE6D4] hover:text-[#2F251D] focus-visible:outline-2 focus-visible:outline-[#C96D56]"
            >
              <span
                className="h-1.5 w-1.5 rounded-full bg-[#C8644D]"
                aria-hidden="true"
              />
              <span>Beast Almanack</span>
            </button>

            {aboutOpen && <AboutModal onClose={() => setAboutOpen(false)} />}
          </div>
        </main>
      </div>
    </ErrorBoundary>
  );
}
