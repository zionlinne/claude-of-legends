// Presentation mapping for the duel on the Star Orchard. The arena sim
// stays in its own meters. This only chooses where those meters sit on the
// 156 m orchard and how many 10 ms steps a frame may spend. The renderer
// never chooses the simulation timestep.

import type { ArenaMap } from '../../sim/arena/types';

export const ORCHARD_SIZE = 156;
const MARGIN = 20;

// Existing CC0 rigs used as bodies. The names on screen stay Orinel and Tavrek.
export const DUEL_VISUALS = {
  orinel: 'fenn',
  tavrek: 'torv',
} as const;

export function arenaToOrchard(
  x: number,
  z: number,
  map: Pick<ArenaMap, 'minX' | 'minZ' | 'maxX' | 'maxZ'>,
): { x: number; z: number } {
  const span = ORCHARD_SIZE - MARGIN * 2;
  const u = (x - map.minX) / (map.maxX - map.minX);
  const v = (z - map.minZ) / (map.maxZ - map.minZ);
  return { x: MARGIN + u * span, z: MARGIN + v * span };
}

export function orchardToArena(
  x: number,
  z: number,
  map: Pick<ArenaMap, 'minX' | 'minZ' | 'maxX' | 'maxZ'>,
): { x: number; z: number } {
  const span = ORCHARD_SIZE - MARGIN * 2;
  const u = (x - MARGIN) / span;
  const v = (z - MARGIN) / span;
  return {
    x: map.minX + u * (map.maxX - map.minX),
    z: map.minZ + v * (map.maxZ - map.minZ),
  };
}

// The same z mirror the match renderer uses: scene z runs down the screen.
export function toScene(
  orchardX: number,
  orchardZ: number,
  y: number,
  size = ORCHARD_SIZE,
): {
  x: number;
  y: number;
  z: number;
} {
  return { x: orchardX, y, z: size - orchardZ };
}

export function fromScene(
  sceneX: number,
  sceneZ: number,
  map: Pick<ArenaMap, 'minX' | 'minZ' | 'maxX' | 'maxZ'>,
  size = ORCHARD_SIZE,
): { x: number; z: number } {
  return orchardToArena(sceneX, size - sceneZ, map);
}

// Fixed 10 ms steps. A long frame spends several of them. Leftover time
// is kept. The step size is never the frame delta.
export function takeSteps(
  frameSeconds: number,
  leftover: number,
  stepSeconds = 0.01,
): { steps: number; leftover: number } {
  let acc = leftover + frameSeconds;
  if (acc > 0.1) acc = 0.1;
  let steps = 0;
  while (acc + 1e-9 >= stepSeconds && steps < 20) {
    acc -= stepSeconds;
    steps += 1;
  }
  return { steps, leftover: acc };
}
