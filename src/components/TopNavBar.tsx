import { MAP_STYLES } from '../map/mapStyles';
import type { MapThemeId } from '../types/map';
import { cn } from '../utilities/cn';
import { BrandMark } from './BrandMark';

interface TopNavBarProps {
  styleId: MapThemeId;
  onSelectStyle: (styleId: MapThemeId) => void;
  onResetView: () => void;
}

/**
 * Whisper-minimal floating brand mark (top-left) and optional visual theme selector (top-right).
 * Keeps the illustrated Maastricht canvas nearly unobstructed across desktop and mobile.
 */
export function TopNavBar({ styleId, onSelectStyle, onResetView }: TopNavBarProps) {
  return (
    <>
      {/* Small Maastricht Live logo chip */}
      <header
        data-hud-chrome="true"
        className="pointer-events-auto absolute top-3 left-3 z-20 flex h-9 items-center rounded-xl border border-[#DDD2BE]/90 bg-[#FBF7EE]/92 px-2.5 shadow-md shadow-[#6C5842]/10 backdrop-blur-sm"
      >
        <button
          type="button"
          onClick={onResetView}
          aria-label="Maastricht Live — reset view to central Maastricht"
          className="flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-[#C96D56]"
        >
          <BrandMark className="h-6 w-6 shrink-0" />
          <span className="flex items-baseline gap-1 text-[13px] tracking-[-0.02em] whitespace-nowrap">
            <span className="font-bold text-[#2F251D]">Maastricht</span>
            <span className="font-semibold text-[#C8644D]">Live</span>
          </span>
        </button>
      </header>

      {/* Optional compact visual theme selector */}
      <div
        role="radiogroup"
        aria-label="Map visual theme"
        data-hud-chrome="true"
        data-testid="theme-switcher"
        className="pointer-events-auto absolute top-3 right-3 z-20 flex h-9 items-center gap-0.5 rounded-xl border border-[#DDD2BE]/90 bg-[#FBF7EE]/92 p-1 shadow-md shadow-[#6C5842]/10 backdrop-blur-sm"
      >
        {MAP_STYLES.map((style) => {
          const active = style.id === styleId;
          return (
            <button
              key={style.id}
              type="button"
              role="radio"
              aria-checked={active}
              title={`${style.name} — ${style.description}`}
              onClick={() => onSelectStyle(style.id)}
              className={cn(
                'h-7 rounded-lg px-2.5 text-[11px] font-medium whitespace-nowrap transition-[background-color] duration-150 focus-visible:outline-2 focus-visible:outline-[#C96D56]',
                active
                  ? 'bg-[#D2745E] text-[#FFFDF9] font-semibold shadow-xs'
                  : 'text-[#5A493B] hover:bg-[#EFE6D4] hover:text-[#2E241C]'
              )}
            >
              {style.shortLabel}
            </button>
          );
        })}
      </div>
    </>
  );
}
