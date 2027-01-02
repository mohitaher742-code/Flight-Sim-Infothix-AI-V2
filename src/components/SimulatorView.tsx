import { useCallback, useEffect, useRef, useState } from 'react';
import { FlightAudioEngine } from '../engine/audioEngine';
import { CesiumFlightWorld } from '../engine/cesiumFlightWorld';
import {
  createScenarioFlightState,
  getScenarioSystems,
  stepFlightPhysics,
  toHudTelemetry,
} from '../engine/flightPhysics';
import type {
  AircraftSpec,
  AircraftSystemsState,
  AutopilotState,
  CameraMode,
  ControlInputs,
  FlapsSetting,
  FlightPhysicsState,
  FlightScenario,
  FreeCameraState,
  HudTelemetry,
  LocationPreset,
  MapStyleMode,
  SimPhase,
  SpoilersMode,
  TimeOfDayMode,
  WindConfig,
} from '../types/flight';
import { useMobilePortraitWarning } from '../hooks/useMobileLandscape';
import { FlightHud } from './FlightHud';
import { MobileControls } from './MobileControls';
import { RotateToLandscapeOverlay } from './RotateToLandscapeOverlay';
import { StatusModal } from './StatusModal';

interface SimulatorViewProps {
  initialAircraft: AircraftSpec;
  initialPreset: LocationPreset;
  initialScenario?: FlightScenario;
  initialTimeOfDay?: TimeOfDayMode;
  onAircraftChange: (aircraft: AircraftSpec) => void;
  onTimeOfDayChange?: (mode: TimeOfDayMode) => void;
  onExitHome: () => void;
}

function normalizeDeg(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

export function SimulatorView({
  initialAircraft,
  initialPreset,
  initialScenario = 'takeoff',
  initialTimeOfDay = 'day',
  onAircraftChange,
  onTimeOfDayChange,
  onExitHome,
}: SimulatorViewProps) {
  const cesiumContainerRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<CesiumFlightWorld | null>(null);
  const audioRef = useRef<FlightAudioEngine | null>(null);

  // Core simulation state kept in refs so 60fps physics never triggers React re-renders
  const flightRef = useRef<FlightPhysicsState>(
    createScenarioFlightState(initialPreset, initialScenario, 0),
  );
  const inputsRef = useRef<ControlInputs>({ pitch: 0, roll: 0, yaw: 0, throttle: 0 });
  const heldKeysRef = useRef<Set<string>>(new Set());
  // In CesiumJS HeadingPitchRange, heading is the direction the camera looks TOWARD
  // (0 = North, 90 = East), so setting azimuthDeg = headingDeg places the orbit camera directly behind the tail.
  const freeCamRef = useRef<FreeCameraState>({
    azimuthDeg: normalizeDeg(initialPreset.headingDeg),
    elevationDeg: 14,
    distanceM: 64,
  });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const lastPinchDistRef = useRef<number | null>(null);

  // React UI state (updated strictly by user actions or throttled ~12Hz telemetry snapshots)
  const [activeAircraft, setActiveAircraft] = useState<AircraftSpec>(initialAircraft);
  const [activePreset, setActivePreset] = useState<LocationPreset>(initialPreset);
  const [scenario, setScenario] = useState<FlightScenario>(initialScenario);
  const [groundOffsetM, setGroundOffsetM] = useState<number>(0);
  const [phase, setPhase] = useState<SimPhase>('playing');
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [mapMode, setMapMode] = useState<MapStyleMode>('SATELLITE');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayMode>(initialTimeOfDay);
  const { showRotatePrompt, dismiss: dismissRotatePrompt, retryLock } =
    useMobilePortraitWarning(true);
  const [systems, setSystems] = useState<AircraftSystemsState>(() =>
    getScenarioSystems(initialScenario),
  );
  const [autopilot, setAutopilot] = useState<AutopilotState>({
    altHold: false,
    targetAltFt: Math.round((initialPreset.cruiseAltitudeM * 3.28084) / 100) * 100,
    hdgHold: false,
    targetHdgDeg: initialPreset.headingDeg,
  });
  const [wind, setWind] = useState<WindConfig>({ speedKt: 8, directionDeg: 270 });
  const [cloudsEnabled, setCloudsEnabled] = useState(true);
  const [muted, setMuted] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [navVisible, setNavVisible] = useState(false);
  const [showMobileControls, setShowMobileControls] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(pointer: coarse)').matches : false,
  );
  const [telemetry, setTelemetry] = useState<HudTelemetry>(() =>
    toHudTelemetry(flightRef.current, { speedKt: 8, directionDeg: 270 }),
  );
  const [modelProgress, setModelProgress] = useState(0);
  const [modelReady, setModelReady] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [crashReason, setCrashReason] = useState<string | null>(null);

  // Mirror React state into refs for zero-overhead access inside the rAF loop
  const phaseRef = useRef<SimPhase>(phase);
  const cameraModeRef = useRef<CameraMode>(cameraMode);
  const systemsRef = useRef<AircraftSystemsState>(systems);
  const autopilotRef = useRef<AutopilotState>(autopilot);
  const windRef = useRef<WindConfig>(wind);
  const cloudsRef = useRef<boolean>(cloudsEnabled);
  const scenarioRef = useRef<FlightScenario>(scenario);
  const groundOffsetRef = useRef<number>(groundOffsetM);

  useEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => { cameraModeRef.current = cameraMode; }, [cameraMode]);
  useEffect(() => { systemsRef.current = systems; }, [systems]);
  useEffect(() => { autopilotRef.current = autopilot; }, [autopilot]);
  useEffect(() => { windRef.current = wind; }, [wind]);
  useEffect(() => { cloudsRef.current = cloudsEnabled; }, [cloudsEnabled]);
  useEffect(() => { scenarioRef.current = scenario; }, [scenario]);
  useEffect(() => {
    worldRef.current?.setMapMode(mapMode);
  }, [mapMode]);
  useEffect(() => {
    worldRef.current?.setTimeOfDay(timeOfDay);
    onTimeOfDayChange?.(timeOfDay);
  }, [timeOfDay, onTimeOfDayChange]);
  useEffect(() => {
    groundOffsetRef.current = groundOffsetM;
    flightRef.current.groundOffsetM = groundOffsetM;
    if (flightRef.current.onGround) {
      flightRef.current.tireAltitudeM = flightRef.current.groundElevationM + groundOffsetM;
    }
  }, [groundOffsetM]);

  // ---------------------------------------------------------------------------
  // 1. Initialize Audio & Native CesiumJS 3D Flight World
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const audio = new FlightAudioEngine();
    audio.unlock();
    audioRef.current = audio;

    const container = cesiumContainerRef.current;
    if (!container) return;

    const startFlight = flightRef.current;
    const world = new CesiumFlightWorld(
      container,
      initialAircraft,
      initialPreset,
      startFlight.lat,
      startFlight.lng,
      startFlight.headingDeg,
      initialTimeOfDay,
      (pct) => setModelProgress(pct),
      () => setModelReady(true),
      (err) => setModelError(err.message),
    );
    world.setMapMode(mapMode);
    worldRef.current = world;

    const onResize = () => {
      world.resize();
    };
    window.addEventListener('resize', onResize);

    const onBlur = () => {
      heldKeysRef.current.clear();
      inputsRef.current = { pitch: 0, roll: 0, yaw: 0, throttle: 0 };
    };
    window.addEventListener('blur', onBlur);

    // -------------------------------------------------------------------------
    // 2. Main requestAnimationFrame Loop (60fps Physics + Cesium Render + Throttled HUD)
    // -------------------------------------------------------------------------
    let frameId = 0;
    let lastTime = performance.now();
    let elapsedS = 0;
    let hudTimer = 0;
    let disposed = false;

    const scheduleNext = () => {
      if (disposed) return;
      if (world.isSoftwareGl) {
        frameId = window.setTimeout(() => {
          frameId = requestAnimationFrame(tick);
        }, 55);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const tick = (now: number) => {
      if (disposed) return;
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      if (phaseRef.current === 'playing') {
        elapsedS += dt;
        const keys = heldKeysRef.current;
        if (keys.size > 0) {
          inputsRef.current.pitch =
            (keys.has('ArrowDown') ? 1 : 0) - (keys.has('ArrowUp') ? 1 : 0);
          inputsRef.current.roll =
            (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
          inputsRef.current.yaw =
            (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
          inputsRef.current.throttle =
            (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
        }

        const crashed = stepFlightPhysics(
          flightRef.current,
          inputsRef.current,
          systemsRef.current,
          autopilotRef.current,
          windRef.current,
          dt,
          elapsedS,
        );

        audioRef.current?.update(
          flightRef.current.actualThrust,
          flightRef.current.airspeedMs * 1.94384,
          cameraModeRef.current === 'cockpit',
          flightRef.current.alert,
        );

        hudTimer += dt;
        if (hudTimer >= 0.083) {
          hudTimer = 0;
          setTelemetry(toHudTelemetry(flightRef.current, windRef.current));
        }

        if (crashed) {
          audioRef.current?.playImpact();
          setCrashReason(flightRef.current.crashReason);
          setTelemetry(toHudTelemetry(flightRef.current, windRef.current));
          setPhase('crashed');
        }
      }

      world.renderFrame(
        flightRef.current,
        cameraModeRef.current,
        freeCamRef.current,
        windRef.current,
        cloudsRef.current,
        dt,
      );

      scheduleNext();
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('blur', onBlur);
      world.dispose();
      worldRef.current = null;
      audio.dispose();
      audioRef.current = null;
    };
    // Mount CesiumJS world once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const switchCameraMode = useCallback((nextMode: CameraMode) => {
    audioRef.current?.playClick();
    if (nextMode === 'free' && cameraModeRef.current !== 'free') {
      // Seed orbit camera seamlessly behind the tail matching chase view
      const f = flightRef.current;
      freeCamRef.current = {
        azimuthDeg: normalizeDeg(f.headingDeg),
        elevationDeg: f.onGround ? 11 : 14,
        distanceM: f.onGround ? 60 : 66,
      };
    }
    setCameraMode(nextMode);
  }, []);

  const applyPresetAndScenario = useCallback(
    (preset: LocationPreset, nextScenario: FlightScenario) => {
      audioRef.current?.playClick();
      setActivePreset(preset);
      setScenario(nextScenario);
      worldRef.current?.setAirportRunway(preset);
      const nextSystems = getScenarioSystems(nextScenario);
      setSystems(nextSystems);
      flightRef.current = createScenarioFlightState(preset, nextScenario, groundOffsetRef.current);
      freeCamRef.current = {
        azimuthDeg: normalizeDeg(preset.headingDeg),
        elevationDeg: nextScenario === 'takeoff' ? 11 : 14,
        distanceM: nextScenario === 'takeoff' ? 60 : 66,
      };
      setAutopilot({
        altHold: false,
        targetAltFt: Math.round((flightRef.current.tireAltitudeM * 3.28084) / 100) * 100,
        hdgHold: false,
        targetHdgDeg: preset.headingDeg,
      });
      setCrashReason(null);
      setTelemetry(toHudTelemetry(flightRef.current, windRef.current));
      setPhase('playing');
    },
    [],
  );

  // ---------------------------------------------------------------------------
  // 3. Keyboard Controls
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const flightCodes = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'KeyA',
      'KeyD',
      'KeyW',
      'KeyS',
    ]);

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      audioRef.current?.unlock();

      if (flightCodes.has(e.code)) {
        e.preventDefault();
        heldKeysRef.current.add(e.code);
        return;
      }

      if (e.repeat) return;

      if (e.code === 'KeyC') {
        const cur = cameraModeRef.current;
        switchCameraMode(cur === 'chase' ? 'free' : cur === 'free' ? 'cockpit' : 'chase');
      } else if (e.code === 'KeyG') {
        if (flightRef.current.onGround) return;
        audioRef.current?.playClick();
        setSystems((prev) => ({ ...prev, gearDown: !prev.gearDown }));
      } else if (e.code === 'KeyF') {
        audioRef.current?.playClick();
        const steps: FlapsSetting[] = [0, 15, 30, 40];
        setSystems((prev) => ({
          ...prev,
          flapsDeg: steps[(steps.indexOf(prev.flapsDeg) + 1) % steps.length],
        }));
      } else if (e.code === 'KeyB') {
        audioRef.current?.playClick();
        const steps: SpoilersMode[] = ['RET', 'ARMED', 'DEPLOY'];
        setSystems((prev) => ({
          ...prev,
          spoilers: steps[(steps.indexOf(prev.spoilers) + 1) % steps.length],
        }));
      } else if (e.code === 'KeyH') {
        setHudHidden((v) => !v);
      } else if (e.code === 'Escape') {
        setPhase((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
      } else if (e.code === 'KeyR' && phaseRef.current === 'playing') {
        applyPresetAndScenario(activePreset, scenarioRef.current);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (flightCodes.has(e.code)) {
        heldKeysRef.current.delete(e.code);
        const keys = heldKeysRef.current;
        inputsRef.current.pitch = (keys.has('ArrowDown') ? 1 : 0) - (keys.has('ArrowUp') ? 1 : 0);
        inputsRef.current.roll = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
        inputsRef.current.yaw = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
        inputsRef.current.throttle = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activePreset, applyPresetAndScenario, switchCameraMode]);

  // Pure 3D Orbit camera drag + 2-finger pinch-to-zoom handlers (never affect aircraft heading)
  const handleFreePointerDown = (e: React.PointerEvent) => {
    if (cameraModeRef.current !== 'free') return;
    if ((e.target as HTMLElement).closest('button, input, select, [role="application"]')) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      lastPinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    }
  };

  const handleFreePointerMove = (e: React.PointerEvent) => {
    if (cameraModeRef.current !== 'free') return;
    const prev = activePointersRef.current.get(e.pointerId);
    if (!prev) return;

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (lastPinchDistRef.current !== null) {
        const delta = lastPinchDistRef.current - dist;
        freeCamRef.current.distanceM = Math.max(
          28,
          Math.min(280, freeCamRef.current.distanceM + delta * 0.35),
        );
      }
      lastPinchDistRef.current = dist;
      return;
    }

    freeCamRef.current.azimuthDeg = normalizeDeg(freeCamRef.current.azimuthDeg - dx * 0.35);
    freeCamRef.current.elevationDeg = Math.max(
      2,
      Math.min(85, freeCamRef.current.elevationDeg + dy * 0.25),
    );
  };

  const handleFreePointerUp = (e: React.PointerEvent) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      lastPinchDistRef.current = null;
    }
  };

  const handleFreeWheel = (e: React.WheelEvent) => {
    if (cameraModeRef.current !== 'free') return;
    freeCamRef.current.distanceM = Math.max(
      28,
      Math.min(280, freeCamRef.current.distanceM + e.deltaY * 0.08),
    );
  };

  const handleSelectAircraft = useCallback(
    (nextAircraft: AircraftSpec) => {
      if (nextAircraft.id === activeAircraft.id) return;
      audioRef.current?.playClick();
      setActiveAircraft(nextAircraft);
      onAircraftChange(nextAircraft);
      setModelReady(false);
      setModelError(null);
      setModelProgress(0);
      const f = flightRef.current;
      worldRef.current?.switchAircraft(
        nextAircraft,
        f.lng,
        f.lat,
        f.headingDeg,
        (pct) => setModelProgress(pct),
        () => setModelReady(true),
        (err) => setModelError(err.message),
      );
    },
    [activeAircraft.id, onAircraftChange],
  );

  // Selecting an airport ALWAYS spawns the aircraft directly ON that runway
  const handleSelectAirportOnRunway = useCallback(
    (preset: LocationPreset) => applyPresetAndScenario(preset, 'takeoff'),
    [applyPresetAndScenario],
  );

  const handleResetToPreset = useCallback(
    (preset: LocationPreset) => applyPresetAndScenario(preset, scenarioRef.current),
    [applyPresetAndScenario],
  );

  return (
    <div
      className={`relative w-full h-[100dvh] overflow-hidden touch-none select-none ${
        timeOfDay === 'night'
          ? 'bg-[#040812]'
          : timeOfDay === 'dusk'
            ? 'bg-[#28334e]'
            : 'bg-[#7cb3e2]'
      }`}
      onPointerDown={handleFreePointerDown}
      onPointerMove={handleFreePointerMove}
      onPointerUp={handleFreePointerUp}
      onPointerCancel={handleFreePointerUp}
      onWheel={handleFreeWheel}
    >
      {/* Layer 1: Native CesiumJS 3D Globe & Aircraft World */}
      <div
        ref={cesiumContainerRef}
        className="absolute inset-0 w-full h-full z-0"
        aria-label="CesiumJS 3D global flight simulator world"
      />

      {/* Subtle Orbit-Camera hint when Orbit mode is active */}
      {cameraMode === 'free' && !hudHidden && phase === 'playing' && (
        <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-xl bg-[#08111f]/82 border border-white/12 text-[11px] font-mono-hud text-slate-200 whitespace-nowrap">
          <span className="sm:hidden">Drag to orbit · Pinch to zoom</span>
          <span className="hidden sm:inline">Drag to orbit · Scroll to zoom</span>
        </div>
      )}

      {/* Layer 2: Original AeroStream 3D Flight Deck & Telemetry Bar */}
      <FlightHud
        telemetry={telemetry}
        scenario={scenario}
        cameraMode={cameraMode}
        mapMode={mapMode}
        timeOfDay={timeOfDay}
        systems={systems}
        autopilot={autopilot}
        wind={wind}
        groundOffsetM={groundOffsetM}
        cloudsEnabled={cloudsEnabled}
        muted={muted}
        hudHidden={hudHidden}
        navVisible={navVisible}
        showMobileControls={showMobileControls}
        activeAircraft={activeAircraft}
        activePreset={activePreset}
        modelProgress={modelProgress}
        modelReady={modelReady}
        modelError={modelError}
        onSelectAircraft={handleSelectAircraft}
        onSelectScenario={(next) => applyPresetAndScenario(activePreset, next)}
        onChangeCamera={switchCameraMode}
        onChangeMapMode={(mode) => {
          audioRef.current?.playClick();
          setMapMode(mode);
        }}
        onChangeTimeOfDay={(mode) => {
          audioRef.current?.playClick();
          setTimeOfDay(mode);
        }}
        onUpdateSystems={(patch) => {
          audioRef.current?.playClick();
          setSystems((prev) => ({ ...prev, ...patch }));
        }}
        onSetThrottle={(val) => {
          flightRef.current.throttle = Math.max(0, Math.min(1, val));
        }}
        onUpdateAutopilot={(patch) => {
          audioRef.current?.playClick();
          setAutopilot((prev) => ({ ...prev, ...patch }));
        }}
        onUpdateWind={(patch) => setWind((prev) => ({ ...prev, ...patch }))}
        onChangeGroundOffset={(offset) => setGroundOffsetM(offset)}
        onToggleClouds={() => {
          audioRef.current?.playClick();
          setCloudsEnabled((v) => !v);
        }}
        onToggleMute={() => {
          const next = !muted;
          setMuted(next);
          audioRef.current?.setMuted(next);
        }}
        onToggleHud={() => setHudHidden((v) => !v)}
        onToggleNav={() => {
          audioRef.current?.playClick();
          setNavVisible((v) => !v);
        }}
        onToggleMobileControls={() => setShowMobileControls((v) => !v)}
        onSelectLocation={handleSelectAirportOnRunway}
        onResetFlight={() => applyPresetAndScenario(activePreset, scenarioRef.current)}
        onPause={() => setPhase('paused')}
      />

      {/* Touch Flight Controls (Mobile / Toggleable) */}
      {showMobileControls && phase === 'playing' && !hudHidden && (
        <MobileControls
          inputsRef={inputsRef}
          throttlePct={telemetry.throttlePct}
          onSetThrottle={(val) => {
            flightRef.current.throttle = Math.max(0, Math.min(1, val));
          }}
        />
      )}

      {/* Pause / Crash Modal */}
      {(phase === 'paused' || phase === 'crashed') && (
        <StatusModal
          mode={phase}
          aircraft={activeAircraft}
          reason={crashReason}
          telemetry={telemetry}
          onResume={() => setPhase('playing')}
          onRestart={() => handleResetToPreset(activePreset)}
          onHome={onExitHome}
        />
      )}

      {/* Mobile Portrait -> Landscape Rotation Prompt */}
      {showRotatePrompt && (
        <RotateToLandscapeOverlay
          onRetryLock={retryLock}
          onDismiss={dismissRotatePrompt}
        />
      )}
    </div>
  );
}
