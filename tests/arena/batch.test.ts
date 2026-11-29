import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runBatch } from '../../src/arena/batch';
import { chaserPolicy, idlePolicy } from '../../src/arena/policies';
import { runMatch } from '../../src/arena/run';
import { replayMatch } from '../../src/sim/arena/replay';

describe('arena batch', () => {
  it('chaser closes and deals damage', () => {
    const outcome = runMatch(chaserPolicy(), idlePolicy(), {
      seed: 42,
      maxTicks: 800,
      characters: ['orinel', 'orinel'],
      logEvents: true,
    });
    expect(outcome.result.fighters[1]?.damageTaken ?? 0).toBeGreaterThan(0);
  });

  it('runs 1000 matches and writes the summary', () => {
    const summary = runBatch(1000, 4500);
    expect(summary.matches).toBe(1000);
    expect(summary.leftWins + summary.rightWins + summary.draws).toBe(1000);
    const dir = 'docs/arena/batch';
    mkdirSync(dir, { recursive: true });
    const slim = {
      matches: summary.matches,
      draws: summary.draws,
      leftWins: summary.leftWins,
      rightWins: summary.rightWins,
      meanTicks: summary.meanTicks,
      byMatchup: summary.byMatchup,
      sample: summary.rows.slice(0, 12),
    };
    writeFileSync(`${dir}/summary.json`, `${JSON.stringify(slim, null, 2)}\n`);
    const demo = runMatch(chaserPolicy(), idlePolicy(), {
      seed: 42,
      maxTicks: 1500,
      characters: ['orinel', 'tavrek'],
      logEvents: true,
    });
    mkdirSync('docs/arena/replays', { recursive: true });
    writeFileSync('docs/arena/replays/sample.json', `${JSON.stringify(demo.replay)}\n`);
    const check = replayMatch(demo.replay);
    expect(check.ok).toBe(true);
  }, 180_000);
});
