// Plane helpers for the arena. Lengths and angles stay on src/sim/exact so a
// replay re-simulates to the same bits on every engine (ADR 0019).

import { cos, hypot, root, sin } from '../exact';

export { cos, hypot, root, sin };

export function clamp(v: number, lo: number, hi: number): number {
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

export function dist(x0: number, z0: number, x1: number, z1: number): number {
  return hypot(x1 - x0, z1 - z0);
}

export function norm(x: number, z: number): { x: number; z: number } {
  const l = hypot(x, z);
  if (l < 1e-9) return { x: 1, z: 0 };
  return { x: x / l, z: z / l };
}

// Cardinals in world space. +x east, +z south, so north is -z.
export const CARDINALS: readonly { x: number; z: number }[] = [
  { x: 0, z: -1 },
  { x: 1, z: 0 },
  { x: 0, z: 1 },
  { x: -1, z: 0 },
];

// cos(45 degrees), the half-angle of a 90 degree vital arc.
export const COS_45 = root(2) / 2;

export function deg(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

// Entry distance along a unit ray into a circle, or null if the ray misses.
// 0 when the start is already inside.
export function rayCircleEntry(
  x: number,
  z: number,
  ux: number,
  uz: number,
  maxDist: number,
  cx: number,
  cz: number,
  rad: number,
): number | null {
  const ox = x - cx;
  const oz = z - cz;
  const b = ox * ux + oz * uz;
  const c = ox * ox + oz * oz - rad * rad;
  if (c <= 1e-9) return 0;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - root(disc);
  if (t < 0 || t > maxDist) return null;
  return t;
}
