import {
  Activity,
  AlertTriangle,
  Bus,
  Car,
  ChevronRight,
  CloudSun,
  Clock,
  Database,
} from 'lucide-react';
import type { AggregateConnectionHealth } from '../../services/adapterManager';
import type { AdapterSnapshot } from '../../types/adapter';
import { cn } from '../../utilities/cn';
import { formatLastUpdateTimestamp } from '../../utilities/time';

interface IntelligencePanelProps {
  open: boolean;
  snapshots: ReadonlyArray<AdapterSnapshot>;
  health: AggregateConnectionHealth;
  onCollapse: () => void;
}

interface OverviewSectionItem {
  id: string;
  title: string;
  scope: string;
  icon: 'transit' | 'traffic' | 'weather' | 'disruptions';
  statusText: string;
}

const OVERVIEW_SECTIONS: ReadonlyArray<OverviewSectionItem> = [
  {
    id: 'public-transport',
    title: 'Public Transport Overview',
    scope: 'Arriva Limburg buses · NS & regional rail',
    icon: 'transit',
    statusText: 'Not Connected',
  },
  {
    id: 'traffic',
    title: 'Traffic Overview',
    scope: 'A2 Willem-Alexander Tunnel · Maas bridges',
    icon: 'traffic',
    statusText: 'Not Connected',
  },
  {
    id: 'weather',
    title: 'Weather Overview',
    scope: 'KNMI Station Maastricht · Wind & rainfall',
    icon: 'weather',
    statusText: 'Not Connected',
  },
  {
    id: 'disruptions',
    title: 'Service Disruptions',
    scope: 'Roadworks · Rail alerts · Bridge closures',
    icon: 'disruptions',
    statusText: 'Not Connected',
  },
];

function SectionIcon({ icon }: { icon: OverviewSectionItem['icon'] }) {
  const cls = 'h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400';
  switch (icon) {
    case 'transit':
      return <Bus className={cls} aria-hidden="true" />;
    case 'traffic':
      return <Car className={cls} aria-hidden="true" />;
    case 'weather':
      return <CloudSun className={cls} aria-hidden="true" />;
    case 'disruptions':
      return <AlertTriangle className={cls} aria-hidden="true" />;
  }
}

export function IntelligencePanel({
  open,
  snapshots,
  health,
  onCollapse,
}: IntelligencePanelProps) {
  if (!open) {
    return null;
  }

  return (
    <aside
      aria-label="City intelligence panel"
      className="pointer-events-auto flex max-h-[calc(100dvh-132px)] w-[292px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl border border-slate-300/80 dark:border-white/[0.11] bg-white/92 dark:bg-[#0C121E]/88 text-slate-900 dark:text-slate-100 backdrop-blur-md shadow-2xl shadow-black/15 dark:shadow-black/60"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-white/[0.08] px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Activity
            className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400"
            aria-hidden="true"
          />
          <h2 className="text-xs font-semibold tracking-tight truncate">City Intelligence</h2>
        </div>

        <button
          type="button"
          onClick={onCollapse}
          aria-label="Collapse city intelligence panel"
          title="Collapse panel"
          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-500"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Intelligence Sections */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-4 panel-scroll">
        {/* Domain Overviews — strictly honest Not Connected state */}
        <section aria-label="Operational overviews" className="divide-y divide-slate-200/75 dark:divide-white/[0.06]">
          {OVERVIEW_SECTIONS.map((item) => (
            <div key={item.id} className="py-2.5 first:pt-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <SectionIcon icon={item.icon} />
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.title}
                  </h3>
                </div>
                <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                  {item.statusText}
                </span>
              </div>
              <p className="mt-1 pl-5.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                {item.scope}
              </p>
            </div>
          ))}
        </section>

        {/* Data Source Health */}
        <section
          aria-label="Data source health"
          className="border-t border-slate-200/80 dark:border-white/[0.08] pt-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database
                className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400"
                aria-hidden="true"
              />
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Data Source Health
              </h3>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {health.connectedCount}/{health.totalCount} active
            </span>
          </div>

          <div className="divide-y divide-slate-200/60 dark:divide-white/[0.05] text-[11px]">
            {snapshots.map((snap) => {
              const statusLabel =
                snap.status === 'connected'
                  ? 'Connected'
                  : snap.status === 'degraded'
                    ? 'Degraded'
                    : snap.status === 'stale'
                      ? 'Stale'
                      : snap.status === 'error'
                        ? 'Error'
                        : 'Not Connected';

              return (
                <div
                  key={snap.id}
                  className="flex items-center justify-between gap-2 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-700 dark:text-slate-200 truncate">
                      {snap.metadata.name}
                    </div>
                    <div className="font-mono text-[10px] text-slate-500 dark:text-slate-500">
                      {snap.metadata.protocol}
                    </div>
                  </div>
                  <span
                    className={cn(
                      'font-mono text-[11px] whitespace-nowrap shrink-0',
                      snap.status === 'connected'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : snap.status === 'degraded' || snap.status === 'stale'
                          ? 'text-amber-600 dark:text-amber-400'
                          : snap.status === 'error'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-500 dark:text-slate-400'
                    )}
                  >
                    {statusLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Last Successful Update */}
        <section
          aria-label="Last successful update"
          className="border-t border-slate-200/80 dark:border-white/[0.08] pt-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock
                className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400"
                aria-hidden="true"
              />
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Last Successful Update
              </h3>
            </div>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px]">
            <span className="text-slate-500 dark:text-slate-400">Telemetry Sync</span>
            <span
              className="font-mono tabular-nums text-slate-600 dark:text-slate-300"
              data-testid="last-successful-update"
            >
              {health.lastSuccessfulUpdate
                ? formatLastUpdateTimestamp(health.lastSuccessfulUpdate)
                : 'Not Connected'}
            </span>
          </div>
        </section>
      </div>
    </aside>
  );
}
