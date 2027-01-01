import { useEffect, useState } from 'react';
import {
  ChevronRight,
  Compass,
  Navigation,
  Plane,
  PlaneLanding,
  PlaneTakeoff,
} from 'lucide-react';
import { AIRCRAFT_SPECS, LOCATION_PRESETS } from '../data/airports';
import type { AircraftSpec, FlightScenario, LocationPreset } from '../types/flight';

interface HomeScreenProps {
  selectedAircraft: AircraftSpec;
  selectedPreset: LocationPreset;
  selectedScenario: FlightScenario;
  onSelectAircraft: (aircraft: AircraftSpec) => void;
  onSelectPreset: (preset: LocationPreset) => void;
  onSelectScenario: (scenario: FlightScenario) => void;
  onLaunch: () => void;
}

const HERO_IMAGE = '/src/assets/images/lufthansa_a320_hero_sky_1798028097946.jpg';

const SCENARIO_OPTIONS: {
  id: FlightScenario;
  label: string;
  desc: string;
  icon: typeof PlaneTakeoff;
}[] = [
  { id: 'takeoff', label: 'Takeoff', desc: 'On runway', icon: PlaneTakeoff },
  { id: 'cruise', label: 'Cruise', desc: 'Airborne', icon: Navigation },
  { id: 'landing', label: 'Landing', desc: 'Approach', icon: PlaneLanding },
];

export function HomeScreen({
  selectedAircraft,
  selectedPreset,
  selectedScenario,
  onSelectAircraft,
  onSelectPreset,
  onSelectScenario,
  onLaunch,
}: HomeScreenProps) {
  const [imgFailed, setImgFailed] = useState(false);

  // Allow Enter or Space to launch immediately on desktop keyboards
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT') return;
        e.preventDefault();
        onLaunch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onLaunch]);

  return (
    <div className="relative w-full h-[100dvh] overflow-y-auto overflow-x-hidden bg-[#06101f] text-white">
      {/* Full-bleed atmospheric hero photograph fixed behind scrollable mobile content */}
      {!imgFailed ? (
        <img
          src={HERO_IMAGE}
          alt="Airliner cruising above sunlit mountains and clouds"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="fixed inset-0 w-full h-full object-cover object-center sm:object-right scale-[1.01] pointer-events-none"
        />
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 bg-gradient-to-br from-[#07162d] via-[#122e54] to-[#1e3a5f] pointer-events-none"
        />
      )}

      {/* Contrast scrim ensuring crisp text readability on narrow phones and desktops */}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-gradient-to-r from-[#050d1a]/94 via-[#050d1a]/75 to-[#050d1a]/35 sm:via-[#050d1a]/62 sm:to-transparent pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-gradient-to-t from-[#050d1a]/90 via-transparent to-[#050d1a]/35 pointer-events-none"
      />

      {/* Foreground Title Shell (safe-area padded & scrollable on short landscape phones) */}
      <div
        className="relative z-10 flex flex-col justify-between min-h-[100dvh] w-full max-w-4xl px-4 py-5 sm:p-8 md:p-14"
        style={{
          paddingTop: 'max(20px, env(safe-area-inset-top))',
          paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
          paddingLeft: 'max(16px, env(safe-area-inset-left))',
          paddingRight: 'max(16px, env(safe-area-inset-right))',
        }}
      >
        {/* Top quiet unbranded aircraft identifier */}
        <div className="flex items-center gap-2.5 text-[11px] sm:text-xs tracking-wider text-slate-300 font-medium">
          <span className="truncate">{selectedAircraft.name}</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className="font-mono-hud text-sky-400 shrink-0">{selectedAircraft.registration}</span>
        </div>

        {/* Center Hero Lockup + Selectors + Launch Action */}
        <div className="my-4 sm:my-auto py-3 sm:py-6 max-w-xl">
          {/* Bespoke inline SVG Brand Lockup */}
          <div className="mb-3 sm:mb-4">
            <svg
              viewBox="0 0 380 86"
              className="w-[220px] sm:w-[320px] md:w-[360px] h-auto"
              role="img"
              aria-label="AeroStream 3D"
            >
              <g>
                <path
                  d="M6 52 L54 20 L48 34 L68 28 L52 44 L60 58 L41 48 L18 60 Z"
                  fill="#38bdf8"
                />
                <line x1="6" y1="70" x2="72" y2="70" stroke="#93c5fd" strokeWidth="1.5" strokeOpacity="0.6" />
              </g>
              <text
                x="84"
                y="48"
                fill="#ffffff"
                fontFamily="Chakra Petch, sans-serif"
                fontWeight="700"
                fontSize="42"
                letterSpacing="1.5"
              >
                AeroStream
              </text>
              <text
                x="86"
                y="72"
                fill="#7dd3fc"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="500"
                fontSize="13.5"
                letterSpacing="4.5"
              >
                GLOBAL 3D SIMULATOR
              </text>
            </svg>
          </div>

          <p className="text-xs sm:text-base text-slate-200 leading-relaxed max-w-lg mb-4 sm:mb-5">
            Fly an unbranded {selectedAircraft.name} across real-world satellite imagery on a live
            global 3D CesiumJS globe.
          </p>

          {/* Aircraft Selector */}
          <div className="mb-3.5 sm:mb-4">
            <div className="text-[11px] sm:text-xs text-slate-400 mb-1.5 sm:mb-2 font-medium">
              Aircraft
            </div>
            <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-2 max-w-lg">
              {AIRCRAFT_SPECS.map((ac) => {
                const active = ac.id === selectedAircraft.id;
                return (
                  <button
                    key={ac.id}
                    type="button"
                    onClick={() => onSelectAircraft(ac)}
                    className={`min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-[#071222]/80 border-white/12 text-slate-300 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Plane className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-sky-300' : 'text-slate-400'}`} />
                      <span className="text-xs font-semibold truncate">{ac.name}</span>
                    </div>
                    <span className={`font-mono-hud text-[10px] shrink-0 ${active ? 'text-sky-300' : 'text-slate-400'}`}>
                      {ac.registration}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Flight Phase Selector */}
          <div className="mb-3.5 sm:mb-5">
            <div className="text-[11px] sm:text-xs text-slate-400 mb-1.5 sm:mb-2.5 font-medium">
              Flight phase
            </div>
            <div className="grid grid-cols-3 gap-2 max-w-lg">
              {SCENARIO_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = selectedScenario === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectScenario(opt.id)}
                    className={`min-h-[48px] flex flex-col sm:flex-row items-center sm:items-center justify-center sm:justify-start gap-1 sm:gap-2.5 px-2 sm:px-3 py-2 rounded-xl border text-center sm:text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-[#071222]/80 border-white/12 text-slate-300 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-300' : 'text-slate-400'}`} />
                    <div className="min-w-0">
                      <div className="text-[11px] sm:text-xs font-semibold leading-tight">{opt.label}</div>
                      <div className="hidden sm:block text-[10px] text-slate-400 truncate">{opt.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Departure Corridor Selector */}
          <div className="mb-5 sm:mb-7">
            <div className="flex items-center gap-2 text-[11px] sm:text-xs text-slate-400 mb-1.5 sm:mb-2.5 font-medium">
              <Compass className="w-3.5 h-3.5 text-sky-400" />
              <span>Airport</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-w-lg">
              {LOCATION_PRESETS.map((preset) => {
                const active = preset.id === selectedPreset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectPreset(preset)}
                    className={`min-h-[42px] text-left px-2.5 sm:px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-[#071222]/80 border-white/12 text-slate-300 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] sm:text-xs font-semibold truncate">{preset.name}</span>
                      <span
                        className={`font-mono-hud text-[10px] shrink-0 ${
                          active ? 'text-sky-300' : 'text-slate-400'
                        }`}
                      >
                        {preset.icao}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary CTA */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
            <button
              type="button"
              onClick={onLaunch}
              className="group w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-3 px-7 py-3.5 rounded-xl bg-sky-400 hover:bg-sky-300 active:scale-[0.99] text-[#05101f] font-display font-bold text-base tracking-wide transition-all cursor-pointer shadow-lg shadow-black/30 whitespace-nowrap"
            >
              <Plane className="w-4 h-4 -rotate-12 transition-transform group-hover:translate-x-0.5" />
              <span>Launch Simulator</span>
              <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </button>
            <div className="text-[11px] sm:text-xs text-slate-300 font-mono-hud text-center sm:text-left">
              CesiumJS · Global 3D Satellite Globe
            </div>
          </div>
        </div>

        {/* Bottom control hints (touch on mobile, keyboard on desktop) */}
        <div className="flex sm:hidden flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-slate-300/90 font-mono-hud pt-2">
          <span>Virtual Yoke</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>Orbit Drag</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>Pinch Zoom</span>
        </div>
        <div className="hidden sm:flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300/90 font-mono-hud">
          <span>Arrows Pitch &amp; Roll</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>A/D Yaw</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>W/S Throttle</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>C Camera</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>G Gear</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>H Hide HUD</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>Esc Pause</span>
        </div>
      </div>
    </div>
  );
}
