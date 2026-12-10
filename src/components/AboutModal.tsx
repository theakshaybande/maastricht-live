import { X } from 'lucide-react';
import { MAASTRICHT_CENTER } from '../configuration/maastrichtConfig';
import { BrandMark } from './BrandMark';

interface AboutModalProps {
  onClose: () => void;
}

/**
 * Publication-ready About, Data Sources, Real-Time Transit Disclaimer, and Privacy Notice modal.
 */
export default function AboutModal({ onClose }: AboutModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="About Maastricht Live, data sources, and disclaimer"
      data-testid="about-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#2E241C]/35 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[min(86dvh,640px)] w-full max-w-lg overflow-hidden rounded-2xl border border-[#DDD2BE] bg-[#FBF7EE] text-[#3B3027] shadow-2xl shadow-[#3B2B1E]/25 flex flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-[#E8DEC9] px-5 py-4">
          <div className="flex items-center gap-3">
            <BrandMark className="h-9 w-9 shrink-0" />
            <div>
              <h2 className="text-base font-bold text-[#2E241C]">
                Maastricht Live
              </h2>
              <p className="text-xs text-[#7E6B5A]">
                A Beast Almanack illustrated city project · Maastricht, NL
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about dialog"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#7B6958] hover:bg-[#EFE6D4] hover:text-[#2E241C] focus-visible:outline-2 focus-visible:outline-[#C96D56]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs leading-relaxed text-[#5A493B] panel-scroll">
          <section className="space-y-1">
            <h3 className="text-xs font-bold text-[#2E241C]">
              Real-Time Public Transport Disclaimer
            </h3>
            <p>
              Live bus positions, routes, stops, and service alerts are sourced directly from the
              Dutch open-data <strong>OVapi / NDOV GTFS-Realtime</strong> infrastructure via a
              centralized server cache (refreshed every 60 seconds). Maastricht Live never
              fabricates vehicles or arrival countdowns: when upstream live predictions are
              unavailable, departures are clearly labeled as scheduled timetable times.
            </p>
            <p className="text-[#7A6857]">
              Actual vehicle arrival times may vary due to traffic, detours, or upstream feed
              delays. Always verify critical connections with official operator signage. Maastricht
              Live is an independent civic visualization by Beast Almanack and is not affiliated
              with or endorsed by Arriva, De Lijn, or NS.
            </p>
          </section>

          <section className="space-y-1">
            <h3 className="text-xs font-bold text-[#2E241C]">
              Map Geography, 3D Geometry &amp; Licensing
            </h3>
            <p>
              Base streets, building footprints, parks, and waterways come from{' '}
              <strong>OpenStreetMap</strong> contributors (licensed under{' '}
              <strong>ODbL 1.0</strong>, incorporating Dutch BAG building imports where present),
              delivered via <strong>OpenFreeMap</strong> vector tiles (OpenMapTiles schema) and
              rendered with <strong>MapLibre GL JS</strong> (<strong>BSD-3-Clause</strong>). Optional
              place search uses <strong>OpenStreetMap Nominatim</strong> (ODbL 1.0).
            </p>
            <p className="text-[#7A6857]">
              Maastricht&rsquo;s 11 featured landmarks (including Sint Servaasbrug, Hoge Brug,
              Basilica of Saint Servatius, Sint-Janskerk, Bonnefantenmuseum, and Helpoort) are
              rendered as <strong>simplified illustrative 3D extrusions</strong> anchored to
              verified OpenStreetMap coordinates—not measured architectural CAD or 3DBAG
              photogrammetry models.
            </p>
          </section>

          <section className="space-y-1">
            <h3 className="text-xs font-bold text-[#2E241C]">
              Privacy &amp; Location Permissions
            </h3>
            <p>
              Maastricht Live works without requiring location access or user accounts. Device
              location is requested only if you explicitly tap <em>Nearby stops</em> in search, is
              used solely in your browser session to find nearby Maastricht bus stops, and is never
              stored or shared.
            </p>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8DEC9] pt-3 text-[11px] text-[#8A7765]">
            <span className="font-mono tabular-nums">
              {MAASTRICHT_CENTER.lat.toFixed(4)}° N, {MAASTRICHT_CENTER.lng.toFixed(4)}° E
            </span>
            <span>© OpenStreetMap (ODbL) · OpenFreeMap · MapLibre (BSD-3) · OVapi / NDOV</span>
          </div>
        </div>
      </div>
    </div>
  );
}
