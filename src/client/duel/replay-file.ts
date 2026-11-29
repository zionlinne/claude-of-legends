import { courtMap } from '../../sim/arena/map';
import type { Replay } from '../../sim/arena/replay';
import { DEFAULT_STATS, ENGINE_VERSION, SPEC_VERSION } from '../../sim/arena/spec';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function number(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function integer(value: unknown): value is number {
  return number(value) && Number.isSafeInteger(value);
}

function validCommand(value: unknown, end: number): boolean {
  if (!record(value) || !integer(value.effectiveTick) || value.effectiveTick < 1 ||
      !integer(value.seq) || (value.fighterId !== 0 && value.fighterId !== 1) ||
      !record(value.action)) return false;
  // The judge can have commands pending when the match ends.
  if (value.effectiveTick > end + 2) return false;
  const action = value.action;
  switch (action.t) {
    case 'stop':
    case 'cancel':
      return true;
    case 'move':
      return number(action.x) && number(action.z);
    case 'attack':
      return integer(action.targetId);
    case 'skill':
      return ['Q', 'W', 'E', 'R'].some((key) => key === action.key) &&
        number(action.x) && number(action.z) && integer(action.targetId);
    default:
      return false;
  }
}

export function readDuelReplay(json: string): Replay {
  const value: unknown = JSON.parse(json);
  if (!record(value) || value.version !== 1 || value.engine !== ENGINE_VERSION ||
      value.specVersion !== SPEC_VERSION || value.map !== courtMap().id) {
    throw new Error('Replay version or map is incompatible with this duel.');
  }
  const stats = value.stats;
  const result = value.result;
  if (!integer(value.seed) || !integer(value.level) || value.level < 1 || value.level > 18 ||
      !integer(value.maxTicks) || !record(result) || !integer(result.ticks) ||
      result.ticks < 1 || result.ticks > value.maxTicks ||
      !record(stats) || !Object.keys(DEFAULT_STATS).every((key) => number(stats[key])) ||
      !Array.isArray(value.fighters) || value.fighters.length !== 2 ||
      !value.fighters.every((f: unknown, i: number) =>
        record(f) && f.id === i && (f.characterId === 'orinel' || f.characterId === 'tavrek') &&
        number(f.x) && number(f.z))) {
    throw new Error('Replay is missing its starting state or result.');
  }
  const end = result.ticks;
  if (!Array.isArray(value.commands) || !value.commands.every((command) => validCommand(command, end))) {
    throw new Error('Replay contains invalid commands.');
  }
  return value as unknown as Replay;
}
