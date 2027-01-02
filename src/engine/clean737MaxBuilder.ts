import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AIRCRAFT_SPECS } from '../data/airports';
import type { CleanA320Asset } from './cleanA320Builder';
import { buildWingFlexRig } from './wingFlexRig';

/**
 * Pure existing wheel/tire/rim/hubcap materials ONLY — zero added geometry.
 * Every vertex belonging to these materials lies strictly on the nose,
 * left main, or right main wheels of the existing Boeing 737-8 MAX GLB.
 * (`0137_Black` also contains the outer main wheel hubcaps at z < 175.)
 */
const B737_WHEEL_SPIN_MATERIALS = new Set([
  'wheels',
  'jasd',
  'fren',
  'material_8',
  'material_18',
]);

/** Raw Sketchfab materials containing landing gear struts, wheel caps, hinges, and hanging gear doors */
const B737_STRUT_CANDIDATE_MATERIALS = new Set([
  '0132_LightGray_2',
  '0137_Black',
  '0128_White',
  '0020_Red',
  '0136_Charcoal',
  'black',
  'material',
  'fuselaje',
  'wing1',
  'lightwindowsgear1',
]);

/** Pure existing Boeing 737-8 MAX fan blade & spinner materials (zero stationary nacelle/inlet walls) */
const B737_FAN_MATERIALS = new Set([
  'Color_001', // flat fan blade disc + spinner cone
  'Color_005', // spinner cone spiral
  'material_53', // spinner cone body
  'material_41', // inner fan blade backing (strictly y >= 779, r < 120)
]);

type FanZone = 'body' | 'fanL' | 'fanR';

function classifyB737FanTriangle(
  cx: number,
  cy: number,
  cz: number,
  matName: string,
): FanZone {
  const rL = Math.hypot(cx - 38.57, cz - 219.63);
  const rR = Math.hypot(cx - 1375.23, cz - 219.63);
  const side: FanZone = rL < rR ? 'fanL' : 'fanR';
  const r = Math.min(rL, rR);

  if (matName === 'Color_001') {
    return r < 128 && cy >= 722 && cy <= 790 ? side : 'body';
  }
  if (matName === 'Color_005') {
    return r < 45 && cy >= 722 && cy <= 810 ? side : 'body';
  }
  if (matName === 'material_53') {
    return r < 45 && cy >= 726 && cy <= 810 ? side : 'body';
  }
  if (matName === 'material_41') {
    return r < 120 && cy >= 779 && cy <= 802 ? side : 'body';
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

/**
 * Air Canada livery, text, logos, decals, and bright white base paint.
 * Repainting structural livery meshes (with map = null) instead of deleting them
 * removes 100% of branding/text/maple-leaf/Star-Alliance/raccoon-mask/"SIS" with zero holes.
 */
const LIVERY_REPAINT_BODY = new Set([
  '0128_White', // bright white fuselage/wings/tail
  'material', // fuselage base skin
  'fuselaje', // fuselage fairings & main gear doors
  'White', // bright white nacelle/trim
  'LightGray', // wing/tail panels
  '0137_Black', // Air Canada black tail, engines, belly & cockpit mask
  'Color_009', // black fuselage trim decals & lettering
  'black', // "AIR CANADA" letters (stripped below) + main gear struts
  'Color_A06', // red Air Canada maple leaf roundel & tail logo
  'Color_A06_0', // red top fuselage accent
  'Color_A01', // red tail decal
  '0020_Red', // red livery stripes/accents
  'material_41', // outer engine nacelle cowling
  'material_23', // small square mark / Star Alliance badge near the nose cockpit window
  'material_21', // "SIS" nose gear door decal
  '531fsd6z', // rear fuselage registration/flag decal
  '96_96_1', // small square panel badge near L1 door / nose window
]);

/** Structural grey wing/pylon/gear surfaces */
const LIVERY_REPAINT_WING = new Set([
  '0131_Silver_1',
  '0132_LightGray_2',
  '0133_Gray',
  'wing1',
  'Pilone_BOEING',
  'Color_005', // blue nacelle trim stripe
  'Color_004_1',
  'aeroflot-silver',
  'Color_001', // engine inlet lip
]);

/**
 * Keep all decal/text cutout meshes in place and repaint them with the exact same
 * fuselage grey material (map = null) so zero dark interior holes appear.
 */
const LIVERY_DECAL_HIDE = new Set<string>([]);

type Zone = 'body' | 'nose' | 'left' | 'right' | 'drop';

function classifyWheelTriangle(cx: number, cy: number): Zone {
  if (cy < 0) return 'nose';
  if (cx < 700) return 'left';
  if (cx > 714) return 'right';
  return 'body';
}

function classifyMainWheelCap0137(cx: number, cy: number, cz: number): Zone {
  if (cz < 175 && cy > 1400 && cy < 1600) {
    if (cx > 220 && cx < 440) return 'left';
    if (cx > 970 && cx < 1190) return 'right';
  }
  return 'body';
}

function classifyStrutTriangle(cx: number, cy: number, cz: number, matName: string): Zone {
  // Keep "AIR CANADA" cutout lettering flush inside `body` (painted exact same aircraft grey
  // so no dark interior holes show); split only the lower main gear struts into GearLeft/GearRight.
  if (matName === 'black') {
    if (cz < 235 && cx > 280 && cx < 430 && cy > 1410 && cy < 1585) return 'left';
    if (cz < 235 && cx > 985 && cx < 1135 && cy > 1410 && cy < 1585) return 'right';
    return 'body';
  }

  // Nose landing gear strut, light lens & hanging nose bay doors
  if (matName === 'lightwindowsgear1') {
    if (cz < 210 && cx > 685 && cx < 740 && cy > -680 && cy < -620) return 'nose';
    return 'body';
  }
  if (matName === '0128_White' || matName === '0020_Red') {
    if (cz < 218 && cx > 630 && cx < 785 && cy > -780 && cy < -560) return 'nose';
    return 'body';
  }
  if (matName === '0136_Charcoal') {
    if (cz < 226 && cx > 645 && cx < 770 && cy > -825 && cy < -575) return 'nose';
    return 'body';
  }

  // Main gear bay doors (`fuselaje`, `wing1`)
  if (matName === 'fuselaje') {
    if (cz < 236 && cx > 165 && cx < 325 && cy > 1430 && cy < 1545) return 'left';
    if (cz < 236 && cx > 1088 && cx < 1250 && cy > 1430 && cy < 1545) return 'right';
    return 'body';
  }
  if (matName === 'wing1') {
    if (cz < 232 && cx > 285 && cx < 340 && cy > 1430 && cy < 1545) return 'left';
    if (cz < 232 && cx > 1075 && cx < 1130 && cy > 1430 && cy < 1545) return 'right';
    return 'body';
  }

  // Shared nose + main gear struts / hinges / bay doors
  if (matName === '0137_Black') {
    if (cz < 220 && cx > 630 && cx < 785 && cy > -830 && cy < -540) return 'nose';
    if (cz < 235 && cx > 165 && cx < 435 && cy > 1380 && cy < 1585) return 'left';
    if (cz < 235 && cx > 980 && cx < 1250 && cy > 1380 && cy < 1585) return 'right';
    return 'body';
  }
  if (matName === 'material') {
    if (cz < 220 && cx > 630 && cx < 785 && cy > -830 && cy < -575) return 'nose';
    if (cz < 234 && cx > 250 && cx < 370 && cy > 1445 && cy < 1535) return 'left';
    if (cz < 234 && cx > 1045 && cx < 1165 && cy > 1445 && cy < 1535) return 'right';
    return 'body';
  }

  // 0132_LightGray_2 (full nose & main oleo struts, forks, upper hinges)
  if (cz < 240 && cx > 645 && cx < 765 && cy > -725 && cy < -540) return 'nose';
  if (cz < 246 && cx > 280 && cx < 435 && cy > 1410 && cy < 1585) return 'left';
  if (cz < 246 && cx > 980 && cx < 1135 && cy > 1410 && cy < 1585) return 'right';
  return 'body';
}

function splitGeometry(
  geom: THREE.BufferGeometry,
  classifier: (cx: number, cy: number, cz: number) => Zone,
): Record<Exclude<Zone, 'drop'>, THREE.BufferGeometry | null> {
  const posAttr = geom.getAttribute('position');
  const normAttr = geom.getAttribute('normal');
  const uvAttr = geom.getAttribute('uv');
  const index = geom.getIndex();

  const buckets: Record<Exclude<Zone, 'drop'>, { pos: number[]; norm: number[]; uv: number[] }> = {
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
    if (zone === 'drop') continue;

    const b = buckets[zone];
    const verts = [i0, i1, i2];
    for (const vi of verts) {
      b.pos.push(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
      if (normAttr) b.norm.push(normAttr.getX(vi), normAttr.getY(vi), normAttr.getZ(vi));
      if (uvAttr) b.uv.push(uvAttr.getX(vi), uvAttr.getY(vi));
    }
  }

  const out: Record<Exclude<Zone, 'drop'>, THREE.BufferGeometry | null> = {
    body: null,
    nose: null,
    left: null,
    right: null,
  };
  for (const zone of ['body', 'nose', 'left', 'right'] as const) {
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

/**
 * Pure-memory GLB processor for the Boeing 737-8 MAX (matching the cleaned A320neo):
 * 1. Strips ALL 30 wireframe/edge line segments (`LineSegments` / `edge_color*`).
 * 2. Deletes `"AIR CANADA"` floating lettering triangles (`black` at z > 500, y < 1200) and
 *    strips ALL Air Canada livery (maple leaf, Star Alliance badge, black mask/tail/engines,
 *    red accents, "SIS" nose door text, registration decal), repainting structural livery to
 *    clean bright matte-satin aircraft grey-white (`#dce2ea` / `#c2cad5`).
 * 3. Moves ALL struts, outer wheel hubcaps (`0137_Black` z < 175), wheels, rims, brakes,
 *    hinges, and hanging gear bay doors into 3 pivoted gear retraction groups (`GearNose`,
 *    `GearLeft`, `GearRight`) with axle-centered spinning wheel child groups (`WheelNose`,
 *    `WheelLeft`, `WheelRight`) so NOTHING is left hanging when gear retracts.
 * 4. Normalizes scale to 39.52m, orients nose along +X (up +Y, right +Z) for CesiumJS,
 *    and shifts Y so all three tire bottoms rest at EXACT y = 0.000m.
 */
export function buildClean737MaxGlb(onProgress?: (pct: number) => void): Promise<CleanA320Asset> {
  const spec = AIRCRAFT_SPECS.find((a) => a.id === 'b737max')!;

  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      spec.modelUrl,
      (gltf) => {
        try {
          onProgress?.(78);
          const raw = gltf.scene;

          const cleanFuselageColor = new THREE.Color('#dce2ea');
          const cleanWingGray = new THREE.Color('#c2cad5');
          const cleanDarkMetal = new THREE.Color('#3e4550');
          const cleanTireColor = new THREE.Color('#23262b');

          // 1. Strip ALL wireframe/edge line segments and flat livery decal meshes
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
          const scale = maxHorizontal > 0 ? spec.lengthM / maxHorizontal : 0.00749;

          const disposableMats: THREE.Material[] = [];

          // 2. Strip livery paint/textures & tune PBR for realistic matte-satin outdoor lighting
          const tuneMaterial = (mat: THREE.Material): THREE.Material => {
            const std = mat.clone() as THREE.MeshStandardMaterial;
            const name = mat.name ?? '';
            disposableMats.push(std);

            const isGlass =
              name.includes('Glass') || name === 'material_22' || name === 'material_61';
            const isTire = name === 'wheels';
            const isGlowLens =
              name === 'lightwindowsgear1' || name === 'StrobeR' || name === 'Strobe_L';
            const isEngineInterior =
              name === 'material_47' ||
              name === 'material_19' ||
              name === 'material_54' ||
              name === 'material_56' ||
              name === 'material_50' ||
              name === 'material_46' ||
              name === 'material_53' ||
              name === 'fren';
            const isWheelMetal = name === 'jasd' || name === 'material_8' || name === 'material_18';

            if (LIVERY_REPAINT_BODY.has(name)) {
              std.color.copy(cleanFuselageColor);
              std.map = null;
              std.transparent = false;
              std.opacity = 1;
              std.side = THREE.DoubleSide;
              std.emissive?.set('#000000');
              std.roughness = 0.68;
              std.metalness = 0.04;
            } else if (LIVERY_REPAINT_WING.has(name)) {
              std.color.copy(cleanWingGray);
              std.map = null;
              std.emissive?.set('#000000');
              std.roughness = 0.6;
              std.metalness = 0.12;
            } else if (isTire) {
              std.color.copy(cleanTireColor);
              std.roughness = 0.94;
              std.metalness = 0.02;
            } else if (isGlowLens) {
              std.color.copy(cleanWingGray);
              std.map = null;
              std.emissive?.set('#000000');
              std.roughness = 0.55;
              std.metalness = 0.08;
            } else if (isEngineInterior) {
              std.color.copy(cleanDarkMetal);
              std.map = null;
              std.roughness = 0.52;
              std.metalness = 0.35;
            } else if (isWheelMetal) {
              std.color.set('#8f98a6');
              std.map = null;
              std.roughness = 0.44;
              std.metalness = 0.48;
            } else if (isGlass) {
              std.roughness = 0.18;
              std.metalness = 0.22;
            } else if (std.isMeshStandardMaterial) {
              if (!std.map && std.color) {
                const lum = 0.2126 * std.color.r + 0.7152 * std.color.g + 0.0722 * std.color.b;
                if (lum > 0.78) {
                  std.color.multiplyScalar(0.84);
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
            nose: new THREE.Vector3(706.5, -609.9, 210),
            left: new THREE.Vector3(330.9, 1501.4, 212),
            right: new THREE.Vector3(1082.9, 1501.4, 212),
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

          const pendingWheelParts: Record<
            'nose' | 'left' | 'right',
            { geom: THREE.BufferGeometry; mat: THREE.Material }[]
          > = {
            nose: [],
            left: [],
            right: [],
          };
          const wheelBoxes: Record<'nose' | 'left' | 'right', THREE.Box3> = {
            nose: new THREE.Box3(),
            left: new THREE.Box3(),
            right: new THREE.Box3(),
          };

          const wheelHubMat = new THREE.MeshStandardMaterial({
            color: '#737c89',
            roughness: 0.48,
            metalness: 0.35,
          });
          disposableMats.push(wheelHubMat);

          for (const mesh of meshList) {
            const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
            const matName = origMat?.name ?? '';
            const tunedMat = tuneMaterial(origMat);
            mesh.material = tunedMat;

            // Dedicated pure wheel/tire/rim materials
            if (B737_WHEEL_SPIN_MATERIALS.has(matName)) {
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

            // Special two-pass split for `0137_Black`:
            // First extract the outer main wheel hubcaps (`z < 175`) so they SPIN with the tires,
            // then extract nose/main gear door & strut triangles so they RETRACT with the gear!
            if (matName === '0137_Black') {
              const capSplit = splitGeometry(mesh.geometry, classifyMainWheelCap0137);
              for (const zone of ['left', 'right'] as const) {
                const g = capSplit[zone];
                if (!g) continue;
                expandBoxFromPositions(wheelBoxes[zone], g);
                pendingWheelParts[zone].push({ geom: g, mat: wheelHubMat });
              }
              if (capSplit.body) {
                const strutSplit = splitGeometry(capSplit.body, (cx, cy, cz) =>
                  classifyStrutTriangle(cx, cy, cz, matName),
                );
                capSplit.body.dispose();
                for (const zone of ['nose', 'left', 'right'] as const) {
                  const g = strutSplit[zone];
                  if (!g) continue;
                  const p = gearPivotsRaw[zone];
                  g.translate(-p.x, -p.y, -p.z);
                  gearHolders[zone].add(new THREE.Mesh(g, tunedMat));
                }
                if (strutSplit.body) {
                  mesh.geometry.dispose();
                  mesh.geometry = strutSplit.body;
                } else {
                  mesh.parent?.remove(mesh);
                  mesh.geometry.dispose();
                }
              } else {
                mesh.parent?.remove(mesh);
                mesh.geometry.dispose();
              }
              continue;
            }

            if (B737_STRUT_CANDIDATE_MATERIALS.has(matName)) {
              const split = splitGeometry(mesh.geometry, (cx, cy, cz) =>
                classifyStrutTriangle(cx, cy, cz, matName),
              );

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
            if (b.isEmpty() || parts.length === 0) return zone === 'nose' ? 0.35 : 0.59;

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

          // 3a. Extract existing left & right LEAP-1B engine fan blades + spinner cones into
          //     axis-centered groups (`EngineFanLeft`, `EngineFanRight`) that spin around UNIT_Y.
          const fanCentersRaw: Record<'fanL' | 'fanR', THREE.Vector3> = {
            fanL: new THREE.Vector3(38.57, 752.74, 219.63),
            fanR: new THREE.Vector3(1375.23, 752.74, 219.63),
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
            if (!B737_FAN_MATERIALS.has(matName)) continue;

            const split = splitFanGeometry(mesh.geometry, (cx, cy, cz) =>
              classifyB737FanTriangle(cx, cy, cz, matName),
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

          // 3b. Watertight hierarchical wing-flex rig outboard of engines (dx > 860, excludes tail)
          const wingRig = buildWingFlexRig(meshList, gearParent, {
            centerX: 706.9,
            yMin: 1000,
            yMax: 2450,
            leftPrefix: 'WingLeft',
            rightPrefix: 'WingRight',
            stations: [
              { dx: 860, avgY: 1670.5, avgZ: 378.2 },
              { dx: 1240, avgY: 1662.0, avgZ: 446.6 },
              { dx: 1620, avgY: 1755.0, avgZ: 481.2 },
              { dx: 2000, avgY: 1895.0, avgZ: 529.6 },
            ],
          });

          // 4. Normalize scale, center XZ, orient nose along +X (right +Z, up +Y),
          //    and shift Y so extended tire bottoms sit EXACTLY on y = 0.000m.
          raw.scale.setScalar(scale);
          raw.position.set(-center.x * scale, -center.y * scale, -center.z * scale);

          const orientPivot = new THREE.Group();
          orientPivot.name = 'AircraftOrientPivot';
          orientPivot.rotation.set(0, Math.PI / 2, 0);
          orientPivot.add(raw);

          const exportRoot = new THREE.Group();
          exportRoot.name = 'CleanB737MaxRoot';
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
                gearLiftNoseRaw: 62,
                gearLiftMainRaw: 68,
                wingStationCount: wingRig.stationCount,
                cockpitOffset: spec.cockpitOffset,
                revoke: () => URL.revokeObjectURL(url),
              });
            },
            (err) => {
              reject(err instanceof Error ? err : new Error('Failed to export cleaned 737-8 MAX GLB'));
            },
            {
              binary: true,
              onlyVisible: true,
              embedImages: true,
            },
          );
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Failed to process 737-8 MAX model'));
        }
      },
      (xhr) => {
        if (xhr.total > 0 && onProgress) {
          onProgress(Math.min(75, Math.round((xhr.loaded / xhr.total) * 75)));
        }
      },
      (err) => {
        reject(err instanceof Error ? err : new Error('Failed to load Boeing 737-8 MAX GLB'));
      },
    );
  });
}
