// Sample external policy. Speaks the arena line protocol on stdin/stdout.
// It is a baseline: walk toward the first living enemy. Not a contest entry.
import readline from 'node:readline';

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }
  if (msg.t === 'init') {
    process.stdout.write(`${JSON.stringify({ t: 'ready' })}\n`);
    return;
  }
  if (msg.t === 'decide') {
    const enemy = (msg.obs?.enemies ?? []).find((unit) => !unit.dead);
    const action = enemy ? { t: 'move', x: enemy.x, z: enemy.z } : { t: 'stop' };
    process.stdout.write(`${JSON.stringify({ t: 'action', action })}\n`);
    return;
  }
  if (msg.t === 'end') {
    process.stdout.write(`${JSON.stringify({ t: 'bye' })}\n`);
    process.exit(0);
  }
});
