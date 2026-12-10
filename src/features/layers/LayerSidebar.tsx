import {
  Building2,
  Bus,
  Car,
  ChevronLeft,
  CloudSun,
  Construction,
  Layers,
  ParkingSquare,
  Plane,
  Ship,
  TrainFront,
} from 'lucide-react';
import { LAYER_DEFINITIONS } from '../../layers/layerRegistry';
import type { LayerCategory, LayerDefinition, LayerId, LayerVisibilityState } from '../../types/layers';
import { cn } from '../../utilities/cn';

interface LayerSidebarProps {
  open: boolean;
  visibility: LayerVisibilityState;
  onToggleLayer: (id: LayerId) => void;
  onClearAll: () => void;
  onCollapse: () => void;
}

const CATEGORY_ORDER: ReadonlyArray<{ id: LayerCategory; label: string }> = [
  { id: 'mobility', label: 'Mobility & Transport' },
  { id: 'environment', label: 'Environment' },
  { id: 'infrastructure', label: 'Urban Infrastructure' },
];

function LayerIcon({
  iconName,
  className,
}: {
  iconName: LayerDefinition['iconName'];
  className?: string;
}) {
  switch (iconName) {
    case 'bus':
      return <Bus className={className} aria-hidden="true" />;
    case 'train':
      return <TrainFront className={className} aria-hidden="true" />;
    case 'car':
      return <Car className={className} aria-hidden="true" />;
    case 'construction':
      return <Construction className={className} aria-hidden="true" />;
    case 'plane':
      return <Plane className={className} aria-hidden="true" />;
    case 'ship':
      return <Ship className={className} aria-hidden="true" />;
    case 'cloud-sun':
      return <CloudSun className={className} aria-hidden="true" />;
    case 'parking-square':
      return <ParkingSquare className={className} aria-hidden="true" />;
    case 'building-2':
      return <Building2 className={className} aria-hidden="true" />;
  }
}

export function LayerSidebar({
  open,
  visibility,
  onToggleLayer,
  onClearAll,
  onCollapse,
}: LayerSidebarProps) {
  const armedCount = Object.values(visibility).filter(Boolean).length;

  if (!open) {
    return null;
  }

  return (
    <aside
      aria-label="Data layers panel"
      className="pointer-events-auto flex max-h-[calc(100dvh-132px)] w-[272px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl border border-slate-300/80 dark:border-white/[0.11] bg-white/92 dark:bg-[#0C121E]/88 text-slate-900 dark:text-slate-100 backdrop-blur-md shadow-2xl shadow-black/15 dark:shadow-black/60"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-white/[0.08] px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
          <h2 className="text-xs font-semibold tracking-tight truncate">Data Layers</h2>
          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {armedCount}/{LAYER_DEFINITIONS.length}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {armedCount > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="rounded px-1.5 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-slate-200"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={onCollapse}
            aria-label="Collapse data layers panel"
            title="Collapse panel"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-500"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Layer List */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-4 panel-scroll">
        {CATEGORY_ORDER.map((category) => {
          const items = LAYER_DEFINITIONS.filter((layer) => layer.category === category.id);
          return (
            <section key={category.id} aria-label={category.label} className="space-y-1">
              <div className="px-1 pb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {category.label}
              </div>

              <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                {items.map((layer) => {
                  const enabled = visibility[layer.id];
                  const availabilityLabel =
                    layer.availability === 'live'
                      ? 'Live'
                      : layer.availability === 'degraded'
                        ? 'Degraded'
                        : layer.availability === 'offline'
                          ? 'Offline'
                          : 'Coming Soon';

                  return (
                    <div
                      key={layer.id}
                      className="flex items-start justify-between gap-2.5 py-2.5 first:pt-1 last:pb-1"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span
                          className={cn(
                            'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors duration-150',
                            enabled
                              ? 'border-cyan-500/40 bg-cyan-500/12 text-cyan-600 dark:text-cyan-300'
                              : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.03] text-slate-500 dark:text-slate-400'
                          )}
                        >
                          <LayerIcon iconName={layer.iconName} className="h-3.5 w-3.5" />
                        </span>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                              {layer.name}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span
                              className={cn(
                                'font-medium whitespace-nowrap shrink-0',
                                layer.availability === 'live'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : layer.availability === 'degraded'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-slate-500 dark:text-slate-400'
                              )}
                            >
                              {availabilityLabel}
                            </span>
                            <span className="shrink-0" aria-hidden="true">·</span>
                            <span className="truncate" title={layer.plannedProvider}>
                              {layer.plannedProvider}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={`Toggle ${layer.name} layer (${availabilityLabel})`}
                        onClick={() => onToggleLayer(layer.id)}
                        className={cn(
                          'relative mt-1 inline-flex h-4.5 w-8 shrink-0 items-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500',
                          enabled
                            ? 'bg-cyan-600 dark:bg-cyan-500'
                            : 'bg-slate-300 dark:bg-slate-700/90'
                        )}
                      >
                        <span
                          className={cn(
                            'inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform duration-150',
                            enabled ? 'translate-x-4' : 'translate-x-0.5'
                          )}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Honest Phase 1 Footer Notice */}
      <div className="border-t border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        {armedCount > 0 ? (
          <span>
            <strong className="font-semibold text-cyan-700 dark:text-cyan-300">
              {armedCount} {armedCount === 1 ? 'layer' : 'layers'} armed
            </strong>{' '}
            in the GeoJSON pipeline. No simulated objects are rendered until live feeds connect.
          </span>
        ) : (
          <span>
            All 9 real-time layers are prepared for GeoJSON streaming and marked{' '}
            <strong className="font-medium text-slate-700 dark:text-slate-300">Coming Soon</strong>{' '}
            in Phase 1.
          </span>
        )}
      </div>
    </aside>
  );
}
