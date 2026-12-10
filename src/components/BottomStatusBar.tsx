import { Info } from 'lucide-react';
import { getMapStyleById } from '../map/mapStyles';
import type { MapThemeId } from '../types/map';

interface BottomStatusBarProps {
  styleId: MapThemeId;
  liveBusCount: number;
  feedAgeSeconds: number | null;
  feedStatus: 'healthy' | 'stale' | 'offline' | 'loading';
  onOpenAbout: () => void;
}

function formatAgeCompact(seconds: number | null): string {
  if (seconds === null) return '';
  if (seconds < 90) return `${seconds}s ago`;
  return `${Math.round(seconds / 60)}m ago`;
}

/**
 * Quiet map attribution, real-time OVapi transit freshness summary, and
 * data disclaimer trigger tucked cleanly in the bottom-left corner.
 */
export function BottomStatusBar({
  styleId,
  liveBusCount,
  feedAgeSeconds,
  feedStatus,
  onOpenAbout,
}: BottomStatusBarProps) {
  const activeStyle = getMapStyleById(styleId);

  const isEffectivelyStale =
    feedStatus === 'stale' ||
    (feedStatus === 'healthy' && feedAgeSeconds !== null && feedAgeSeconds > 180);

  const liveSummary =
    feedStatus === 'offline'
      ? 'Bus feed offline'
      : feedStatus === 'loading'
        ? 'Live buses…'
        : isEffectivelyStale
          ? `${liveBusCount} buses · Stale (${formatAgeCompact(feedAgeSeconds) || 'delayed'})`
          : `${liveBusCount} live buses${feedAgeSeconds !== null ? ` · ${formatAgeCompact(feedAgeSeconds)}` : ''}`;

  return (
    <footer
      data-hud-chrome="true"
      aria-label="Map attribution and live transit status"
      className="pointer-events-auto flex absolute bottom-14 left-3 md:bottom-3 md:left-3 z-20 items-center gap-1.5 rounded-lg border border-[#DDD2BE]/90 bg-[#FBF7EE]/92 px-2.5 py-1 text-[10px] text-[#6E5C4D] shadow-xs backdrop-blur-sm"
    >
      <span
        data-testid="live-transit-status"
        className="inline-flex items-center gap-1.5 font-medium tabular-nums text-[#3E3126] whitespace-nowrap"
      >
        <span
          className={`h-1.5 w-1.5 rounded-full shrink-0 ${
            feedStatus === 'offline'
              ? 'bg-[#C45642]'
              : isEffectivelyStale
                ? 'bg-[#D6963B]'
                : 'bg-[#2E9E72]'
          }`}
          aria-hidden="true"
        />
        <span>{liveSummary}</span>
      </span>
      <span aria-hidden="true" className="hidden md:inline text-[#C7B9A2]">·</span>
      <a
        href={activeStyle.attributionUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="hidden md:inline hover:text-[#B4533E] transition-colors whitespace-nowrap"
        title={`${activeStyle.attribution} (${activeStyle.provider})`}
      >
        © OSM
      </a>
      <span aria-hidden="true" className="text-[#C7B9A2]">·</span>
      <button
        type="button"
        onClick={onOpenAbout}
        aria-label="About Maastricht Live, data sources, and disclaimer"
        className="inline-flex items-center gap-1 font-medium text-[#6E5C4D] hover:text-[#B4533E] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#C96D56]"
      >
        <Info className="h-3 w-3" aria-hidden="true" />
        <span>Sources</span>
      </button>
    </footer>
  );
}
