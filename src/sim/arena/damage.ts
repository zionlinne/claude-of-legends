import { hypot } from '../exact';
import { travelLimit } from './motion';
import type { Fighter, Hit, Status, World } from './types';
import { logEvent } from './world';

export function bonusAd(f: Fighter): number {
  const b = f.ad - f.baseAd;
  return b > 0 ? b : 0;
}

export function resistMultiplier(resist: number): number {
  if (resist >= 0) return 100 / (100 + resist);
  return 2 - 100 / (100 - resist);
}

export function hasStatus(f: Fighter, kind: Status['kind'], time: number): boolean {
  return f.statuses.some((s) => s.kind === kind && s.until > time);
}

export function statusAmount(f: Fighter, kind: Status['kind'], time: number): number {
  let best = 0;
  for (const s of f.statuses) {
    if (s.kind !== kind || s.until <= time) continue;
    let amount = s.amount;
    if (s.decay && s.dur > 0) {
      const left = s.until - time;
      amount = s.amount * (left > 0 ? left / s.dur : 0);
    }
    if (amount > best) best = amount;
  }
  return best;
}

export function addStatus(f: Fighter, status: Status): void {
  // A weaker lock does not shorten a stronger one. Slows and cripples stack
  // by keeping every timer and letting the strongest win at read time.
  if (status.kind === 'stun' || status.kind === 'knockup' || status.kind === 'root') {
    f.statuses.push(status);
    return;
  }
  f.statuses.push(status);
}

export function clearExpired(f: Fighter, time: number): void {
  if (f.statuses.length === 0) return;
  f.statuses = f.statuses.filter((s) => s.until > time);
}

export function stunned(f: Fighter, time: number): boolean {
  return hasStatus(f, 'stun', time) || hasStatus(f, 'knockup', time);
}

export function rooted(f: Fighter, time: number): boolean {
  return hasStatus(f, 'root', time) || stunned(f, time);
}

export function grounded(f: Fighter, time: number): boolean {
  return hasStatus(f, 'grounded', time);
}

export function untargetable(f: Fighter, time: number): boolean {
  return hasStatus(f, 'untargetable', time);
}

export function dispImmune(f: Fighter, time: number): boolean {
  return hasStatus(f, 'dispImmune', time);
}

export function moveSpeed(f: Fighter, time: number): number {
  let bonus = 0;
  if (time < f.kit.msUntil && f.kit.msBonus > 0) {
    bonus = f.kit.msBonus;
    if (f.kit.msDecay) {
      const left = f.kit.msUntil - time;
      const dur = 1.85;
      bonus = f.kit.msBonus * (left > 0 ? left / dur : 0);
    }
  }
  let ms = f.baseMs * (1 + bonus);
  const slow = statusAmount(f, 'slow', time);
  if (slow > 0) ms *= 1 - (slow > 0.99 ? 0.99 : slow);
  return ms;
}

export function attackSpeed(f: Fighter, time: number): number {
  let as = f.baseAs;
  if (time < f.kit.asUntil && f.kit.asBonus > 0) as = f.baseAs * (1 + f.kit.asBonus);
  if (f.characterId === 'orinel' && f.kit.bladeCharges > 0 && time <= f.kit.bladeUntil) {
    as = f.baseAs * (1 + f.kit.asBonus);
  }
  const cripple = statusAmount(f, 'cripple', time);
  if (cripple > 0) as *= 1 - (cripple > 0.9 ? 0.9 : cripple);
  if (as < 0.1) return 0.1;
  return as;
}

export function attackPeriod(f: Fighter, time: number): number {
  return 1 / attackSpeed(f, time);
}

export function windupTime(f: Fighter, time: number): number {
  return f.windupFraction * attackPeriod(f, time);
}

export interface ResolvedHit {
  dealt: number;
  blocked: boolean;
  killed: boolean;
  attack: boolean;
  src: number;
  dst: number;
  skill: string;
}

export function resolveHit(world: World, hit: Hit): ResolvedHit {
  const src = world.fighters[hit.src];
  const dst = world.fighters[hit.dst];
  const empty: ResolvedHit = {
    dealt: 0,
    blocked: false,
    killed: false,
    attack: hit.attack,
    src: hit.src,
    dst: hit.dst,
    skill: hit.skill,
  };
  if (!src || !dst || dst.dead || src.dead) return empty;
  if (untargetable(dst, world.time) && hit.src !== hit.dst) {
    logEvent(world, {
      tick: world.tick,
      kind: 'untargetable',
      src: hit.src,
      dst: hit.dst,
      amount: 0,
      skill: hit.skill,
      extra: '',
    });
    return empty;
  }
  if (world.time < dst.kit.parryUntil && hit.src !== hit.dst) {
    dst.ccBlocked += 1;
    const immobilizing = hit.cc === 'stun' || hit.cc === 'knockup' || hit.cc === 'root';
    if (immobilizing) dst.kit.parryImmobilize = true;
    logEvent(world, {
      tick: world.tick,
      kind: 'parry',
      src: hit.src,
      dst: hit.dst,
      amount: hit.amount,
      skill: hit.skill,
      extra: immobilizing ? 'immobilize' : 'damage',
    });
    return { ...empty, blocked: true };
  }
  const fraction = hit.trueFraction > 0 ? hit.trueFraction : 0;
  const trueRaw = hit.amount * fraction;
  const typedRaw = hit.amount - trueRaw;
  const typedDealt =
    hit.type === 'true'
      ? typedRaw
      : typedRaw * resistMultiplier(hit.type === 'physical' ? dst.armor : dst.mr);
  let dealt = trueRaw + typedDealt;
  let absorbed = 0;
  const shieldMatches =
    dst.shield > 0 &&
    world.time < dst.shieldUntil &&
    (dst.shieldType === 'all' || dst.shieldType === hit.type) &&
    hit.type !== 'true';
  if (shieldMatches) {
    // Typed shields soak the resisted part only. True damage passes through.
    const soakable = typedDealt;
    const use = soakable > dst.shield ? dst.shield : soakable > 0 ? soakable : 0;
    dst.shield -= use;
    absorbed = use;
    dealt -= use;
    if (dst.shield <= 0) {
      dst.shield = 0;
      dst.shieldType = 'none';
    }
  }
  if (dealt < 0) dealt = 0;
  dst.hp -= dealt;
  src.damageDealt += dealt;
  dst.damageTaken += dealt;
  if (hit.type === 'physical') src.physDealt += dealt - trueRaw > 0 ? dealt - trueRaw : 0;
  else if (hit.type === 'magic') src.magicDealt += dealt;
  if (dealt > 0 || absorbed > 0) src.hits += 1;
  if (hit.cc !== 'none' && !dispImmune(dst, world.time)) {
    applyCrowd(world, dst, hit);
  } else if (hit.cc !== 'none' && dispImmune(dst, world.time)) {
    logEvent(world, {
      tick: world.tick,
      kind: 'immune',
      src: hit.src,
      dst: hit.dst,
      amount: 0,
      skill: hit.skill,
      extra: hit.cc,
    });
  }
  if (hit.knock > 0 && !dispImmune(dst, world.time)) {
    knockback(world, src, dst, hit.knock);
  }
  logEvent(world, {
    tick: world.tick,
    kind: 'damage',
    src: hit.src,
    dst: hit.dst,
    amount: dealt,
    skill: hit.skill,
    extra: hit.type,
  });
  const killed = dst.hp <= 0;
  return {
    dealt,
    blocked: false,
    killed,
    attack: hit.attack,
    src: hit.src,
    dst: hit.dst,
    skill: hit.skill,
  };
}

function applyCrowd(world: World, dst: Fighter, hit: Hit): void {
  if (hit.cc === 'slow') {
    addStatus(dst, {
      kind: 'slow',
      until: world.time + hit.ccDur,
      amount: hit.slow,
      decay: hit.skill === 'arc-sweep',
      dur: hit.ccDur,
    });
    if (hit.cripple > 0) {
      addStatus(dst, {
        kind: 'cripple',
        until: world.time + hit.ccDur,
        amount: hit.cripple,
        decay: false,
        dur: hit.ccDur,
      });
    }
  } else if (hit.cc === 'stun') {
    addStatus(dst, {
      kind: 'stun',
      until: world.time + hit.ccDur,
      amount: 1,
      decay: false,
      dur: hit.ccDur,
    });
    dst.intent = { t: 'idle', x: dst.x, z: dst.z, targetId: -1 };
  } else if (hit.cc === 'root') {
    addStatus(dst, {
      kind: 'root',
      until: world.time + hit.ccDur,
      amount: 1,
      decay: false,
      dur: hit.ccDur,
    });
  } else if (hit.cc === 'knockup') {
    addStatus(dst, {
      kind: 'knockup',
      until: world.time + hit.ccDur,
      amount: 1,
      decay: false,
      dur: hit.ccDur,
    });
    dst.intent = { t: 'idle', x: dst.x, z: dst.z, targetId: -1 };
  }
  logEvent(world, {
    tick: world.tick,
    kind: 'cc',
    src: hit.src,
    dst: dst.id,
    amount: hit.ccDur,
    skill: hit.skill,
    extra: hit.cc,
  });
}

function knockback(world: World, src: Fighter, dst: Fighter, distance: number): void {
  let dx = dst.x - src.x;
  let dz = dst.z - src.z;
  const l = hypot(dx, dz);
  if (l < 1e-6) {
    dx = src.fx;
    dz = src.fz;
  } else {
    dx /= l;
    dz /= l;
  }
  const allow = travelLimit(dst.x, dst.z, dx, dz, distance, dst.radius, world.map);
  dst.x += dx * allow;
  dst.z += dz * allow;
  if (dst.dash && dst.dash.kind !== 'leap') dst.dash = null;
}

export function healUnit(world: World, id: number, amount: number, skill: string): number {
  const f = world.fighters[id];
  if (!f || f.dead || amount <= 0) return 0;
  const room = f.maxHp - f.hp;
  const gain = amount > room ? room : amount;
  f.hp += gain;
  f.healing += gain;
  if (gain > 0) {
    logEvent(world, {
      tick: world.tick,
      kind: 'heal',
      src: id,
      dst: id,
      amount: gain,
      skill,
      extra: '',
    });
  }
  return gain;
}
