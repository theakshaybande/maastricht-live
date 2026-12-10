import { Bus, Crosshair, X } from 'lucide-react';
import type { TransitRouteGeometry } from '../../types/transit';
import { cn } from '../../utilities/cn';

interface ActiveRouteBarProps {
  route: TransitRouteGeometry;
  focusedDirectionId: number | null;
  liveBusCountOnRoute: number;
  onSelectDirection: (directionId: number | null) => void;
  onCycleLiveBus: () => void;
  onClose: () => void;
}

/**
 * Compact, whisper-light floating route strip displayed only when a commuter
 * selects a specific bus route (e.g., Bus 5: Daalhof <-> Heugem).
 */
export function ActiveRouteBar({
  route,
  focusedDirectionId,
  liveBusCountOnRoute,
  onSelectDirection,
  onCycleLiveBus,
  onClose,
}: ActiveRouteBarProps) {
  return (
    <div
      data-testid="active-route-bar"
      className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border border-[#DDD2BE]/95 bg-[#FBF7EE]/94 px-2.5 py-1.5 text-[#3B3027] shadow-md shadow-[#6C5842]/12 backdrop-blur-sm max-w-[calc(100vw-24px)]"
    >
      <div className="flex items-center gap-1.5">
        <span
          className="flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 text-[11px] font-bold text-[#FFFDF9]"
          style={{ backgroundColor: route.color }}
        >
          {route.shortName}
        </span>
        <span className="text-[11px] font-semibold text-[#2E241C] max-w-[140px] sm:max-w-[200px] truncate">
          {route.longName}
        </span>
      </div>

      {route.directions.length > 0 && (
        <div className="flex items-center gap-0.5 rounded-lg bg-[#EFE7D8] p-0.5">
          {route.directions.length >= 2 && (
            <button
              type="button"
              onClick={() => onSelectDirection(null)}
              aria-pressed={focusedDirectionId === null}
              className={cn(
                'rounded-md px-2 py-0.5 text-[10px] font-semibold',
                focusedDirectionId === null
                  ? 'bg-[#3B3027] text-[#FFFDF9]'
                  : 'text-[#5F4E40] hover:bg-[#E5DAC6]'
              )}
            >
              Both
            </button>
          )}
          {route.directions.map((dir) => {
            const active = focusedDirectionId === dir.directionId;
            return (
              <button
                key={dir.directionId}
                type="button"
                onClick={() => onSelectDirection(dir.directionId)}
                aria-pressed={active}
                data-testid={`route-dir-${dir.directionId}`}
                className={cn(
                  'rounded-md px-2 py-0.5 text-[10px] font-semibold max-w-[120px] truncate',
                  active
                    ? 'bg-[#C95D48] text-[#FFFDF9]'
                    : 'text-[#5F4E40] hover:bg-[#E5DAC6]'
                )}
              >
                → {dir.headsign}
              </button>
            );
          })}
        </div>
      )}

      {liveBusCountOnRoute > 0 ? (
        <button
          type="button"
          onClick={onCycleLiveBus}
          title="Jump to a live bus on this route"
          className="inline-flex items-center gap-1 rounded-lg bg-[#E1F0E4] px-2 py-1 text-[10px] font-semibold text-[#286342] hover:bg-[#D2E8D7]"
        >
          <Crosshair className="h-3 w-3" aria-hidden="true" />
          <span>
            {liveBusCountOnRoute} live {liveBusCountOnRoute === 1 ? 'bus' : 'buses'}
          </span>
        </button>
      ) : (
        <span className="inline-flex items-center gap-1 rounded-lg bg-[#EFE7D8] px-2 py-1 text-[10px] font-medium text-[#7A6858]">
          <Bus className="h-3 w-3" aria-hidden="true" />
          No live GPS now
        </span>
      )}

      <button
        type="button"
        onClick={onClose}
        aria-label={`Clear Bus ${route.shortName} route overlay`}
        className="flex h-6 w-6 items-center justify-center rounded-md text-[#7B6958] hover:bg-[#EFE6D4] hover:text-[#2E241C]"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
