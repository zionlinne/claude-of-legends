import type { ArenaMap, Wall } from './types';

// Symmetric court: an open east-west lane, and a broken inner ring so a
// grapple has terrain on every side. Outer bounds are walls too.
// Extension point: richer terrain would add wall records here. Minion paths
// are not generated in V0.1 (see extensions.ts).

export const ARENA_MAP_ID = 'court-v0';

function wall(minX: number, minZ: number, maxX: number, maxZ: number): Wall {
  return { minX, minZ, maxX, maxZ };
}

export function courtMap(): ArenaMap {
  // The center gaps are wider than two body radii, so a fighter can cross.
  const inner: Wall[] = [
    wall(-320, 160, -120, 196),
    wall(120, 160, 320, 196),
    wall(-320, -196, -120, -160),
    wall(120, -196, 320, -160),
    wall(160, -320, 196, -120),
    wall(160, 120, 196, 320),
    wall(-196, -320, -160, -120),
    wall(-196, 120, -160, 320),
  ];
  return {
    id: ARENA_MAP_ID,
    minX: -900,
    minZ: -900,
    maxX: 900,
    maxZ: 900,
    walls: inner,
    spawns: [
      { x: -420, z: 0, fx: 1, fz: 0 },
      { x: 420, z: 0, fx: -1, fz: 0 },
    ],
  };
}
