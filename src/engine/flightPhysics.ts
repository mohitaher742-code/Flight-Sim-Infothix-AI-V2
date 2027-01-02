import type {
  AircraftSystemsState,
  AutopilotState,
  ControlInputs,
  FlightAlert,
  FlightPhysicsState,
  FlightScenario,
  HudTelemetry,
  LocationPreset,
  WindConfig,
} from '../types/flight';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const MS_TO_KT = 1.943844;
const KT_TO_MS = 1 / MS_TO_KT;
const M_TO_FT = 3.28084;
const MS_TO_FPM = 196.8504;
const METERS_PER_DEG_LAT = 111320;
const GRAVITY = 9.81;

export function normalizeHeading(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

export function shortestAngleDelta(current: number, target: number): number {
  let diff = ((target - current + 540) % 360) - 180;
  if (diff <= -180) diff += 360;
  return diff;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function getScenarioSystems(scenario: FlightScenario): AircraftSystemsState {
  if (scenario === 'takeoff') {
    return {
      gearDown: true,
      spoilers: 'RET',
      flapsDeg: 15,
      trimPct: 40,
      parkBrakes: false,
      rudBrakes: false,
    };
  }
  if (scenario === 'landing') {
    return {
      gearDown: true,
      spoilers: 'ARMED',
      flapsDeg: 30,
      trimPct: 44,
      parkBrakes: false,
      rudBrakes: false,
    };
  }
  // cruise (gear retracted cleanly after climb)
  return {
    gearDown: false,
    spoilers: 'RET',
    flapsDeg: 0,
    trimPct: 38,
    parkBrakes: false,
    rudBrakes: false,
  };
}

/**
 * Spawns the aircraft cleanly for Takeoff (wheels physically on runway),
 * Landing (final approach aligned on glideslope), or Cruise (high altitude).
 */
export function createScenarioFlightState(
  preset: LocationPreset,
  scenario: FlightScenario,
  groundOffsetM = 0,
): FlightPhysicsState {
  const hdgRad = preset.headingDeg * DEG_TO_RAD;
  const cosLat = Math.max(0.15, Math.cos(preset.lat * DEG_TO_RAD));

  if (scenario === 'takeoff') {
    // Spawn 110m past the exact threshold right on the painted runway centerline markings
    const startOffsetM = 110;
    const startLat = preset.lat + (Math.cos(hdgRad) * startOffsetM) / METERS_PER_DEG_LAT;
    const startLng = preset.lng + (Math.sin(hdgRad) * startOffsetM) / (METERS_PER_DEG_LAT * cosLat);
    return {
      lat: startLat,
      lng: startLng,
      tireAltitudeM: preset.groundElevationM + groundOffsetM,
      groundElevationM: preset.groundElevationM,
      groundOffsetM,
      onGround: true,
      pitchDeg: 0,
      rollDeg: 0,
      headingDeg: preset.headingDeg,
      throttle: 0,
      actualThrust: 0.08,
      airspeedMs: 0,
      groundSpeedMs: 0,
      verticalSpeedMs: 0,
      aoaDeg: 0,
      gearPos: 1,
      noseSteerDeg: 0,
      pitchRate: 0,
      rollRate: 0,
      yawRate: 0,
      alert: 'none',
      crashReason: null,
      distanceNm: 0,
      flightTimeS: 0,
      currentGustKt: 0,
    };
  }

  if (scenario === 'landing') {
    // Position 4.2 km (2.27 NM) back along reciprocal runway heading on a 3° glideslope
    const approachDistM = 4200;
    const backLat = preset.lat - (Math.cos(hdgRad) * approachDistM) / METERS_PER_DEG_LAT;
    const backLng = preset.lng - (Math.sin(hdgRad) * approachDistM) / (METERS_PER_DEG_LAT * cosLat);
    const aglM = Math.tan(3.0 * DEG_TO_RAD) * approachDistM; // ~220 m (~720 ft AGL)
    const speedMs = 142 * KT_TO_MS;

    return {
      lat: backLat,
      lng: backLng,
      tireAltitudeM: preset.groundElevationM + groundOffsetM + aglM,
      groundElevationM: preset.groundElevationM,
      groundOffsetM,
      onGround: false,
      pitchDeg: 1.5,
      rollDeg: 0,
      headingDeg: preset.headingDeg,
      throttle: 0.44,
      actualThrust: 0.44,
      airspeedMs: speedMs,
      groundSpeedMs: speedMs,
      verticalSpeedMs: -3.6,
      aoaDeg: 3.5,
      gearPos: 1,
      noseSteerDeg: 0,
      pitchRate: 0,
      rollRate: 0,
      yawRate: 0,
      alert: 'none',
      crashReason: null,
      distanceNm: 0,
      flightTimeS: 0,
      currentGustKt: 0,
    };
  }

  // Cruise
  const cruiseSpeedMs = 265 * KT_TO_MS;
  return {
    lat: preset.lat,
    lng: preset.lng,
    tireAltitudeM: preset.cruiseAltitudeM,
    groundElevationM: preset.groundElevationM,
    groundOffsetM,
    onGround: false,
    pitchDeg: 1.2,
    rollDeg: 0,
    headingDeg: preset.headingDeg,
    throttle: 0.72,
    actualThrust: 0.72,
    airspeedMs: cruiseSpeedMs,
    groundSpeedMs: cruiseSpeedMs,
    verticalSpeedMs: 0,
    aoaDeg: 1.8,
    gearPos: 0,
    noseSteerDeg: 0,
    pitchRate: 0,
    rollRate: 0,
    yawRate: 0,
    alert: 'none',
    crashReason: null,
    distanceNm: 0,
    flightTimeS: 0,
    currentGustKt: 0,
  };
}

export function stepFlightPhysics(
  state: FlightPhysicsState,
  inputs: ControlInputs,
  systems: AircraftSystemsState,
  autopilot: AutopilotState,
  wind: WindConfig,
  rawDt: number,
  elapsedS: number,
): boolean {
  const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
  state.flightTimeS += dt;

  const effectiveGroundM = state.groundElevationM + state.groundOffsetM;

  // 0. Smooth, slow hydraulic landing gear retraction/extension (~4.6s full travel)
  // Safety interlock: gear cannot retract while wheels rest on the runway
  const gearTarget = state.onGround ? 1 : systems.gearDown ? 1 : 0;
  const gearSpeed = 1 / 4.6;
  if (state.gearPos < gearTarget) {
    state.gearPos = Math.min(gearTarget, state.gearPos + gearSpeed * dt);
  } else if (state.gearPos > gearTarget) {
    state.gearPos = Math.max(gearTarget, state.gearPos - gearSpeed * dt);
  }

  // 1. Heavy turbofan throttle & spool control (W/S keys or throttle slider)
  if (Math.abs(inputs.throttle) > 0.001) {
    state.throttle = Math.max(0, Math.min(1, state.throttle + inputs.throttle * 0.28 * dt));
  }

  let targetThrust = state.throttle;
  if (!state.onGround && autopilot.altHold && Math.abs(inputs.throttle) < 0.05) {
    const targetCruiseMs = 128;
    const speedErr = targetCruiseMs - state.airspeedMs;
    if (Math.abs(speedErr) > 6) {
      targetThrust = Math.max(0.28, Math.min(0.95, state.throttle + speedErr * 0.005));
    }
  }
  // Authentic heavy GTF turbofan spool lag
  state.actualThrust = damp(state.actualThrust, targetThrust, 0.72, dt);

  const flapsRatio = systems.flapsDeg / 40;
  const spoilerDrag = systems.spoilers === 'DEPLOY' ? 1.25 : 0;
  const brakingActive = systems.parkBrakes || systems.rudBrakes;

  // 2. HEAVY GROUND ROLL & TAXI PHYSICS (wheels glued flush to runway, heavy 70-ton inertia!)
  if (state.onGround) {
    state.tireAltitudeM = effectiveGroundM;
    state.rollDeg = damp(state.rollDeg, 0, 6.0, dt);

    // Measured, heavy airliner acceleration so taxiing stays slow and controllable
    const maxRunwayAccel = 1.92;
    const rollingResistance = 0.34 + (brakingActive ? 2.45 : 0) + (systems.spoilers === 'DEPLOY' ? 1.15 : 0);
    const aeroDrag = 0.00013 * state.airspeedMs * state.airspeedMs * (1 + flapsRatio * 0.35 + spoilerDrag);

    let accel = state.actualThrust * maxRunwayAccel - aeroDrag - (state.airspeedMs > 0.15 ? rollingResistance : 0);
    if (systems.parkBrakes && state.actualThrust < 0.65) {
      accel = -3.2;
    }

    state.airspeedMs = Math.max(0, Math.min(110, state.airspeedMs + accel * dt));
    state.groundSpeedMs = state.airspeedMs;

    // Weighted nosewheel steering via A/D or Left/Right with smooth rotational inertia
    const steerInput = Math.abs(inputs.yaw) > 0.05 ? inputs.yaw : inputs.roll * 0.65;
    // Animate visible nose wheel turning slowly in the commanded direction even at 0 kt
    state.noseSteerDeg = damp(state.noseSteerDeg, steerInput * 38, 2.4, dt);
    const steerAuthority = Math.min(1, state.airspeedMs / 9);
    const targetSteerRate = steerInput * 12.5 * steerAuthority;
    state.yawRate = damp(state.yawRate, targetSteerRate, 2.6, dt);
    state.headingDeg = normalizeHeading(state.headingDeg + state.yawRate * dt);

    const airspeedKt = state.airspeedMs * MS_TO_KT;
    const rotateSpeedKt = 132 - flapsRatio * 18;

    // Heavy, deliberate nose rotation above ~112 kt
    const targetGroundPitchRate =
      inputs.pitch > 0.1 && airspeedKt > 112 ? inputs.pitch * 7.2 : -state.pitchDeg * 3.0;
    state.pitchRate = damp(state.pitchRate, targetGroundPitchRate, 2.8, dt);
    state.pitchDeg = Math.max(0, Math.min(14, state.pitchDeg + state.pitchRate * dt));

    state.aoaDeg = state.pitchDeg;
    state.verticalSpeedMs = 0;

    // Integrate ground roll position along runway heading
    const hdgRad = state.headingDeg * DEG_TO_RAD;
    const dNorthM = Math.cos(hdgRad) * state.groundSpeedMs * dt;
    const dEastM = Math.sin(hdgRad) * state.groundSpeedMs * dt;
    const cosLat = Math.max(0.15, Math.cos(state.lat * DEG_TO_RAD));
    state.lat += dNorthM / METERS_PER_DEG_LAT;
    state.lng += dEastM / (METERS_PER_DEG_LAT * cosLat);
    state.distanceNm += Math.hypot(dNorthM, dEastM) / 1852;

    // Liftoff check!
    if (airspeedKt >= rotateSpeedKt && state.pitchDeg > 2.2) {
      state.onGround = false;
      state.verticalSpeedMs = Math.max(1.8, state.airspeedMs * Math.sin(state.pitchDeg * DEG_TO_RAD));
      state.tireAltitudeM = effectiveGroundM + 0.35;
    }

    state.alert = 'none';
    return false;
  }

  // 3. AIRBORNE 6-DOF FLIGHT PHYSICS (weighted, heavy airliner inertia)
  state.noseSteerDeg = damp(state.noseSteerDeg, 0, 3.2, dt);
  const pilotPitchActive = Math.abs(inputs.pitch) > 0.05;
  const pilotRollActive = Math.abs(inputs.roll) > 0.05;
  const trimPitchOffsetDeg = (systems.trimPct - 38) * 0.14;

  let cmdPitchRate = inputs.pitch * 10.5;
  let cmdRollRate = inputs.roll * 21.5;
  let cmdYawRate = inputs.yaw * 8.2;

  if (autopilot.altHold && !pilotPitchActive) {
    const targetAltM = autopilot.targetAltFt / M_TO_FT;
    const altErrM = targetAltM - state.tireAltitudeM;
    const desiredPitch = Math.max(-9, Math.min(11, altErrM * 0.04 - state.verticalSpeedMs * 0.25));
    const pitchErr = desiredPitch - state.pitchDeg;
    cmdPitchRate = Math.max(-7, Math.min(7, pitchErr * 1.1));
  }

  if (autopilot.hdgHold && !pilotRollActive) {
    const hdgErr = shortestAngleDelta(state.headingDeg, autopilot.targetHdgDeg);
    const desiredBank = Math.max(-22, Math.min(22, hdgErr * 0.8));
    const bankErr = desiredBank - state.rollDeg;
    cmdRollRate = Math.max(-15, Math.min(15, bankErr * 1.2));
  } else if (!pilotRollActive && Math.abs(state.rollDeg) < 28) {
    cmdRollRate = -state.rollDeg * 0.3;
  }

  if (!pilotPitchActive && !autopilot.altHold) {
    cmdPitchRate = (trimPitchOffsetDeg - state.pitchDeg) * 0.12;
  }

  // Lower damping lambdas create smooth, heavy control surface inertia
  state.pitchRate = damp(state.pitchRate, cmdPitchRate, 2.7, dt);
  state.rollRate = damp(state.rollRate, cmdRollRate, 2.9, dt);
  state.yawRate = damp(state.yawRate, cmdYawRate, 2.4, dt);

  const gustWave =
    Math.sin(elapsedS * 0.85) * 0.55 +
    Math.sin(elapsedS * 2.13 + 1.3) * 0.3 +
    Math.cos(elapsedS * 4.1 + 0.4) * 0.15;
  const gustIntensity = wind.speedKt / 35;
  state.currentGustKt = gustWave * wind.speedKt * 0.22;

  state.pitchDeg += state.pitchRate * dt + gustWave * gustIntensity * 0.2 * dt;
  state.rollDeg += state.rollRate * dt + Math.sin(elapsedS * 1.45) * gustIntensity * 0.55 * dt;

  state.pitchDeg = Math.max(-26, Math.min(26, state.pitchDeg));
  state.rollDeg = Math.max(-50, Math.min(50, state.rollDeg));

  const bankTurnRate =
    Math.sin(state.rollDeg * DEG_TO_RAD) * (GRAVITY / Math.max(58, state.airspeedMs)) * RAD_TO_DEG * 1.05;
  state.headingDeg = normalizeHeading(state.headingDeg + (bankTurnRate + state.yawRate) * dt);

  const airDensityRatio = Math.exp(-Math.max(0, state.tireAltitudeM) / 8600);
  const effectiveSpeedMs = Math.max(25, state.airspeedMs);
  const pitchRad = state.pitchDeg * DEG_TO_RAD;
  const rollRad = state.rollDeg * DEG_TO_RAD;

  const maxThrustAccel = 1.98 * (0.68 + 0.32 * airDensityRatio);
  const thrustAccel = state.actualThrust * maxThrustAccel;

  const brakeDrag = systems.rudBrakes ? 0.65 : 0;
  const baseDragCoeff = 0.000108 * (1 + flapsRatio * 0.38 + spoilerDrag + brakeDrag);
  const liftFactor = Math.max(0.2, Math.cos(rollRad));
  const parasiticDrag = baseDragCoeff * airDensityRatio * effectiveSpeedMs * effectiveSpeedMs;
  const inducedDrag = (0.0028 / liftFactor) * (110 / effectiveSpeedMs);
  const gravityAlongPath = GRAVITY * Math.sin(pitchRad) * 0.22;

  state.airspeedMs += (thrustAccel - parasiticDrag - inducedDrag - gravityAlongPath) * dt;
  state.airspeedMs = Math.max(48, Math.min(190, state.airspeedMs));

  const airspeedKt = state.airspeedMs * MS_TO_KT;
  const flapLiftBoost = 1 + flapsRatio * 0.35;
  const spoilerLiftPenalty = systems.spoilers === 'DEPLOY' ? 0.18 : 0;
  const liftRatio = Math.min(
    1.75,
    ((effectiveSpeedMs * effectiveSpeedMs * airDensityRatio) / (108 * 108)) * flapLiftBoost - spoilerLiftPenalty,
  );
  const verticalClimbFromPitch = state.airspeedMs * Math.sin(pitchRad);

  const stallSpeedKt = 126 - flapsRatio * 24;
  const bankSinkPenalty = (1 - Math.cos(rollRad)) * 8.5;
  const stallSink = airspeedKt < stallSpeedKt ? ((stallSpeedKt - airspeedKt) / 30) * 14 : 0;
  const spoilerSink = systems.spoilers === 'DEPLOY' ? 4.5 : 0;
  const naturalTrimVs = (liftRatio - 1) * 3.8 - bankSinkPenalty - stallSink - spoilerSink;

  const targetVs = Math.max(-38, Math.min(30, verticalClimbFromPitch + naturalTrimVs));
  state.verticalSpeedMs = damp(state.verticalSpeedMs, targetVs, 1.75, dt);

  const flightPathRad = Math.atan2(state.verticalSpeedMs, Math.max(30, state.airspeedMs));
  state.aoaDeg = Math.max(-8, Math.min(24, state.pitchDeg - flightPathRad * RAD_TO_DEG + 1.5));

  if (airspeedKt < stallSpeedKt - 6 && state.pitchDeg > 2) {
    state.pitchDeg -= (stallSpeedKt - 6 - airspeedKt) * 0.14 * dt;
  }

  state.tireAltitudeM = Math.min(12200, state.tireAltitudeM + state.verticalSpeedMs * dt);

  // Wind vector integration + WGS-84 position update
  const headingRad = state.headingDeg * DEG_TO_RAD;
  const horizAirspeedMs = state.airspeedMs * Math.max(0.3, Math.cos(pitchRad));
  const airNorthMs = Math.cos(headingRad) * horizAirspeedMs;
  const airEastMs = Math.sin(headingRad) * horizAirspeedMs;

  const windToRad = (wind.directionDeg + 180) * DEG_TO_RAD;
  const effWindMs = Math.max(0, wind.speedKt + state.currentGustKt) * KT_TO_MS;
  const groundNorthMs = airNorthMs + Math.cos(windToRad) * effWindMs;
  const groundEastMs = airEastMs + Math.sin(windToRad) * effWindMs;
  state.groundSpeedMs = Math.hypot(groundNorthMs, groundEastMs);

  const cosLat = Math.max(0.15, Math.cos(state.lat * DEG_TO_RAD));
  state.lat += (groundNorthMs * dt) / METERS_PER_DEG_LAT;
  state.lng += (groundEastMs * dt) / (METERS_PER_DEG_LAT * cosLat);
  if (state.lng > 180) state.lng -= 360;
  if (state.lng < -180) state.lng += 360;
  state.lat = Math.max(-82, Math.min(82, state.lat));

  state.distanceNm += (state.groundSpeedMs * dt) / 1852;

  // Alerts & EXACT touchdown check (tireAltitudeM <= effectiveGroundM)
  const aglM = state.tireAltitudeM - effectiveGroundM;
  let alert: FlightAlert = 'none';
  if (aglM < 130 && state.verticalSpeedMs < -2.4 && state.gearPos < 0.8) {
    alert = 'terrain';
  } else if (airspeedKt < stallSpeedKt || state.aoaDeg > 15.5) {
    alert = 'stall';
  } else if (airspeedKt > 345) {
    alert = 'overspeed';
  }
  state.alert = alert;

  if (aglM <= 0) {
    state.tireAltitudeM = effectiveGroundM;
    const hardSink = state.verticalSpeedMs < -9.5;
    const steepDive = state.pitchDeg < -14;
    const extremeBank = Math.abs(state.rollDeg) > 36;
    const bellyContact = state.gearPos < 0.7 && state.verticalSpeedMs < -4.2;

    if (hardSink || steepDive || extremeBank || bellyContact) {
      state.crashReason = bellyContact
        ? 'Belly contact — landing gear was retracted'
        : hardSink
          ? `Hard landing impact (${Math.round(state.verticalSpeedMs * MS_TO_FPM)} fpm sink rate)`
          : extremeBank
            ? 'Wingtip strike during banked touchdown'
            : 'Steep nose-down terrain impact';
      return true;
    }

    // Smooth touchdown! Transition cleanly onto wheels rolling on tarmac
    state.onGround = true;
    state.verticalSpeedMs = 0;
    state.pitchDeg = Math.min(state.pitchDeg, 4);
    state.rollDeg = 0;
    if (systems.spoilers === 'ARMED') {
      systems.spoilers = 'DEPLOY';
    }
  }

  return false;
}

export function toHudTelemetry(state: FlightPhysicsState, wind: WindConfig): HudTelemetry {
  const airspeedKt = state.airspeedMs * MS_TO_KT;
  const groundSpeedKt = state.groundSpeedMs * MS_TO_KT;
  const effectiveGroundM = state.groundElevationM + state.groundOffsetM;
  const aglMeters = Math.max(0, state.tireAltitudeM - effectiveGroundM);
  const speedOfSoundKt = 661.47 - (state.tireAltitudeM / 1000) * 6.5;

  return {
    airspeedKt: Math.round(airspeedKt),
    groundSpeedKt: Math.round(groundSpeedKt),
    mach: Number((airspeedKt / Math.max(540, speedOfSoundKt)).toFixed(2)),
    altitudeFt: Math.round(state.tireAltitudeM * M_TO_FT),
    aglFt: Math.round(aglMeters * M_TO_FT),
    aglMeters,
    headingDeg: Math.round(normalizeHeading(state.headingDeg)) % 360,
    verticalSpeedFpm: Math.round(state.verticalSpeedMs * MS_TO_FPM),
    throttlePct: Math.round(state.throttle * 100),
    n1Pct: Math.round(state.actualThrust * 100),
    pitchDeg: Number(state.pitchDeg.toFixed(1)),
    rollDeg: Number(state.rollDeg.toFixed(1)),
    aoaDeg: Number(state.aoaDeg.toFixed(1)),
    gearPos: state.gearPos,
    onGround: state.onGround,
    lat: state.lat,
    lng: state.lng,
    groundElevationFt: Math.round(effectiveGroundM * M_TO_FT),
    windSpeedKt: Math.max(0, Math.round(wind.speedKt + state.currentGustKt)),
    windDirDeg: Math.round(normalizeHeading(wind.directionDeg)),
    alert: state.alert,
    distanceNm: Number(state.distanceNm.toFixed(1)),
    flightTimeS: Math.floor(state.flightTimeS),
  };
}
