export type CameraMode = 'chase' | 'cockpit' | 'free';

export type MapStyleMode = 'SATELLITE' | 'HYBRID';

export type TimeOfDayMode = 'day' | 'dusk' | 'night';

export type AircraftId = 'a320neo' | 'b737max';

export interface AircraftSpec {
  id: AircraftId;
  modelUrl: string;
  thumbnailUrl: string;
  name: string;
  shortName: string;
  registration: string;
  lengthM: number;
  wingspanM: number;
  heightM: number;
  cockpitOffset: [number, number, number];
}

export type FlightAlert = 'none' | 'stall' | 'terrain' | 'overspeed';

export type SimPhase = 'home' | 'playing' | 'paused' | 'crashed';

export type FlightScenario = 'takeoff' | 'cruise' | 'landing';

export type SpoilersMode = 'RET' | 'ARMED' | 'DEPLOY';

export type FlapsSetting = 0 | 15 | 30 | 40;

export interface AircraftSystemsState {
  gearDown: boolean;
  spoilers: SpoilersMode;
  flapsDeg: FlapsSetting;
  trimPct: number;
  parkBrakes: boolean;
  rudBrakes: boolean;
}

export interface AutopilotState {
  altHold: boolean;
  targetAltFt: number;
  hdgHold: boolean;
  targetHdgDeg: number;
}

export interface WindConfig {
  speedKt: number;
  directionDeg: number;
}

export interface LocationPreset {
  id: string;
  name: string;
  region: string;
  icao: string;
  lat: number;
  lng: number;
  /** Runway surface elevation MSL in meters */
  groundElevationM: number;
  /** Runway centerline TRUE heading in degrees (aligned with satellite imagery) */
  headingDeg: number;
  /** Physical runway length in meters */
  runwayLengthM: number;
  /** Physical runway width in meters */
  runwayWidthM: number;
  /** Cruise spawn altitude MSL in meters */
  cruiseAltitudeM: number;
}

export interface FlightPhysicsState {
  lat: number;
  lng: number;
  /** Altitude of the aircraft's TIRE BOTTOMS above mean sea level (meters) */
  tireAltitudeM: number;
  /** Current ground/runway elevation below aircraft (meters MSL) */
  groundElevationM: number;
  /** Fine manual vertical trim offset (meters) */
  groundOffsetM: number;
  /** True when aircraft wheels are physically rolling on the ground */
  onGround: boolean;
  /** Nose pitch angle in degrees (+ up, - down) */
  pitchDeg: number;
  /** Bank/roll angle in degrees (+ right wing down, - left wing down) */
  rollDeg: number;
  /** True heading in degrees [0, 360) */
  headingDeg: number;
  /** Commanded throttle [0, 1] */
  throttle: number;
  /** Actual spooled engine thrust N1 [0, 1] */
  actualThrust: number;
  /** Airspeed in meters per second */
  airspeedMs: number;
  /** Ground speed in meters per second */
  groundSpeedMs: number;
  /** Vertical speed in meters per second */
  verticalSpeedMs: number;
  /** Angle of attack in degrees */
  aoaDeg: number;
  /** Animated landing gear position (0 = retracted up, 1 = extended down) */
  gearPos: number;
  /** Animated nose wheel steering angle in degrees (+ right, - left) */
  noseSteerDeg: number;
  pitchRate: number;
  rollRate: number;
  yawRate: number;
  alert: FlightAlert;
  crashReason: string | null;
  distanceNm: number;
  flightTimeS: number;
  currentGustKt: number;
}

export interface HudTelemetry {
  airspeedKt: number;
  groundSpeedKt: number;
  mach: number;
  altitudeFt: number;
  aglFt: number;
  aglMeters: number;
  headingDeg: number;
  verticalSpeedFpm: number;
  throttlePct: number;
  n1Pct: number;
  pitchDeg: number;
  rollDeg: number;
  aoaDeg: number;
  gearPos: number;
  onGround: boolean;
  lat: number;
  lng: number;
  groundElevationFt: number;
  windSpeedKt: number;
  windDirDeg: number;
  alert: FlightAlert;
  distanceNm: number;
  flightTimeS: number;
}

export interface ControlInputs {
  pitch: number;
  roll: number;
  yaw: number;
  throttle: number;
}

export interface FreeCameraState {
  /** World compass azimuth [0, 360) where the orbit camera is located relative to the aircraft */
  azimuthDeg: number;
  /** Camera elevation angle above horizontal in degrees [2, 84] */
  elevationDeg: number;
  /** Distance from camera eye to aircraft center in meters */
  distanceM: number;
}
