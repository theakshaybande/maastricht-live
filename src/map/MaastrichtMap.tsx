import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  Map as MapLibreMap,
  setWorkerUrl,
  type ErrorEvent,
  type MapLayerMouseEvent,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import {
  MAASTRICHT_CENTER,
  MAASTRICHT_DEFAULT_VIEWPORT,
  MAASTRICHT_OPERATIONAL_BOUNDS,
  MAP_ZOOM_LIMITS,
} from '../configuration/maastrichtConfig';
import type { GeoJsonFeatureCollection } from '../types/adapter';
import type { MapCameraTarget, MapThemeId, MapViewportState } from '../types/map';
import type {
  CoordinateOverlaySpec,
  GeoOverlaySourceSpec,
  MapPopupContent,
  MarkerLayerSpec,
  RouteLayerSpec,
  SelectedMapFeature,
} from '../types/overlay';
import type {
  LiveBusVehicle,
  TransitRouteGeometry,
  TransitStopSummary,
} from '../types/transit';
import { boundingBoxToMapLibreTuple } from '../utilities/coordinates';
import {
  GeoJsonLayerHost,
  LANDMARK_INTERACTIVE_LAYERS,
} from './geojsonHost';
import { getMapStyleById } from './mapStyles';
import { LiveTransitController } from './transit/LiveTransitController';

setWorkerUrl(maplibreWorkerUrl);

export interface MaastrichtMapHandle {
  // Camera & exploration controls
  zoomIn: () => void;
  zoomOut: () => void;
  rotateBy: (deltaDegrees: number) => void;
  resetNorth: () => void;
  resetToMaastricht: () => void;
  flyToLocation: (target: MapCameraTarget) => void;
  easeToCenter: (center: { lat: number; lng: number }) => void;
  fitRouteCoordinates: (coords: ReadonlyArray<readonly [number, number]>) => void;
  clearSearchFocus: () => void;
  // Reusable geographic visualization layer API (ready for future buses & routes)
  registerGeoJsonSource: (spec: GeoOverlaySourceSpec) => void;
  updateGeoJsonSource: (sourceId: string, data: GeoJsonFeatureCollection) => void;
  removeGeoJsonSource: (sourceId: string) => void;
  upsertRouteLayer: (spec: RouteLayerSpec) => void;
  upsertMarkerLayer: (spec: MarkerLayerSpec) => void;
  setCoordinateOverlay: (spec: CoordinateOverlaySpec) => void;
  removeCoordinateOverlay: (id: string) => void;
  showPopup: (popup: MapPopupContent) => void;
  closePopup: () => void;
}

interface MaastrichtMapProps {
  styleId: MapThemeId;
  show3DBuildings: boolean;
  showLandmarkMarkers: boolean;
  activeLandmarkId: string | null;
  activePopup: MapPopupContent | null;
  enforceBounds: boolean;
  liveVehicles: LiveBusVehicle[];
  activeRoute: TransitRouteGeometry | null;
  focusedDirectionId: number | null;
  selectedStop: TransitStopSummary | null;
  selectedVehicleKey: string | null;
  followingVehicleKey: string | null;
  showBuses: boolean;
  onViewportChange: (viewport: MapViewportState) => void;
  onSelectLandmark: (landmarkId: string) => void;
  onSelectVehicle: (vehicleKey: string) => void;
  onSelectBusStop: (stopId: string) => void;
  onCancelFollow?: () => void;
  onFeatureSelect?: (selection: SelectedMapFeature) => void;
  onClosePopup: () => void;
  onMapReady?: () => void;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const MaastrichtMap = forwardRef<MaastrichtMapHandle, MaastrichtMapProps>(
  function MaastrichtMap(
    {
      styleId,
      show3DBuildings,
      showLandmarkMarkers,
      activeLandmarkId,
      activePopup,
      enforceBounds,
      liveVehicles,
      activeRoute,
      focusedDirectionId,
      selectedStop,
      selectedVehicleKey,
      followingVehicleKey,
      showBuses,
      onViewportChange,
      onSelectLandmark,
      onSelectVehicle,
      onSelectBusStop,
      onCancelFollow,
      onFeatureSelect,
      onClosePopup,
      onMapReady,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<MapLibreMap | null>(null);
    const hostRef = useRef<GeoJsonLayerHost | null>(null);
    const transitControllerRef = useRef<LiveTransitController | null>(null);

    const activeStyleIdRef = useRef<MapThemeId>(styleId);
    const show3DRef = useRef<boolean>(show3DBuildings);
    const prevShow3DRef = useRef<boolean>(show3DBuildings);
    const showLandmarksRef = useRef<boolean>(showLandmarkMarkers);
    const activeLandmarkIdRef = useRef<string | null>(activeLandmarkId);
    const activePopupRef = useRef<MapPopupContent | null>(activePopup);
    const searchFocusRef = useRef<{ lng: number; lat: number; label: string } | null>(null);

    const onViewportChangeRef = useRef(onViewportChange);
    const onSelectLandmarkRef = useRef(onSelectLandmark);
    const onSelectVehicleRef = useRef(onSelectVehicle);
    const onSelectBusStopRef = useRef(onSelectBusStop);
    const onCancelFollowRef = useRef(onCancelFollow);
    const onFeatureSelectRef = useRef(onFeatureSelect);
    const onClosePopupRef = useRef(onClosePopup);
    const onMapReadyRef = useRef(onMapReady);

    const [mapError, setMapError] = useState<string | null>(null);
    const [isLoaded, setIsLoaded] = useState<boolean>(false);
    const [isIdle, setIsIdle] = useState<boolean>(false);
    const [retryNonce, setRetryNonce] = useState<number>(0);
    const [popupAnchor, setPopupAnchor] = useState<{ x: number; y: number } | null>(null);
    const [imperativePopup, setImperativePopup] = useState<MapPopupContent | null>(null);

    const resolvedPopup = activePopup ?? imperativePopup;

    onViewportChangeRef.current = onViewportChange;
    onSelectLandmarkRef.current = onSelectLandmark;
    onSelectVehicleRef.current = onSelectVehicle;
    onSelectBusStopRef.current = onSelectBusStop;
    onCancelFollowRef.current = onCancelFollow;
    onFeatureSelectRef.current = onFeatureSelect;
    onClosePopupRef.current = onClosePopup;
    onMapReadyRef.current = onMapReady;
    show3DRef.current = show3DBuildings;
    showLandmarksRef.current = showLandmarkMarkers;
    activeLandmarkIdRef.current = activeLandmarkId;
    activePopupRef.current = resolvedPopup;

    const projectActivePopup = (map: MapLibreMap | null, popup: MapPopupContent | null) => {
      if (!map || !popup) {
        setPopupAnchor(null);
        return;
      }
      const pt = map.project([popup.coordinates.lng, popup.coordinates.lat]);
      const rect = map.getCanvas().getBoundingClientRect();
      // Only show projected popup while anchor is within or near the visible viewport
      if (pt.x < -80 || pt.y < -80 || pt.x > rect.width + 80 || pt.y > rect.height + 80) {
        setPopupAnchor(null);
        return;
      }
      setPopupAnchor({ x: pt.x, y: pt.y });
    };

    useImperativeHandle(
      ref,
      () => ({
        zoomIn: () => {
          mapRef.current?.zoomIn({ duration: prefersReducedMotion() ? 0 : 260 });
        },
        zoomOut: () => {
          mapRef.current?.zoomOut({ duration: prefersReducedMotion() ? 0 : 260 });
        },
        rotateBy: (deltaDegrees: number) => {
          const map = mapRef.current;
          if (!map) return;
          map.easeTo({
            bearing: map.getBearing() + deltaDegrees,
            duration: prefersReducedMotion() ? 0 : 380,
          });
        },
        resetNorth: () => {
          mapRef.current?.easeTo({
            bearing: 0,
            duration: prefersReducedMotion() ? 0 : 340,
          });
        },
        resetToMaastricht: () => {
          searchFocusRef.current = null;
          hostRef.current?.setSearchFocusPoint(null);
          setImperativePopup(null);
          mapRef.current?.flyTo({
            center: [MAASTRICHT_CENTER.lng, MAASTRICHT_CENTER.lat],
            zoom: MAASTRICHT_DEFAULT_VIEWPORT.zoom,
            bearing: MAASTRICHT_DEFAULT_VIEWPORT.bearing,
            pitch: show3DRef.current
              ? MAASTRICHT_DEFAULT_VIEWPORT.pitch
              : MAP_ZOOM_LIMITS.twoDPitchDegrees,
            duration: prefersReducedMotion() ? 0 : 850,
            curve: 1.3,
            essential: true,
          });
        },
        flyToLocation: (target: MapCameraTarget) => {
          if (target.label) {
            searchFocusRef.current = {
              lng: target.center.lng,
              lat: target.center.lat,
              label: target.label,
            };
            hostRef.current?.setSearchFocusPoint(searchFocusRef.current);
          } else {
            searchFocusRef.current = null;
            hostRef.current?.setSearchFocusPoint(null);
          }

          mapRef.current?.flyTo({
            center: [target.center.lng, target.center.lat],
            zoom: target.zoom ?? 16.0,
            bearing: target.bearing ?? mapRef.current.getBearing(),
            pitch:
              target.pitch ??
              (show3DRef.current
                ? MAP_ZOOM_LIMITS.threeDPitchDegrees
                : MAP_ZOOM_LIMITS.twoDPitchDegrees),
            duration: prefersReducedMotion() ? 0 : 950,
            curve: 1.3,
            essential: true,
          });
        },
        easeToCenter: (center: { lat: number; lng: number }) => {
          mapRef.current?.easeTo({
            center: [center.lng, center.lat],
            duration: prefersReducedMotion() ? 0 : 500,
          });
        },
        fitRouteCoordinates: (coords: ReadonlyArray<readonly [number, number]>) => {
          const map = mapRef.current;
          if (!map || coords.length < 2) return;
          let minLng = Infinity;
          let maxLng = -Infinity;
          let minLat = Infinity;
          let maxLat = -Infinity;
          for (const [lng, lat] of coords) {
            if (lng < minLng) minLng = lng;
            if (lng > maxLng) maxLng = lng;
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
          }
          map.fitBounds(
            [
              [minLng, minLat],
              [maxLng, maxLat],
            ],
            {
              padding: { top: 100, bottom: 130, left: 60, right: 60 },
              maxZoom: 15.2,
              pitch: show3DRef.current ? 40 : 0,
              duration: prefersReducedMotion() ? 0 : 950,
            }
          );
        },
        clearSearchFocus: () => {
          searchFocusRef.current = null;
          hostRef.current?.setSearchFocusPoint(null);
        },
        registerGeoJsonSource: (spec: GeoOverlaySourceSpec) => {
          hostRef.current?.registerSource(spec);
        },
        updateGeoJsonSource: (sourceId: string, data: GeoJsonFeatureCollection) => {
          hostRef.current?.updateSourceData(sourceId, data);
        },
        removeGeoJsonSource: (sourceId: string) => {
          hostRef.current?.removeSource(sourceId);
        },
        upsertRouteLayer: (spec: RouteLayerSpec) => {
          hostRef.current?.upsertRouteLayer(spec);
        },
        upsertMarkerLayer: (spec: MarkerLayerSpec) => {
          hostRef.current?.upsertMarkerLayer(spec);
        },
        setCoordinateOverlay: (spec: CoordinateOverlaySpec) => {
          hostRef.current?.setCoordinateOverlay(spec);
        },
        removeCoordinateOverlay: (id: string) => {
          hostRef.current?.removeCoordinateOverlay(id);
        },
        showPopup: (popup: MapPopupContent) => {
          hostRef.current?.registry.setPopup(popup);
          setImperativePopup(popup);
          projectActivePopup(mapRef.current, popup);
        },
        closePopup: () => {
          hostRef.current?.registry.setPopup(null);
          setImperativePopup(null);
          onClosePopupRef.current();
        },
      }),
      []
    );

    // Mount MapLibre GL JS once (or on explicit retry) to avoid map reinitialization
    useEffect(() => {
      const container = containerRef.current;
      if (!container) {
        return;
      }

      setMapError(null);
      setIsLoaded(false);

      const initialStyle = getMapStyleById(activeStyleIdRef.current);
      const isCompactMobile = typeof window !== 'undefined' && window.innerWidth < 768;

      const softwareGl = (() => {
        try {
          const probeCanvas = document.createElement('canvas');
          const gl =
            probeCanvas.getContext('webgl2') ?? probeCanvas.getContext('webgl');
          if (!gl) {
            return false;
          }
          const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
          const renderer = debugExt
            ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) ?? '')
            : '';
          gl.getExtension('WEBGL_lose_context')?.loseContext();
          return /swiftshader|llvmpipe|software/i.test(renderer);
        } catch {
          return false;
        }
      })();

      let map: MapLibreMap;

      try {
        map = new MapLibreMap({
          container,
          style: initialStyle.buildStyle(),
          center: [
            MAASTRICHT_DEFAULT_VIEWPORT.center.lng,
            MAASTRICHT_DEFAULT_VIEWPORT.center.lat,
          ],
          zoom: MAASTRICHT_DEFAULT_VIEWPORT.zoom,
          bearing: MAASTRICHT_DEFAULT_VIEWPORT.bearing,
          pitch: show3DRef.current
            ? MAASTRICHT_DEFAULT_VIEWPORT.pitch
            : MAP_ZOOM_LIMITS.twoDPitchDegrees,
          minZoom: enforceBounds ? MAP_ZOOM_LIMITS.minZoom : MAP_ZOOM_LIMITS.minZoomUnbounded,
          maxZoom: MAP_ZOOM_LIMITS.maxZoom,
          maxPitch: MAP_ZOOM_LIMITS.maxPitchDegrees,
          maxBounds: enforceBounds
            ? boundingBoxToMapLibreTuple(MAASTRICHT_OPERATIONAL_BOUNDS)
            : undefined,
          attributionControl: false,
          dragRotate: true,
          touchZoomRotate: true,
          touchPitch: true,
          fadeDuration: softwareGl ? 0 : 220,
          pixelRatio: softwareGl ? 1 : isCompactMobile ? Math.min(window.devicePixelRatio || 1, 2) : undefined,
          maxTileCacheSize: isCompactMobile ? 40 : undefined,
          canvasContextAttributes: {
            antialias: !softwareGl,
            preserveDrawingBuffer: softwareGl,
          },
        });
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to initialize WebGL context for MapLibre GL JS.';
        setMapError(message);
        return;
      }

      const host = new GeoJsonLayerHost(map);
      const transitController = new LiveTransitController(map, {
        onSelectVehicle: (vehicleKey) => onSelectVehicleRef.current(vehicleKey),
        onSelectStop: (stopId) => onSelectBusStopRef.current(stopId),
        onFollowTick: (coords) => {
          map.jumpTo({ center: [coords.lng, coords.lat] });
        },
      });
      mapRef.current = map;
      hostRef.current = host;
      transitControllerRef.current = transitController;

      const emitViewport = () => {
        const center = map.getCenter();
        onViewportChangeRef.current({
          center: { lat: center.lat, lng: center.lng },
          zoom: map.getZoom(),
          bearing: map.getBearing(),
          pitch: map.getPitch(),
        });
        projectActivePopup(map, activePopupRef.current);
      };

      const hydrateStyleOverlays = () => {
        host.sync3DBuildings(show3DRef.current);
        host.syncLandmarkMarkers(
          showLandmarksRef.current,
          activeLandmarkIdRef.current,
          activeStyleIdRef.current,
          show3DRef.current
        );
        host.rehydrateDynamicOverlays();
        if (searchFocusRef.current) {
          host.setSearchFocusPoint(searchFocusRef.current);
        }
        transitController.setStyleReady(true);
      };

      const handleLoad = () => {
        setIsLoaded(true);
        hydrateStyleOverlays();
        emitViewport();
        onMapReadyRef.current?.();
      };

      const handleStyleLoad = () => {
        hydrateStyleOverlays();
      };

      const handleError = (event: ErrorEvent) => {
        const msg = event.error?.message ?? '';
        if (msg.toLowerCase().includes('webgl')) {
          setMapError(msg);
        }
      };

      const handleIdle = () => {
        setIsIdle(true);
      };

      const handleMoveStart = () => {
        setIsIdle(false);
      };

      const handleLandmarkClick = (event: MapLayerMouseEvent) => {
        const feature = event.features?.[0];
        const props = feature?.properties as Record<string, unknown> | undefined;
        const landmarkId =
          typeof props?.landmarkId === 'string'
            ? props.landmarkId
            : typeof props?.id === 'string'
              ? props.id
              : null;
        if (landmarkId) {
          onSelectLandmarkRef.current(landmarkId);
        }
      };

      // Unified feature selection click handler across any dynamically registered bus/route layers
      const handleCanvasClick = (event: MapLayerMouseEvent) => {
        const interactiveIds = host.registry.getInteractiveLayerIds().filter((id) => Boolean(map.getLayer(id)));
        if (interactiveIds.length === 0) {
          return;
        }
        const hits = map.queryRenderedFeatures(event.point, { layers: interactiveIds });
        const hit = hits[0];
        if (!hit) {
          return;
        }
        const selection: SelectedMapFeature = {
          layerId: hit.layer.id,
          sourceId: typeof hit.source === 'string' ? hit.source : '',
          featureId: hit.id ?? null,
          coordinates: { lat: event.lngLat.lat, lng: event.lngLat.lng },
          properties: (hit.properties as Record<string, unknown>) ?? {},
        };
        host.registry.setSelectedFeature(selection);
        onFeatureSelectRef.current?.(selection);
      };

      const handleLandmarkEnter = () => {
        map.getCanvas().style.cursor = 'pointer';
      };

      const handleLandmarkLeave = () => {
        map.getCanvas().style.cursor = '';
      };

      const handleDragStart = () => {
        onCancelFollowRef.current?.();
      };

      map.on('load', handleLoad);
      map.on('style.load', handleStyleLoad);
      map.on('idle', handleIdle);
      map.on('movestart', handleMoveStart);
      map.on('dragstart', handleDragStart);
      map.on('move', emitViewport);
      map.on('rotate', emitViewport);
      map.on('pitch', emitViewport);
      map.on('click', handleCanvasClick);
      map.on('error', handleError);

      for (const layerId of LANDMARK_INTERACTIVE_LAYERS) {
        map.on('click', layerId, handleLandmarkClick);
        map.on('mouseenter', layerId, handleLandmarkEnter);
        map.on('mouseleave', layerId, handleLandmarkLeave);
      }

      const resizeObserver = new ResizeObserver(() => {
        map.resize();
        projectActivePopup(map, activePopupRef.current);
      });
      resizeObserver.observe(container);

      return () => {
        resizeObserver.disconnect();
        transitController.dispose();
        for (const layerId of LANDMARK_INTERACTIVE_LAYERS) {
          map.off('click', layerId, handleLandmarkClick);
          map.off('mouseenter', layerId, handleLandmarkEnter);
          map.off('mouseleave', layerId, handleLandmarkLeave);
        }
        map.off('load', handleLoad);
        map.off('style.load', handleStyleLoad);
        map.off('idle', handleIdle);
        map.off('movestart', handleMoveStart);
        map.off('dragstart', handleDragStart);
        map.off('move', emitViewport);
        map.off('rotate', emitViewport);
        map.off('pitch', emitViewport);
        map.off('click', handleCanvasClick);
        map.off('error', handleError);
        map.remove();
        mapRef.current = null;
        hostRef.current = null;
        transitControllerRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [retryNonce]);

    // Sync live buses, GTFS route geometry, stops, and selection onto the map
    useEffect(() => {
      transitControllerRef.current?.update({
        vehicles: liveVehicles,
        activeRoute,
        focusedDirectionId,
        selectedStop,
        selectedVehicleKey,
        followingVehicleKey,
        showBuses,
      });
    }, [
      liveVehicles,
      activeRoute,
      focusedDirectionId,
      selectedStop,
      selectedVehicleKey,
      followingVehicleKey,
      showBuses,
      isLoaded,
    ]);

    // Switch visual theme cleanly in-place while rehydrating all overlays
    useEffect(() => {
      const map = mapRef.current;
      if (!map || activeStyleIdRef.current === styleId) {
        return;
      }
      activeStyleIdRef.current = styleId;
      const nextStyle = getMapStyleById(styleId);
      setIsIdle(false);
      transitControllerRef.current?.setStyleReady(false);
      map.setStyle(nextStyle.buildStyle());
    }, [styleId]);

    // Toggle 3D building extrusions & gentle camera elevation
    useEffect(() => {
      const map = mapRef.current;
      const host = hostRef.current;
      if (!map || !host) {
        return;
      }
      if (map.getStyle()) {
        host.sync3DBuildings(show3DBuildings);
        host.syncLandmarkMarkers(showLandmarkMarkers, activeLandmarkId, styleId, show3DBuildings);
      }
      if (prevShow3DRef.current !== show3DBuildings) {
        prevShow3DRef.current = show3DBuildings;
        map.easeTo({
          pitch: show3DBuildings
            ? MAP_ZOOM_LIMITS.threeDPitchDegrees
            : MAP_ZOOM_LIMITS.twoDPitchDegrees,
          duration: prefersReducedMotion() ? 0 : 480,
        });
      }
    }, [show3DBuildings, showLandmarkMarkers, activeLandmarkId, styleId]);

    // Sync illustrated 3D landmarks & labels when visibility, theme, or selection changes
    useEffect(() => {
      const map = mapRef.current;
      const host = hostRef.current;
      if (!map || !host || !map.getStyle()) {
        return;
      }
      host.syncLandmarkMarkers(showLandmarkMarkers, activeLandmarkId, styleId, show3DBuildings);
    }, [showLandmarkMarkers, styleId, activeLandmarkId, show3DBuildings]);

    // Gentle Maas river surface shimmer (low-frequency, battery-friendly, disabled on reduced-motion)
    useEffect(() => {
      if (!isLoaded || prefersReducedMotion()) return;
      let phase = 0;
      const timer = window.setInterval(() => {
        const map = mapRef.current;
        if (!map || !map.getStyle() || document.hidden || map.isMoving()) return;
        if (!map.getLayer('water-edge-shimmer')) return;
        phase = (phase + 0.55) % (Math.PI * 2);
        const opacity = 0.42 + Math.sin(phase) * 0.14;
        try {
          map.setPaintProperty('water-edge-shimmer', 'line-opacity', opacity);
        } catch {
          // Ignore transient style switch
        }
      }, 1500);
      return () => window.clearInterval(timer);
    }, [isLoaded, styleId]);

    // Re-project coordinate-anchored popup whenever active popup updates
    useEffect(() => {
      projectActivePopup(mapRef.current, resolvedPopup);
    }, [resolvedPopup]);

    // Update geographical operational boundary constraint dynamically
    useEffect(() => {
      const map = mapRef.current;
      if (!map) {
        return;
      }
      if (enforceBounds) {
        map.setMaxBounds(boundingBoxToMapLibreTuple(MAASTRICHT_OPERATIONAL_BOUNDS));
        map.setMinZoom(MAP_ZOOM_LIMITS.minZoom);
      } else {
        map.setMaxBounds(null);
        map.setMinZoom(MAP_ZOOM_LIMITS.minZoomUnbounded);
      }
    }, [enforceBounds]);

    return (
      <div
        className="relative h-full w-full overflow-hidden bg-[#F8F3E6]"
        data-testid="maastricht-map-stage"
        data-map-loaded={isLoaded ? 'true' : 'false'}
        data-map-idle={isIdle ? 'true' : 'false'}
        data-map-style={styleId}
        data-map-3d={show3DBuildings ? 'true' : 'false'}
      >
        <div
          ref={containerRef}
          className="h-full w-full"
          role="region"
          aria-label="Illustrated interactive map of Maastricht, Netherlands"
        />

        {/* Reusable Coordinate-Anchored Feature Popup (landmarks today, buses/stops in future phases) */}
        {resolvedPopup && popupAnchor && (
          <div
            role="dialog"
            aria-label={resolvedPopup.title}
            data-testid="map-feature-popup"
            style={{
              transform: `translate(${Math.round(popupAnchor.x)}px, ${Math.round(popupAnchor.y - 16)}px) translate(-50%, -100%)`,
            }}
            className="pointer-events-auto absolute top-0 left-0 z-15 w-60 max-w-[calc(100vw-32px)] rounded-xl border border-[#DDD2BE] bg-[#FBF7EE]/96 px-3.5 py-2.5 text-[#3B3027] shadow-lg shadow-[#6C5842]/15 backdrop-blur-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                {resolvedPopup.categoryLabel && (
                  <div className="text-[10px] font-medium tracking-wide text-[#9A6852]">
                    {resolvedPopup.categoryLabel}
                  </div>
                )}
                <div className="text-xs font-semibold text-[#2E241C] truncate">
                  {resolvedPopup.title}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImperativePopup(null);
                  onClosePopup();
                }}
                aria-label={`Close ${resolvedPopup.title} details`}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#7B6958] hover:bg-[#EFE6D4] hover:text-[#2E241C] focus-visible:outline-2 focus-visible:outline-[#C96D56]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            {resolvedPopup.subtitle && (
              <p className="mt-1 text-[11px] leading-snug text-[#6A594B]">
                {resolvedPopup.subtitle}
              </p>
            )}
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#ECE2CE] pt-1.5">
              <span className="font-mono text-[10px] tabular-nums text-[#8F7D6C]">
                {resolvedPopup.coordinates.lat.toFixed(4)}° N, {resolvedPopup.coordinates.lng.toFixed(4)}° E
              </span>
              <button
                type="button"
                onClick={() => {
                  setImperativePopup(null);
                  onClosePopup();
                  onSelectLandmarkRef.current('overview');
                }}
                className="text-[10px] font-semibold text-[#B85640] hover:underline focus-visible:outline-2 focus-visible:outline-[#C96D56]"
              >
                City overview
              </button>
            </div>
            {/* Subtle pointer caret */}
            <div
              className="pointer-events-none absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-r border-b border-[#DDD2BE] bg-[#FBF7EE]"
              aria-hidden="true"
            />
          </div>
        )}

        {!isLoaded && !mapError && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#F8F3E6]/85 transition-opacity duration-200">
            <div className="flex items-center gap-3 rounded-xl border border-[#DDD2BE] bg-[#FBF7EE] px-4 py-2.5 text-xs font-medium text-[#4A3B30] shadow-md">
              <span
                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#D47A63] border-t-transparent"
                aria-hidden="true"
              />
              <span>Sketching Maastricht…</span>
            </div>
          </div>
        )}

        {mapError && (
          <div
            role="alert"
            className="absolute inset-0 z-20 flex items-center justify-center bg-[#F8F3E6]/92 p-6"
          >
            <div className="max-w-md rounded-xl border border-[#DFC5B3] bg-[#FBF7EE] p-6 text-[#3B3027] shadow-xl">
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#C85F49]"
                  aria-hidden="true"
                />
                <div className="space-y-2">
                  <h2 className="text-sm font-semibold text-[#2E241C]">
                    Map Canvas Unavailable
                  </h2>
                  <p className="text-xs leading-relaxed text-[#6B5A4C]">{mapError}</p>
                  <button
                    type="button"
                    onClick={() => setRetryNonce((n) => n + 1)}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#D47A63]/50 bg-[#D47A63]/12 px-3 py-1.5 text-xs font-medium text-[#A64532] transition-colors hover:bg-[#D47A63]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C96D56]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry Map Initialization
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);
