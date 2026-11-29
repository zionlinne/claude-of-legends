import type { World } from './types';

// FNV-1a over a fixed field order. Same state, same string, on every host
// that shares this sim's arithmetic.

export function stateHash(world: World): string {
  let h = 0x811c9dc5;
  const push = (n: number): void => {
    const s = String(n);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    h ^= 124;
    h = Math.imul(h, 0x01000193);
  };
  push(world.tick);
  push(world.rngState);
  for (const f of world.fighters) {
    push(f.id);
    push(f.x);
    push(f.z);
    push(f.hp);
    push(f.shield);
    push(f.cd.Q);
    push(f.cd.W);
    push(f.cd.E);
    push(f.cd.R);
    push(f.dead ? 1 : 0);
    push(f.deaths);
    push(f.respawnAt);
    push(f.kit.vitals.length);
    push(f.kit.parryUntil);
    push(f.kit.ultHits);
    push(f.attack ? 1 : 0);
    push(f.dash ? 1 : 0);
    push(f.cast ? 1 : 0);
  }
  push(world.missiles.length);
  for (const m of world.missiles) {
    push(m.x);
    push(m.z);
    push(m.remaining);
  }
  push(world.zones.length);
  return (h >>> 0).toString(16).padStart(8, '0');
}
