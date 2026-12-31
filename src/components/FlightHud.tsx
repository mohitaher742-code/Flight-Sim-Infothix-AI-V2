import { useState } from 'react';
import {
  ChevronDown,
  Cloud,
  Compass,
  Eye,
  EyeOff,
  Gauge,
  MapPin,
  Menu,
  PlaneLanding,
  PlaneTakeoff,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Volume2,
  VolumeX,
  Wind,
  X,
  Navigation,
} from 'lucide-react';
import { AIRCRAFT_SPEC, LOCATION_PRESETS } from '../data/airports';
import type {
  AircraftSystemsState,
  AutopilotState,
  CameraMode,
  FlapsSetting,
  FlightScenario,
  HudTelemetry,
  LocationPreset,
  MapStyleMode,
  SpoilersMode,
  WindConfig,
} from '../types/flight';

interface FlightHudProps {
  telemetry: HudTelemetry;
  scenario: FlightScenario;
  cameraMode: CameraMode;
  mapMode: MapStyleMode;
  systems: AircraftSystemsState;
  autopilot: AutopilotState;
  wind: WindConfig;
  groundOffsetM: number;
  cloudsEnabled: boolean;
  muted: boolean;
  hudHidden: boolean;
  navVisible: boolean;
  showMobileControls: boolean;
  activePreset: LocationPreset;
  modelProgress: number;
  modelReady: boolean;
  modelError: string | null;
  onSelectScenario: (scenario: FlightScenario) => void;
  onChangeCamera: (mode: CameraMode) => void;
  onChangeMapMode: (mode: MapStyleMode) => void;
  onUpdateSystems: (patch: Partial<AircraftSystemsState>) => void;
  onSetThrottle: (val: number) => void;
  onUpdateAutopilot: (patch: Partial<AutopilotState>) => void;
  onUpdateWind: (patch: Partial<WindConfig>) => void;
  onChangeGroundOffset: (offsetM: number) => void;
  onToggleClouds: () => void;
  onToggleMute: () => void;
  onToggleHud: () => void;
  onToggleNav: () => void;
  onToggleMobileControls: () => void;
  onSelectLocation: (preset: LocationPreset) => void;
  onResetFlight: () => void;
  onPause: () => void;
}

const SCENARIOS: { id: FlightScenario; label: string; icon: typeof PlaneTakeoff }[] = [
  { id: 'takeoff', label: 'Takeoff', icon: PlaneTakeoff },
  { id: 'cruise', label: 'Cruise', icon: Navigation },
  { id: 'landing', label: 'Landing', icon: PlaneLanding },
];

const CAMERA_MODES: { id: CameraMode; label: string }[] = [
  { id: 'chase', label: 'Chase' },
  { id: 'free', label: 'Orbit' },
  { id: 'cockpit', label: 'Cockpit' },
];

const FLAPS_STEPS: FlapsSetting[] = [0, 15, 30, 40];
const SPOILERS_STEPS: SpoilersMode[] = ['RET', 'ARMED', 'DEPLOY'];

export function FlightHud({
  telemetry,
  scenario,
  cameraMode,
  mapMode,
  systems,
  autopilot,
  wind,
  groundOffsetM,
  cloudsEnabled,
  muted,
  hudHidden,
  navVisible,
  showMobileControls,
  activePreset,
  modelProgress,
  modelReady,
  modelError,
  onSelectScenario,
  onChangeCamera,
  onChangeMapMode,
  onUpdateSystems,
  onSetThrottle,
  onUpdateAutopilot,
  onUpdateWind,
  onChangeGroundOffset,
  onToggleClouds,
  onToggleMute,
  onToggleHud,
  onToggleNav,
  onToggleMobileControls,
  onSelectLocation,
  onResetFlight,
  onPause,
}: FlightHudProps) {
  const [airportOpen, setAirportOpen] = useState(false);
  const [envOpen, setEnvOpen] = useState(false);
  const [apOpen, setApOpen] = useState(false);

  const gearInTransit = telemetry.gearPos > 0.04 && telemetry.gearPos < 0.96;
  const gearLabel = gearInTransit
    ? `${Math.round(telemetry.gearPos * 100)}%`
    : systems.gearDown || telemetry.onGround
      ? 'DOWN'
      : 'UP';

  const cycleFlaps = () => {
    const idx = FLAPS_STEPS.indexOf(systems.flapsDeg);
    onUpdateSystems({ flapsDeg: FLAPS_STEPS[(idx + 1) % FLAPS_STEPS.length] });
  };

  const cycleSpoilers = () => {
    const idx = SPOILERS_STEPS.indexOf(systems.spoilers);
    onUpdateSystems({ spoilers: SPOILERS_STEPS[(idx + 1) % SPOILERS_STEPS.length] });
  };

  const toggleGear = () => {
    if (telemetry.onGround) return;
    onUpdateSystems({ gearDown: !systems.gearDown });
  };

  const alertBanner =
    telemetry.alert === 'stall'
      ? { label: 'STALL WARNING', cls: 'bg-rose-950/90 border-rose-400/70 text-rose-100' }
      : telemetry.alert === 'terrain'
        ? { label: 'TERRAIN · GEAR UP', cls: 'bg-rose-950/90 border-rose-400/70 text-rose-100' }
        : telemetry.alert === 'overspeed'
          ? { label: 'OVERSPEED', cls: 'bg-amber-950/90 border-amber-400/70 text-amber-100' }
          : null;

  if (hudHidden) {
    return (
      <button
        type="button"
        onClick={onToggleHud}
        aria-label="Show flight deck HUD"
        className="fixed top-4 right-4 z-30 inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#08111f]/85 border border-white/15 text-xs font-medium text-slate-200 hover:border-sky-400/60 hover:text-white cursor-pointer"
      >
        <Eye className="w-3.5 h-3.5 text-sky-400" />
        <span>Show HUD</span>
      </button>
    );
  }

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none text-slate-100">
      {/* ─── TOP-LEFT: Flight Phase Switcher + Airport Picker ─── */}
      <div className="pointer-events-auto fixed top-3.5 left-3.5 flex flex-wrap items-center gap-2">
        {/* Original AeroStream Brand Mark + Flight Scenario Switcher */}
        <div className="flex items-center p-1 rounded-2xl bg-[#08111f]/88 border border-white/12 shadow-lg">
          {SCENARIOS.map((item) => {
            const Icon = item.icon;
            const active = scenario === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectScenario(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-400/20 text-sky-300 border border-sky-400/45'
                    : 'text-slate-300 hover:text-white hover:bg-white/6 border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Airport Corridor Selector */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setAirportOpen((v) => !v);
              setEnvOpen(false);
              setApOpen(false);
            }}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#08111f]/88 border border-white/12 hover:border-white/25 text-xs shadow-lg cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-sky-400" />
            <span className="font-mono-hud font-semibold text-white">{activePreset.icao}</span>
            <span className="hidden sm:inline text-slate-400">{activePreset.name}</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {airportOpen && (
            <div className="absolute left-0 mt-2 w-60 rounded-2xl bg-[#08111f]/95 border border-white/15 shadow-2xl p-1.5 z-40">
              {LOCATION_PRESETS.map((preset) => {
                const isSelected = preset.id === activePreset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setAirportOpen(false);
                      onSelectLocation(preset);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-sky-400/18 text-sky-200 border border-sky-400/35'
                        : 'text-slate-200 hover:bg-white/8 border border-transparent'
                    }`}
                  >
                    <div>
                      <div className="font-medium">{preset.name}</div>
                      <div className="text-[10px] text-slate-400">{preset.region}</div>
                    </div>
                    <span className="font-mono-hud text-[11px] font-semibold text-sky-300">
                      {preset.icao}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ─── TOP-RIGHT: Camera Switcher & Utility Controls ─── */}
      <div className="pointer-events-auto fixed top-3.5 right-3.5 flex items-center gap-2">
        {/* Segmented Camera Switcher */}
        <div className="hidden sm:flex items-center p-1 rounded-2xl bg-[#08111f]/88 border border-white/12 shadow-lg">
          {CAMERA_MODES.map((m) => {
            const active = cameraMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeCamera(m.id)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-400/20 text-sky-300 border border-sky-400/45'
                    : 'text-slate-300 hover:text-white hover:bg-white/6 border border-transparent'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Utility Capsule */}
        <div className="flex items-center gap-0.5 p-1 rounded-2xl bg-[#08111f]/88 border border-white/12 shadow-lg">
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setEnvOpen((v) => !v);
                setAirportOpen(false);
                setApOpen(false);
              }}
              title="Environment & Runway Height"
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                envOpen ? 'bg-sky-400/20 text-sky-300' : 'text-slate-300 hover:text-white hover:bg-white/8'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            {envOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-[#08111f]/95 border border-white/15 shadow-2xl p-4 space-y-4 z-40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">Environment</span>
                  <button
                    type="button"
                    onClick={() => setEnvOpen(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Map Tile Mode */}
                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-400">Map Layer</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['SATELLITE', 'HYBRID'] as MapStyleMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onChangeMapMode(mode)}
                        className={`py-1.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
                          mapMode === mode
                            ? 'bg-sky-400/20 border-sky-400/50 text-sky-200'
                            : 'bg-white/4 border-white/10 text-slate-300 hover:bg-white/8'
                        }`}
                      >
                        {mode === 'SATELLITE' ? 'Satellite' : 'Hybrid'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Wind Slider */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-slate-300">
                      <Wind className="w-3.5 h-3.5 text-sky-400" />
                      Wind Speed
                    </span>
                    <span className="font-mono-hud text-white">{wind.speedKt} kt</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={wind.speedKt}
                    onChange={(e) => onUpdateWind({ speedKt: Number(e.target.value) })}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>

                {/* Runway Ground Offset (Fine Tire Alignment) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">Ground Trim</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-hud text-sky-300">
                        {groundOffsetM > 0 ? `+${groundOffsetM.toFixed(1)}` : groundOffsetM.toFixed(1)} m
                      </span>
                      {groundOffsetM !== 0 && (
                        <button
                          type="button"
                          onClick={() => onChangeGroundOffset(0)}
                          className="text-[10px] text-slate-400 hover:text-white underline cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="range"
                    min={-60}
                    max={60}
                    step={0.5}
                    value={groundOffsetM}
                    onChange={(e) => onChangeGroundOffset(Number(e.target.value))}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                  <div className="text-[10px] text-slate-400 leading-snug">
                    Aligns wheel contact with local 3D runway tiles.
                  </div>
                </div>

                {/* Clouds Toggle */}
                <button
                  type="button"
                  onClick={onToggleClouds}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs cursor-pointer ${
                    cloudsEnabled
                      ? 'bg-sky-400/15 border-sky-400/40 text-sky-200'
                      : 'bg-white/4 border-white/10 text-slate-400'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Cloud className="w-3.5 h-3.5" />
                    Volumetric Clouds
                  </span>
                  <span className="font-mono-hud text-[10px]">
                    {cloudsEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleNav}
            title="Toggle Compass & Attitude Overlay"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              navVisible ? 'bg-sky-400/20 text-sky-300' : 'text-slate-300 hover:text-white hover:bg-white/8'
            }`}
          >
            <Compass className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMobileControls}
            title="Toggle Touch Controls"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              showMobileControls
                ? 'bg-sky-400/20 text-sky-300'
                : 'text-slate-300 hover:text-white hover:bg-white/8'
            }`}
          >
            <Smartphone className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onResetFlight}
            title="Reset Aircraft (R)"
            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleHud}
            title="Hide HUD (H)"
            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            <EyeOff className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onPause}
            title="Menu (Esc)"
            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ─── Model Streaming Status (auto-hides once ready) ─── */}
      {!modelReady && !modelError && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded-2xl bg-[#08111f]/90 border border-white/15 shadow-xl flex items-center gap-3">
          <div className="w-28 h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-sky-400 transition-all duration-150"
              style={{ width: `${Math.max(8, modelProgress)}%` }}
            />
          </div>
          <span className="font-mono-hud text-[11px] text-slate-200">
            Loading {AIRCRAFT_SPEC.name} · {modelProgress}%
          </span>
        </div>
      )}
      {modelError && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded-2xl bg-rose-950/90 border border-rose-400/50 text-xs text-rose-100">
          Aircraft model failed to load: {modelError}
        </div>
      )}

      {/* ─── Flight Alert Banner ─── */}
      {alertBanner && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-xl border font-mono-hud text-xs font-bold tracking-wider shadow-lg ${alertBanner.cls}`}
        >
          {alertBanner.label}
        </div>
      )}

      {/* ─── Optional Compact NAV Horizon / Heading Overlay ─── */}
      {navVisible && (
        <div className="fixed top-20 right-3.5 w-48 rounded-2xl bg-[#08111f]/88 border border-white/12 p-3.5 shadow-xl space-y-2.5">
          <div className="flex items-center justify-between text-[10px] font-mono-hud text-slate-400">
            <span>ATTITUDE</span>
            <span className="text-sky-300">{String(telemetry.headingDeg).padStart(3, '0')}°</span>
          </div>
          <div className="relative h-20 rounded-xl overflow-hidden bg-gradient-to-b from-[#1e4d7a] to-[#3f4e5c] border border-white/12">
            <div
              className="absolute inset-x-[-40%] top-1/2 h-[2px] bg-white/85 transition-transform duration-75"
              style={{
                transform: `translateY(${telemetry.pitchDeg * 1.4}px) rotate(${-telemetry.rollDeg}deg)`,
              }}
            />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-3 pointer-events-none">
              <span className="w-5 h-[2px] bg-sky-300" />
              <span className="w-1.5 h-1.5 rounded-full bg-sky-300" />
              <span className="w-5 h-[2px] bg-sky-300" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono-hud text-slate-300">
            <div>PIT {telemetry.pitchDeg > 0 ? `+${telemetry.pitchDeg}` : telemetry.pitchDeg}°</div>
            <div className="text-right">BNK {telemetry.rollDeg}°</div>
            <div>WND {telemetry.windSpeedKt}kt</div>
            <div className="text-right">FLT {formatTime(telemetry.flightTimeS)}</div>
          </div>
        </div>
      )}

      {/* ─── BOTTOM-CENTER: Original AeroStream Floating Flight Deck ─── */}
      <div className="pointer-events-auto fixed bottom-3.5 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[1100px]">
        {/* Autopilot Popover */}
        {apOpen && (
          <div className="ml-auto mb-2 w-64 rounded-2xl bg-[#08111f]/95 border border-white/15 shadow-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-sky-400" />
                Autopilot &amp; Trim
              </span>
              <button
                type="button"
                onClick={() => setApOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* ALT Hold */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateAutopilot({
                      altHold: !autopilot.altHold,
                      targetAltFt: Math.max(1000, Math.round(telemetry.altitudeFt / 100) * 100),
                    })
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                    autopilot.altHold
                      ? 'bg-sky-400/25 border-sky-400/60 text-sky-200'
                      : 'bg-white/5 border-white/12 text-slate-300'
                  }`}
                >
                  ALT HOLD {autopilot.altHold ? 'ON' : 'OFF'}
                </button>
                <div className="flex items-center gap-1 font-mono-hud text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAutopilot({ targetAltFt: Math.max(500, autopilot.targetAltFt - 500) })
                    }
                    className="w-6 h-6 rounded-md bg-white/8 hover:bg-white/15 text-white cursor-pointer"
                  >
                    −
                  </button>
                  <span className="w-14 text-center">{autopilot.targetAltFt}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAutopilot({ targetAltFt: Math.min(39000, autopilot.targetAltFt + 500) })
                    }
                    className="w-6 h-6 rounded-md bg-white/8 hover:bg-white/15 text-white cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* HDG Hold */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() =>
                  onUpdateAutopilot({
                    hdgHold: !autopilot.hdgHold,
                    targetHdgDeg: telemetry.headingDeg,
                  })
                }
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  autopilot.hdgHold
                    ? 'bg-sky-400/25 border-sky-400/60 text-sky-200'
                    : 'bg-white/5 border-white/12 text-slate-300'
                }`}
              >
                HDG HOLD {autopilot.hdgHold ? 'ON' : 'OFF'}
              </button>
              <div className="flex items-center gap-1 font-mono-hud text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateAutopilot({ targetHdgDeg: (autopilot.targetHdgDeg - 10 + 360) % 360 })
                  }
                  className="w-6 h-6 rounded-md bg-white/8 hover:bg-white/15 text-white cursor-pointer"
                >
                  −
                </button>
                <span className="w-14 text-center">
                  {String(autopilot.targetHdgDeg).padStart(3, '0')}°
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateAutopilot({ targetHdgDeg: (autopilot.targetHdgDeg + 10) % 360 })
                  }
                  className="w-6 h-6 rounded-md bg-white/8 hover:bg-white/15 text-white cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            {/* Elevator Trim */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Pitch Trim</span>
                <span className="font-mono-hud text-white">{systems.trimPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={systems.trimPct}
                onChange={(e) => onUpdateSystems({ trimPct: Number(e.target.value) })}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </div>
          </div>
        )}

        {/* Main Horizontal Deck */}
        <div className="rounded-2xl bg-[#08111f]/90 border border-white/12 shadow-2xl px-3.5 py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
          {/* LEFT: Compact Primary Flight Telemetry */}
          <div className="flex items-center gap-3.5 sm:gap-5 font-mono-hud tabular-nums">
            <div>
              <div className="text-[9px] tracking-wider text-slate-400">IAS</div>
              <div className="text-sm sm:text-[15px] font-semibold text-white">
                {telemetry.airspeedKt}
                <span className="text-[10px] text-slate-400 font-normal ml-0.5">kt</span>
              </div>
            </div>
            <div>
              <div className="text-[9px] tracking-wider text-slate-400">ALT</div>
              <div className="text-sm sm:text-[15px] font-semibold text-white">
                {telemetry.altitudeFt.toLocaleString()}
                <span className="text-[10px] text-slate-400 font-normal ml-0.5">ft</span>
              </div>
            </div>
            <div>
              <div className="text-[9px] tracking-wider text-slate-400">AGL</div>
              <div
                className={`text-sm sm:text-[15px] font-semibold ${
                  telemetry.onGround ? 'text-emerald-300' : 'text-sky-200'
                }`}
              >
                {telemetry.onGround ? 'GND' : `${telemetry.aglFt}`}
                {!telemetry.onGround && (
                  <span className="text-[10px] text-slate-400 font-normal ml-0.5">ft</span>
                )}
              </div>
            </div>
            <div>
              <div className="text-[9px] tracking-wider text-slate-400">HDG</div>
              <div className="text-sm sm:text-[15px] font-semibold text-white">
                {String(telemetry.headingDeg).padStart(3, '0')}°
              </div>
            </div>
            <div className="hidden sm:block">
              <div className="text-[9px] tracking-wider text-slate-400">VS</div>
              <div
                className={`text-sm sm:text-[15px] font-semibold ${
                  telemetry.verticalSpeedFpm < -900 ? 'text-amber-300' : 'text-slate-100'
                }`}
              >
                {telemetry.verticalSpeedFpm > 0
                  ? `+${telemetry.verticalSpeedFpm}`
                  : telemetry.verticalSpeedFpm}
              </div>
            </div>
            <div className="hidden xl:block">
              <div className="text-[9px] tracking-wider text-slate-400">AOA</div>
              <div className="text-sm sm:text-[15px] font-semibold text-slate-200">
                {telemetry.aoaDeg.toFixed(1)}°
              </div>
            </div>
          </div>

          {/* CENTER: Sleek Horizontal Throttle Lever */}
          <div className="flex items-center gap-2.5 flex-1 min-w-[160px] max-w-[240px] px-3 py-1.5 rounded-xl bg-white/5 border border-white/10">
            <div className="text-[9px] font-mono-hud leading-tight text-slate-400 shrink-0">
              <div>THR</div>
              <div className="text-sky-300 font-semibold">{telemetry.throttlePct}%</div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={telemetry.throttlePct}
              aria-label="Engine throttle"
              onChange={(e) => onSetThrottle(Number(e.target.value) / 100)}
              className="w-full accent-sky-400 cursor-pointer"
            />
            <div className="text-[9px] font-mono-hud leading-tight text-right text-slate-400 shrink-0">
              <div>N1</div>
              <div className="text-slate-200 font-semibold">{telemetry.n1Pct}%</div>
            </div>
          </div>

          {/* RIGHT: Interactive Aircraft Systems Strip */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleGear}
              title={
                telemetry.onGround
                  ? 'Gear locked down on runway'
                  : 'Toggle Landing Gear (G)'
              }
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-mono-hud font-semibold transition-colors ${
                telemetry.onGround
                  ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 cursor-default'
                  : gearInTransit
                    ? 'bg-amber-500/20 border-amber-400/55 text-amber-200 cursor-pointer'
                    : systems.gearDown
                      ? 'bg-sky-400/18 border-sky-400/45 text-sky-200 cursor-pointer'
                      : 'bg-white/5 border-white/12 text-slate-300 hover:bg-white/10 cursor-pointer'
              }`}
            >
              <span className="text-slate-400 mr-1">GR</span>
              {gearLabel}
            </button>

            <button
              type="button"
              onClick={cycleFlaps}
              title="Cycle Flaps (F)"
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-mono-hud font-semibold transition-colors cursor-pointer ${
                systems.flapsDeg > 0
                  ? 'bg-amber-500/18 border-amber-400/45 text-amber-200'
                  : 'bg-white/5 border-white/12 text-slate-300 hover:bg-white/10'
              }`}
            >
              <span className="text-slate-400 mr-1">FLP</span>
              {systems.flapsDeg}°
            </button>

            <button
              type="button"
              onClick={cycleSpoilers}
              title="Cycle Spoilers / Speedbrakes (B)"
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-mono-hud font-semibold transition-colors cursor-pointer ${
                systems.spoilers === 'DEPLOY'
                  ? 'bg-amber-500/25 border-amber-400/60 text-amber-100'
                  : systems.spoilers === 'ARMED'
                    ? 'bg-sky-400/18 border-sky-400/45 text-sky-200'
                    : 'bg-white/5 border-white/12 text-slate-300 hover:bg-white/10'
              }`}
            >
              <span className="text-slate-400 mr-1">SPL</span>
              {systems.spoilers === 'DEPLOY' ? 'DEP' : systems.spoilers === 'ARMED' ? 'ARM' : 'RET'}
            </button>

            <button
              type="button"
              onClick={() => onUpdateSystems({ parkBrakes: !systems.parkBrakes })}
              title="Toggle Wheel Brakes"
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-mono-hud font-semibold transition-colors cursor-pointer ${
                systems.parkBrakes
                  ? 'bg-rose-500/20 border-rose-400/55 text-rose-200'
                  : 'bg-white/5 border-white/12 text-slate-300 hover:bg-white/10'
              }`}
            >
              BRK
            </button>

            <button
              type="button"
              onClick={() => {
                setApOpen((v) => !v);
                setEnvOpen(false);
                setAirportOpen(false);
              }}
              title="Autopilot & Trim"
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-mono-hud font-semibold transition-colors cursor-pointer ${
                autopilot.altHold || autopilot.hdgHold || apOpen
                  ? 'bg-sky-400/22 border-sky-400/55 text-sky-200'
                  : 'bg-white/5 border-white/12 text-slate-300 hover:bg-white/10'
              }`}
            >
              AP
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
