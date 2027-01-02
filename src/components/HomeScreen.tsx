import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  Home,
  Moon,
  Plane,
  Search,
  Sun,
  Sunrise,
  User,
  Users,
} from 'lucide-react';
import { AIRCRAFT_SPECS, LOCATION_PRESETS } from '../data/airports';
import { requestLandscapeLock } from '../hooks/useMobileLandscape';
import type {
  AircraftSpec,
  FlightScenario,
  LocationPreset,
  TimeOfDayMode,
} from '../types/flight';
import { WorldMapGlobe } from './WorldMapGlobe';

interface HomeScreenProps {
  selectedAircraft: AircraftSpec;
  selectedPreset: LocationPreset;
  selectedScenario: FlightScenario;
  selectedTimeOfDay: TimeOfDayMode;
  onSelectAircraft: (aircraft: AircraftSpec) => void;
  onSelectPreset: (preset: LocationPreset) => void;
  onSelectScenario: (scenario: FlightScenario) => void;
  onSelectTimeOfDay: (mode: TimeOfDayMode) => void;
  onLaunch: () => void;
}

function greatCircleNm(a: LocationPreset, b: LocationPreset): number {
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLng = (b.lng - a.lng) * toRad;
  const lat1 = a.lat * toRad;
  const lat2 = b.lat * toRad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
  return Math.round(km / 1.852);
}

function runwayLabel(preset: LocationPreset): string {
  const parts = preset.region.split('·');
  return parts.length > 1 ? parts[1].trim() : `HDG ${Math.round(preset.headingDeg)}°`;
}

const PHASE_LABELS: { id: FlightScenario; label: string }[] = [
  { id: 'takeoff', label: 'Takeoff (Runway)' },
  { id: 'landing', label: 'Final Approach' },
  { id: 'cruise', label: 'Cruise Airborne' },
];

const TIME_OPTIONS: { id: TimeOfDayMode; label: string; icon: typeof Sun }[] = [
  { id: 'day', label: 'Day', icon: Sun },
  { id: 'dusk', label: 'Dusk', icon: Sunrise },
  { id: 'night', label: 'Night', icon: Moon },
];

export function HomeScreen({
  selectedAircraft,
  selectedPreset,
  selectedScenario,
  selectedTimeOfDay,
  onSelectAircraft,
  onSelectPreset,
  onSelectScenario,
  onSelectTimeOfDay,
  onLaunch,
}: HomeScreenProps) {
  const [arrival, setArrival] = useState<LocationPreset>(
    () => LOCATION_PRESETS.find((p) => p.id !== selectedPreset.id) ?? LOCATION_PRESETS[1],
  );
  const [aircraftMenuOpen, setAircraftMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusAirport, setFocusAirport] = useState<LocationPreset | null>(null);
  const [globeClickTarget, setGlobeClickTarget] = useState<'dep' | 'arr'>('dep');

  const routeDistanceNm = useMemo(
    () => (arrival && arrival.id !== selectedPreset.id ? greatCircleNm(selectedPreset, arrival) : 0),
    [selectedPreset, arrival],
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return LOCATION_PRESETS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.icao.toLowerCase().includes(q) ||
        p.region.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const handleLaunch = () => {
    // Request fullscreen + horizontal landscape lock inside user gesture on mobile
    void requestLandscapeLock();
    onLaunch();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT') return;
        e.preventDefault();
        handleLaunch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleSwapRoute = () => {
    const oldDep = selectedPreset;
    const oldArr = arrival;
    onSelectPreset(oldArr);
    setArrival(oldDep);
    setFocusAirport(oldArr);
  };

  const handleGlobeSelect = (preset: LocationPreset) => {
    if (globeClickTarget === 'dep') {
      onSelectPreset(preset);
      setFocusAirport(preset);
      setGlobeClickTarget('arr');
    } else {
      setArrival(preset);
      setFocusAirport(preset);
      setGlobeClickTarget('dep');
    }
  };

  return (
    <div className="relative w-full h-[100dvh] flex flex-col overflow-hidden bg-[#03050a] text-white select-none">
      {/* ─── TOP HEADER BAR (MSFS World Map Style) ─── */}
      <header
        className="relative z-40 shrink-0 h-11 sm:h-12 bg-[#1c2329] border-b border-white/10 flex items-center justify-between"
        style={{
          paddingLeft: 'max(0px, env(safe-area-inset-left))',
          paddingRight: 'max(10px, env(safe-area-inset-right))',
        }}
      >
        <div className="flex items-stretch h-full">
          <div className="w-11 sm:w-12 flex items-center justify-center text-white/90 bg-[#181f25] border-r border-white/10">
            <Home className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="flex items-center px-4 sm:px-6 bg-white text-[#171d22] font-display font-bold text-xs sm:text-sm tracking-[0.12em]">
            WORLD MAP
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Quick Time-of-Day Switcher */}
          <div className="flex items-center bg-[#11161b] border border-white/12 p-0.5 rounded-sm">
            {TIME_OPTIONS.map((t) => {
              const Icon = t.icon;
              const active = selectedTimeOfDay === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTimeOfDay(t.id)}
                  title={t.label}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] sm:text-[11px] font-semibold tracking-wider uppercase cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#00a8e8] text-[#05101f]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span className="hidden sm:inline">{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="hidden sm:flex items-center gap-2">
            <span className="w-7 h-7 rounded-full bg-[#3a4249] flex items-center justify-center text-slate-300">
              <Users className="w-3.5 h-3.5" />
            </span>
            <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-[#1c2329]">
              <User className="w-4 h-4" />
            </span>
          </div>
        </div>
      </header>

      {/* ─── PLANNER STRIP: Aircraft Card + FROM / TO Route Bar ─── */}
      <section
        className="relative z-30 shrink-0 bg-[#2a3239] border-b border-black/60 shadow-xl"
        style={{
          paddingLeft: 'max(10px, env(safe-area-inset-left))',
          paddingRight: 'max(10px, env(safe-area-inset-right))',
        }}
      >
        {/* Subtle world map silhouette watermark behind route strip */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.11]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 45%, #8aa1b5 0, transparent 18%), radial-gradient(circle at 48% 35%, #8aa1b5 0, transparent 22%), radial-gradient(circle at 76% 42%, #8aa1b5 0, transparent 20%)',
          }}
        />

        <div className="relative flex flex-col md:flex-row items-stretch gap-2.5 sm:gap-3 py-2 sm:py-2.5">
          {/* LEFT: Aircraft Selector Card (Cyan Header + Studio Thumbnail) */}
          <div className="relative w-full md:w-[245px] lg:w-[270px] shrink-0 bg-[#cfd6dc] shadow-md">
            <button
              type="button"
              onClick={() => setAircraftMenuOpen((v) => !v)}
              className="w-full h-7 sm:h-8 px-2.5 bg-[#00a8e8] hover:bg-[#14b9f7] flex items-center justify-between gap-2 text-white cursor-pointer transition-colors"
            >
              <span className="text-[11px] sm:text-xs font-semibold truncate">
                {selectedAircraft.name}
              </span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setAircraftMenuOpen((v) => !v)}
              aria-label="Change aircraft"
              className="hidden md:block w-full h-[86px] lg:h-[96px] overflow-hidden cursor-pointer bg-[#d2d7dc]"
            >
              <img
                src={selectedAircraft.thumbnailUrl}
                alt={selectedAircraft.name}
                className="w-full h-full object-cover object-center"
              />
            </button>

            {aircraftMenuOpen && (
              <div className="absolute left-0 right-0 top-full mt-0.5 bg-[#1b2228] border border-[#00a8e8]/60 shadow-2xl z-50">
                {AIRCRAFT_SPECS.map((ac) => {
                  const active = ac.id === selectedAircraft.id;
                  return (
                    <button
                      key={ac.id}
                      type="button"
                      onClick={() => {
                        onSelectAircraft(ac);
                        setAircraftMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 p-2 text-left border-b border-white/8 last:border-b-0 cursor-pointer ${
                        active ? 'bg-[#00a8e8]/25 text-white' : 'text-slate-200 hover:bg-white/8'
                      }`}
                    >
                      <img
                        src={ac.thumbnailUrl}
                        alt={ac.name}
                        className="w-16 h-10 object-cover bg-slate-300 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{ac.name}</div>
                        <div className="font-mono-hud text-[10px] text-[#38bdf8]">
                          {ac.registration} · {ac.wingspanM.toFixed(1)}m
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT: FROM / TO Route Selector */}
          <div className="flex-1 flex flex-col justify-center min-w-0">
            {/* Top label row with dotted arc + plane icon */}
            <div className="hidden sm:flex items-center justify-between px-0.5 mb-1">
              <span className="font-display font-bold text-lg lg:text-2xl tracking-wide leading-none text-white">
                FROM
              </span>
              <div className="relative flex-1 mx-4 h-5 flex items-center justify-center">
                <svg viewBox="0 0 360 28" className="w-full max-w-[340px] h-6 overflow-visible">
                  <path
                    d="M 10 24 Q 180 -6 350 24"
                    fill="none"
                    stroke="rgba(255,255,255,0.55)"
                    strokeWidth="1.5"
                    strokeDasharray="2 5"
                  />
                </svg>
                <Plane className="w-4 h-4 text-white rotate-45 absolute -top-0.5 bg-[#2a3239] px-0.5" />
              </div>
              <span className="font-display font-bold text-lg lg:text-2xl tracking-wide leading-none text-white">
                TO
              </span>
            </div>

            {/* Departure + Swap + Arrival Dropdowns */}
            <div className="flex items-center gap-1.5 sm:gap-2.5">
              {/* DEPARTURE */}
              <div className="flex-1 min-w-0 space-y-1">
                <div className="relative flex items-center bg-[#1c2329] border border-[#00a8e8] h-8 sm:h-9">
                  <select
                    aria-label="Select departure airport"
                    value={selectedPreset.id}
                    onChange={(e) => {
                      const next = LOCATION_PRESETS.find((p) => p.id === e.target.value);
                      if (next) {
                        onSelectPreset(next);
                        setFocusAirport(next);
                      }
                    }}
                    className="w-full h-full bg-transparent text-white text-[11px] sm:text-xs font-semibold px-2.5 pr-8 appearance-none outline-none cursor-pointer truncate"
                  >
                    {LOCATION_PRESETS.map((p) => (
                      <option key={p.id} value={p.id} className="bg-[#1c2329] text-white">
                        {p.icao} — {p.name.toUpperCase()}
                      </option>
                    ))}
                  </select>
                  <span className="pointer-events-none w-7 sm:w-8 h-full bg-[#00a8e8] text-white flex items-center justify-center shrink-0">
                    <ChevronDown className="w-3.5 h-3.5" />
                  </span>
                </div>

                <div className="relative flex items-center bg-[#384047]/90 border border-white/10 h-7 sm:h-8">
                  <select
                    aria-label="Select runway and start phase"
                    value={selectedScenario}
                    onChange={(e) => onSelectScenario(e.target.value as FlightScenario)}
                    className="w-full h-full bg-transparent text-slate-100 text-[10px] sm:text-[11px] font-medium px-2.5 pr-7 appearance-none outline-none cursor-pointer truncate"
                  >
                    {PHASE_LABELS.map((p) => (
                      <option key={p.id} value={p.id} className="bg-[#1c2329] text-white">
                        {runwayLabel(selectedPreset)} · {p.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none w-3.5 h-3.5 text-slate-300 absolute right-2" />
                </div>
              </div>

              {/* SWAP BUTTON */}
              <button
                type="button"
                onClick={handleSwapRoute}
                title="Swap departure and arrival"
                aria-label="Swap departure and arrival airports"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#00a8e8] hover:bg-[#19bdf9] text-white flex items-center justify-center shrink-0 shadow-md cursor-pointer transition-transform active:scale-95"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>

              {/* ARRIVAL */}
              <div className="flex-1 min-w-0 space-y-1">
                <div className="relative flex items-center bg-[#1c2329] border border-[#00a8e8] h-8 sm:h-9">
                  <select
                    aria-label="Select arrival airport"
                    value={arrival.id}
                    onChange={(e) => {
                      const next = LOCATION_PRESETS.find((p) => p.id === e.target.value);
                      if (next) {
                        setArrival(next);
                        setFocusAirport(next);
                      }
                    }}
                    className="w-full h-full bg-transparent text-white text-[11px] sm:text-xs font-semibold px-2.5 pr-8 appearance-none outline-none cursor-pointer truncate"
                  >
                    {LOCATION_PRESETS.map((p) => (
                      <option key={p.id} value={p.id} className="bg-[#1c2329] text-white">
                        {p.icao} — {p.name.toUpperCase()}
                      </option>
                    ))}
                  </select>
                  <span className="pointer-events-none w-7 sm:w-8 h-full bg-[#00a8e8] text-white flex items-center justify-center shrink-0">
                    <ChevronDown className="w-3.5 h-3.5" />
                  </span>
                </div>

                <div className="flex items-center justify-between bg-[#384047]/90 border border-white/10 h-7 sm:h-8 px-2.5 text-[10px] sm:text-[11px] text-slate-200 font-medium truncate">
                  <span className="truncate">{runwayLabel(arrival)}</span>
                  {routeDistanceNm > 0 && (
                    <span className="font-mono-hud text-[#7dd3fc] shrink-0 ml-2">
                      {routeDistanceNm} NM
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── CENTERPIECE: LIVE 3D WORLD GLOBE ─── */}
      <main className="relative flex-1 min-h-0 overflow-hidden bg-[#03050a]">
        <WorldMapGlobe
          airports={LOCATION_PRESETS}
          departure={selectedPreset}
          arrival={arrival}
          focusAirport={focusAirport}
          onSelectAirport={handleGlobeSelect}
        />

        {/* Floating Left SEARCH Box (matches reference screenshot) */}
        <div
          className="absolute top-3 left-2.5 sm:top-4 sm:left-4 z-20 w-[195px] sm:w-[245px]"
          style={{ left: 'max(10px, env(safe-area-inset-left))' }}
        >
          <div className="relative flex items-center bg-[#232b32]/90 border border-white/35 focus-within:border-[#00a8e8] h-8 sm:h-9 px-2.5 shadow-lg">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="SEARCH"
              aria-label="Search airports"
              className="w-full bg-transparent text-xs text-white placeholder:text-slate-400 outline-none uppercase tracking-wider"
            />
            <Search className="w-3.5 h-3.5 text-slate-200 shrink-0" />
          </div>

          {searchResults.length > 0 && (
            <div className="mt-1 bg-[#1b2228]/95 border border-white/20 shadow-2xl max-h-48 overflow-y-auto">
              {searchResults.map((ap) => (
                <button
                  key={ap.id}
                  type="button"
                  onClick={() => {
                    onSelectPreset(ap);
                    setFocusAirport(ap);
                    setSearchQuery('');
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 text-left text-xs hover:bg-[#00a8e8]/25 border-b border-white/8 last:border-b-0 cursor-pointer"
                >
                  <span className="truncate text-white">{ap.name}</span>
                  <span className="font-mono-hud text-[#38bdf8] ml-2 shrink-0">{ap.icao}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* ─── BOTTOM ACTION BAR: Route Summary & FLY Button ─── */}
      <footer
        className="relative z-30 shrink-0 bg-[#1a2127]/95 border-t border-white/12 flex items-center justify-between gap-3 px-3 sm:px-5 py-2 sm:py-2.5"
        style={{
          paddingBottom: 'max(8px, env(safe-area-inset-bottom))',
          paddingLeft: 'max(12px, env(safe-area-inset-left))',
          paddingRight: 'max(12px, env(safe-area-inset-right))',
        }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-mono-hud text-xs sm:text-sm font-semibold text-white">
            <span className="text-[#38bdf8]">{selectedPreset.icao}</span>
            <span className="text-slate-500">→</span>
            <span className="text-amber-300">{arrival.icao}</span>
            {routeDistanceNm > 0 && (
              <span className="hidden sm:inline text-[11px] font-normal text-slate-400">
                · {routeDistanceNm} NM
              </span>
            )}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
            {selectedAircraft.shortName} · {runwayLabel(selectedPreset)} · {selectedTimeOfDay.toUpperCase()}
          </div>
        </div>

        <button
          type="button"
          onClick={handleLaunch}
          className="min-h-[40px] sm:min-h-[42px] px-7 sm:px-10 bg-[#00a8e8] hover:bg-[#19bdf9] active:scale-[0.99] text-[#05101f] font-display font-bold text-sm sm:text-base tracking-[0.14em] uppercase flex items-center gap-2 shadow-lg cursor-pointer transition-all shrink-0"
        >
          <Plane className="w-4 h-4 -rotate-12" />
          <span>FLY</span>
        </button>
      </footer>
    </div>
  );
}
