import {
  Bus,
  Clock,
  Crosshair,
  Gauge,
  MapPin,
  Navigation,
  Route,
  X,
} from 'lucide-react';
import type { LiveBusVehicle } from '../../types/transit';
import { cn } from '../../utilities/cn';

interface VehiclePopupProps {
  vehicle: LiveBusVehicle;
  isFollowing: boolean;
  isRouteActive: boolean;
  onToggleFollow: () => void;
  onShowRoute: (routeId: string, directionId: number | null) => void;
  onSelectNextStop?: (stopId: string) => void;
  onClose: () => void;
}

function formatAmsterdamHhMm(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('nl-NL', {
    timeZone: 'Europe/Amsterdam',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatAgeSeconds(reportedEpochMs: number): string {
  const sec = Math.max(0, Math.round((Date.now() - reportedEpochMs) / 1000));
  if (sec < 60) return `${sec}s ago`;
  const min = Math.round(sec / 60);
  return `${min} min ago`;
}

function formatDelayLabel(delaySeconds: number | null): {
  text: string;
  tone: 'on_time' | 'delayed' | 'early' | 'unknown';
} {
  if (delaySeconds === null) {
    return { text: 'Delay unknown', tone: 'unknown' };
  }
  const mins = Math.round(delaySeconds / 60);
  if (mins >= 1) {
    return { text: `+${mins} min late`, tone: 'delayed' };
  }
  if (mins <= -1) {
    return { text: `${Math.abs(mins)} min early`, tone: 'early' };
  }
  return { text: 'On time', tone: 'on_time' };
}

/**
 * Friendly warm-ivory floating bus information card for the Maastricht Illustrated map.
 */
export function VehiclePopup({
  vehicle,
  isFollowing,
  isRouteActive,
  onToggleFollow,
  onShowRoute,
  onSelectNextStop,
  onClose,
}: VehiclePopupProps) {
  const delay = formatDelayLabel(vehicle.delaySeconds);
  const ageSeconds = Math.max(0, Math.round((Date.now() - vehicle.reportedEpochMs) / 1000));
  const isPositionStale = vehicle.isStale || ageSeconds > 180;

  return (
    <section
      role="dialog"
      aria-label={`Bus ${vehicle.routeShortName} to ${vehicle.destination}`}
      data-testid="vehicle-popup"
      className="pointer-events-auto w-[min(340px,calc(100vw-24px))] rounded-2xl border border-[#DDD2BE] bg-[#FBF7EE]/96 p-3.5 text-[#3B3027] shadow-xl shadow-[#6C5842]/18 backdrop-blur-md"
    >
      {/* Header: Route badge + destination + close */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-10 min-w-10 shrink-0 items-center justify-center rounded-xl px-2 text-sm font-bold text-[#FFFDF9] shadow-xs"
            style={{ backgroundColor: vehicle.routeColor }}
          >
            {vehicle.routeShortName}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#8C7765]">
              <Bus className="h-3 w-3 text-[#C95D48]" aria-hidden="true" />
              <span>{vehicle.operatorName}</span>
              {(vehicle.vehicleLabel || vehicle.vehicleId) && (
                <>
                  <span>·</span>
                  <span className="font-mono">#{vehicle.vehicleLabel ?? vehicle.vehicleId}</span>
                </>
              )}
            </div>
            <h2 className="truncate text-sm font-bold text-[#2E241C]">
              {vehicle.destination}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close bus details"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#7B6958] hover:bg-[#EFE6D4] hover:text-[#2E241C] focus-visible:outline-2 focus-visible:outline-[#C96D56]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Live status & delay row — never show green "On time" when GPS is stale */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
        {isPositionStale ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#FCEBD2] px-2 py-0.5 font-semibold text-[#8E5316]">
            <Clock className="h-3 w-3" aria-hidden="true" />
            Stale GPS · Not live
          </span>
        ) : (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold',
              delay.tone === 'on_time' && 'bg-[#E1F0E4] text-[#2F6A45]',
              delay.tone === 'delayed' && 'bg-[#FBE5DD] text-[#A8432E]',
              delay.tone === 'early' && 'bg-[#E1EEF4] text-[#286375]',
              delay.tone === 'unknown' && 'bg-[#EFE7D8] text-[#6E5D4E]'
            )}
          >
            <Clock className="h-3 w-3" aria-hidden="true" />
            {delay.text}
          </span>
        )}

        {!isPositionStale && vehicle.speedKmh !== null && (
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#F1E9DA] px-2 py-0.5 font-medium text-[#5A493B]">
            <Gauge className="h-3 w-3 text-[#8C7765]" aria-hidden="true" />
            {vehicle.speedKmh} km/h
          </span>
        )}

        <span className="inline-flex items-center gap-1 rounded-lg bg-[#F1E9DA] px-2 py-0.5 text-[#6C5A4B]">
          Updated {formatAmsterdamHhMm(vehicle.reportedAtIso)} ({formatAgeSeconds(vehicle.reportedEpochMs)})
        </span>
      </div>

      {/* Next stop card (when known) */}
      {vehicle.nextStopName && (
        <div className="mt-2.5 rounded-xl border border-[#E6DAC6] bg-[#F5EFE2]/80 px-2.5 py-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-medium text-[#8A7562]">
                {vehicle.currentStatus === 'STOPPED_AT' ? 'Stopped at' : 'Next stop'}
              </div>
              {vehicle.nextStopId && onSelectNextStop ? (
                <button
                  type="button"
                  onClick={() => onSelectNextStop(vehicle.nextStopId!)}
                  className="truncate text-left text-xs font-semibold text-[#2E241C] underline-offset-2 hover:underline"
                >
                  {vehicle.nextStopName}
                </button>
              ) : (
                <div className="truncate text-xs font-semibold text-[#2E241C]">
                  {vehicle.nextStopName}
                </div>
              )}
            </div>
            {vehicle.nextStopExpectedArrivalIso && (
              <div className="shrink-0 text-right">
                <div className="text-[10px] text-[#8A7562]">Expected</div>
                <div className="font-mono text-xs font-bold tabular-nums text-[#2E6E78]">
                  {formatAmsterdamHhMm(vehicle.nextStopExpectedArrivalIso)}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reliable GTFS shape route progress */}
      {vehicle.routeProgressPct !== null && (
        <div className="mt-2.5">
          <div className="flex items-center justify-between text-[10px] text-[#8A7562]">
            <span>Route progress</span>
            <span className="font-mono font-semibold tabular-nums text-[#5A493B]">
              {vehicle.routeProgressPct}%
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E6DAC6]">
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{
                width: `${vehicle.routeProgressPct}%`,
                backgroundColor: vehicle.routeColor,
              }}
            />
          </div>
        </div>
      )}

      {/* Last reported GPS coordinates */}
      <div className="mt-2.5 flex items-center justify-between text-[10px] text-[#8A7562]">
        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
          {vehicle.coordinates.lat.toFixed(4)}° N, {vehicle.coordinates.lng.toFixed(4)}° E
        </span>
        {vehicle.isStale && (
          <span className="font-medium text-[#B35842]">Stale GPS</span>
        )}
      </div>

      {/* Friendly actions: Follow Bus + Show Route */}
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleFollow}
          aria-pressed={isFollowing}
          data-testid="follow-bus-button"
          className={cn(
            'flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-[background-color] focus-visible:outline-2 focus-visible:outline-[#C96D56]',
            isFollowing
              ? 'bg-[#2E8A99] text-[#FFFDF9] shadow-xs'
              : 'bg-[#D2745E] text-[#FFFDF9] hover:bg-[#C1624D]'
          )}
        >
          {isFollowing ? (
            <>
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              Following Bus
            </>
          ) : (
            <>
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              Follow Bus
            </>
          )}
        </button>

        {vehicle.routeId && (
          <button
            type="button"
            onClick={() => onShowRoute(vehicle.routeId!, vehicle.directionId)}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-[background-color] focus-visible:outline-2 focus-visible:outline-[#C96D56]',
              isRouteActive
                ? 'border-[#C95D48]/50 bg-[#F4E3DA] text-[#9A3E2C]'
                : 'border-[#DDD2BE] bg-[#F5EFE2] text-[#4B3C30] hover:bg-[#EBE1CE]'
            )}
          >
            <Route className="h-3.5 w-3.5" aria-hidden="true" />
            {isRouteActive ? 'Route Shown' : 'Show Route'}
          </button>
        )}
      </div>
    </section>
  );
}
