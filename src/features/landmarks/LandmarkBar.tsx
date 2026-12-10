import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Compass, EyeOff } from 'lucide-react';
import { MAASTRICHT_LANDMARKS } from '../../configuration/landmarks';
import type { LandmarkPreset } from '../../types/map';
import { cn } from '../../utilities/cn';

interface LandmarkBarProps {
  activeLandmarkId: string | null;
  onSelectLandmark: (landmark: LandmarkPreset) => void;
}

/**
 * Compact, collapsible landmark quick-jump bar styled in warm illustrated ivory.
 */
export function LandmarkBar({ activeLandmarkId, onSelectLandmark }: LandmarkBarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  if (collapsed) {
    return (
      <div className="pointer-events-auto flex justify-center">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label="Show Maastricht landmarks"
          className="flex h-8 items-center gap-1.5 rounded-xl border border-[#DDD2BE]/90 bg-[#FBF7EE]/92 px-3 text-[11px] font-medium text-[#4B3C30] shadow-md shadow-[#6C5842]/10 backdrop-blur-sm transition-[background-color] hover:bg-[#EFE6D4] focus-visible:outline-2 focus-visible:outline-[#C96D56]"
        >
          <Compass className="h-3.5 w-3.5 text-[#C8644D]" aria-hidden="true" />
          <span>Places</span>
        </button>
      </div>
    );
  }

  return (
    <nav
      aria-label="Maastricht landmarks"
      data-testid="landmark-bar"
      className="pointer-events-auto flex items-center gap-1 max-w-[calc(100vw-24px)] md:max-w-[min(560px,calc(100vw-480px))] lg:max-w-[min(660px,calc(100vw-500px))] xl:max-w-[min(720px,calc(100vw-520px))] rounded-xl border border-[#DDD2BE]/90 bg-[#FBF7EE]/92 p-1 shadow-md shadow-[#6C5842]/10 backdrop-blur-sm"
    >
      <button
        type="button"
        onClick={() => scrollByAmount(-200)}
        aria-label="Scroll landmarks left"
        className="hidden sm:flex h-6.5 w-6 shrink-0 items-center justify-center rounded-md text-[#7B6958] hover:bg-[#EFE6D4] hover:text-[#2E241C] focus-visible:outline-2 focus-visible:outline-[#C96D56]"
      >
        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <div
        ref={scrollRef}
        className="flex flex-1 items-center gap-0.5 overflow-x-auto no-scrollbar pr-3 [mask-image:linear-gradient(to_right,black_0%,black_calc(100%-18px),transparent_100%)]"
      >
        {MAASTRICHT_LANDMARKS.map((landmark) => {
          const active = landmark.id === activeLandmarkId;
          return (
            <button
              key={landmark.id}
              type="button"
              aria-pressed={active}
              title={`${landmark.name} — ${landmark.subtitle}`}
              onClick={() => onSelectLandmark(landmark)}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium transition-[background-color] duration-150 focus-visible:outline-2 focus-visible:outline-[#C96D56]',
                active
                  ? 'bg-[#D2745E] text-[#FFFDF9] font-semibold shadow-xs'
                  : 'text-[#5A493B] hover:bg-[#EFE6D4] hover:text-[#2E241C]'
              )}
            >
              {landmark.shortName}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => scrollByAmount(200)}
        aria-label="Scroll landmarks right"
        className="hidden sm:flex h-6.5 w-6 shrink-0 items-center justify-center rounded-md text-[#7B6958] hover:bg-[#EFE6D4] hover:text-[#2E241C] focus-visible:outline-2 focus-visible:outline-[#C96D56]"
      >
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <span className="hidden sm:block h-4 w-px bg-[#E3D8C3] shrink-0" aria-hidden="true" />

      <button
        type="button"
        onClick={() => setCollapsed(true)}
        aria-label="Hide Maastricht landmarks"
        title="Hide landmarks"
        className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-md text-[#7B6958] hover:bg-[#EFE6D4] hover:text-[#2E241C] focus-visible:outline-2 focus-visible:outline-[#C96D56]"
      >
        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </nav>
  );
}
