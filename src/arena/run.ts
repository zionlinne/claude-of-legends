import type { Action, CharacterId, MatchResult } from '../sim/arena';
import { stateHash } from '../sim/arena/hash';
import { observe } from '../sim/arena/observe';
import { predict as predictWorld } from '../sim/arena/predict';
import {
  type DecisionNote,
  type Replay,
  type ReplayCommand,
  replayHeader,
} from '../sim/arena/replay';
import { ACTION_DELAY_TICKS } from '../sim/arena/spec';
import { step } from '../sim/arena/step';
import { type CreateOptions, createWorld } from '../sim/arena/world';
import { Judge } from './judge';
import { type BattlePolicy, unwrapDecide } from './policy';

export const DEFAULT_BUDGET_MS = 15;
export const DEFAULT_MEMORY_BYTES = 64 * 1024 * 1024;

export interface SeatReport {
  id: string;
  version: string;
  label: string;
  baseline: boolean;
  characterId: CharacterId;
  decisions: number;
  illegal: number;
  timeouts: number;
  memoryFaults: number;
  computeMs: number;
  maxComputeMs: number;
}

export interface MatchOutcome {
  result: MatchResult;
  seats: SeatReport[];
  replay: Replay;
  hashes: { tick: number; hash: string }[];
}

export interface RunOptions extends CreateOptions {
  budgetMs?: number;
  memoryBytes?: number;
  recordEvery?: number;
  // When set, no policy is called. Commands in the list are submitted at submitTick.
  script?: ReplayCommand[];
}

export function runMatch(
  left: BattlePolicy,
  right: BattlePolicy,
  options: RunOptions = {},
): MatchOutcome {
  const world = createWorld(options);
  const judge = new Judge();
  const policies = [left, right];
  for (const policy of policies) {
    policy.initialize?.({
      seed: world.seed,
      selfId: policies.indexOf(policy),
      characterId: world.fighters[policies.indexOf(policy)]?.characterId ?? 'orinel',
    });
  }
  const seats: SeatReport[] = policies.map((policy, i) => ({
    id: policy.id,
    version: policy.version,
    label: policy.label,
    baseline: policy.baseline,
    characterId: world.fighters[i]?.characterId ?? 'orinel',
    decisions: 0,
    illegal: 0,
    timeouts: 0,
    memoryFaults: 0,
    computeMs: 0,
    maxComputeMs: 0,
  }));
  const origins = world.fighters.map((f) => ({ x: f.x, z: f.z, fx: f.fx, fz: f.fz }));
  const commands: ReplayCommand[] = [];
  const decisions: DecisionNote[] = [];
  const hashes: { tick: number; hash: string }[] = [];
  const budget = options.budgetMs ?? DEFAULT_BUDGET_MS;
  const memory = options.memoryBytes ?? DEFAULT_MEMORY_BYTES;
  const every = options.recordEvery ?? 10;
  const script = options.script;

  hashes.push({ tick: 0, hash: stateHash(world) });
  while (!world.result && world.tick < world.maxTicks) {
    if (script) {
      for (const command of script) {
        if (command.submitTick !== world.tick) continue;
        const report = judge.submit(command.fighterId, command.action, world.tick);
        if (report.command) commands.push(toReplay(report.command));
        if (report.status === 'illegal') {
          const seat = seats[command.fighterId];
          if (seat) seat.illegal += 1;
        }
      }
    } else if (world.tick % ACTION_DELAY_TICKS === 0) {
      for (let i = 0; i < policies.length; i++) {
        const policy = policies[i];
        const seat = seats[i];
        if (!policy || !seat) continue;
        const obs = observe(world, i);
        obs.pendingSelf = judge.pending(i);
        freeze(obs);
        const ctx = {
          predict(plan: Parameters<typeof predictWorld>[1], ticks: number) {
            return predictWorld(world, plan, ticks);
          },
        };
        const before = process.memoryUsage().heapUsed;
        const t0 = performance.now();
        let action: Action | null = null;
        let note = '';
        let threw = false;
        try {
          const decided = unwrapDecide(policy.decide(obs, ctx));
          action = decided.action;
          note = decided.note;
        } catch {
          threw = true;
        }
        const elapsed = performance.now() - t0;
        const grew = process.memoryUsage().heapUsed - before;
        seat.decisions += 1;
        seat.computeMs += elapsed;
        if (elapsed > seat.maxComputeMs) seat.maxComputeMs = elapsed;
        if (threw) seat.illegal += 1;
        if (elapsed > budget) seat.timeouts += 1;
        if (grew > memory) seat.memoryFaults += 1;
        if (threw || elapsed > budget || grew > memory) continue;
        const report = judge.submit(i, action, world.tick);
        if (report.command) commands.push(toReplay(report.command));
        if (report.status === 'illegal') seat.illegal += 1;
        if (note) decisions.push({ tick: world.tick, fighterId: i, note });
      }
    }
    const due = judge.take(world.tick + 1);
    step(world, due);
    if (world.tick % every === 0 || world.result)
      hashes.push({ tick: world.tick, hash: stateHash(world) });
  }
  if (!world.result) {
    world.result = {
      winner: null,
      reason: 'draw-time',
      ticks: world.tick,
      time: world.time,
      fighters: [],
    };
  }
  for (const policy of policies) policy.onMatchEnd?.(world.result);
  for (const event of world.events) {
    if (event.kind !== 'illegal') continue;
    const seat = seats[event.src];
    if (seat) seat.illegal += 1;
  }
  const header = replayHeader(world, policies);
  header.fighters = header.fighters.map((f, i) => ({
    ...f,
    x: origins[i]?.x ?? f.x,
    z: origins[i]?.z ?? f.z,
  }));
  const replay: Replay = {
    ...header,
    commands,
    events: world.events,
    hashes,
    result: world.result,
    decisions,
  };
  return { result: world.result, seats, replay, hashes };
}

function toReplay(command: {
  fighterId: number;
  action: Action;
  submitTick: number;
  effectiveTick: number;
  seq: number;
}): ReplayCommand {
  return {
    submitTick: command.submitTick,
    effectiveTick: command.effectiveTick,
    fighterId: command.fighterId,
    action: command.action,
    seq: command.seq,
  };
}

function freeze(value: unknown): void {
  if (!value || typeof value !== 'object') return;
  if (Object.isFrozen(value)) return;
  for (const nested of Object.values(value)) freeze(nested);
  Object.freeze(value);
}
