import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { describe, expect, it } from 'vitest';
import { decodeAction, encodeMessage } from '../../src/arena/external';
import { observe } from '../../src/sim/arena/observe';
import { createWorld } from '../../src/sim/arena/world';

describe('external policy hook', () => {
  it('rejects a line that is not an action', () => {
    expect(decodeAction('{"t":"ready"}')).toBeNull();
    expect(decodeAction('not json')).toBeNull();
  });

  it('a child process answers a decide line', async () => {
    const child = spawn(process.execPath, ['scripts/arena_policy.mjs'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    child.stdin.write(
      `${encodeMessage({ t: 'init', seed: 1, selfId: 0, characterId: 'orinel' })}\n`,
    );
    const ready = String((await once(child.stdout, 'data'))[0]);
    expect(ready).toContain('ready');
    const world = createWorld();
    child.stdin.write(`${encodeMessage({ t: 'decide', obs: observe(world, 0) })}\n`);
    const acted = String((await once(child.stdout, 'data'))[0]);
    const action = decodeAction(acted);
    expect(action?.t).toBe('move');
    child.stdin.write(`${encodeMessage({ t: 'end' })}\n`);
    child.kill();
  });
});
