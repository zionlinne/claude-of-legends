import { stateHash } from './hash';
import { step } from './step';
import type { Action, World } from './types';

export interface Hypothetical {
  offset: number;
  fighterId: number;
  action: Action;
}

export interface Prediction {
  tick: number;
  time: number;
  hash: string;
  fighters: { id: number; x: number; z: number; hp: number; dead: boolean }[];
}

// A private what-if. The clone does not carry the match rng stream, so it
// cannot be used to read the true future vital rolls. Opponent commands are
// included only when the caller invents them.
export function predict(world: World, script: readonly Hypothetical[], ticks: number): Prediction {
  const copy = structuredClone(world);
  copy.hits = [];
  copy.events = [];
  copy.logEvents = false;
  copy.rngState = 0xc0ffee;
  copy.result = null;
  for (let i = 0; i < ticks; i++) {
    const due = script
      .filter((s) => s.offset === i)
      .map((s, n) => ({ fighterId: s.fighterId, action: s.action, seq: n }));
    step(copy, due);
    if (copy.result) break;
  }
  return {
    tick: copy.tick,
    time: copy.time,
    hash: stateHash(copy),
    fighters: copy.fighters.map((f) => ({ id: f.id, x: f.x, z: f.z, hp: f.hp, dead: f.dead })),
  };
}
