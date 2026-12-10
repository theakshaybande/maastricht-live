import type { Map as MapLibreMap, MapLayerMouseEvent } from 'maplibre-gl';
import type {
  LiveBusVehicle,
  TransitRouteGeometry,
  TransitStopSummary,
} from '../../types/transit';
import {
  BUS_MARKER_INTERACTIVE_LAYERS,
  BusMarkerLayer,
} from './BusMarkerLayer';
import { BusRouteLayer } from './BusRouteLayer';
import {
  BUS_STOP_INTERACTIVE_LAYERS,
  BusStopLayer,
} from './BusStopLayer';
import { SelectedVehicleLayer } from './SelectedVehicleLayer';
import { VehicleAnimator } from './vehicleAnimator';

export interface LiveTransitLayerProps {
  vehicles: LiveBusVehicle[];
  activeRoute: TransitRouteGeometry | null;
  focusedDirectionId: number | null;
  selectedStop: TransitStopSummary | null;
  selectedVehicleKey: string | null;
  followingVehicleKey: string | null;
  showBuses: boolean;
}

export interface LiveTransitControllerCallbacks {
  onSelectVehicle: (vehicleKey: string) => void;
  onSelectStop: (stopId: string) => void;
  onFollowTick?: (coordinates: { lat: number; lng: number }) => void;
}

/**
 * Coordinates BusRouteLayer, BusStopLayer, SelectedVehicleLayer, and BusMarkerLayer
 * on top of the existing Maastricht Illustrated MapLibre canvas. Rehydrates cleanly
 * on theme switches and runs animation frames ONLY during active GPS transitions.
 */
export class LiveTransitController {
  private readonly routeLayer = new BusRouteLayer();
  private readonly stopLayer = new BusStopLayer();
  private readonly selectedVehicleLayer = new SelectedVehicleLayer();
  private readonly markerLayer = new BusMarkerLayer();
  private readonly animator = new VehicleAnimator();

  private rafId: number | null = null;
  private styleReady = false;
  private latestProps: LiveTransitLayerProps = {
    vehicles: [],
    activeRoute: null,
    focusedDirectionId: null,
    selectedStop: null,
    selectedVehicleKey: null,
    followingVehicleKey: null,
    showBuses: true,
  };

  private readonly handleBusClick: (e: MapLayerMouseEvent) => void;
  private readonly handleStopClick: (e: MapLayerMouseEvent) => void;
  private readonly handlePointerEnter: () => void;
  private readonly handlePointerLeave: () => void;

  constructor(
    private readonly map: MapLibreMap,
    private readonly callbacks: LiveTransitControllerCallbacks
  ) {
    this.handleBusClick = (event: MapLayerMouseEvent) => {
      const feature = event.features?.[0];
      const key =
        typeof feature?.properties?.vehicleKey === 'string'
          ? feature.properties.vehicleKey
          : null;
      if (key) {
        event.originalEvent.stopPropagation();
        this.callbacks.onSelectVehicle(key);
      }
    };

    this.handleStopClick = (event: MapLayerMouseEvent) => {
      const feature = event.features?.[0];
      const stopId =
        typeof feature?.properties?.stopId === 'string'
          ? feature.properties.stopId
          : null;
      if (stopId) {
        event.originalEvent.stopPropagation();
        this.callbacks.onSelectStop(stopId);
      }
    };

    this.handlePointerEnter = () => {
      this.map.getCanvas().style.cursor = 'pointer';
    };

    this.handlePointerLeave = () => {
      this.map.getCanvas().style.cursor = '';
    };

    this.bindEvents();
  }

  private bindEvents(): void {
    for (const layerId of BUS_MARKER_INTERACTIVE_LAYERS) {
      this.map.on('click', layerId, this.handleBusClick);
      this.map.on('mouseenter', layerId, this.handlePointerEnter);
      this.map.on('mouseleave', layerId, this.handlePointerLeave);
    }
    for (const layerId of BUS_STOP_INTERACTIVE_LAYERS) {
      this.map.on('click', layerId, this.handleStopClick);
      this.map.on('mouseenter', layerId, this.handlePointerEnter);
      this.map.on('mouseleave', layerId, this.handlePointerLeave);
    }
  }

  public update(props: LiveTransitLayerProps): void {
    const prevVehicles = this.latestProps.vehicles;
    const prevRoute = this.latestProps.activeRoute;
    const prevSelected = this.latestProps.selectedVehicleKey;
    this.latestProps = props;

    // Register genuine GTFS shapes into the animator for road-aligned street movement
    if (props.activeRoute && props.activeRoute !== prevRoute) {
      for (const dir of props.activeRoute.directions) {
        if (dir.coordinates.length >= 2) {
          this.animator.registerRouteShape(
            props.activeRoute.routeId,
            dir.directionId,
            dir.coordinates
          );
        }
      }
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (props.vehicles !== prevVehicles) {
      const needsAnim = this.animator.ingestSnapshot(
        props.showBuses ? props.vehicles : [],
        performance.now(),
        reducedMotion ? 0 : 3200
      );

      this.rehydrate();

      if (needsAnim || (!reducedMotion && Boolean(props.selectedVehicleKey && props.showBuses))) {
        this.startAnimationLoop();
      } else {
        this.stopAnimationLoop();
      }
    } else {
      if (!props.showBuses) {
        this.animator.ingestSnapshot([], performance.now(), 0);
        this.stopAnimationLoop();
      } else if (!reducedMotion && props.selectedVehicleKey && props.selectedVehicleKey !== prevSelected) {
        this.startAnimationLoop();
      } else if (!props.selectedVehicleKey && prevSelected) {
        // Let running bus-motion transitions finish, otherwise stop idle pulse loop
        if (!this.animator.step(performance.now())) {
          this.stopAnimationLoop();
        }
      }
      this.rehydrate();
    }
  }

  public setStyleReady(ready: boolean): void {
    this.styleReady = ready;
    if (ready) {
      this.rehydrate();
    }
  }

  public rehydrate(): void {
    if (!this.styleReady || !this.map.getStyle()) return;

    const {
      activeRoute,
      focusedDirectionId,
      selectedStop,
      selectedVehicleKey,
      followingVehicleKey,
      showBuses,
    } = this.latestProps;

    const states = showBuses ? this.animator.getCurrentStates() : [];
    const selectedState = selectedVehicleKey
      ? states.find((s) => s.vehicle.vehicleKey === selectedVehicleKey) ?? null
      : null;

    // Layer order: Route lines -> Bus stops -> Selected bus halo -> Miniature cartoon buses
    this.routeLayer.setRoute(this.map, activeRoute, focusedDirectionId);
    this.stopLayer.setState(
      this.map,
      activeRoute,
      focusedDirectionId,
      selectedStop,
      selectedState?.vehicle.nextStopId ?? null
    );
    this.selectedVehicleLayer.setTarget(
      this.map,
      selectedState?.current ?? null,
      selectedState?.vehicle.routeColor ?? '#C95D48',
      Boolean(followingVehicleKey && followingVehicleKey === selectedVehicleKey),
      0
    );
    this.markerLayer.update(
      this.map,
      states,
      activeRoute?.routeId ?? null,
      selectedVehicleKey
    );
  }

  private startAnimationLoop(): void {
    if (this.rafId !== null) return;
    let lastPulsePaintMs = 0;

    const tick = (now: number) => {
      const busesMoving = this.animator.step(now);
      const states = this.latestProps.showBuses ? this.animator.getCurrentStates() : [];
      const selectedKey = this.latestProps.selectedVehicleKey;
      const reducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const shouldPulseSelected = Boolean(
        !reducedMotion && selectedKey && this.latestProps.showBuses
      );

      if (this.styleReady && this.map.getStyle()) {
        const selectedState = selectedKey
          ? states.find((s) => s.vehicle.vehicleKey === selectedKey) ?? null
          : null;

        // Paint selected halo pulse at ~20fps when buses are resting to save battery on mobile
        if (busesMoving || (shouldPulseSelected && now - lastPulsePaintMs >= 50)) {
          lastPulsePaintMs = now;
          const pulsePhase = shouldPulseSelected ? (now % 2200) / 2200 : 0;
          this.selectedVehicleLayer.setTarget(
            this.map,
            selectedState?.current ?? null,
            selectedState?.vehicle.routeColor ?? '#C95D48',
            Boolean(
              this.latestProps.followingVehicleKey &&
                this.latestProps.followingVehicleKey === selectedKey
            ),
            pulsePhase
          );
        }

        if (busesMoving) {
          this.markerLayer.update(
            this.map,
            states,
            this.latestProps.activeRoute?.routeId ?? null,
            selectedKey
          );

          if (this.latestProps.followingVehicleKey) {
            const followedCoords = this.animator.getVehicleCoordinates(
              this.latestProps.followingVehicleKey
            );
            if (followedCoords) {
              this.callbacks.onFollowTick?.(followedCoords);
            }
          }
        }
      }

      if (busesMoving || shouldPulseSelected) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private stopAnimationLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public dispose(): void {
    this.stopAnimationLoop();
    for (const layerId of BUS_MARKER_INTERACTIVE_LAYERS) {
      this.map.off('click', layerId, this.handleBusClick);
      this.map.off('mouseenter', layerId, this.handlePointerEnter);
      this.map.off('mouseleave', layerId, this.handlePointerLeave);
    }
    for (const layerId of BUS_STOP_INTERACTIVE_LAYERS) {
      this.map.off('click', layerId, this.handleStopClick);
      this.map.off('mouseenter', layerId, this.handlePointerEnter);
      this.map.off('mouseleave', layerId, this.handlePointerLeave);
    }
  }
}
