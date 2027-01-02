import * as Cesium from 'cesium';
import { buildClean737MaxGlb } from './clean737MaxBuilder';
import { buildCleanA320Glb, type CleanA320Asset } from './cleanA320Builder';
import type {
  AircraftSpec,
  CameraMode,
  FlightPhysicsState,
  FreeCameraState,
  LocationPreset,
  MapStyleMode,
  TimeOfDayMode,
  WindConfig,
} from '../types/flight';

const ESRI_WORLD_IMAGERY_URL =
  'https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer';
const ESRI_LABELS_OVERLAY_URL =
  'https://services.arcgisonline.com/arcgis/rest/services/Reference/World_Boundaries_and_Places/MapServer';

const DEG_TO_RAD = Math.PI / 180;
const TWO_PI = Math.PI * 2;

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Generates a soft cumulus cloud puff sprite on an offscreen canvas.
 */
function createCloudSpriteCanvas(): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const puffs = [
      { x: 128, y: 128, r: 92, a: 0.34 },
      { x: 86, y: 136, r: 64, a: 0.25 },
      { x: 170, y: 132, r: 68, a: 0.24 },
      { x: 124, y: 102, r: 58, a: 0.22 },
      { x: 152, y: 108, r: 48, a: 0.16 },
      { x: 102, y: 150, r: 50, a: 0.18 },
    ];
    for (const p of puffs) {
      const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r);
      grad.addColorStop(0, `rgba(255, 255, 255, ${p.a})`);
      grad.addColorStop(0.55, `rgba(232, 240, 250, ${p.a * 0.48})`);
      grad.addColorStop(1, 'rgba(220, 232, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvas;
}

/**
 * Sharp, realistic LED/halogen runway bulb sprite with crisp core and tight halo.
 */
function createLightGlowCanvas(): HTMLCanvasElement {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(48, 48, 1, 48, 48, 46);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.14, 'rgba(255, 255, 255, 0.96)');
    grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.45)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.11)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  return canvas;
}

/** Exact local-tangent offset in meters converted to WGS-84 lat/lng degrees */
function offsetLatLng(
  latDeg: number,
  lngDeg: number,
  alongM: number,
  leftM: number,
  headingDeg: number,
): [number, number] {
  const hdgRad = headingDeg * DEG_TO_RAD;
  const dNorthM = Math.cos(hdgRad) * alongM + Math.sin(hdgRad) * leftM;
  const dEastM = Math.sin(hdgRad) * alongM - Math.cos(hdgRad) * leftM;
  const latRad = latDeg * DEG_TO_RAD;
  const metersPerDegLat =
    111132.92 - 559.82 * Math.cos(2 * latRad) + 1.175 * Math.cos(4 * latRad);
  const metersPerDegLng =
    111412.84 * Math.cos(latRad) - 93.5 * Math.cos(3 * latRad);
  return [latDeg + dNorthM / metersPerDegLat, lngDeg + dEastM / Math.max(1000, metersPerDegLng)];
}

/**
 * Generates a soft elliptical ground contact shadow with 3 wheel contact AO spots.
 * Oriented so nose points UP (+Y in texture V / North in local frame when heading = 0).
 */
function createGroundShadowCanvas(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.filter = 'blur(14px)';
    ctx.fillStyle = 'rgba(10, 14, 20, 0.72)';

    ctx.beginPath();
    ctx.ellipse(256, 256, 34, 174, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(256, 210);
    ctx.lineTo(470, 295);
    ctx.lineTo(465, 315);
    ctx.lineTo(256, 270);
    ctx.lineTo(47, 315);
    ctx.lineTo(42, 295);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(256, 395);
    ctx.lineTo(340, 428);
    ctx.lineTo(335, 440);
    ctx.lineTo(256, 422);
    ctx.lineTo(177, 440);
    ctx.lineTo(172, 428);
    ctx.closePath();
    ctx.fill();

    ctx.filter = 'blur(5px)';
    ctx.fillStyle = 'rgba(4, 6, 10, 0.94)';
    const spots = [
      { x: 256, y: 102, rx: 11, ry: 15 },
      { x: 211, y: 242, rx: 15, ry: 19 },
      { x: 301, y: 242, rx: 15, ry: 19 },
    ];
    for (const s of spots) {
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.rx, s.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.filter = 'none';
  }
  return canvas;
}

interface CloudBillboardItem {
  billboard: Cesium.Billboard;
  eastM: number;
  northM: number;
  heightM: number;
}

interface GearNodeState {
  node: Cesium.ModelNode;
  baseMatrix: Cesium.Matrix4;
  axis: Cesium.Cartesian3;
  maxAngleRad: number;
  liftZ: number;
}

interface WheelNodeState {
  node: Cesium.ModelNode;
  baseMatrix: Cesium.Matrix4;
  radiusM: number;
  angleRad: number;
  angularVelRadS: number;
}

interface FanNodeState {
  node: Cesium.ModelNode;
  baseMatrix: Cesium.Matrix4;
  angleRad: number;
  spinSign: number;
}

interface NoseSteerState {
  node: Cesium.ModelNode;
  baseMatrix: Cesium.Matrix4;
}

interface WingNodeState {
  node: Cesium.ModelNode;
  baseMatrix: Cesium.Matrix4;
  weight: number;
  sideSign: number; // +1 left wing (+Y rotates UP), -1 right wing (-Y rotates UP)
}

interface ApproachRabbitItem {
  billboard: Cesium.Billboard;
  index: number;
  baseColor: Cesium.Color;
}

/**
 * Single-engine native CesiumJS 3D Flight Simulator World:
 * - Free no-token Esri ArcGIS World Imagery globe (+ toggleable Hybrid boundaries/labels)
 * - Exact WGS84 Ellipsoid ground surface at height = 0.000m (zero floating anywhere on Earth)
 * - Cleaned unbranded A320neo & 737-8 MAX with strictly native animations on existing geometry:
 *   slow hydraulic gear retraction, smooth nose wheel steering, axle wheel rotation,
 *   engine fan rotor spin driven by N1 thrust, and dynamic spring-damper cantilever wing flex
 * - Day / Dusk / Night modes with WGS-84 ground-conforming ICAO 3D runway lighting
 *   (edge, centerline, threshold, end, TDZ, PAPI, sequenced ALSF rabbit strobes)
 * - Exact native Cesium camera modes: Chase, ENU-locked Orbit, and Cockpit windshield view
 */
export class CesiumFlightWorld {
  public readonly isSoftwareGl: boolean;
  private viewer: Cesium.Viewer;
  private satLayer: Cesium.ImageryLayer | null = null;
  private labelsLayer: Cesium.ImageryLayer | null = null;
  private aircraftModel: Cesium.Model | null = null;
  private cleanAsset: CleanA320Asset | null = null;

  private timeOfDay: TimeOfDayMode = 'day';
  private activePreset: LocationPreset | null = null;
  private elapsedS = 0;

  private gearNodes: GearNodeState[] = [];
  private wheelNodes: WheelNodeState[] = [];
  private fanNodes: FanNodeState[] = [];
  private noseSteerNode: NoseSteerState | null = null;
  private lastNoseSteerDeg = 999;
  private wingNodes: WingNodeState[] = [];
  private lastRetract = -1;
  private lastHideGear = false;

  // Dynamic spring-damper wing flex state
  private wingFlex = 0;
  private wingFlexVel = 0;
  private lastWingFlex = -99;
  private prevOnGround = true;
  private prevVerticalSpeedMs = 0;

  private shadowPrimitive: Cesium.Primitive | null = null;
  private shadowMaterial: Cesium.Material | null = null;

  private runwayLightBillboards: Cesium.BillboardCollection;
  private approachRabbits: ApproachRabbitItem[] = [];
  private lightGlowCanvas: HTMLCanvasElement;
  private runwayGlowPrimitive: Cesium.Primitive | null = null;
  private runwayGlowMaterial: Cesium.Material | null = null;

  private cloudBillboards: Cesium.BillboardCollection;
  private clouds: CloudBillboardItem[] = [];

  private disposed = false;
  private lastSolarNoonLng = Number.NaN;
  private loadSeq = 0;

  // Reusable scratch math objects to keep the 60fps loop allocation-free
  private readonly _pos = new Cesium.Cartesian3();
  private readonly _groundPos = new Cesium.Cartesian3();
  private readonly _hpr = new Cesium.HeadingPitchRoll();
  private readonly _chaseHpr = new Cesium.HeadingPitchRoll();
  private readonly _hprRange = new Cesium.HeadingPitchRange();
  private readonly _aircraftFrame = new Cesium.Matrix4();
  private readonly _chaseFrame = new Cesium.Matrix4();
  private readonly _enuFrame = new Cesium.Matrix4();
  private readonly _shadowFrame = new Cesium.Matrix4();
  private readonly _shadowScale = new Cesium.Matrix4();
  private readonly _scratchVec = new Cesium.Cartesian3();
  private readonly _cockpitLocal = new Cesium.Cartesian3(15.2, 0, 4.35);
  private readonly _cockpitWorld = new Cesium.Cartesian3();
  private readonly _chaseOffset = new Cesium.Cartesian3();
  private readonly _tmpMatA = new Cesium.Matrix4();
  private readonly _tmpMatB = new Cesium.Matrix4();
  private readonly _tmpQuat = new Cesium.Quaternion();
  private readonly _tmpMat3 = new Cesium.Matrix3();
  private readonly _tmpShift = new Cesium.Cartesian3();

  constructor(
    container: HTMLElement,
    initialAircraft: AircraftSpec,
    initialPreset: LocationPreset,
    initialLat: number,
    initialLng: number,
    initialHeadingDeg: number,
    initialTimeOfDay: TimeOfDayMode = 'day',
    onProgress?: (pct: number) => void,
    onReady?: () => void,
    onError?: (err: Error) => void,
  ) {
    Cesium.Ion.defaultAccessToken = '';

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.viewer = new Cesium.Viewer(container, {
      animation: false,
      baseLayerPicker: false,
      fullscreenButton: false,
      geocoder: false,
      homeButton: false,
      infoBox: false,
      sceneModePicker: false,
      selectionIndicator: false,
      timeline: false,
      navigationHelpButton: false,
      baseLayer: false,
      terrainProvider: new Cesium.EllipsoidTerrainProvider(),
      skyBox: false,
      skyAtmosphere: new Cesium.SkyAtmosphere(),
      shouldAnimate: false,
      requestRenderMode: false,
      msaaSamples: this.isSoftwareGl ? 1 : 4,
      contextOptions: {
        webgl: {
          antialias: !this.isSoftwareGl,
          alpha: false,
          powerPreference: 'high-performance',
        },
      },
    });

    const ctrl = this.viewer.scene.screenSpaceCameraController;
    ctrl.enableRotate = false;
    ctrl.enableTranslate = false;
    ctrl.enableZoom = false;
    ctrl.enableTilt = false;
    ctrl.enableLook = false;

    const scene = this.viewer.scene;
    if (scene.moon) {
      scene.moon.show = false;
    }
    if (scene.sun) {
      scene.sun.show = true;
    }
    if (scene.skyAtmosphere) {
      scene.skyAtmosphere.brightnessShift = 0.22;
      scene.skyAtmosphere.saturationShift = -0.05;
    }
    scene.globe.depthTestAgainstTerrain = false;
    scene.globe.enableLighting = false;
    scene.globe.showGroundAtmosphere = true;
    scene.globe.baseColor = Cesium.Color.fromCssColorString('#6c97b5');
    scene.backgroundColor = Cesium.Color.fromCssColorString('#7cb3e2');
    scene.fog.enabled = true;
    scene.fog.minimumBrightness = 0.85;
    scene.highDynamicRange = false;
    scene.light = new Cesium.DirectionalLight({
      direction: Cesium.Cartesian3.normalize(
        new Cesium.Cartesian3(0.45, 0.58, -0.52),
        new Cesium.Cartesian3(),
      ),
      color: Cesium.Color.fromCssColorString('#fffaf0'),
      intensity: 1.85,
    });
    this.lockSolarNoon(initialLng);

    this.lightGlowCanvas = createLightGlowCanvas();
    this.cloudBillboards = scene.primitives.add(new Cesium.BillboardCollection());
    this.runwayLightBillboards = scene.primitives.add(new Cesium.BillboardCollection());

    this.loadImageryLayers();
    this.buildCloudField(initialLat, initialLng);
    this.buildGroundShadow();
    this.setAirportRunway(initialPreset);
    this.setTimeOfDay(initialTimeOfDay);

    const startPos = Cesium.Cartesian3.fromDegrees(initialLng, initialLat, 0);
    const startEnu = Cesium.Transforms.eastNorthUpToFixedFrame(startPos);
    this.viewer.camera.lookAtTransform(
      startEnu,
      new Cesium.HeadingPitchRange(
        Cesium.Math.toRadians(initialHeadingDeg),
        Cesium.Math.toRadians(-12),
        70,
      ),
    );

    this.loadCleanAircraft(
      initialAircraft,
      initialLng,
      initialLat,
      initialHeadingDeg,
      onProgress,
      onReady,
      onError,
    );
  }

  public switchAircraft(
    aircraft: AircraftSpec,
    lng: number,
    lat: number,
    headingDeg: number,
    onProgress?: (pct: number) => void,
    onReady?: () => void,
    onError?: (err: Error) => void,
  ): void {
    if (this.disposed) return;
    this.loadCleanAircraft(aircraft, lng, lat, headingDeg, onProgress, onReady, onError);
  }

  private lockSolarNoon(lngDeg: number): void {
    if (Number.isFinite(this.lastSolarNoonLng) && Math.abs(lngDeg - this.lastSolarNoonLng) < 5) {
      return;
    }
    this.lastSolarNoonLng = lngDeg;
    // Pin Cesium's sun to local solar noon directly over the aircraft's longitude
    // so SkyAtmosphere always renders a bright daytime sky regardless of real clock time.
    const utcFloatHours = ((12 - lngDeg / 15) % 24 + 24) % 24;
    const hours = Math.floor(utcFloatHours);
    const minutes = Math.floor((utcFloatHours - hours) * 60);
    const noonIso = `2026-06-21T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00Z`;
    const noonTime = Cesium.JulianDate.fromIso8601(noonIso);
    this.viewer.clock.currentTime = noonTime;
    this.viewer.clock.shouldAnimate = false;
  }

  private async loadImageryLayers(): Promise<void> {
    try {
      const satProvider = await Cesium.ArcGisMapServerImageryProvider.fromUrl(
        ESRI_WORLD_IMAGERY_URL,
        { enablePickFeatures: false },
      );
      if (this.disposed) return;
      const satLayer = this.viewer.imageryLayers.addImageryProvider(satProvider, 0);
      this.satLayer = satLayer;
      this.applyTimeOfDayVisuals();

      const labelsProvider = await Cesium.ArcGisMapServerImageryProvider.fromUrl(
        ESRI_LABELS_OVERLAY_URL,
        { enablePickFeatures: false },
      );
      if (this.disposed) return;
      const layer = this.viewer.imageryLayers.addImageryProvider(labelsProvider, 1);
      layer.alpha = 0;
      this.labelsLayer = layer;
    } catch {
      // Fallback: leave base globe color cleanly visible if external tile server fails
    }
  }

  public setMapMode(mode: MapStyleMode): void {
    if (this.labelsLayer) {
      this.labelsLayer.alpha = mode === 'HYBRID' ? 0.92 : 0;
    }
  }

  public setTimeOfDay(mode: TimeOfDayMode): void {
    this.timeOfDay = mode;
    this.applyTimeOfDayVisuals();
  }

  private applyTimeOfDayVisuals(): void {
    if (this.disposed) return;
    const scene = this.viewer.scene;
    const mode = this.timeOfDay;
    const showLights = mode === 'night' || mode === 'dusk';

    if (mode === 'day') {
      if (scene.sun) scene.sun.show = true;
      if (scene.skyAtmosphere) {
        scene.skyAtmosphere.show = true;
        scene.skyAtmosphere.brightnessShift = 0.22;
        scene.skyAtmosphere.saturationShift = -0.05;
        scene.skyAtmosphere.hueShift = 0;
      }
      scene.globe.baseColor = Cesium.Color.fromCssColorString('#6c97b5');
      scene.backgroundColor = Cesium.Color.fromCssColorString('#7cb3e2');
      scene.fog.minimumBrightness = 0.85;
      scene.light = new Cesium.DirectionalLight({
        direction: Cesium.Cartesian3.normalize(
          new Cesium.Cartesian3(0.45, 0.58, -0.52),
          new Cesium.Cartesian3(),
        ),
        color: Cesium.Color.fromCssColorString('#fffaf0'),
        intensity: 1.85,
      });
      if (this.satLayer) {
        this.satLayer.brightness = 1.05;
        this.satLayer.contrast = 1.0;
        this.satLayer.saturation = 1.02;
      }
      if (this.aircraftModel) {
        this.aircraftModel.lightColor = new Cesium.Cartesian3(1.12, 1.09, 1.04);
      }
    } else if (mode === 'dusk') {
      if (scene.sun) scene.sun.show = true;
      if (scene.skyAtmosphere) {
        scene.skyAtmosphere.show = true;
        scene.skyAtmosphere.brightnessShift = -0.18;
        scene.skyAtmosphere.saturationShift = 0.12;
        scene.skyAtmosphere.hueShift = -0.06;
      }
      scene.globe.baseColor = Cesium.Color.fromCssColorString('#242b3f');
      scene.backgroundColor = Cesium.Color.fromCssColorString('#28334e');
      scene.fog.minimumBrightness = 0.24;
      scene.light = new Cesium.DirectionalLight({
        direction: Cesium.Cartesian3.normalize(
          new Cesium.Cartesian3(0.75, 0.42, -0.18),
          new Cesium.Cartesian3(),
        ),
        color: Cesium.Color.fromCssColorString('#ffb97a'),
        intensity: 1.35,
      });
      if (this.satLayer) {
        this.satLayer.brightness = 0.56;
        this.satLayer.contrast = 1.12;
        this.satLayer.saturation = 0.92;
      }
      if (this.aircraftModel) {
        this.aircraftModel.lightColor = new Cesium.Cartesian3(1.08, 0.88, 0.72);
      }
    } else {
      // night
      if (scene.sun) scene.sun.show = false;
      if (scene.skyAtmosphere) {
        scene.skyAtmosphere.show = true;
        scene.skyAtmosphere.brightnessShift = -0.68;
        scene.skyAtmosphere.saturationShift = -0.25;
        scene.skyAtmosphere.hueShift = 0;
      }
      scene.globe.baseColor = Cesium.Color.fromCssColorString('#060c18');
      scene.backgroundColor = Cesium.Color.fromCssColorString('#040812');
      scene.fog.minimumBrightness = 0.04;
      scene.light = new Cesium.DirectionalLight({
        direction: Cesium.Cartesian3.normalize(
          new Cesium.Cartesian3(0.35, 0.5, -0.78),
          new Cesium.Cartesian3(),
        ),
        color: Cesium.Color.fromCssColorString('#a8c5f0'),
        intensity: 0.78,
      });
      if (this.satLayer) {
        this.satLayer.brightness = 0.22;
        this.satLayer.contrast = 1.24;
        this.satLayer.saturation = 0.76;
      }
      if (this.aircraftModel) {
        this.aircraftModel.lightColor = new Cesium.Cartesian3(0.86, 0.94, 1.15);
      }
    }

    this.runwayLightBillboards.show = showLights;
    if (this.runwayGlowPrimitive) {
      this.runwayGlowPrimitive.show = showLights;
      if (this.runwayGlowMaterial) {
        const glowAlpha = mode === 'night' ? 0.11 : 0.05;
        (this.runwayGlowMaterial.uniforms.color as Cesium.Color).alpha = glowAlpha;
      }
    }
  }

  /**
   * Builds ICAO Annex 14 3D runway lighting placed on exact WGS-84 geodesic coordinates
   * with proper depth testing (aircraft cleanly occludes lights behind it) and a curved
   * WGS-84 ground-conforming runway night glow strip beneath the aircraft shadow.
   */
  public setAirportRunway(preset: LocationPreset): void {
    if (this.disposed) return;
    if (this.activePreset?.id === preset.id) return;
    this.activePreset = preset;

    this.runwayLightBillboards.removeAll();
    this.approachRabbits = [];

    if (this.runwayGlowPrimitive) {
      this.viewer.scene.primitives.remove(this.runwayGlowPrimitive);
      this.runwayGlowPrimitive = null;
      this.runwayGlowMaterial = null;
    }

    const len = preset.runwayLengthM;
    const halfW = preset.runwayWidthM * 0.5;
    const toWorld = (alongM: number, leftM: number, heightM: number) => {
      const [lat, lng] = offsetLatLng(preset.lat, preset.lng, alongM, leftM, preset.headingDeg);
      return Cesium.Cartesian3.fromDegrees(lng, lat, heightM);
    };

    const addBulb = (
      alongM: number,
      leftM: number,
      heightM: number,
      color: Cesium.Color,
      sizePx: number,
      isRabbitIndex?: number,
    ) => {
      const bb = this.runwayLightBillboards.add({
        position: toWorld(alongM, leftM, heightM),
        image: this.lightGlowCanvas,
        width: sizePx,
        height: sizePx,
        color,
        // Proper depth test so aircraft wings, fuselage & gear cleanly occlude lights behind them
        disableDepthTestDistance: 0,
        scaleByDistance: new Cesium.NearFarScalar(120, 1.0, 6500, 0.36),
        translucencyByDistance: new Cesium.NearFarScalar(3500, 1.0, 11000, 0.15),
      });
      if (isRabbitIndex !== undefined) {
        this.approachRabbits.push({
          billboard: bb,
          index: isRabbitIndex,
          baseColor: Cesium.Color.clone(color),
        });
      }
    };

    const warmWhite = Cesium.Color.fromCssColorString('#fff2d2');
    const amber = Cesium.Color.fromCssColorString('#ffaa2b');
    const green = Cesium.Color.fromCssColorString('#1ef07b');
    const red = Cesium.Color.fromCssColorString('#ff3333');
    const papiRed = Cesium.Color.fromCssColorString('#ff3a28');
    const papiWhite = Cesium.Color.fromCssColorString('#fff9eb');
    const blue = Cesium.Color.fromCssColorString('#2d8cff');

    // 1. Runway Edge Lights (both sides every 60m, final 600m amber caution zone)
    for (let x = 0; x <= len; x += 60) {
      const col = x > len - 600 ? amber : warmWhite;
      addBulb(x, halfW + 2.2, 0.65, col, 12);
      addBulb(x, -(halfW + 2.2), 0.65, col, 12);
    }

    // 2. Centerline Lights (white, alternating red/white last 900m, solid red last 300m)
    for (let x = 30; x < len; x += 60) {
      let col = warmWhite;
      if (x > len - 300) {
        col = red;
      } else if (x > len - 900) {
        col = Math.floor(x / 60) % 2 === 0 ? red : warmWhite;
      }
      addBulb(x, 0, 0.45, col, 9);
    }

    // 3. Threshold Green Light Bar (approach end x = 0)
    const threshSteps = 8;
    for (let i = -threshSteps; i <= threshSteps; i++) {
      const y = (i / threshSteps) * halfW;
      addBulb(0, y, 0.65, green, 13);
    }
    // Green wingbars outboard of threshold
    for (const side of [-1, 1]) {
      for (let w = 1; w <= 4; w++) {
        addBulb(0, side * (halfW + 3 + w * 2.5), 0.7, green, 13);
      }
    }

    // 4. Runway End Red Light Bar (far end x = len)
    for (let i = -6; i <= 6; i++) {
      const y = (i / 6) * (halfW * 0.92);
      addBulb(len, y, 0.65, red, 13);
    }

    // 5. Touchdown Zone (TDZ) white twin light bars (120m to 900m)
    for (let x = 120; x <= Math.min(900, len * 0.35); x += 90) {
      for (const side of [-1, 1]) {
        addBulb(x, side * 9, 0.45, warmWhite, 9);
        addBulb(x, side * 12, 0.45, warmWhite, 9);
        addBulb(x, side * 15, 0.45, warmWhite, 9);
      }
    }

    // 6. PAPI 4-Light Visual Glideslope Box beside touchdown zone (left side, 2 white + 2 red)
    for (let i = 0; i < 4; i++) {
      const col = i < 2 ? papiWhite : papiRed;
      addBulb(300, halfW + 14 + i * 7, 0.85, col, 14);
    }

    // 7. ALSF-2 Approach Lighting System (720m lead-in before threshold) + animated rabbit strobes
    let rabbitIdx = 0;
    for (let dist = 60; dist <= 720; dist += 60) {
      const x = -dist;
      const isCrossbar = dist === 300 || dist === 150;
      const barWidth = isCrossbar ? 26 : 6;
      const count = isCrossbar ? 9 : 3;
      for (let i = 0; i < count; i++) {
        const y = ((i / (count - 1)) * 2 - 1) * barWidth;
        addBulb(x, y, 0.75, dist === 150 ? red : warmWhite, 11);
      }
      // Sequenced center flashing rabbit light leading toward threshold
      addBulb(x, 0, 0.95, Cesium.Color.fromCssColorString('#ffffff'), 16, rabbitIdx++);
    }
    // High-speed taxiway turnoff blue edge markers near mid/end runway
    for (let t = 0; t < 4; t++) {
      const tx = len * (0.28 + t * 0.18);
      for (let k = 1; k <= 5; k++) {
        addBulb(tx + k * 8, halfW + 8 + k * 14, 0.55, blue, 8);
      }
    }

    // 8. Curved WGS-84 ground-conforming runway night glow strip (z = 0.04m, below shadow at 0.12m)
    const segs = 16;
    const startAlong = -120;
    const endAlong = len + 120;
    const padY = halfW + 14;
    const positions = new Float64Array((segs + 1) * 2 * 3);
    const sts = new Float32Array((segs + 1) * 2 * 2);
    const indices = new Uint16Array(segs * 6);
    for (let i = 0; i <= segs; i++) {
      const s = i / segs;
      const along = startAlong + s * (endAlong - startAlong);
      const pRight = toWorld(along, -padY, 0.04);
      const pLeft = toWorld(along, padY, 0.04);
      const v0 = i * 2;
      const v1 = v0 + 1;
      positions[v0 * 3] = pRight.x;
      positions[v0 * 3 + 1] = pRight.y;
      positions[v0 * 3 + 2] = pRight.z;
      positions[v1 * 3] = pLeft.x;
      positions[v1 * 3 + 1] = pLeft.y;
      positions[v1 * 3 + 2] = pLeft.z;
      sts[v0 * 2] = s;
      sts[v0 * 2 + 1] = 0;
      sts[v1 * 2] = s;
      sts[v1 * 2 + 1] = 1;
      if (i < segs) {
        const idx = i * 6;
        indices[idx] = v0;
        indices[idx + 1] = v0 + 2;
        indices[idx + 2] = v1 + 2;
        indices[idx + 3] = v0;
        indices[idx + 4] = v1 + 2;
        indices[idx + 5] = v1;
      }
    }
    const midWorld = toWorld(len * 0.5, 0, 0.04);
    const glowGeom = new Cesium.Geometry({
      attributes: {
        position: new Cesium.GeometryAttribute({
          componentDatatype: Cesium.ComponentDatatype.DOUBLE,
          componentsPerAttribute: 3,
          values: positions,
        }),
        st: new Cesium.GeometryAttribute({
          componentDatatype: Cesium.ComponentDatatype.FLOAT,
          componentsPerAttribute: 2,
          values: sts,
        }),
      } as unknown as Cesium.GeometryAttributes,
      indices,
      primitiveType: Cesium.PrimitiveType.TRIANGLES,
      boundingSphere: new Cesium.BoundingSphere(midWorld, len * 0.65),
    });

    const glowMat = new Cesium.Material({
      fabric: {
        type: 'RunwayNightGlow',
        uniforms: {
          color: Cesium.Color.fromCssColorString('#ffdda8').withAlpha(
            this.timeOfDay === 'night' ? 0.11 : 0.05,
          ),
        },
        source: `
          uniform vec4 color;
          czm_material czm_getMaterial(czm_materialInput materialInput) {
            czm_material material = czm_getDefaultMaterial(materialInput);
            float across = abs(materialInput.st.t - 0.5) * 2.0;
            float along = min(materialInput.st.s, 1.0 - materialInput.st.s) * 16.0;
            float edgeFade = smoothstep(1.0, 0.3, across);
            float endFade = clamp(along, 0.0, 1.0);
            material.diffuse = color.rgb;
            material.alpha = color.a * edgeFade * endFade;
            return material;
          }
        `,
      },
      translucent: true,
    });
    this.runwayGlowMaterial = glowMat;

    const glowPrim = new Cesium.Primitive({
      geometryInstances: new Cesium.GeometryInstance({
        geometry: glowGeom,
      }),
      appearance: new Cesium.MaterialAppearance({
        material: glowMat,
        flat: true,
        translucent: true,
      }),
      asynchronous: false,
      allowPicking: false,
      show: this.timeOfDay === 'night' || this.timeOfDay === 'dusk',
    });
    this.viewer.scene.primitives.add(glowPrim);
    this.runwayGlowPrimitive = glowPrim;

    const showLights = this.timeOfDay === 'night' || this.timeOfDay === 'dusk';
    this.runwayLightBillboards.show = showLights;
  }

  public resize(): void {
    if (this.disposed) return;
    this.viewer.resize();
  }

  private buildGroundShadow(): void {
    const shadowCanvas = createGroundShadowCanvas();
    const half = 21;

    const positions = new Float64Array([
      -half, -half, 0.12,
      -half, half, 0.12,
      half, half, 0.12,
      half, -half, 0.12,
    ]);
    const sts = new Float32Array([
      1, 0,
      0, 0,
      0, 1,
      1, 1,
    ]);
    const indices = new Uint16Array([0, 2, 1, 0, 3, 2]);

    const geometry = new Cesium.Geometry({
      attributes: {
        position: new Cesium.GeometryAttribute({
          componentDatatype: Cesium.ComponentDatatype.DOUBLE,
          componentsPerAttribute: 3,
          values: positions,
        }),
        st: new Cesium.GeometryAttribute({
          componentDatatype: Cesium.ComponentDatatype.FLOAT,
          componentsPerAttribute: 2,
          values: sts,
        }),
      } as unknown as Cesium.GeometryAttributes,
      indices,
      primitiveType: Cesium.PrimitiveType.TRIANGLES,
      boundingSphere: new Cesium.BoundingSphere(Cesium.Cartesian3.ZERO, 32),
    });

    const material = new Cesium.Material({
      fabric: {
        type: 'AircraftGroundShadow',
        uniforms: {
          image: shadowCanvas,
          color: new Cesium.Color(1, 1, 1, 0.65),
        },
        source: `
          uniform sampler2D image;
          uniform vec4 color;
          czm_material czm_getMaterial(czm_materialInput materialInput) {
            czm_material material = czm_getDefaultMaterial(materialInput);
            vec4 tex = texture(image, materialInput.st);
            material.diffuse = tex.rgb * color.rgb;
            material.alpha = tex.a * color.a;
            return material;
          }
        `,
      },
      translucent: true,
    });
    this.shadowMaterial = material;

    const primitive = new Cesium.Primitive({
      geometryInstances: new Cesium.GeometryInstance({ geometry }),
      appearance: new Cesium.MaterialAppearance({
        material,
        flat: true,
        translucent: true,
      }),
      asynchronous: false,
      allowPicking: false,
    });
    this.viewer.scene.primitives.add(primitive);
    this.shadowPrimitive = primitive;
  }

  private buildCloudField(initialLat: number, initialLng: number): void {
    const cloudCanvas = createCloudSpriteCanvas();
    const origin = Cesium.Cartesian3.fromDegrees(initialLng, initialLat, 0);
    const enu = Cesium.Transforms.eastNorthUpToFixedFrame(origin);
    const count = 82;
    for (let i = 0; i < count; i++) {
      const eastM = (Math.random() - 0.5) * 9000;
      const northM = (Math.random() - 0.5) * 9000;
      const heightM = 900 + Math.random() * 1450;
      const worldPos = Cesium.Matrix4.multiplyByPoint(
        enu,
        new Cesium.Cartesian3(eastM, northM, heightM),
        new Cesium.Cartesian3(),
      );
      const widthM = 360 + Math.random() * 540;
      const bb = this.cloudBillboards.add({
        position: worldPos,
        image: cloudCanvas,
        width: widthM,
        height: widthM * (0.36 + Math.random() * 0.16),
        sizeInMeters: true,
        color: new Cesium.Color(1, 1, 1, 0.34 + Math.random() * 0.2),
        disableDepthTestDistance: 0,
      });
      this.clouds.push({ billboard: bb, eastM, northM, heightM });
    }
  }

  private async loadCleanAircraft(
    aircraft: AircraftSpec,
    initialLng: number,
    initialLat: number,
    initialHeadingDeg: number,
    onProgress?: (pct: number) => void,
    onReady?: () => void,
    onError?: (err: Error) => void,
  ): Promise<void> {
    const seq = ++this.loadSeq;
    try {
      const builder = aircraft.id === 'b737max' ? buildClean737MaxGlb : buildCleanA320Glb;
      const asset = await builder(onProgress);
      if (this.disposed || seq !== this.loadSeq) {
        asset.revoke();
        return;
      }

      const initialPos = Cesium.Cartesian3.fromDegrees(initialLng, initialLat, 0);
      const initialHpr = new Cesium.HeadingPitchRoll(
        Cesium.Math.toRadians(initialHeadingDeg - 90),
        0,
        0,
      );
      const initialMatrix = Cesium.Transforms.headingPitchRollToFixedFrame(initialPos, initialHpr);

      const model = await Cesium.Model.fromGltfAsync({
        url: asset.url,
        modelMatrix: initialMatrix,
        forwardAxis: Cesium.Axis.X,
        upAxis: Cesium.Axis.Y,
        shadows: Cesium.ShadowMode.DISABLED,
        allowPicking: false,
        scene: this.viewer.scene,
        colorBlendMode: Cesium.ColorBlendMode.HIGHLIGHT,
        lightColor: new Cesium.Cartesian3(1.12, 1.09, 1.04),
        imageBasedLighting: new Cesium.ImageBasedLighting({
          imageBasedLightingFactor: new Cesium.Cartesian2(0.85, 0.3),
        }),
      });

      if (this.disposed || seq !== this.loadSeq) {
        model.destroy();
        asset.revoke();
        return;
      }

      // Cleanly remove previous aircraft model & revoke old Blob URL before swapping
      if (this.aircraftModel) {
        this.viewer.scene.primitives.remove(this.aircraftModel);
        this.aircraftModel = null;
      }
      this.cleanAsset?.revoke();
      this.cleanAsset = asset;
      this.gearNodes = [];
      this.wheelNodes = [];
      this.fanNodes = [];
      this.noseSteerNode = null;
      this.lastNoseSteerDeg = 999;
      this.wingNodes = [];
      this.lastRetract = -1;
      this.lastHideGear = false;
      this.lastWingFlex = -99;
      this._cockpitLocal.x = asset.cockpitOffset[0];
      this._cockpitLocal.y = asset.cockpitOffset[1];
      this._cockpitLocal.z = asset.cockpitOffset[2];

      this.viewer.scene.primitives.add(model);
      this.aircraftModel = model;
      this.applyTimeOfDayVisuals();

      const finalizeModel = () => {
        if (this.disposed || seq !== this.loadSeq) return;
        this.bindGearAndWheelNodes(model, asset);
        onProgress?.(100);
        onReady?.();
      };

      model.readyEvent.addEventListener(finalizeModel);
      if (model.ready) finalizeModel();
    } catch (err) {
      if (!this.disposed && seq === this.loadSeq) {
        onError?.(err instanceof Error ? err : new Error(`Failed to load ${aircraft.name} model`));
      }
    }
  }

  private bindGearAndWheelNodes(model: Cesium.Model, asset: CleanA320Asset): void {
    if (this.gearNodes.length === 0) {
      const gearSpecs: {
        name: string;
        axis: Cesium.Cartesian3;
        maxAngleRad: number;
        liftZ: number;
      }[] = [
        {
          name: 'GearNose',
          axis: Cesium.Cartesian3.UNIT_X,
          maxAngleRad: 1.65,
          liftZ: asset.gearLiftNoseRaw,
        },
        {
          name: 'GearLeft',
          axis: Cesium.Cartesian3.UNIT_Y,
          maxAngleRad: -1.56,
          liftZ: asset.gearLiftMainRaw,
        },
        {
          name: 'GearRight',
          axis: Cesium.Cartesian3.UNIT_Y,
          maxAngleRad: 1.56,
          liftZ: asset.gearLiftMainRaw,
        },
      ];
      for (const s of gearSpecs) {
        const node = model.getNode(s.name);
        if (node) {
          this.gearNodes.push({
            node,
            baseMatrix: Cesium.Matrix4.clone(node.originalMatrix ?? node.matrix),
            axis: s.axis,
            maxAngleRad: s.maxAngleRad,
            liftZ: s.liftZ,
          });
        }
      }
      this.lastRetract = -1;
    }

    if (this.wheelNodes.length === 0) {
      const wheelSpecs: { name: string; radiusM: number }[] = [
        { name: 'WheelNose', radiusM: asset.noseWheelRadiusM },
        { name: 'WheelLeft', radiusM: asset.mainWheelRadiusM },
        { name: 'WheelRight', radiusM: asset.mainWheelRadiusM },
      ];
      for (const s of wheelSpecs) {
        const node = model.getNode(s.name);
        if (node) {
          this.wheelNodes.push({
            node,
            baseMatrix: Cesium.Matrix4.clone(node.originalMatrix ?? node.matrix),
            radiusM: Math.max(0.25, s.radiusM),
            angleRad: 0,
            angularVelRadS: 0,
          });
        }
      }
    }

    if (!this.noseSteerNode) {
      const steerNode = model.getNode('NoseSteer');
      if (steerNode) {
        this.noseSteerNode = {
          node: steerNode,
          baseMatrix: Cesium.Matrix4.clone(steerNode.originalMatrix ?? steerNode.matrix),
        };
        this.lastNoseSteerDeg = 999;
      }
    }

    if (this.fanNodes.length === 0) {
      const fanSpecs = [
        { name: 'EngineFanLeft', spinSign: 1 },
        { name: 'EngineFanRight', spinSign: 1 },
      ];
      for (const s of fanSpecs) {
        const node = model.getNode(s.name);
        if (node) {
          this.fanNodes.push({
            node,
            baseMatrix: Cesium.Matrix4.clone(node.originalMatrix ?? node.matrix),
            angleRad: 0,
            spinSign: s.spinSign,
          });
        }
      }
    }

    if (this.wingNodes.length === 0 && asset.wingStationCount > 0) {
      // Parabolic station weights from inboard wing band -> wingtip band (sum = 1.0)
      const weights = [0.18, 0.23, 0.28, 0.31];
      for (let i = 0; i < asset.wingStationCount; i++) {
        const w = weights[i] ?? 0.25;
        const ln = model.getNode(`WingLeft${i}`);
        if (ln) {
          this.wingNodes.push({
            node: ln,
            baseMatrix: Cesium.Matrix4.clone(ln.originalMatrix ?? ln.matrix),
            weight: w,
            sideSign: 1,
          });
        }
        const rn = model.getNode(`WingRight${i}`);
        if (rn) {
          this.wingNodes.push({
            node: rn,
            baseMatrix: Cesium.Matrix4.clone(rn.originalMatrix ?? rn.matrix),
            weight: w,
            sideSign: -1,
          });
        }
      }
      this.lastWingFlex = -99;
    }
  }

  private updateGearAnimation(gearPos: number): void {
    if (this.gearNodes.length === 0) return;
    const retract = smoothstep(1 - gearPos);
    const hideFully = gearPos < 0.08;
    if (Math.abs(retract - this.lastRetract) < 0.0005 && hideFully === this.lastHideGear) {
      return;
    }
    this.lastRetract = retract;
    this.lastHideGear = hideFully;

    for (const g of this.gearNodes) {
      g.node.show = !hideFully;
      if (hideFully) continue;

      Cesium.Quaternion.fromAxisAngle(g.axis, retract * g.maxAngleRad, this._tmpQuat);
      Cesium.Matrix3.fromQuaternion(this._tmpQuat, this._tmpMat3);
      Cesium.Matrix4.fromRotationTranslation(this._tmpMat3, Cesium.Cartesian3.ZERO, this._tmpMatA);
      this._tmpShift.x = 0;
      this._tmpShift.y = 0;
      this._tmpShift.z = retract * g.liftZ;
      Cesium.Matrix4.fromTranslation(this._tmpShift, this._tmpMatB);

      const rotatedBase = Cesium.Matrix4.multiply(g.baseMatrix, this._tmpMatA, new Cesium.Matrix4());
      g.node.matrix = Cesium.Matrix4.multiply(this._tmpMatB, rotatedBase, new Cesium.Matrix4());
    }
  }

  private updateWheelRotation(flight: FlightPhysicsState, dt: number): void {
    if (this.wheelNodes.length === 0) return;

    for (const w of this.wheelNodes) {
      if (flight.onGround) {
        w.angularVelRadS = flight.groundSpeedMs / w.radiusM;
      } else {
        w.angularVelRadS *= Math.exp(-0.5 * dt);
        if (w.angularVelRadS < 0.02) w.angularVelRadS = 0;
      }

      if (w.angularVelRadS <= 0) continue;

      w.angleRad = (w.angleRad + w.angularVelRadS * dt) % TWO_PI;
      Cesium.Quaternion.fromAxisAngle(Cesium.Cartesian3.UNIT_X, w.angleRad, this._tmpQuat);
      Cesium.Matrix3.fromQuaternion(this._tmpQuat, this._tmpMat3);
      Cesium.Matrix4.fromRotationTranslation(this._tmpMat3, Cesium.Cartesian3.ZERO, this._tmpMatA);
      w.node.matrix = Cesium.Matrix4.multiply(w.baseMatrix, this._tmpMatA, new Cesium.Matrix4());
    }
  }

  /**
   * Turns existing nose wheel smoothly around the vertical steering axis (+Z in raw GLB space).
   * Raw frame has +x_raw = LEFT wing and -y_raw = NOSE forward, so right-hand rule around +Z:
   * negative angle turns nose wheel toward RIGHT (-x_raw), positive toward LEFT (+x_raw).
   */
  private updateNoseSteering(flight: FlightPhysicsState): void {
    if (!this.noseSteerNode) return;
    const gearBlend = smoothstep(Math.max(0, (flight.gearPos - 0.65) / 0.35));
    const effectiveDeg = flight.noseSteerDeg * gearBlend;
    if (Math.abs(effectiveDeg - this.lastNoseSteerDeg) < 0.05) return;
    this.lastNoseSteerDeg = effectiveDeg;

    const angleRad = -Cesium.Math.toRadians(effectiveDeg);
    Cesium.Quaternion.fromAxisAngle(Cesium.Cartesian3.UNIT_Z, angleRad, this._tmpQuat);
    Cesium.Matrix3.fromQuaternion(this._tmpQuat, this._tmpMat3);
    Cesium.Matrix4.fromRotationTranslation(this._tmpMat3, Cesium.Cartesian3.ZERO, this._tmpMatA);
    this.noseSteerNode.node.matrix = Cesium.Matrix4.multiply(
      this.noseSteerNode.baseMatrix,
      this._tmpMatA,
      new Cesium.Matrix4(),
    );
  }

  /**
   * Spins existing engine fan blades and spinner cones around the longitudinal shaft axis (UNIT_Y).
   * Idle turns slowly (~2.8 rad/s); full takeoff/cruise thrust spools up smoothly (~42 rad/s).
   */
  private updateEngineFans(flight: FlightPhysicsState, dt: number): void {
    if (this.fanNodes.length === 0) return;
    const speedRadS = 2.8 + Math.max(0, Math.min(1, flight.actualThrust)) * 39.2;
    for (const f of this.fanNodes) {
      f.angleRad = (f.angleRad + f.spinSign * speedRadS * dt) % TWO_PI;
      Cesium.Quaternion.fromAxisAngle(Cesium.Cartesian3.UNIT_Y, f.angleRad, this._tmpQuat);
      Cesium.Matrix3.fromQuaternion(this._tmpQuat, this._tmpMat3);
      Cesium.Matrix4.fromRotationTranslation(this._tmpMat3, Cesium.Cartesian3.ZERO, this._tmpMatA);
      f.node.matrix = Cesium.Matrix4.multiply(f.baseMatrix, this._tmpMatA, new Cesium.Matrix4());
    }
  }

  /**
   * Spring-damper cantilever wing flex driven by real aerodynamic load, ground speed lift,
   * bank G-factor, pitch-rate transients, wind turbulence, and landing touchdown slap.
   */
  private updateWingFlex(flight: FlightPhysicsState, wind: WindConfig, dt: number): void {
    if (this.wingNodes.length === 0) return;

    const airspeedKt = flight.airspeedMs * 1.943844;
    let targetFlex = 0;

    if (flight.onGround) {
      // Fuel/engine gravity droop when parked, smoothly rising as wing generates lift above 55 kt
      const liftBuild = smoothstep((airspeedKt - 50) / 95);
      const runwayBump =
        airspeedKt > 8
          ? Math.sin(this.elapsedS * 14.5) * 0.045 * Math.min(1, airspeedKt / 80) +
            Math.cos(this.elapsedS * 9.2) * 0.03 * Math.min(1, airspeedKt / 90)
          : 0;
      targetFlex = -0.2 + liftBuild * 0.56 + runwayBump;
    } else {
      // Airborne wing lift + turn G-load + pitch transient + gust turbulence
      const speedLoad = Math.max(0.32, Math.min(1.05, Math.pow(airspeedKt / 245, 0.72) * 0.68));
      const rollRad = flight.rollDeg * DEG_TO_RAD;
      const bankG = Math.max(0, 1 / Math.max(0.55, Math.cos(rollRad)) - 1);
      const pitchTransient = Math.max(-0.32, Math.min(0.45, flight.pitchRate * 0.035));
      const gustWave =
        (Math.sin(this.elapsedS * 3.4) * 0.6 + Math.cos(this.elapsedS * 6.2 + 0.7) * 0.4) *
        (0.03 + (wind.speedKt / 35) * 0.14);
      targetFlex = speedLoad + bankG * 0.9 + pitchTransient + gustWave;
    }

    // Touchdown slap impulse when wheels kiss the runway
    if (!this.prevOnGround && flight.onGround) {
      const impact = Math.min(5.2, 1.8 + Math.abs(this.prevVerticalSpeedMs) * 0.75);
      this.wingFlexVel -= impact;
    }
    this.prevOnGround = flight.onGround;
    this.prevVerticalSpeedMs = flight.verticalSpeedMs;

    // Underdamped structural cantilever spring-damper (~1.67 Hz natural wing bounce)
    const omega = 10.5;
    const zeta = 0.28;
    const accel = omega * omega * (targetFlex - this.wingFlex) - 2 * zeta * omega * this.wingFlexVel;
    this.wingFlexVel += accel * dt;
    this.wingFlex = Math.max(-0.55, Math.min(1.45, this.wingFlex + this.wingFlexVel * dt));

    if (Math.abs(this.wingFlex - this.lastWingFlex) < 0.0012) return;
    this.lastWingFlex = this.wingFlex;

    // Total cumulative outer-wing tip bend ~0.12 rad (~6.9°) at normalized flex = 1.0
    const totalBendRad = this.wingFlex * 0.122;
    for (const wn of this.wingNodes) {
      const angle = wn.sideSign * totalBendRad * wn.weight;
      Cesium.Quaternion.fromAxisAngle(Cesium.Cartesian3.UNIT_Y, angle, this._tmpQuat);
      Cesium.Matrix3.fromQuaternion(this._tmpQuat, this._tmpMat3);
      Cesium.Matrix4.fromRotationTranslation(this._tmpMat3, Cesium.Cartesian3.ZERO, this._tmpMatA);
      wn.node.matrix = Cesium.Matrix4.multiply(wn.baseMatrix, this._tmpMatA, new Cesium.Matrix4());
    }
  }

  public renderFrame(
    flight: FlightPhysicsState,
    cameraMode: CameraMode,
    freeCam: FreeCameraState,
    wind: WindConfig,
    cloudsEnabled: boolean,
    dt: number,
  ): void {
    if (this.disposed) return;
    const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
    this.elapsedS += clampedDt;

    const aglM = Math.max(
      0,
      flight.tireAltitudeM - (flight.groundElevationM + flight.groundOffsetM),
    );

    Cesium.Cartesian3.fromDegrees(flight.lng, flight.lat, aglM, Cesium.Ellipsoid.WGS84, this._pos);
    Cesium.Cartesian3.fromDegrees(flight.lng, flight.lat, 0, Cesium.Ellipsoid.WGS84, this._groundPos);

    const cesiumHeading = Cesium.Math.toRadians(flight.headingDeg - 90);
    const cesiumPitch = Cesium.Math.toRadians(flight.pitchDeg);
    const cesiumRoll = Cesium.Math.toRadians(flight.onGround ? 0 : flight.rollDeg);

    this._hpr.heading = cesiumHeading;
    this._hpr.pitch = cesiumPitch;
    this._hpr.roll = cesiumRoll;
    Cesium.Transforms.headingPitchRollToFixedFrame(
      this._pos,
      this._hpr,
      Cesium.Ellipsoid.WGS84,
      Cesium.Transforms.eastNorthUpToFixedFrame,
      this._aircraftFrame,
    );

    const isCockpit = cameraMode === 'cockpit';

    if (this.aircraftModel) {
      this.aircraftModel.modelMatrix = Cesium.Matrix4.clone(
        this._aircraftFrame,
        this.aircraftModel.modelMatrix,
      );
      this.aircraftModel.show = !isCockpit;
      this.updateGearAnimation(flight.gearPos);
      this.updateNoseSteering(flight);
      this.updateWheelRotation(flight, clampedDt);
      this.updateEngineFans(flight, clampedDt);
      this.updateWingFlex(flight, wind, clampedDt);
    }

    // Animate sequenced ALSF approach rabbit strobes at dusk/night
    const lightsActive = this.timeOfDay === 'night' || this.timeOfDay === 'dusk';
    if (lightsActive && this.approachRabbits.length > 0) {
      const waveIdx = (this.elapsedS * 22) % this.approachRabbits.length;
      for (const r of this.approachRabbits) {
        const dist = Math.abs(r.index - (this.approachRabbits.length - 1 - waveIdx));
        const flash = dist < 1.15 ? 1.0 : 0.14;
        r.billboard.color = Cesium.Color.fromAlpha(r.baseColor, flash);
      }
    }

    // Native Cesium cameras
    const camera = this.viewer.camera;
    const centerHeightM = 3.2;
    Cesium.Cartesian3.fromDegrees(
      flight.lng,
      flight.lat,
      aglM + centerHeightM,
      Cesium.Ellipsoid.WGS84,
      this._scratchVec,
    );

    if (cameraMode === 'chase') {
      const dist = flight.onGround ? 58 : 60 + flight.actualThrust * 8;
      const heightBias = flight.onGround ? 8.5 : 10.5;
      this._chaseHpr.heading = cesiumHeading;
      this._chaseHpr.pitch = cesiumPitch;
      this._chaseHpr.roll = 0;
      Cesium.Transforms.headingPitchRollToFixedFrame(
        this._scratchVec,
        this._chaseHpr,
        Cesium.Ellipsoid.WGS84,
        Cesium.Transforms.eastNorthUpToFixedFrame,
        this._chaseFrame,
      );
      this._chaseOffset.x = -dist;
      this._chaseOffset.y = 0;
      this._chaseOffset.z = heightBias;
      camera.lookAtTransform(this._chaseFrame, this._chaseOffset);
      const camCarto = camera.positionCartographic;
      if (camCarto && camCarto.height < 1.6) {
        const clampedWorld = Cesium.Cartesian3.fromRadians(
          camCarto.longitude,
          camCarto.latitude,
          1.6,
        );
        camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
        const dir = Cesium.Cartesian3.subtract(
          this._scratchVec,
          clampedWorld,
          new Cesium.Cartesian3(),
        );
        Cesium.Cartesian3.normalize(dir, dir);
        const up = Cesium.Cartesian3.normalize(clampedWorld, new Cesium.Cartesian3());
        camera.setView({
          destination: clampedWorld,
          orientation: { direction: dir, up },
        });
      }
    } else if (cameraMode === 'free') {
      Cesium.Transforms.eastNorthUpToFixedFrame(
        this._scratchVec,
        Cesium.Ellipsoid.WGS84,
        this._enuFrame,
      );
      this._hprRange.heading = Cesium.Math.toRadians(freeCam.azimuthDeg);
      this._hprRange.pitch = -Cesium.Math.toRadians(Math.max(2, Math.min(85, freeCam.elevationDeg)));
      this._hprRange.range = freeCam.distanceM;
      camera.lookAtTransform(this._enuFrame, this._hprRange);
    } else {
      camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
      Cesium.Matrix4.multiplyByPoint(
        this._aircraftFrame,
        this._cockpitLocal,
        this._cockpitWorld,
      );
      camera.setView({
        destination: this._cockpitWorld,
        orientation: {
          heading: Cesium.Math.toRadians(flight.headingDeg),
          pitch: cesiumPitch,
          roll: cesiumRoll,
        },
      });
    }

    // Flat runway contact shadow
    this._hpr.heading = cesiumHeading;
    this._hpr.pitch = 0;
    this._hpr.roll = 0;
    Cesium.Transforms.headingPitchRollToFixedFrame(
      this._groundPos,
      this._hpr,
      Cesium.Ellipsoid.WGS84,
      Cesium.Transforms.eastNorthUpToFixedFrame,
      this._shadowFrame,
    );

    if (this.shadowPrimitive && this.shadowMaterial) {
      const shadowVisible = !isCockpit && aglM < 180;
      this.shadowPrimitive.show = shadowVisible;
      if (shadowVisible) {
        const s = 1 + aglM * 0.011;
        Cesium.Matrix4.fromScale(new Cesium.Cartesian3(s, s, 1), this._shadowScale);
        Cesium.Matrix4.multiply(
          this._shadowFrame,
          this._shadowScale,
          this.shadowPrimitive.modelMatrix,
        );
        const fade = Math.max(0, 1 - aglM / 180);
        const alpha = (flight.onGround ? 0.68 : 0.56) * fade * fade;
        (this.shadowMaterial.uniforms.color as Cesium.Color).alpha = alpha;
      }
    }

    // Keep sun locked to local solar noon in Day mode so moving across timezones stays consistent
    if (this.timeOfDay === 'day') {
      this.lockSolarNoon(flight.lng);
    }

    // Drifting clouds (tinted for Day / Dusk / Night)
    this.cloudBillboards.show = cloudsEnabled;
    if (cloudsEnabled) {
      const hdgRad = flight.headingDeg * DEG_TO_RAD;
      const moveNorth = Math.cos(hdgRad) * flight.groundSpeedMs * clampedDt;
      const moveEast = Math.sin(hdgRad) * flight.groundSpeedMs * clampedDt;
      const windEast = Math.sin((wind.directionDeg + 180) * DEG_TO_RAD) * wind.speedKt * 0.5144 * clampedDt;
      const windNorth = Math.cos((wind.directionDeg + 180) * DEG_TO_RAD) * wind.speedKt * 0.5144 * clampedDt;

      Cesium.Transforms.eastNorthUpToFixedFrame(
        this._groundPos,
        Cesium.Ellipsoid.WGS84,
        this._enuFrame,
      );

      const cloudTint =
        this.timeOfDay === 'night'
          ? Cesium.Color.fromCssColorString('#1a253d').withAlpha(0.24)
          : this.timeOfDay === 'dusk'
            ? Cesium.Color.fromCssColorString('#d9a98e').withAlpha(0.32)
            : Cesium.Color.fromAlpha(Cesium.Color.WHITE, 0.36);

      for (const c of this.clouds) {
        c.eastM += windEast - moveEast;
        c.northM += windNorth - moveNorth;
        if (c.eastM > 4500) c.eastM -= 9000;
        if (c.eastM < -4500) c.eastM += 9000;
        if (c.northM > 4500) c.northM -= 9000;
        if (c.northM < -4500) c.northM += 9000;

        this._tmpShift.x = c.eastM;
        this._tmpShift.y = c.northM;
        this._tmpShift.z = c.heightM;
        Cesium.Matrix4.multiplyByPoint(this._enuFrame, this._tmpShift, this._scratchVec);
        c.billboard.position = Cesium.Cartesian3.clone(this._scratchVec, c.billboard.position);
        c.billboard.color = cloudTint;
      }
    }

    this.viewer.scene.fog.density = Math.max(0.000045, 0.00014 - aglM * 0.00000003);
  }

  public dispose(): void {
    this.disposed = true;
    try {
      this.viewer.destroy();
    } catch {
      // Ignore teardown errors if WebGL context already lost
    }
    this.cleanAsset?.revoke();
    this.cleanAsset = null;
  }
}
