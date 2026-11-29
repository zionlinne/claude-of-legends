import { hypot } from '../exact';
import type { ArenaMap, Wall } from './types';

// Continuous collision: a segment against expanded AABBs, so a dash faster
// than a wall is thick still stops on the near face.

export function travelLimit(
  x: number,
  z: number,
  ux: number,
  uz: number,
  dist: number,
  radius: number,
  map: ArenaMap,
): number {
  if (dist <= 0) return 0;
  let lim = dist;
  const inset = exitDist(
    x,
    z,
    ux,
    uz,
    map.minX + radius,
    map.minZ + radius,
    map.maxX - radius,
    map.maxZ - radius,
    lim,
  );
  if (inset < lim) lim = inset;
  for (const w of map.walls) {
    const minX = w.minX - radius;
    const minZ = w.minZ - radius;
    const maxX = w.maxX + radius;
    const maxZ = w.maxZ + radius;
    const t = rayAabb(x, z, ux, uz, lim, minX, minZ, maxX, maxZ);
    if (t === null) continue;
    if (t === 0) {
      const ox = x + ux * 2;
      const oz = z + uz * 2;
      const leaving = ox < minX || ox > maxX || oz < minZ || oz > maxZ;
      if (leaving) continue;
    }
    if (t < lim) lim = t;
  }
  if (lim < 0) return 0;
  return lim;
}

export function overlapsWall(
  x: number,
  z: number,
  radius: number,
  walls: readonly Wall[],
): boolean {
  for (const w of walls) {
    const cx = x < w.minX ? w.minX : x > w.maxX ? w.maxX : x;
    const cz = z < w.minZ ? w.minZ : z > w.maxZ ? w.maxZ : z;
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz <= radius * radius) return true;
  }
  return false;
}

function exitDist(
  x: number,
  z: number,
  dx: number,
  dz: number,
  minX: number,
  minZ: number,
  maxX: number,
  maxZ: number,
  maxDist: number,
): number {
  if (x < minX || x > maxX || z < minZ || z > maxZ) return 0;
  let t = maxDist;
  if (dx > 1e-12) {
    const hit = (maxX - x) / dx;
    if (hit < t) t = hit;
  } else if (dx < -1e-12) {
    const hit = (minX - x) / dx;
    if (hit < t) t = hit;
  }
  if (dz > 1e-12) {
    const hit = (maxZ - z) / dz;
    if (hit < t) t = hit;
  } else if (dz < -1e-12) {
    const hit = (minZ - z) / dz;
    if (hit < t) t = hit;
  }
  return t < 0 ? 0 : t;
}

// Distance along a unit ray until it enters the AABB. 0 if the origin is inside.
function rayAabb(
  x: number,
  z: number,
  dx: number,
  dz: number,
  maxDist: number,
  minX: number,
  minZ: number,
  maxX: number,
  maxZ: number,
): number | null {
  let tmin = 0;
  let tmax = maxDist;
  const xs = slab(x, dx, minX, maxX);
  if (xs === null) return null;
  if (xs.t1 > tmin) tmin = xs.t1;
  if (xs.t2 < tmax) tmax = xs.t2;
  if (tmin > tmax) return null;
  const zs = slab(z, dz, minZ, maxZ);
  if (zs === null) return null;
  if (zs.t1 > tmin) tmin = zs.t1;
  if (zs.t2 < tmax) tmax = zs.t2;
  if (tmin > tmax) return null;
  if (tmax < 0) return null;
  if (tmin < 0) return 0;
  if (tmin > maxDist) return null;
  return tmin;
}

function slab(
  origin: number,
  dir: number,
  min: number,
  max: number,
): { t1: number; t2: number } | null {
  if (Math.abs(dir) < 1e-12) {
    if (origin < min || origin > max) return null;
    return { t1: -1e9, t2: 1e9 };
  }
  let t1 = (min - origin) / dir;
  let t2 = (max - origin) / dir;
  if (t1 > t2) {
    const s = t1;
    t1 = t2;
    t2 = s;
  }
  return { t1, t2 };
}

export function hookPoint(
  x: number,
  z: number,
  ux: number,
  uz: number,
  range: number,
  radius: number,
  map: ArenaMap,
): { x: number; z: number; dist: number } | null {
  const lim = travelLimit(x, z, ux, uz, range, radius, map);
  if (lim >= range - 1e-6) return null;
  return { x: x + ux * lim, z: z + uz * lim, dist: lim };
}

export function separation(x0: number, z0: number, x1: number, z1: number): number {
  return hypot(x1 - x0, z1 - z0);
}
