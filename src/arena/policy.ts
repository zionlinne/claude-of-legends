import type { Hypothetical, Prediction } from '../sim/arena/predict';
import type { Action, MatchResult, Observation } from '../sim/arena/types';

// The contract every contestant implements. The judge calls it. The policy
// never receives the world, the rng, or another fighter's queued command.

export interface DecideContext {
  predict(script: readonly Hypothetical[], ticks: number): Prediction;
}

export type DecideResult = Action | null | { action: Action | null; note?: string };

export interface BattlePolicy {
  id: string;
  version: string;
  // Shown in the client. Baselines must say they are baselines.
  label: string;
  baseline: boolean;
  initialize?(info: { seed: number; selfId: number; characterId: string }): void;
  decide(obs: Observation, ctx: DecideContext): DecideResult;
  onMatchEnd?(result: MatchResult): void;
}

export function unwrapDecide(result: DecideResult): { action: Action | null; note: string } {
  if (result === null) return { action: null, note: '' };
  if (typeof result === 'object' && 'action' in result) {
    return { action: result.action, note: result.note ?? '' };
  }
  return { action: result, note: '' };
}
