import * as THREE from 'three';

export interface WingFlexStationSpec {
  /** Distance from aircraft centerline X (`|x - centerX|`) in raw model units */
  dx: number;
  /** Airfoil centerline Y (fore-aft) at this station in raw model units */
  avgY: number;
  /** Airfoil centerline Z (vertical) at this station in raw model units */
  avgZ: number;
}

export interface WingFlexConfig {
  /** Raw centerline X of the fuselage */
  centerX: number;
  /** Minimum raw Y of the main wing bounding box (excludes nose) */
  yMin: number;
  /** Maximum raw Y of the main wing bounding box (excludes horizontal stabilizer) */
  yMax: number;
  /** Ordered spanwise bend stations outboard of the engine/pylon and gear */
  stations: WingFlexStationSpec[];
  /** Node name prefix (`WingLeft` / `WingRight`) */
  leftPrefix: string;
  rightPrefix: string;
  /** Optional material names that should never bend with wings (e.g. fuselage/interior) */
  skipMaterials?: Set<string>;
}

interface Vert {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  u: number;
  v: number;
  hasNorm: boolean;
  hasUv: boolean;
}

function lerpVert(a: Vert, b: Vert, t: number): Vert {
  const nx = a.nx + (b.nx - a.nx) * t;
  const ny = a.ny + (b.ny - a.ny) * t;
  const nz = a.nz + (b.nz - a.nz) * t;
  const nLen = Math.hypot(nx, ny, nz);
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    nx: nLen > 1e-6 ? nx / nLen : a.nx,
    ny: nLen > 1e-6 ? ny / nLen : a.ny,
    nz: nLen > 1e-6 ? nz / nLen : a.nz,
    u: a.u + (b.u - a.u) * t,
    v: a.v + (b.v - a.v) * t,
    hasNorm: a.hasNorm && b.hasNorm,
    hasUv: a.hasUv && b.hasUv,
  };
}

/**
 * Clips a convex polygon against half-space `side * (v.x - planeX) >= 0` (if keepAbove)
 * or `<= 0` (if !keepAbove). Returns polygon vertices lying on the kept side.
 */
function clipPolygonX(poly: Vert[], planeX: number, keepGreaterOrEq: boolean): Vert[] {
  if (poly.length === 0) return [];
  const out: Vert[] = [];
  const dist = (v: Vert) => (keepGreaterOrEq ? v.x - planeX : planeX - v.x);

  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = dist(a);
    const db = dist(b);
    const aIn = da >= -1e-6;
    const bIn = db >= -1e-6;

    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const denom = da - db;
      const t = Math.abs(denom) > 1e-9 ? Math.max(0, Math.min(1, da / denom)) : 0;
      out.push(lerpVert(a, b, t));
    } else if (!aIn && bIn) {
      const denom = da - db;
      const t = Math.abs(denom) > 1e-9 ? Math.max(0, Math.min(1, da / denom)) : 0;
      out.push(lerpVert(a, b, t));
      out.push(b);
    }
  }
  return out;
}

function pushPolyAsTris(
  poly: Vert[],
  bucket: { pos: number[]; norm: number[]; uv: number[]; hasNorm: boolean; hasUv: boolean },
): void {
  if (poly.length < 3) return;
  for (let i = 1; i < poly.length - 1; i++) {
    const verts = [poly[0], poly[i], poly[i + 1]];
    for (const v of verts) {
      bucket.pos.push(v.x, v.y, v.z);
      if (v.hasNorm) {
        bucket.norm.push(v.nx, v.ny, v.nz);
        bucket.hasNorm = true;
      }
      if (v.hasUv) {
        bucket.uv.push(v.u, v.v);
        bucket.hasUv = true;
      }
    }
  }
}

function bucketToGeometry(bucket: {
  pos: number[];
  norm: number[];
  uv: number[];
  hasNorm: boolean;
  hasUv: boolean;
}): THREE.BufferGeometry | null {
  if (bucket.pos.length === 0) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
  if (bucket.hasNorm && bucket.norm.length === bucket.pos.length) {
    g.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.norm, 3));
  } else {
    g.computeVertexNormals();
  }
  if (bucket.hasUv && bucket.uv.length === (bucket.pos.length / 3) * 2) {
    g.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uv, 2));
  }
  return g;
}

/**
 * Watertight hierarchical wing-flex rig builder:
 * Slices existing outer wing triangles along exact spanwise planes (`dx = station.dx`)
 * and attaches each band inside nested parent→child nodes (`WingLeft0 → WingLeft1 → ...`
 * and `WingRight0 → WingRight1 → ...`). Rotating each station slightly around its
 * local airfoil centerline bends the entire wing & winglet into a smooth, continuous
 * parabolic cantilever curve with ZERO seams or cracks at runtime in CesiumJS.
 */
export function buildWingFlexRig(
  meshes: THREE.Mesh[],
  parent: THREE.Object3D,
  config: WingFlexConfig,
): { stationCount: number } {
  const { centerX, yMin, yMax, stations, leftPrefix, rightPrefix, skipMaterials } = config;
  const numBands = stations.length;
  if (numBands === 0) return { stationCount: 0 };

  const leftGroups: THREE.Group[] = [];
  const rightGroups: THREE.Group[] = [];

  for (let i = 0; i < numBands; i++) {
    const s = stations[i];
    const lg = new THREE.Group();
    lg.name = `${leftPrefix}${i}`;
    const rg = new THREE.Group();
    rg.name = `${rightPrefix}${i}`;

    if (i === 0) {
      lg.position.set(centerX - s.dx, s.avgY, s.avgZ);
      rg.position.set(centerX + s.dx, s.avgY, s.avgZ);
      parent.add(lg);
      parent.add(rg);
    } else {
      const prev = stations[i - 1];
      lg.position.set(-(s.dx - prev.dx), s.avgY - prev.avgY, s.avgZ - prev.avgZ);
      rg.position.set(s.dx - prev.dx, s.avgY - prev.avgY, s.avgZ - prev.avgZ);
      leftGroups[i - 1].add(lg);
      rightGroups[i - 1].add(rg);
    }

    leftGroups.push(lg);
    rightGroups.push(rg);
  }

  const makeBucket = () => ({
    pos: [] as number[],
    norm: [] as number[],
    uv: [] as number[],
    hasNorm: false,
    hasUv: false,
  });

  // Live copy because caller may have already removed/replaced some meshes
  for (const mesh of meshes) {
    if (!mesh.parent || !mesh.geometry) continue;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const matName = mat?.name ?? '';
    if (skipMaterials?.has(matName)) continue;

    const geom = mesh.geometry;
    const posAttr = geom.getAttribute('position');
    if (!posAttr) continue;

    // Fast reject if mesh X/Y bounds never cross outer wing start
    let minDx = Infinity;
    let maxDx = 0;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const dx = Math.abs(x - centerX);
      if (dx < minDx) minDx = dx;
      if (dx > maxDx) maxDx = dx;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const startDx = stations[0].dx;
    if (maxDx <= startDx || maxY < yMin || minY > yMax) continue;

    const normAttr = geom.getAttribute('normal');
    const uvAttr = geom.getAttribute('uv');
    const index = geom.getIndex();
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(posAttr.count / 3);

    const bodyBucket = makeBucket();
    const leftBuckets = Array.from({ length: numBands }, makeBucket);
    const rightBuckets = Array.from({ length: numBands }, makeBucket);
    let touchedWing = false;

    const readVert = (vi: number): Vert => ({
      x: posAttr.getX(vi),
      y: posAttr.getY(vi),
      z: posAttr.getZ(vi),
      nx: normAttr ? normAttr.getX(vi) : 0,
      ny: normAttr ? normAttr.getY(vi) : 0,
      nz: normAttr ? normAttr.getZ(vi) : 1,
      u: uvAttr ? uvAttr.getX(vi) : 0,
      v: uvAttr ? uvAttr.getY(vi) : 0,
      hasNorm: Boolean(normAttr),
      hasUv: Boolean(uvAttr),
    });

    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      const v0 = readVert(i0);
      const v1 = readVert(i1);
      const v2 = readVert(i2);

      const cy = (v0.y + v1.y + v2.y) / 3;
      const maxTriDx = Math.max(
        Math.abs(v0.x - centerX),
        Math.abs(v1.x - centerX),
        Math.abs(v2.x - centerX),
      );

      // Keep fuselage, tail, nose, and inner wing/engine untouched
      if (cy < yMin || cy > yMax || maxTriDx <= startDx) {
        pushPolyAsTris([v0, v1, v2], bodyBucket);
        continue;
      }

      touchedWing = true;
      const cx = (v0.x + v1.x + v2.x) / 3;
      const tri = [v0, v1, v2];

      if (cx < centerX) {
        // LEFT WING (x decreases outward: x < centerX - startDx)
        const startPlaneX = centerX - startDx;
        // Inner piece stays in body
        const innerPoly = clipPolygonX(tri, startPlaneX, true);
        pushPolyAsTris(innerPoly, bodyBucket);

        let remainder = clipPolygonX(tri, startPlaneX, false);
        for (let b = 0; b < numBands; b++) {
          if (remainder.length < 3) break;
          if (b === numBands - 1) {
            pushPolyAsTris(remainder, leftBuckets[b]);
          } else {
            const cutX = centerX - stations[b + 1].dx;
            const bandPoly = clipPolygonX(remainder, cutX, true);
            pushPolyAsTris(bandPoly, leftBuckets[b]);
            remainder = clipPolygonX(remainder, cutX, false);
          }
        }
      } else {
        // RIGHT WING (x increases outward: x > centerX + startDx)
        const startPlaneX = centerX + startDx;
        const innerPoly = clipPolygonX(tri, startPlaneX, false);
        pushPolyAsTris(innerPoly, bodyBucket);

        let remainder = clipPolygonX(tri, startPlaneX, true);
        for (let b = 0; b < numBands; b++) {
          if (remainder.length < 3) break;
          if (b === numBands - 1) {
            pushPolyAsTris(remainder, rightBuckets[b]);
          } else {
            const cutX = centerX + stations[b + 1].dx;
            const bandPoly = clipPolygonX(remainder, cutX, false);
            pushPolyAsTris(bandPoly, rightBuckets[b]);
            remainder = clipPolygonX(remainder, cutX, true);
          }
        }
      }
    }

    if (!touchedWing) continue;

    for (let b = 0; b < numBands; b++) {
      const s = stations[b];
      const lg = bucketToGeometry(leftBuckets[b]);
      if (lg) {
        lg.translate(-(centerX - s.dx), -s.avgY, -s.avgZ);
        leftGroups[b].add(new THREE.Mesh(lg, mat));
      }
      const rg = bucketToGeometry(rightBuckets[b]);
      if (rg) {
        rg.translate(-(centerX + s.dx), -s.avgY, -s.avgZ);
        rightGroups[b].add(new THREE.Mesh(rg, mat));
      }
    }

    const bodyGeom = bucketToGeometry(bodyBucket);
    if (bodyGeom) {
      mesh.geometry.dispose();
      mesh.geometry = bodyGeom;
    } else {
      mesh.parent?.remove(mesh);
      mesh.geometry.dispose();
    }
  }

  return { stationCount: numBands };
}
