import {
  Box,
  Bus,
  Compass,
  Crosshair,
  Landmark,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCw,
} from 'lucide-react';
import { MAASTRICHT_CENTER } from '../configuration/maastrichtConfig';
import type { MapThemeId } from '../types/map';
import { cn } from '../utilities/cn';
import { getMapStyleById } from './mapStyles';

interface MapControlsProps {
  bearing: number;
  styleId: MapThemeId;
  show3DBuildings: boolean;
  showBuses: boolean;
  showLandmarks: boolean;
  isTourActive: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onRotateRight: () => void;
  onResetNorth: () => void;
  onResetMaastricht: () => void;
  onToggle3D: () => void;
  onToggleBuses: () => void;
  onToggleLandmarks: () => void;
  onToggleTour: () => void;
}

/**
 * Minimal, warm-ivory floating map controls tucked neatly at the bottom-right edge:
 * zoom, gentle rotation, compass reset, overview reset, 3D toggle, optional cinematic
 * landmark tour, and clean Buses / Landmarks visibility toggles.
 */
export function MapControls({
  bearing,
  styleId,
  show3DBuildings,
  showBuses,
  showLandmarks,
  isTourActive,
  onZoomIn,
  onZoomOut,
  onRotateRight,
  onResetNorth,
  onResetMaastricht,
  onToggle3D,
  onToggleBuses,
  onToggleLandmarks,
  onToggleTour,
}: MapControlsProps) {
  const activeStyle = getMapStyleById(styleId);

  const btnBase =
    'flex h-8.5 w-8.5 items-center justify-center text-[#4B3C30] transition-[background-color] duration-150 hover:bg-[#EFE6D4] hover:text-[#B85741] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#C96D56]';

  const groupBox =
    'overflow-hidden rounded-xl border border-[#DDD2BE]/90 bg-[#FBF7EE]/92 shadow-md shadow-[#6C5842]/10 backdrop-blur-sm divide-y divide-[#E7DEC9]';

  return (
    <div
      data-hud-chrome="true"
      className="pointer-events-auto flex flex-col items-end gap-2"
      aria-label="Map controls"
    >
      {/* Layer visibility toggles: Live Buses + 3D Landmarks */}
      <div className={groupBox}>
        <button
          type="button"
          onClick={onToggleBuses}
          aria-pressed={showBuses}
          data-testid="toggle-buses-btn"
          aria-label={showBuses ? 'Hide live buses' : 'Show live buses'}
          title={showBuses ? 'Live buses shown — click to hide' : 'Show live buses'}
          className={cn(
            btnBase,
            showBuses && 'bg-[#2E8A99]/14 text-[#1E6D7A]'
          )}
        >
          <Bus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onToggleLandmarks}
          aria-pressed={showLandmarks}
          data-testid="toggle-landmarks-btn"
          aria-label={showLandmarks ? 'Hide stylized 3D landmarks' : 'Show stylized 3D landmarks'}
          title={showLandmarks ? 'Stylized 3D landmarks shown — click to hide' : 'Show stylized 3D landmarks'}
          className={cn(
            btnBase,
            showLandmarks && 'bg-[#D2745E]/15 text-[#B4533E]'
          )}
        >
          <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Camera Zoom & Gentle Orientation */}
      <div className={groupBox}>
        <button
          type="button"
          onClick={onZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
          className={btnBase}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
          className={btnBase}
        >
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onRotateRight}
          aria-label="Rotate camera view"
          title="Rotate view gently by 30°"
          className={btnBase}
        >
          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onResetNorth}
          aria-label="Reset map orientation to North"
          title={`Compass (${Math.round(bearing)}°) — click to face North`}
          className={btnBase}
        >
          <Compass
            className="h-3.5 w-3.5 transition-transform duration-150"
            style={{ transform: `rotate(${-bearing}deg)` }}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Overview Reset, 3D Mode & Optional Cinematic Tour */}
      <div className={groupBox}>
        <button
          type="button"
          onClick={onResetMaastricht}
          aria-label="Reset map view to central Maastricht"
          title={`Reset view to Maastricht (${MAASTRICHT_CENTER.lat.toFixed(4)}° N, ${MAASTRICHT_CENTER.lng.toFixed(4)}° E)`}
          className={btnBase}
        >
          <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggle3D}
          disabled={!activeStyle.supports3DBuildings}
          aria-pressed={show3DBuildings}
          aria-label={show3DBuildings ? 'Switch to flat 2D view' : 'Enable 3D buildings and monuments'}
          title={show3DBuildings ? '3D view active — switch to 2D' : 'Enable 3D view'}
          className={cn(
            btnBase,
            show3DBuildings && 'bg-[#D2745E]/15 text-[#B4533E] font-semibold',
            !activeStyle.supports3DBuildings && 'cursor-not-allowed opacity-40'
          )}
        >
          <Box className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleTour}
          aria-pressed={isTourActive}
          data-testid="toggle-tour-btn"
          aria-label={isTourActive ? 'Pause landmark flyover tour' : 'Start optional landmark flyover tour'}
          title={isTourActive ? 'Pause landmark flyover tour' : 'Optional scenic flyover tour'}
          className={cn(
            btnBase,
            isTourActive && 'bg-[#2E8A99] text-[#FFFDF9] hover:bg-[#247380] hover:text-[#FFFDF9]'
          )}
        >
          {isTourActive ? (
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
