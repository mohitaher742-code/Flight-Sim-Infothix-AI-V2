import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AIRCRAFT_SPEC } from '../data/airports';
import { buildWingFlexRig } from './wingFlexRig';

/**
 * Materials belonging to the Lufthansa livery / logos / decals / stripes.
 * Hiding flat decal meshes and repainting structural livery surfaces to clean
 * neutral satin aircraft grey-white removes 100% of branding with zero holes.
 */
const LIVERY_DECAL_HIDE = new Set([
  'material_38', // vertical tail crane emblem
  'material_14', // blue tail band decal
  'material_13', // red registration/flag decal
  'aviso', // small red warning decal
  'material_3', // yellow/gold accent decal
  'Color_F03_1', // transparent helper overlay
  'Color_C07',
  'Color_K07_3',
  'Color_K07_2',
]);

const LIVERY_REPAINT = new Set([
  'Color_I08', // Lufthansa navy blue tail, text & sharklets
  '0020_Red_1', // red livery stripes/accents
  'material_46', // red fuselage emblem
  '0046_Gold', // gold livery accents
  'material', // pure bright white base -> satin light aircraft grey
  'material_16', // default white skin -> satin light aircraft grey
  'Color_003_2',
]);

/**
 * Pure existing wheel/tire/rim/hubcap materials ONLY — zero added geometry.
 * Every vertex belonging to these materials lies strictly on the cylindrical nose,
 * left main, or right main wheels of the existing A320-271N model.
 */
const WHEEL_SPIN_MATERIALS = new Set([
  'material_1',
  'material_2',
  'material_4',
  'Metal_Aluminum_Anodized_4',
  'material_12',
  'Metal_Aluminum_Anodized_5',
  'A320_landing_gear_tire',
  'material_8',
  'material_41', // nose wheel axle hub cap
  'material_20', // nose wheel axle hub cap
]);

/** Raw Sketchfab materials that contain landing gear struts strictly inside the wheel-well box */
const STRUT_CANDIDATE_MATERIALS = new Set([
  'Lisanne_Caulk3',
  '0131_Silver',
  '0133_Gray',
  '0136_Charcoal_1',
  'Color_009',
  'material_16',
  'landinglight1',
]);

/** Pure existing A320 engine fan blade & spinner materials (zero stationary inlet walls) */
const A320_FAN_MATERIALS = new Set([
  'Color_L06_1', // twisted fan blades
  'Color_007', // flat fan backplate disc
  'Color_009', // spinner cone & blade hub (restricted r < 39.5, y >= 463)
  'material_16', // spinner tip cap (restricted r < 12, y in [462, 466])
]);

type FanZone = 'body' | 'fanL' | 'fanR';

function classifyA320FanTriangle(
  cx: number,
  cy: number,
  cz: number,
  matName: string,
): FanZone {
  const rL = Math.hypot(cx - 473.25, cz - 66.82);
  const rR = Math.hypot(cx - 937.03, cz - 66.82);
  const side: FanZone | null = rL < rR ? 'fanL' : 'fanR';
  const r = Math.min(rL, rR);

  if (matName === 'Color_L06_1') {
    return r < 43 && cy >= 455 && cy <= 484 ? side : 'body';
  }
  if (matName === 'Color_007') {
    return r < 43 && cy >= 474 && cy <= 482 ? side : 'body';
  }
  if (matName === 'Color_009') {
    return r < 39.5 && cy >= 463 && cy <= 486 ? side : 'body';
  }
  if (matName === 'material_16') {
    return r < 12 && cy >= 462 && cy <= 466 ? side : 'body';
  }
  return 'body';
}

function splitFanGeometry(
  geom: THREE.BufferGeometry,
  classifier: (cx: number, cy: number, cz: number) => FanZone,
): Record<FanZone, THREE.BufferGeometry | null> {
  const posAttr = geom.getAttribute('position');
  const normAttr = geom.getAttribute('normal');
  const uvAttr = geom.getAttribute('uv');
  const index = geom.getIndex();

  const buckets: Record<FanZone, { pos: number[]; norm: number[]; uv: number[] }> = {
    body: { pos: [], norm: [], uv: [] },
    fanL: { pos: [], norm: [], uv: [] },
    fanR: { pos: [], norm: [], uv: [] },
  };

  const triCount = index ? Math.floor(index.count / 3) : Math.floor(posAttr.count / 3);
  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    const cx = (posAttr.getX(i0) + posAttr.getX(i1) + posAttr.getX(i2)) / 3;
    const cy = (posAttr.getY(i0) + posAttr.getY(i1) + posAttr.getY(i2)) / 3;
    const cz = (posAttr.getZ(i0) + posAttr.getZ(i1) + posAttr.getZ(i2)) / 3;

    const b = buckets[classifier(cx, cy, cz)];
    for (const vi of [i0, i1, i2]) {
      b.pos.push(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
      if (normAttr) b.norm.push(normAttr.getX(vi), normAttr.getY(vi), normAttr.getZ(vi));
      if (uvAttr) b.uv.push(uvAttr.getX(vi), uvAttr.getY(vi));
    }
  }

  const out: Record<FanZone, THREE.BufferGeometry | null> = {
    body: null,
    fanL: null,
    fanR: null,
  };
  for (const zone of ['body', 'fanL', 'fanR'] as const) {
    const b = buckets[zone];
    if (b.pos.length === 0) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    if (b.norm.length > 0) g.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
    else g.computeVertexNormals();
    if (b.uv.length > 0) g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    out[zone] = g;
  }
  return out;
}

type Zone = 'body' | 'nose' | 'left' | 'right';

function classifyWheelTriangle(x: number, y: number): Zone {
  if (y < 320) return 'nose';
  if (x < 680) return 'left';
  if (x > 730) return 'right';
  return 'body';
}

function classifyStrutTriangle(x: number, y: number, z: number): Zone {
  if (z < 74 && x > 684 && x < 726 && y > 180 && y < 232) return 'nose';
  if (z < 78 && x > 522 && x < 592 && y > 666 && y < 738) return 'left';
  if (z < 78 && x > 818 && x < 888 && y > 666 && y < 738) return 'right';
  return 'body';
}

function splitGeometry(
  geom: THREE.BufferGeometry,
  classifier: (cx: number, cy: number, cz: number) => Zone,
): Record<Zone, THREE.BufferGeometry | null> {
  const posAttr = geom.getAttribute('position');
  const normAttr = geom.getAttribute('normal');
  const uvAttr = geom.getAttribute('uv');
  const index = geom.getIndex();

  const buckets: Record<Zone, { pos: number[]; norm: number[]; uv: number[] }> = {
    body: { pos: [], norm: [], uv: [] },
    nose: { pos: [], norm: [], uv: [] },
    left: { pos: [], norm: [], uv: [] },
    right: { pos: [], norm: [], uv: [] },
  };

  const triCount = index ? Math.floor(index.count / 3) : Math.floor(posAttr.count / 3);
  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    const cx = (posAttr.getX(i0) + posAttr.getX(i1) + posAttr.getX(i2)) / 3;
    const cy = (posAttr.getY(i0) + posAttr.getY(i1) + posAttr.getY(i2)) / 3;
    const cz = (posAttr.getZ(i0) + posAttr.getZ(i1) + posAttr.getZ(i2)) / 3;

    const zone = classifier(cx, cy, cz);
    const b = buckets[zone];
    const verts = [i0, i1, i2];
    for (const vi of verts) {
      b.pos.push(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
      if (normAttr) b.norm.push(normAttr.getX(vi), normAttr.getY(vi), normAttr.getZ(vi));
      if (uvAttr) b.uv.push(uvAttr.getX(vi), uvAttr.getY(vi));
    }
  }

  const out: Record<Zone, THREE.BufferGeometry | null> = {
    body: null,
    nose: null,
    left: null,
    right: null,
  };
  for (const zone of ['body', 'nose', 'left', 'right'] as Zone[]) {
    const b = buckets[zone];
    if (b.pos.length === 0) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    if (b.norm.length > 0) g.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
    else g.computeVertexNormals();
    if (b.uv.length > 0) g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    out[zone] = g;
  }
  return out;
}

function expandBoxFromPositions(box: THREE.Box3, geom: THREE.BufferGeometry): void {
  const posAttr = geom.getAttribute('position');
  for (let i = 0; i < posAttr.count; i++) {
    box.expandByPoint(
      new THREE.Vector3(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)),
    );
  }
}

export interface CleanA320Asset {
  /** Binary GLB object URL ready for Cesium.Model.fromGltfAsync */
  url: string;
  /** Bounds in Cesium local aircraft coordinates (+X nose, +Y left wing, +Z up; tire bottom Z = 0) */
  halfLengthM: number;
  halfSpanM: number;
  heightM: number;
  /** Real scaled radii in meters of the existing nose and main wheels for accurate spin speed */
  noseWheelRadiusM: number;
  mainWheelRadiusM: number;
  /** Raw model-space upward lift applied during gear retraction so gear tucks cleanly in belly */
  gearLiftNoseRaw: number;
  gearLiftMainRaw: number;
  /** Number of nested spanwise wing-flex nodes (`WingLeft0..N-1`, `WingRight0..N-1`) */
  wingStationCount: number;
  /** Cockpit camera eye position in Cesium local aircraft coordinates [x, y, z] */
  cockpitOffset: [number, number, number];
  /** Release the Blob URL when disposing the Cesium viewer */
  revoke: () => void;
}

/**
 * Pure-memory GLB processor (zero extra WebGL context, zero added geometry):
 * 1. Loads `/models/lufthansa_airbus_a320-271n.glb` with GLTFLoader.
 * 2. Strips all wireframe line segments (`LineSegments` / `edge_color*`).
 * 3. Strips all Lufthansa livery decals & repaints structural livery to matte-satin grey-white.
 * 4. Builds 3 pivoted gear retraction groups (`GearNose`, `GearLeft`, `GearRight`) with
 *    axle-centered spinning wheel child groups (`WheelNose`, `WheelLeft`, `WheelRight`) so
 *    both slow hydraulic retraction AND smooth runway wheel rotation work seamlessly together!
 * 5. Normalizes scale to 37.57m, orients nose along +X (up +Y, right +Z) for CesiumJS
 *    `forwardAxis: Axis.X, upAxis: Axis.Y`, and shifts Y so tire bottoms rest at EXACT y = 0.000m.
 */
export function buildCleanA320Glb(onProgress?: (pct: number) => void): Promise<CleanA320Asset> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      AIRCRAFT_SPEC.modelUrl,
      (gltf) => {
        try {
          onProgress?.(78);
          const raw = gltf.scene;

          const cleanFuselageColor = new THREE.Color('#c8cfd8');
          const cleanWingGray = new THREE.Color('#aeb6c2');

          // 1. Strip ALL wireframe/edge line segments and pure livery decal meshes
          const toRemove: THREE.Object3D[] = [];
          const meshList: THREE.Mesh[] = [];
          raw.traverse((child) => {
            const isLine =
              child instanceof THREE.Line ||
              child instanceof THREE.LineSegments ||
              child instanceof THREE.LineLoop;
            if (isLine) {
              toRemove.push(child);
              return;
            }
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
              const matName = mat?.name ?? '';
              if (matName.startsWith('edge_color') || LIVERY_DECAL_HIDE.has(matName)) {
                toRemove.push(mesh);
                return;
              }
              meshList.push(mesh);
            }
          });
          for (const obj of toRemove) {
            obj.parent?.remove(obj);
            if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
          }

          // Compute normalized bounding box from cleaned geometry
          raw.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(raw);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const maxHorizontal = Math.max(size.x, size.z);
          const scale = maxHorizontal > 0 ? AIRCRAFT_SPEC.lengthM / maxHorizontal : 0.0253;

          const disposableMats: THREE.Material[] = [];

          // 2. Tune PBR materials for realistic natural outdoor lighting (no plastic shine)
          const tuneMaterial = (mat: THREE.Material): THREE.Material => {
            const std = mat.clone() as THREE.MeshStandardMaterial;
            const name = mat.name ?? '';
            disposableMats.push(std);

            const isGlass = name.includes('Glass') || name.includes('landinglight');
            const isTire = name.includes('tire') || name === 'Color_009' || name === 'material_8';
            const isBareMetal = name.includes('Metal_Aluminum') || name.includes('Engine_Cones');

            if (LIVERY_REPAINT.has(name)) {
              std.color.copy(cleanFuselageColor);
              std.map = null;
              std.roughness = 0.68;
              std.metalness = 0.04;
            } else if (name === '0131_Silver' || name === '0131_Silver_3' || name === '0131_Silver_6') {
              std.color.copy(cleanWingGray);
              std.roughness = 0.6;
              std.metalness = 0.12;
            } else if (isTire) {
              std.roughness = 0.94;
              std.metalness = 0.02;
            } else if (isGlass) {
              std.roughness = 0.16;
              std.metalness = 0.22;
            } else if (isBareMetal) {
              std.roughness = 0.4;
              std.metalness = 0.6;
            } else if (std.isMeshStandardMaterial) {
              if (!std.map && std.color) {
                const lum = 0.2126 * std.color.r + 0.7152 * std.color.g + 0.0722 * std.color.b;
                if (lum > 0.78) {
                  std.color.multiplyScalar(0.76);
                }
              }
              std.roughness = Math.max(std.roughness ?? 0.64, 0.62);
              std.metalness = Math.min(std.metalness ?? 0.04, 0.14);
            }

            std.needsUpdate = true;
            return std;
          };

          // 3. Build 3 pivoted gear retraction assemblies (`GearNose`, `GearLeft`, `GearRight`)
          //    and nest axle-centered spinning wheel groups inside each gear assembly!
          const gearPivotsRaw: Record<'nose' | 'left' | 'right', THREE.Vector3> = {
            nose: new THREE.Vector3(705.2, 206, 72),
            left: new THREE.Vector3(562, 700, 76),
            right: new THREE.Vector3(848, 700, 76),
          };
          const gearHolders: Record<'nose' | 'left' | 'right', THREE.Group> = {
            nose: new THREE.Group(),
            left: new THREE.Group(),
            right: new THREE.Group(),
          };
          gearHolders.nose.name = 'GearNose';
          gearHolders.left.name = 'GearLeft';
          gearHolders.right.name = 'GearRight';
          gearHolders.nose.position.copy(gearPivotsRaw.nose);
          gearHolders.left.position.copy(gearPivotsRaw.left);
          gearHolders.right.position.copy(gearPivotsRaw.right);

          const pendingWheelParts: Record<'nose' | 'left' | 'right', { geom: THREE.BufferGeometry; mat: THREE.Material }[]> = {
            nose: [],
            left: [],
            right: [],
          };
          const wheelBoxes: Record<'nose' | 'left' | 'right', THREE.Box3> = {
            nose: new THREE.Box3(),
            left: new THREE.Box3(),
            right: new THREE.Box3(),
          };

          for (const mesh of meshList) {
            const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
            const matName = origMat?.name ?? '';
            const tunedMat = tuneMaterial(origMat);
            mesh.material = tunedMat;

            if (WHEEL_SPIN_MATERIALS.has(matName)) {
              const split = splitGeometry(mesh.geometry, (cx, cy) => classifyWheelTriangle(cx, cy));
              if (!split.nose && !split.left && !split.right) continue;

              for (const zone of ['nose', 'left', 'right'] as const) {
                const g = split[zone];
                if (!g) continue;
                expandBoxFromPositions(wheelBoxes[zone], g);
                pendingWheelParts[zone].push({ geom: g, mat: tunedMat });
              }

              if (split.body) {
                mesh.geometry.dispose();
                mesh.geometry = split.body;
              } else {
                mesh.parent?.remove(mesh);
                mesh.geometry.dispose();
              }
              continue;
            }

            if (STRUT_CANDIDATE_MATERIALS.has(matName)) {
              const split = splitGeometry(mesh.geometry, classifyStrutTriangle);
              if (!split.nose && !split.left && !split.right) continue;

              for (const zone of ['nose', 'left', 'right'] as const) {
                const g = split[zone];
                if (!g) continue;
                const p = gearPivotsRaw[zone];
                g.translate(-p.x, -p.y, -p.z);
                gearHolders[zone].add(new THREE.Mesh(g, tunedMat));
              }

              if (split.body) {
                mesh.geometry.dispose();
                mesh.geometry = split.body;
              } else {
                mesh.parent?.remove(mesh);
                mesh.geometry.dispose();
              }
            }
          }

          // Nest each axle-centered wheel group inside its corresponding retracting gear strut group
          const attachWheelToGear = (zone: 'nose' | 'left' | 'right', wheelName: string): number => {
            const b = wheelBoxes[zone];
            const parts = pendingWheelParts[zone];
            if (b.isEmpty() || parts.length === 0) return zone === 'nose' ? 0.39 : 0.65;

            const c = new THREE.Vector3();
            const s = new THREE.Vector3();
            b.getCenter(c);
            b.getSize(s);

            const wheelGroup = new THREE.Group();
            wheelGroup.name = wheelName;

            for (const p of parts) {
              p.geom.translate(-c.x, -c.y, -c.z);
              wheelGroup.add(new THREE.Mesh(p.geom, p.mat));
            }

            if (zone === 'nose') {
              // Dedicated vertical-axis steering pivot nested inside GearNose so wheels
              // steer slowly around UNIT_Z while spinning around UNIT_X and retracting together.
              const steerGroup = new THREE.Group();
              steerGroup.name = 'NoseSteer';
              steerGroup.position.copy(c).sub(gearPivotsRaw.nose);
              wheelGroup.position.set(0, 0, 0);
              steerGroup.add(wheelGroup);
              gearHolders.nose.add(steerGroup);
            } else {
              // Offset relative to parent gear hinge pivot so resting world vertex positions match GLB exactly
              wheelGroup.position.copy(c).sub(gearPivotsRaw[zone]);
              gearHolders[zone].add(wheelGroup);
            }

            const rawRadius = Math.max(s.y, s.z) * 0.5;
            return Math.max(0.25, rawRadius * scale);
          };

          const noseWheelRadiusM = attachWheelToGear('nose', 'WheelNose');
          const leftWheelRadiusM = attachWheelToGear('left', 'WheelLeft');
          const rightWheelRadiusM = attachWheelToGear('right', 'WheelRight');
          const mainWheelRadiusM = (leftWheelRadiusM + rightWheelRadiusM) * 0.5;

          const gearParent = meshList.find((m) => m.parent)?.parent ?? raw;
          gearParent.add(gearHolders.nose);
          gearParent.add(gearHolders.left);
          gearParent.add(gearHolders.right);

          // 3a. Extract existing left & right engine fan blades + spinner cones into
          //     axis-centered groups (`EngineFanLeft`, `EngineFanRight`) that spin around UNIT_Y.
          const fanCentersRaw: Record<'fanL' | 'fanR', THREE.Vector3> = {
            fanL: new THREE.Vector3(473.25, 467.42, 66.82),
            fanR: new THREE.Vector3(937.03, 467.42, 66.82),
          };
          const fanHolders: Record<'fanL' | 'fanR', THREE.Group> = {
            fanL: new THREE.Group(),
            fanR: new THREE.Group(),
          };
          fanHolders.fanL.name = 'EngineFanLeft';
          fanHolders.fanR.name = 'EngineFanRight';
          fanHolders.fanL.position.copy(fanCentersRaw.fanL);
          fanHolders.fanR.position.copy(fanCentersRaw.fanR);

          for (const mesh of meshList) {
            if (!mesh.parent) continue;
            const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
            const matName = mat?.name ?? '';
            if (!A320_FAN_MATERIALS.has(matName)) continue;

            const split = splitFanGeometry(mesh.geometry, (cx, cy, cz) =>
              classifyA320FanTriangle(cx, cy, cz, matName),
            );
            if (!split.fanL && !split.fanR) continue;

            for (const side of ['fanL', 'fanR'] as const) {
              const g = split[side];
              if (!g) continue;
              const p = fanCentersRaw[side];
              g.translate(-p.x, -p.y, -p.z);
              fanHolders[side].add(new THREE.Mesh(g, mesh.material));
            }

            if (split.body) {
              mesh.geometry.dispose();
              mesh.geometry = split.body;
            } else {
              mesh.parent.remove(mesh);
              mesh.geometry.dispose();
            }
          }
          if (fanHolders.fanL.children.length > 0) gearParent.add(fanHolders.fanL);
          if (fanHolders.fanR.children.length > 0) gearParent.add(fanHolders.fanR);

          // 3b. Watertight hierarchical wing-flex rig outboard of engines (dx > 290, excludes tail)
          const wingRig = buildWingFlexRig(meshList, gearParent, {
            centerX: 705.2,
            yMin: 540,
            yMax: 1020,
            leftPrefix: 'WingLeft',
            rightPrefix: 'WingRight',
            stations: [
              { dx: 290, avgY: 705.3, avgZ: 139.5 },
              { dx: 395, avgY: 711.0, avgZ: 140.8 },
              { dx: 500, avgY: 782.4, avgZ: 149.6 },
              { dx: 605, avgY: 824.2, avgZ: 154.3 },
            ],
          });

          // 4. Normalize scale, center XZ, orient nose along +X (right +Z, up +Y),
          //    and shift Y so extended tire bottoms sit EXACTLY on y = 0.000m.
          raw.scale.setScalar(scale);
          raw.position.set(-center.x * scale, -center.y * scale, -center.z * scale);

          const orientPivot = new THREE.Group();
          orientPivot.name = 'AircraftOrientPivot';
          // Raw Sketchfab nose after Node 0 points along +Z -> rotate +PI/2 around Y to point +X
          orientPivot.rotation.set(0, Math.PI / 2, 0);
          orientPivot.add(raw);

          const exportRoot = new THREE.Group();
          exportRoot.name = 'CleanA320Root';
          exportRoot.add(orientPivot);
          exportRoot.updateMatrixWorld(true);

          const normBox = new THREE.Box3().setFromObject(exportRoot);
          orientPivot.position.y -= normBox.min.y;
          exportRoot.updateMatrixWorld(true);

          const finalBox = new THREE.Box3().setFromObject(exportRoot);
          const halfLengthM = Math.max(15, (finalBox.max.x - finalBox.min.x) * 0.5);
          const halfSpanM = Math.max(14, (finalBox.max.z - finalBox.min.z) * 0.5);
          const heightM = Math.max(8, finalBox.max.y - finalBox.min.y);

          onProgress?.(88);

          const exporter = new GLTFExporter();
          exporter.parse(
            exportRoot,
            (result) => {
              exportRoot.traverse((obj) => {
                if ((obj as THREE.Mesh).isMesh) {
                  (obj as THREE.Mesh).geometry?.dispose();
                }
              });
              for (const m of disposableMats) m.dispose();

              if (!(result instanceof ArrayBuffer)) {
                reject(new Error('Expected binary GLB output from GLTFExporter'));
                return;
              }
              const blob = new Blob([result], { type: 'model/gltf-binary' });
              const url = URL.createObjectURL(blob);
              onProgress?.(95);
              resolve({
                url,
                halfLengthM,
                halfSpanM,
                heightM,
                noseWheelRadiusM,
                mainWheelRadiusM,
                gearLiftNoseRaw: 18,
                gearLiftMainRaw: 20,
                wingStationCount: wingRig.stationCount,
                cockpitOffset: AIRCRAFT_SPEC.cockpitOffset,
                revoke: () => URL.revokeObjectURL(url),
              });
            },
            (err) => {
              reject(err instanceof Error ? err : new Error('Failed to export cleaned A320 GLB'));
            },
            {
              binary: true,
              onlyVisible: true,
              embedImages: true,
            },
          );
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Failed to process A320 model'));
        }
      },
      (xhr) => {
        if (xhr.total > 0 && onProgress) {
          onProgress(Math.min(75, Math.round((xhr.loaded / xhr.total) * 75)));
        }
      },
      (err) => {
        reject(err instanceof Error ? err : new Error('Failed to load A320-271N GLB'));
      },
    );
  });
}
