import { stateHash } from './hash';
import { type CharacterId, ENGINE_VERSION, type SharedStats, SPEC_VERSION } from './spec';
import { step } from './step';
import type { Action, CombatEvent, MatchResult, World } from './types';
import { type CreateOptions, createWorld } from './world';

export interface ReplayCommand {
  submitTick: number;
  effectiveTick: number;
  fighterId: number;
  action: Action;
  seq: number;
}

export interface DecisionNote {
  tick: number;
  fighterId: number;
  note: string;
}

export interface Replay {
  version: 1;
  engine: string;
  specVersion: string;
  seed: number;
  level: number;
  maxTicks: number;
  stats: SharedStats;
  map: string;
  fighters: {
    id: number;
    characterId: CharacterId;
    name: string;
    policyId: string;
    policyVersion: string;
    team: number;
    x: number;
    z: number;
  }[];
  commands: ReplayCommand[];
  events: CombatEvent[];
  hashes: { tick: number; hash: string }[];
  result: MatchResult;
  decisions: DecisionNote[];
}

export function replayHeader(
  world: World,
  policies: { id: string; version: string }[],
): Omit<Replay, 'commands' | 'events' | 'hashes' | 'result' | 'decisions'> {
  return {
    version: 1,
    engine: ENGINE_VERSION,
    specVersion: SPEC_VERSION,
    seed: world.seed,
    level: world.level,
    maxTicks: world.maxTicks,
    stats: world.stats,
    map: world.map.id,
    fighters: world.fighters.map((f, i) => ({
      id: f.id,
      characterId: f.characterId,
      name: f.name,
      policyId: policies[i]?.id ?? 'unknown',
      policyVersion: policies[i]?.version ?? '0',
      team: f.team,
      x: f.x,
      z: f.z,
    })),
  };
}

export interface ReplayCheck {
  ok: boolean;
  mismatches: number;
  result: MatchResult | null;
  detail: string;
}

// Re-simulates recorded commands. Policies are not called.
export function createReplayWorld(replay: Replay): World {
  const characters = replay.fighters.map((f) => f.characterId) as [CharacterId, CharacterId];
  return createWorld({
    seed: replay.seed,
    characters,
    stats: replay.stats,
    level: replay.level,
    maxTicks: replay.maxTicks,
    logEvents: true,
    spawns: replay.fighters.map((f) => ({
      x: f.x,
      z: f.z,
      fx: f.id === 0 ? 1 : -1,
      fz: 0,
    })),
  });
}

export function dueForTick(
  replay: Replay,
  tick: number,
): { fighterId: number; action: Action; seq: number }[] {
  return replay.commands
    .filter((command) => command.effectiveTick === tick)
    .map((command) => ({ fighterId: command.fighterId, action: command.action, seq: command.seq }));
}

export function replayMatch(replay: Replay): ReplayCheck {
  const characters = replay.fighters.map((f) => f.characterId) as [CharacterId, CharacterId];
  const options: CreateOptions = {
    seed: replay.seed,
    characters,
    stats: replay.stats,
    level: replay.level,
    maxTicks: replay.maxTicks,
    logEvents: true,
    spawns: replay.fighters.map((f) => ({
      x: f.x,
      z: f.z,
      fx: f.id === 0 ? 1 : -1,
      fz: 0,
    })),
  };
  const world = createWorld(options);
  const byTick = new Map<number, ReplayCommand[]>();
  for (const command of replay.commands) {
    const list = byTick.get(command.effectiveTick) ?? [];
    list.push(command);
    byTick.set(command.effectiveTick, list);
  }
  let mismatches = 0;
  let detail = '';
  const seen = new Set<number>();
  const opening = replay.hashes.find((h) => h.tick === 0);
  if (opening) {
    seen.add(0);
    if (opening.hash !== stateHash(world)) {
      mismatches += 1;
      detail = `tick 0 wanted ${opening.hash} got ${stateHash(world)}`;
    }
  }
  while (!world.result && world.tick < world.maxTicks) {
    const next = world.tick + 1;
    const due = (byTick.get(next) ?? []).map((c) => ({
      fighterId: c.fighterId,
      action: c.action,
      seq: c.seq,
    }));
    step(world, due);
    const wanted = replay.hashes.find((h) => h.tick === world.tick);
    if (wanted) {
      seen.add(world.tick);
      if (wanted.hash !== stateHash(world)) {
        mismatches += 1;
        if (!detail) detail = `tick ${world.tick} wanted ${wanted.hash} got ${stateHash(world)}`;
      }
    }
  }
  for (const h of replay.hashes) if (!seen.has(h.tick) && h.tick <= world.tick) mismatches += 1;
  const sameWinner = (world.result?.winner ?? null) === (replay.result?.winner ?? null);
  const sameReason = world.result?.reason === replay.result.reason;
  if (!sameWinner || !sameReason) {
    mismatches += 1;
    if (!detail) {
      detail = `result ${world.result?.reason}/${world.result?.winner} vs ${replay.result.reason}/${replay.result.winner}`;
    }
  }
  return { ok: mismatches === 0, mismatches, result: world.result, detail };
}
