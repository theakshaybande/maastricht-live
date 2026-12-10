import { useMemo, useState } from 'react';
import {
  Bus,
  Clock,
  MapPin,
  Radio,
  RefreshCw,
  X,
} from 'lucide-react';
import type {
  StopDeparture,
  StopDeparturesResponse,
  TransitRouteSummary,
} from '../../types/transit';
import { cn } from '../../utilities/cn';

interface BusStopPopupProps {
  data: StopDeparturesResponse | null;
  loading: boolean;
  error: string | null;
  activeRouteId: string | null;
  onSelectRoute: (route: TransitRouteSummary, directionId?: number | null) => void;
  onFocusLiveVehicle: (tripId: string, vehicleId: string | null) => void;
  onRefresh: () => void;
  onClose: () => void;
}

function formatEpochHhMm(epochMs: number): string {
  return new Intl.DateTimeFormat('nl-NL', {
    timeZone: 'Europe/Amsterdam',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(epochMs));
}

function formatMinutesUntil(epochMs: number): string {
  const diffMin = Math.round((epochMs - Date.now()) / 60_000);
  if (diffMin <= 0) return 'Due';
  if (diffMin < 60) return `${diffMin} min`;
  return formatEpochHhMm(epochMs);
}

function formatDelayBadge(dep: StopDeparture): string | null {
  if (dep.status === 'cancelled') return 'Cancelled';
  if (dep.delaySeconds === null) return null;
  const min = Math.round(dep.delaySeconds / 60);
  if (min >= 1) return `+${min}m`;
  if (min <= -1) return `${min}m`;
  return 'On time';
}

/**
 * Mobile-first, friendly bus stop departures card that clearly distinguishes
 * observed live buses, real-time OVapi predictions, and scheduled-only timetables.
 */
export function BusStopPopup({
  data,
  loading,
  error,
  activeRouteId,
  onSelectRoute,
  onFocusLiveVehicle,
  onRefresh,
  onClose,
}: BusStopPopupProps) {
  const [directionFilter, setDirectionFilter] = useState<string>('all');

  const uniqueDestinations = useMemo(() => {
    if (!data) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const dep of data.departures) {
      if (!seen.has(dep.destination)) {
        seen.add(dep.destination);
        list.push(dep.destination);
      }
    }
    return list;
  }, [data]);

  const visibleDepartures = useMemo(() => {
    if (!data) return [];
    if (directionFilter === 'all') return data.departures.slice(0, 10);
    return data.departures
      .filter((d) => d.destination === directionFilter)
      .slice(0, 8);
  }, [data, directionFilter]);

  return (
    <section
      role="dialog"
      aria-label={data ? `Bus stop ${data.stop.name}` : 'Bus stop departures'}
      data-testid="bus-stop-popup"
      className="pointer-events-auto flex max-h-[min(64dvh,500px)] w-[min(368px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-[#DDD2BE] bg-[#FBF7EE]/96 text-[#3B3027] shadow-xl shadow-[#6C5842]/18 backdrop-blur-md"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#E8DEC9] px-3.5 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#9A6852]">
            <MapPin className="h-3 w-3 text-[#C95D48]" aria-hidden="true" />
            <span>Bus Stop</span>
            {data?.stop.stopId && (
              <span className="font-mono font-normal normal-case text-[#9B8876]">
                · {data.stop.stopId}
              </span>
            )}
          </div>
          <h2 className="mt-0.5 truncate text-sm font-bold text-[#2E241C]">
            {data?.stop.name ?? 'Loading stop…'}
          </h2>
          {data && (
            <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#8F7D6C]">
              {data.stop.coordinates.lat.toFixed(4)}° N, {data.stop.coordinates.lng.toFixed(4)}° E
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh departures"
            title="Refresh departures"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#7B6958] hover:bg-[#EFE6D4] hover:text-[#2E241C]"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stop departures"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#7B6958] hover:bg-[#EFE6D4] hover:text-[#2E241C]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Routes serving this stop */}
      {data && data.routes.length > 0 && (
        <div className="border-b border-[#EFE6D4] bg-[#F6EFE2]/70 px-3.5 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-medium text-[#8C7765]">Lines:</span>
            {data.routes.map((route) => {
              const selected = activeRouteId === route.routeId;
              return (
                <button
                  key={route.routeId}
                  type="button"
                  onClick={() => onSelectRoute(route, null)}
                  data-testid={`stop-route-${route.shortName}`}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-bold transition-transform active:scale-95',
                    selected
                      ? 'ring-2 ring-[#3B2F25]/70 ring-offset-1 ring-offset-[#F6EFE2]'
                      : 'opacity-90 hover:opacity-100'
                  )}
                  style={{
                    backgroundColor: route.color,
                    color: '#FFFDF9',
                  }}
                >
                  <span>Bus {route.shortName}</span>
                  {route.activeVehicleCount > 0 && (
                    <span className="rounded bg-white/22 px-1 text-[9px] font-semibold">
                      {route.activeVehicleCount} live
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Direction quick filter chips (e.g. Daalhof / Heugem) */}
          {uniqueDestinations.length >= 2 && (
            <div className="mt-2 flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setDirectionFilter('all')}
                className={cn(
                  'rounded-md px-2 py-0.5 text-[10px] font-semibold',
                  directionFilter === 'all'
                    ? 'bg-[#3B3027] text-[#FFFDF9]'
                    : 'bg-[#EBE2D1] text-[#5F4E40] hover:bg-[#E1D5BF]'
                )}
              >
                All directions
              </button>
              {uniqueDestinations.slice(0, 4).map((dest) => (
                <button
                  key={dest}
                  type="button"
                  onClick={() => setDirectionFilter(dest)}
                  className={cn(
                    'rounded-md px-2 py-0.5 text-[10px] font-semibold',
                    directionFilter === dest
                      ? 'bg-[#C95D48] text-[#FFFDF9]'
                      : 'bg-[#EBE2D1] text-[#5F4E40] hover:bg-[#E1D5BF]'
                  )}
                >
                  → {dest}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Departures list */}
      <div className="flex-1 overflow-y-auto px-3 py-2 panel-scroll">
        {loading && !data && (
          <div className="py-8 text-center text-xs text-[#7B6958]">
            Checking live departures…
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-[#FBE7DF] px-3 py-2 text-xs text-[#9C3E2A]">
            {error}
          </div>
        )}

        {data && visibleDepartures.length === 0 && (
          <div className="py-6 text-center text-xs text-[#7B6958]">
            No upcoming bus departures scheduled within the next 3 hours.
          </div>
        )}

        {data && visibleDepartures.length > 0 && (
          <ul className="space-y-1.5" aria-label="Upcoming bus departures">
            {visibleDepartures.map((dep) => {
              const delayBadge = formatDelayBadge(dep);
              const predictedMs = dep.predictedArrivalEpochMs ?? dep.predictedDepartureEpochMs;

              return (
                <li
                  key={`${dep.tripId}-${dep.stopId}-${dep.scheduledDepartureEpochMs}`}
                  className="rounded-xl border border-[#EAE0CC] bg-[#FFFDF8] px-2.5 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg px-1.5 text-xs font-bold text-[#FFFDF9]"
                        style={{ backgroundColor: dep.routeColor }}
                      >
                        {dep.routeShortName}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[#2E241C]">
                          {dep.destination}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[#7E6B5A]">
                          <span>Scheduled {dep.scheduledDepartureTime}</span>
                          {dep.predictionAvailable && predictedMs ? (
                            <span className="font-semibold text-[#256D78]">
                              · Est. {formatEpochHhMm(predictedMs)}
                            </span>
                          ) : (
                            <span className="text-[#9A8776]">· No live prediction</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {dep.predictionAvailable && predictedMs ? (
                        <div className="font-mono text-xs font-bold tabular-nums text-[#256D78]">
                          {formatMinutesUntil(predictedMs)}
                        </div>
                      ) : (
                        <div className="font-mono text-xs font-semibold tabular-nums text-[#5A493B]">
                          {dep.scheduledDepartureTime}
                        </div>
                      )}
                      {delayBadge && (
                        <div
                          className={cn(
                            'text-[10px] font-semibold',
                            dep.status === 'delayed' && 'text-[#B3462F]',
                            dep.status === 'on_time' && 'text-[#2F6F47]',
                            dep.status === 'early' && 'text-[#286375]',
                            dep.status === 'cancelled' && 'text-[#A83232]'
                          )}
                        >
                          {delayBadge}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Transparent data source truthfulness footer */}
                  <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[#F2EADA] pt-1.5 text-[10px]">
                    {dep.dataSource === 'observed_vehicle' ? (
                      <button
                        type="button"
                        onClick={() => onFocusLiveVehicle(dep.tripId, dep.vehicleId)}
                        className="inline-flex items-center gap-1 font-semibold text-[#2B7A67] hover:underline"
                      >
                        <Bus className="h-3 w-3" aria-hidden="true" />
                        Live bus on map{dep.vehicleId ? ` (#${dep.vehicleId})` : ''} · Locate
                      </button>
                    ) : dep.dataSource === 'realtime_prediction' ? (
                      <span className="inline-flex items-center gap-1 font-medium text-[#286875]">
                        <Radio className="h-3 w-3" aria-hidden="true" />
                        Live prediction (no GPS yet)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#8D7B6A]">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        Scheduled timetable only
                      </span>
                    )}
                    <span className="text-[#A39281]">{dep.operatorName}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
