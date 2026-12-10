import { MAASTRICHT_CENTER } from '../configuration/maastrichtConfig';
import type { CoordinateFormat, UserSettings } from '../types/settings';
import { cn } from '../utilities/cn';
import { formatCoordinates } from '../utilities/coordinates';
import { Modal } from './Modal';

interface SettingsModalProps {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onResetView: () => void;
  onClose: () => void;
}

export default function SettingsModal({
  settings,
  onUpdateSettings,
  onResetView,
  onClose,
}: SettingsModalProps) {
  const coordinateOptions: Array<{ value: CoordinateFormat; label: string; example: string }> = [
    {
      value: 'decimal',
      label: 'Decimal Degrees',
      example: formatCoordinates(MAASTRICHT_CENTER, 'decimal'),
    },
    {
      value: 'dms',
      label: 'Degrees Minutes Seconds',
      example: formatCoordinates(MAASTRICHT_CENTER, 'dms'),
    },
  ];

  return (
    <Modal
      title="Platform Settings"
      subtitle="Configure 3D geometry, landmark indicators, boundaries, and coordinate format"
      onClose={onClose}
    >
      <div className="space-y-5 text-xs">
        {/* Coordinate Notation */}
        <section className="space-y-2">
          <h3 className="font-semibold text-slate-900 dark:text-slate-100">
            Coordinate Notation
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {coordinateOptions.map((option) => {
              const active = settings.coordinateFormat === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdateSettings({ coordinateFormat: option.value })}
                  className={cn(
                    'flex flex-col items-start rounded-lg border p-3 text-left transition-colors',
                    active
                      ? 'border-cyan-500/60 bg-cyan-500/10 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                  )}
                >
                  <span className="font-semibold">{option.label}</span>
                  <span className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {option.example}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Toggle Preferences */}
        <section className="divide-y divide-slate-200/80 dark:divide-white/[0.08] border-y border-slate-200/80 dark:border-white/[0.08]">
          <div className="flex items-center justify-between gap-4 py-3.5">
            <div>
              <div className="font-medium text-slate-900 dark:text-slate-100">
                3D Architectural Buildings
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Extrudes real Maastricht building footprints with directional lighting and tilted camera perspective.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.show3DBuildings}
              aria-label="3D Architectural Buildings"
              onClick={() =>
                onUpdateSettings({
                  show3DBuildings: !settings.show3DBuildings,
                })
              }
              className={cn(
                'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500',
                settings.show3DBuildings
                  ? 'bg-cyan-600 dark:bg-cyan-500'
                  : 'bg-slate-300 dark:bg-slate-700'
              )}
            >
              <span
                className={cn(
                  'inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform',
                  settings.show3DBuildings ? 'translate-x-4.5' : 'translate-x-1'
                )}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 py-3.5">
            <div>
              <div className="font-medium text-slate-900 dark:text-slate-100">
                Maastricht Landmark Markers
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Displays subtle clickable indicators for Sint Servaasbrug, Vrijthof, Bonnefanten, and key quarters.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.showLandmarkMarkers}
              aria-label="Maastricht Landmark Markers"
              onClick={() =>
                onUpdateSettings({
                  showLandmarkMarkers: !settings.showLandmarkMarkers,
                })
              }
              className={cn(
                'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500',
                settings.showLandmarkMarkers
                  ? 'bg-cyan-600 dark:bg-cyan-500'
                  : 'bg-slate-300 dark:bg-slate-700'
              )}
            >
              <span
                className={cn(
                  'inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform',
                  settings.showLandmarkMarkers ? 'translate-x-4.5' : 'translate-x-1'
                )}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 py-3.5">
            <div>
              <div className="font-medium text-slate-900 dark:text-slate-100">
                Lock to Maastricht Operational Bounds
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Constrains panning to the Maastricht metropolitan envelope and Maas river corridor.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.enforceMaastrichtBounds}
              aria-label="Lock to Maastricht Operational Bounds"
              onClick={() =>
                onUpdateSettings({
                  enforceMaastrichtBounds: !settings.enforceMaastrichtBounds,
                })
              }
              className={cn(
                'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500',
                settings.enforceMaastrichtBounds
                  ? 'bg-cyan-600 dark:bg-cyan-500'
                  : 'bg-slate-300 dark:bg-slate-700'
              )}
            >
              <span
                className={cn(
                  'inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform',
                  settings.enforceMaastrichtBounds ? 'translate-x-4.5' : 'translate-x-1'
                )}
              />
            </button>
          </div>
        </section>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => {
              onResetView();
              onClose();
            }}
            className="rounded-md border border-slate-200 dark:border-white/[0.12] px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.06]"
          >
            Reset Camera to Maastricht
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-cyan-600 dark:bg-cyan-500 px-3.5 py-1.5 font-semibold text-white dark:text-slate-950 transition-colors hover:bg-cyan-700 dark:hover:bg-cyan-400"
          >
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}
