import { describe, expect, it } from 'vitest';
import {
  arenaToOrchard,
  DUEL_VISUALS,
  fromScene,
  takeSteps,
  toScene,
} from '../../src/client/duel/place';
import { CHAMPION_VISUALS } from '../../src/render/champions/manifest';
import { courtMap } from '../../src/sim/arena/map';
import { TICK_RATE as ARENA_RATE } from '../../src/sim/arena/spec';
import { TICK_RATE as MOBA_RATE } from '../../src/sim/types';

describe('duel presentation bridge', () => {
  it('keeps the 5v5 at 20 Hz and the duel at 100 Hz', () => {
    expect(MOBA_RATE).toBe(20);
    expect(ARENA_RATE).toBe(100);
  });

  it('maps the court onto the orchard and back through the scene mirror', () => {
    const map = courtMap();
    const mid = arenaToOrchard(0, 0, map);
    expect(mid.x).toBeCloseTo(78, 5);
    expect(mid.z).toBeCloseTo(78, 5);
    const scene = toScene(mid.x, mid.z, 1.5);
    expect(scene.z).toBeCloseTo(156 - mid.z, 5);
    const back = fromScene(scene.x, scene.z, map);
    expect(back.x).toBeCloseTo(0, 4);
    expect(back.z).toBeCloseTo(0, 4);
  });

  it('spends a long frame as 10 ms steps, not one frame-sized step', () => {
    const first = takeSteps(0.034, 0);
    expect(first.steps).toBe(3);
    expect(first.leftover).toBeCloseTo(0.004, 5);
    const second = takeSteps(0.008, first.leftover);
    expect(second.steps).toBe(1);
    expect(second.leftover).toBeCloseTo(0.002, 5);
  });

  it('borrows CC0 rigs and does not invent League names', () => {
    expect(CHAMPION_VISUALS[DUEL_VISUALS.orinel]).toBeTruthy();
    expect(CHAMPION_VISUALS[DUEL_VISUALS.tavrek]).toBeTruthy();
    expect(DUEL_VISUALS.orinel).not.toMatch(/fiora|camille/i);
    expect(DUEL_VISUALS.tavrek).not.toMatch(/fiora|camille/i);
  });
});
