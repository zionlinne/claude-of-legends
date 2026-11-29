import type { CharacterId } from '../sim/arena/spec';
import { chaserPolicy, idlePolicy } from './policies';
import { runMatch, type SeatReport } from './run';

export interface BatchRow {
  seed: number;
  characters: [CharacterId, CharacterId];
  swap: boolean;
  left: string;
  right: string;
  winner: number | null;
  reason: string;
  ticks: number;
  damage: [number, number];
  healing: [number, number];
  casts: [number, number];
  hits: [number, number];
  blocks: [number, number];
  deaths: [number, number];
  illegal: [number, number];
  timeouts: [number, number];
  computeMs: [number, number];
}

export interface BatchSummary {
  matches: number;
  draws: number;
  leftWins: number;
  rightWins: number;
  meanTicks: number;
  byMatchup: Record<
    string,
    { matches: number; leftWins: number; rightWins: number; draws: number }
  >;
  rows: BatchRow[];
}

export function runBatch(count: number, maxTicks = 4500): BatchSummary {
  const rows: BatchRow[] = [];
  for (let i = 0; i < count; i++) {
    const kind = i % 5;
    const characters: [CharacterId, CharacterId] =
      kind === 0 ? ['orinel', 'orinel'] : kind === 4 ? ['tavrek', 'tavrek'] : ['orinel', 'tavrek'];
    const swap = kind === 2 || i % 11 === 0;
    const left = kind === 0 ? chaserPolicy() : chaserPolicy();
    const right = kind === 0 ? idlePolicy() : chaserPolicy();
    if (kind === 3) {
      left.id = 'baseline-chaser';
      right.id = 'baseline-chaser';
    }
    const outcome = runMatch(left, right, {
      seed: 1000 + i,
      characters,
      swapSpawns: swap,
      maxTicks,
      logEvents: false,
      recordEvery: 100,
    });
    rows.push(rowOf(i, characters, swap, outcome.result, outcome.seats));
  }
  return summarize(rows);
}

function rowOf(
  seed: number,
  characters: [CharacterId, CharacterId],
  swap: boolean,
  result: {
    winner: number | null;
    reason: string;
    ticks: number;
    fighters: {
      damageDealt: number;
      healing: number;
      casts: number;
      hits: number;
      ccBlocked: number;
      deaths: number;
    }[];
  },
  seats: SeatReport[],
): BatchRow {
  const a = result.fighters[0];
  const b = result.fighters[1];
  return {
    seed,
    characters,
    swap,
    left: seats[0]?.id ?? '',
    right: seats[1]?.id ?? '',
    winner: result.winner,
    reason: result.reason,
    ticks: result.ticks,
    damage: [a?.damageDealt ?? 0, b?.damageDealt ?? 0],
    healing: [a?.healing ?? 0, b?.healing ?? 0],
    casts: [a?.casts ?? 0, b?.casts ?? 0],
    hits: [a?.hits ?? 0, b?.hits ?? 0],
    blocks: [a?.ccBlocked ?? 0, b?.ccBlocked ?? 0],
    deaths: [a?.deaths ?? 0, b?.deaths ?? 0],
    illegal: [seats[0]?.illegal ?? 0, seats[1]?.illegal ?? 0],
    timeouts: [seats[0]?.timeouts ?? 0, seats[1]?.timeouts ?? 0],
    computeMs: [seats[0]?.computeMs ?? 0, seats[1]?.computeMs ?? 0],
  };
}

function summarize(rows: BatchRow[]): BatchSummary {
  const byMatchup: BatchSummary['byMatchup'] = {};
  let draws = 0;
  let leftWins = 0;
  let rightWins = 0;
  let ticks = 0;
  for (const row of rows) {
    ticks += row.ticks;
    if (row.winner === null) draws += 1;
    else if (row.winner === 0) leftWins += 1;
    else rightWins += 1;
    const key = `${row.left}-vs-${row.right}:${row.characters.join('-')}${row.swap ? ':swap' : ''}`;
    const bucket = byMatchup[key] ?? { matches: 0, leftWins: 0, rightWins: 0, draws: 0 };
    bucket.matches += 1;
    if (row.winner === null) bucket.draws += 1;
    else if (row.winner === 0) bucket.leftWins += 1;
    else bucket.rightWins += 1;
    byMatchup[key] = bucket;
  }
  return {
    matches: rows.length,
    draws,
    leftWins,
    rightWins,
    meanTicks: rows.length > 0 ? ticks / rows.length : 0,
    byMatchup,
    rows,
  };
}
