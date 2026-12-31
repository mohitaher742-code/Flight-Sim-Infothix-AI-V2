import { useEffect, useState } from 'react';
import {
  ChevronRight,
  Compass,
  Navigation,
  Plane,
  PlaneLanding,
  PlaneTakeoff,
} from 'lucide-react';
import { AIRCRAFT_SPEC, LOCATION_PRESETS } from '../data/airports';
import type { FlightScenario, LocationPreset } from '../types/flight';

interface HomeScreenProps {
  selectedPreset: LocationPreset;
  selectedScenario: FlightScenario;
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
  { id: 'landing', label: 'Landing', desc: 'Final approach', icon: PlaneLanding },
];

export function HomeScreen({
  selectedPreset,
  selectedScenario,
  onSelectPreset,
  onSelectScenario,
  onLaunch,
}: HomeScreenProps) {
  const [imgFailed, setImgFailed] = useState(false);

  // Allow Enter or Space to launch immediately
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
    <div className="relative w-full h-full overflow-hidden bg-[#06101f] text-white">
      {/* Full-bleed atmospheric A320neo hero photograph */}
      {!imgFailed ? (
        <img
          src={HERO_IMAGE}
          alt="Airbus A320-271N cruising above sunlit mountains and clouds"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-right scale-[1.01]"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#07162d] via-[#122e54] to-[#1e3a5f]"
        />
      )}

      {/* Measured contrast scrim over the calm left third so typography stays crisp */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#050d1a]/92 via-[#050d1a]/62 to-transparent"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#050d1a]/82 via-transparent to-[#050d1a]/30"
      />

      {/* Foreground Title Shell */}
      <div className="relative z-10 flex flex-col justify-between w-full h-full p-8 md:p-14 max-w-4xl">
        {/* Top quiet unbranded aircraft identifier */}
        <div className="flex items-center gap-3 text-xs tracking-wider text-slate-300 font-medium">
          <span>{AIRCRAFT_SPEC.name}</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className="font-mono-hud text-sky-400">{AIRCRAFT_SPEC.registration}</span>
        </div>

        {/* Center Hero Lockup + Selectors + Launch Action */}
        <div className="my-auto py-6 max-w-xl">
          {/* Bespoke inline SVG Brand Lockup */}
          <div className="mb-4">
            <svg
              viewBox="0 0 380 86"
              className="w-[290px] sm:w-[360px] h-auto"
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

          <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-lg mb-6">
            Fly an unbranded Airbus A320-271N across real-world satellite imagery on a live
            global 3D CesiumJS globe.
          </p>

          {/* Flight Phase Selector */}
          <div className="mb-5">
            <div className="text-xs text-slate-400 mb-2.5 font-medium">Flight phase</div>
            <div className="grid grid-cols-3 gap-2 max-w-lg">
              {SCENARIO_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = selectedScenario === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectScenario(opt.id)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-[#071222]/75 border-white/12 text-slate-300 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-300' : 'text-slate-400'}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[10px] text-slate-400 truncate">{opt.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Departure Corridor Selector */}
          <div className="mb-7">
            <div className="flex items-center gap-2 text-xs text-slate-400 mb-2.5 font-medium">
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
                    className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-[#071222]/75 border-white/12 text-slate-300 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold truncate">{preset.name}</span>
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
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={onLaunch}
              className="group inline-flex items-center gap-3 px-7 py-3.5 rounded-xl bg-sky-400 hover:bg-sky-300 active:scale-[0.99] text-[#05101f] font-display font-bold text-base tracking-wide transition-all cursor-pointer shadow-lg shadow-black/30 whitespace-nowrap"
            >
              <Plane className="w-4 h-4 -rotate-12 transition-transform group-hover:translate-x-0.5" />
              <span>Launch Simulator</span>
              <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </button>
            <div className="text-xs text-slate-300 font-mono-hud">
              CesiumJS · Global 3D Satellite Globe
            </div>
          </div>
        </div>

        {/* Bottom single flat control-hint line */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300/90 font-mono-hud">
          <span>Arrows Pitch &amp; Roll</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>A/D Yaw</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>W/S Throttle</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>C Camera</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>H Hide HUD</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>Esc Pause</span>
        </div>
      </div>
    </div>
  );
}
