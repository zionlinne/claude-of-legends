import { hypot } from '../exact';
import {
  addStatus,
  attackPeriod,
  bonusAd,
  grounded,
  healUnit,
  moveSpeed,
  rooted,
  stunned,
  untargetable,
  windupTime,
} from './damage';
import { CARDINALS, COS_45, cos, deg, dist, norm } from './math';
import { travelLimit } from './motion';
import {
  levelLerp,
  ORINEL,
  ranked,
  TAVREK,
  tavrekShieldCd,
  tavrekShieldPct,
  tavrekTrueFraction,
} from './spec';
import type { Action, AttackState, DashState, Fighter, Missile, SkillKey, World } from './types';
import { logEvent, rngOf, saveRng } from './world';

export interface CastResult {
  ok: boolean;
  reason: string;
}

export function facingDot(src: Fighter, dst: Fighter, dir: number): number {
  const card = CARDINALS[dir];
  if (!card) return -1;
  const l = hypot(src.x - dst.x, src.z - dst.z);
  if (l < 1e-6) return -1;
  return ((src.x - dst.x) / l) * card.x + ((src.z - dst.z) / l) * card.z;
}

export function tryStartAttack(world: World, f: Fighter, targetId: number): boolean {
  const target = world.fighters[targetId];
  if (!target || target.dead || target.id === f.id) return false;
  if (f.dead || stunned(f, world.time) || untargetable(f, world.time)) return false;
  if (world.time < f.kit.noBasicUntil) return false;
  if (f.cast?.lockAttack) return false;
  if (world.time + 1e-9 < f.attackReadyAt) return false;
  if (untargetable(target, world.time)) return false;
  const bonus = world.time <= f.kit.rangeUntil ? f.kit.rangeBonus : 0;
  if (dist(f.x, f.z, target.x, target.z) > f.attackRange + bonus + target.radius) return false;
  const kind = attackKind(f, world.time);
  const windup = windupTime(f, world.time);
  const cancellable = !(f.kit.lockWindup && (kind === 'split1' || kind === 'split2'));
  let trueFraction = 0;
  let amp = 1;
  if (kind === 'split2' && world.time + 1e-9 >= f.kit.qFirstAt + TAVREK.q.ramp) {
    amp = TAVREK.q.amp;
    trueFraction = tavrekTrueFraction(world.level);
  }
  const attack: AttackState = {
    targetId,
    remaining: windup,
    fresh: true,
    cancellable,
    kind,
    trueFraction,
    amp,
  };
  f.attack = attack;
  f.attackReadyAt = world.time + attackPeriod(f, world.time);
  if (kind === 'split1') {
    f.kit.qFirstAt = world.time;
    f.kit.qRecastAt = world.time + TAVREK.q.recastDelay;
    f.kit.qRecastUntil = f.kit.qRecastAt + TAVREK.q.recastWindow;
    f.kit.qPendingRecast = true;
    f.kit.qEmpowerUntil = -1;
    f.kit.lockWindup = false;
  }
  if (kind === 'split2') {
    f.kit.qAwaitSecond = false;
    f.kit.qEmpowerUntil = -1;
    f.kit.lockWindup = false;
  }
  face(f, target.x, target.z);
  return true;
}

function attackKind(f: Fighter, time: number): string {
  if (f.characterId === 'orinel' && f.kit.bladeCharges > 0 && time <= f.kit.bladeUntil) {
    return f.kit.bladeCharges >= 2 ? 'blade1' : 'blade2';
  }
  if (f.characterId === 'tavrek' && f.kit.qAwaitSecond && time <= f.kit.qEmpowerUntil)
    return 'split2';
  if (
    f.characterId === 'tavrek' &&
    time <= f.kit.qEmpowerUntil &&
    f.kit.qEmpowerUntil >= 0 &&
    !f.kit.qPendingRecast
  ) {
    return 'split1';
  }
  return 'basic';
}

export function fireAttack(world: World, f: Fighter): void {
  const attack = f.attack;
  if (!attack) return;
  const target = world.fighters[attack.targetId];
  f.attack = null;
  if (!target || target.dead || untargetable(target, world.time)) return;
  const bonus = world.time <= f.kit.rangeUntil ? f.kit.rangeBonus : 0;
  if (dist(f.x, f.z, target.x, target.z) > f.attackRange + bonus + target.radius + 8) return;
  if (attack.kind === 'blade1' || attack.kind === 'blade2') {
    f.kit.bladeCharges -= 1;
    if (f.kit.bladeCharges < 0) f.kit.bladeCharges = 0;
  }
  let amount = f.ad;
  let trueFraction = 0;
  let slow = 0;
  let slowDur = 0;
  if (attack.kind === 'blade2') {
    amount = f.ad * ranked(ORINEL.e.second, world.ranks.e);
  } else if (attack.kind === 'blade1') {
    slow = ORINEL.e.slow;
    slowDur = ORINEL.e.slowDuration;
  } else if (attack.kind === 'split1' || attack.kind === 'split2') {
    const ratio = ranked(TAVREK.q.tad, world.ranks.q);
    const bonusDmg = f.ad * ratio * attack.amp;
    amount = f.ad + bonusDmg;
    trueFraction = attack.trueFraction;
    const ms = ranked(TAVREK.q.ms, world.ranks.q);
    f.kit.msBonus = ms;
    f.kit.msUntil = world.time + TAVREK.q.msDuration;
    f.kit.msDecay = false;
  }
  if (
    f.characterId === 'tavrek' &&
    target.kit.ringUntil > world.time &&
    target.kit.ringCaster === f.id
  ) {
    const extra = target.hp * ranked(TAVREK.r.currentHp, world.ranks.r);
    world.hits.push({
      src: f.id,
      dst: target.id,
      amount: extra,
      type: 'magic',
      trueFraction: 0,
      skill: 'close-the-ring',
      cc: 'none',
      ccDur: 0,
      slow: 0,
      cripple: 0,
      knock: 0,
      attack: false,
      vital: false,
    });
  }
  world.hits.push({
    src: f.id,
    dst: target.id,
    amount,
    type: 'physical',
    trueFraction,
    skill: attack.kind,
    cc: slow > 0 ? 'slow' : 'none',
    ccDur: slowDur,
    slow,
    cripple: 0,
    knock: 0,
    attack: true,
    vital: f.characterId === 'orinel',
  });
}

export function applyCommand(world: World, id: number, action: Action): CastResult {
  const f = world.fighters[id];
  if (!f) return { ok: false, reason: 'bad-actor' };
  if (f.dead) return { ok: false, reason: 'dead' };
  if (action.t === 'stop' || action.t === 'cancel') {
    f.intent = { t: 'idle', x: f.x, z: f.z, targetId: -1 };
    cancelAttack(f, true);
    return { ok: true, reason: '' };
  }
  if (action.t === 'move') {
    if (!Number.isFinite(action.x) || !Number.isFinite(action.z))
      return { ok: false, reason: 'bad-action' };
    if (stunned(f, world.time) || (f.cast?.lockMove ?? false))
      return { ok: false, reason: 'locked' };
    f.intent = { t: 'move', x: action.x, z: action.z, targetId: -1 };
    cancelAttack(f, true);
    return { ok: true, reason: '' };
  }
  if (action.t === 'attack') {
    if (stunned(f, world.time)) return { ok: false, reason: 'stunned' };
    const target = world.fighters[action.targetId];
    if (!target || target.dead) return { ok: false, reason: 'no-target' };
    f.intent = { t: 'attack', x: target.x, z: target.z, targetId: target.id };
    return { ok: true, reason: '' };
  }
  if (action.t === 'skill')
    return castSkill(world, f, action.key, action.x, action.z, action.targetId);
  return { ok: false, reason: 'bad-action' };
}

function cancelAttack(f: Fighter, onlyCancellable: boolean): void {
  if (!f.attack) return;
  if (onlyCancellable && !f.attack.cancellable) return;
  f.attack = null;
  f.attackReadyAt = 0;
}

export function castSkill(
  world: World,
  f: Fighter,
  key: SkillKey,
  x: number,
  z: number,
  targetId: number,
): CastResult {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return { ok: false, reason: 'bad-action' };
  if (f.dead) return { ok: false, reason: 'dead' };
  if (stunned(f, world.time)) return { ok: false, reason: 'stunned' };
  if (f.cast?.lockCast) return { ok: false, reason: 'locked' };
  if (f.characterId === 'orinel') return castOrinel(world, f, key, x, z, targetId);
  return castTavrek(world, f, key, x, z, targetId);
}

function castOrinel(
  world: World,
  f: Fighter,
  key: SkillKey,
  x: number,
  z: number,
  targetId: number,
): CastResult {
  if (key === 'Q') {
    if (f.cd.Q > 0) return { ok: false, reason: 'cd' };
    if (rooted(f, world.time) || grounded(f, world.time)) return { ok: false, reason: 'rooted' };
    const aim = aimDir(f, x, z);
    const want = dist(f.x, f.z, x, z);
    let length = want;
    if (length < ORINEL.q.dashMin) length = ORINEL.q.dashMin;
    if (length > ORINEL.q.dashMax) length = ORINEL.q.dashMax;
    const speed = lungeSpeed(world, f);
    f.dash = dashTo(f, aim, length, speed, {
      skill: 'keen-lunge',
      kind: 'lunge',
      stopOnChampion: false,
      breakOnStun: true,
      breakOnRoot: true,
      stabOnEnd: true,
      arrive: 'stab',
      targetId: -1,
    });
    f.cd.Q = ranked(ORINEL.q.cooldown, world.ranks.q);
    f.casts += 1;
    face(f, f.x + aim.x, f.z + aim.z);
    logEvent(world, {
      tick: world.tick,
      kind: 'cast',
      src: f.id,
      dst: -1,
      amount: 0,
      skill: 'Q',
      extra: 'orinel',
    });
    return { ok: true, reason: '' };
  }
  if (key === 'W') {
    if (f.cd.W > 0) return { ok: false, reason: 'cd' };
    f.cast = {
      skill: 'W',
      kind: 'mirror-guard',
      elapsed: 0,
      duration: ORINEL.w.parry,
      fireAt: ORINEL.w.stabAt,
      fired: false,
      done: false,
      fresh: true,
      aimX: x,
      aimZ: z,
      targetId: -1,
      lockMove: true,
      lockAttack: true,
      lockCast: true,
      interruptible: true,
    };
    f.kit.parryUntil = world.time + ORINEL.w.parry;
    f.kit.parryImmobilize = false;
    f.cd.W = ranked(ORINEL.w.cooldown, world.ranks.w);
    f.casts += 1;
    f.dash = null;
    logEvent(world, {
      tick: world.tick,
      kind: 'cast',
      src: f.id,
      dst: -1,
      amount: 0,
      skill: 'W',
      extra: 'orinel',
    });
    return { ok: true, reason: '' };
  }
  if (key === 'E') {
    if (f.cd.E > 0) return { ok: false, reason: 'cd' };
    f.kit.bladeCharges = 2;
    f.kit.bladeUntil = world.time + ORINEL.e.window;
    f.kit.asBonus = ranked(ORINEL.e.as, world.ranks.e);
    f.kit.asUntil = f.kit.bladeUntil;
    f.kit.rangeBonus = ORINEL.e.bonusRange;
    f.kit.rangeUntil = f.kit.bladeUntil;
    f.attackReadyAt = world.time;
    cancelAttack(f, false);
    f.cd.E = ranked(ORINEL.e.cooldown, world.ranks.e);
    f.casts += 1;
    logEvent(world, {
      tick: world.tick,
      kind: 'cast',
      src: f.id,
      dst: -1,
      amount: 0,
      skill: 'E',
      extra: 'orinel',
    });
    return { ok: true, reason: '' };
  }
  const target = world.fighters[targetId];
  if (!target || target.dead || target.id === f.id) return { ok: false, reason: 'no-target' };
  if (untargetable(target, world.time)) return { ok: false, reason: 'untargetable' };
  if (dist(f.x, f.z, target.x, target.z) > ORINEL.r.range + target.radius)
    return { ok: false, reason: 'range' };
  if (f.cd.R > 0) return { ok: false, reason: 'cd' };
  target.kit.vitals = target.kit.vitals.filter((v) => v.ownerId !== f.id);
  target.kit.ultCaster = f.id;
  target.kit.ultUntil = world.time + ORINEL.r.duration;
  target.kit.ultArmAt = world.time + ORINEL.r.markDelay;
  target.kit.ultHits = 0;
  target.kit.ultResolved = false;
  f.cd.R = ranked(ORINEL.r.cooldown, world.ranks.r);
  f.casts += 1;
  logEvent(world, {
    tick: world.tick,
    kind: 'cast',
    src: f.id,
    dst: target.id,
    amount: 0,
    skill: 'R',
    extra: 'orinel',
  });
  return { ok: true, reason: '' };
}

function lungeSpeed(world: World, f: Fighter): number {
  const bonus = moveSpeed(f, world.time) - f.baseMs;
  if (bonus >= 0) {
    const speed = ORINEL.q.speedBase + ORINEL.q.speedBonusPos * bonus;
    return speed > ORINEL.q.speedCap ? ORINEL.q.speedCap : speed;
  }
  const speed = ORINEL.q.speedBase + ORINEL.q.speedBonusNeg * bonus;
  return speed < ORINEL.q.speedFloor ? ORINEL.q.speedFloor : speed;
}

function castTavrek(
  world: World,
  f: Fighter,
  key: SkillKey,
  x: number,
  z: number,
  targetId: number,
): CastResult {
  if (key === 'Q') {
    const recast =
      f.kit.qPendingRecast && world.time >= f.kit.qRecastAt && world.time <= f.kit.qRecastUntil;
    if (!recast && f.cd.Q > 0) return { ok: false, reason: 'cd' };
    if (recast) {
      f.kit.qPendingRecast = false;
      f.kit.qAwaitSecond = true;
      f.kit.qEmpowerUntil = world.time + TAVREK.q.empowerWindow;
      f.kit.lockWindup = true;
      f.kit.rangeBonus = TAVREK.q.bonusRange;
      f.kit.rangeUntil = f.kit.qEmpowerUntil;
    } else {
      f.kit.qPendingRecast = false;
      f.kit.qAwaitSecond = false;
      f.kit.qEmpowerUntil = world.time + TAVREK.q.empowerWindow;
      f.kit.lockWindup = true;
      f.kit.rangeBonus = TAVREK.q.bonusRange;
      f.kit.rangeUntil = f.kit.qEmpowerUntil;
      f.cd.Q = ranked(TAVREK.q.cooldown, world.ranks.q);
    }
    f.attackReadyAt = world.time;
    cancelAttack(f, false);
    f.casts += 1;
    logEvent(world, {
      tick: world.tick,
      kind: 'cast',
      src: f.id,
      dst: -1,
      amount: 0,
      skill: 'Q',
      extra: 'tavrek',
    });
    return { ok: true, reason: '' };
  }
  if (key === 'W') {
    if (f.cd.W > 0) return { ok: false, reason: 'cd' };
    f.cast = {
      skill: 'W',
      kind: 'arc-sweep',
      elapsed: 0,
      duration: TAVREK.w.charge,
      fireAt: -1,
      fired: false,
      done: false,
      fresh: true,
      aimX: x,
      aimZ: z,
      targetId: -1,
      lockMove: false,
      lockAttack: true,
      lockCast: false,
      interruptible: true,
    };
    f.kit.noBasicUntil = world.time + TAVREK.w.charge + TAVREK.w.recover;
    f.kit.ghostUntil = world.time + TAVREK.w.charge;
    f.cd.W = ranked(TAVREK.w.cooldown, world.ranks.w);
    f.casts += 1;
    face(f, x, z);
    logEvent(world, {
      tick: world.tick,
      kind: 'cast',
      src: f.id,
      dst: -1,
      amount: 0,
      skill: 'W',
      extra: 'tavrek',
    });
    return { ok: true, reason: '' };
  }
  if (key === 'E') {
    if (world.time < f.kit.perchUntil) return startDive(world, f, x, z);
    if (f.cd.E > 0) return { ok: false, reason: 'cd' };
    if (grounded(f, world.time)) return { ok: false, reason: 'grounded' };
    const aim = aimDir(f, x, z);
    spawnMissile(world, f, {
      skill: 'wall-anchor',
      kind: 'hook',
      ux: aim.x,
      uz: aim.z,
      speed: TAVREK.e.hookSpeed,
      radius: TAVREK.e.hookRadius,
      remaining: TAVREK.e.hookRange,
      collidesUnits: false,
      collidesTerrain: true,
      stopOnChampion: false,
      blockedByParry: true,
      damage: 0,
      damageType: 'physical',
      cc: 'none',
      ccDur: 0,
      slow: 0,
      cripple: 0,
    });
    f.cd.E = ranked(TAVREK.e.cooldown, world.ranks.e);
    f.casts += 1;
    face(f, f.x + aim.x, f.z + aim.z);
    logEvent(world, {
      tick: world.tick,
      kind: 'cast',
      src: f.id,
      dst: -1,
      amount: 0,
      skill: 'E',
      extra: 'tavrek',
    });
    return { ok: true, reason: '' };
  }
  const target = world.fighters[targetId];
  if (!target || target.dead || target.id === f.id) return { ok: false, reason: 'no-target' };
  if (untargetable(target, world.time)) return { ok: false, reason: 'untargetable' };
  if (dist(f.x, f.z, target.x, target.z) > TAVREK.r.range + target.radius)
    return { ok: false, reason: 'range' };
  if (f.cd.R > 0) return { ok: false, reason: 'cd' };
  const length = dist(f.x, f.z, target.x, target.z);
  const speed = length > 1 ? length / TAVREK.r.leap : 1;
  f.dash = {
    skill: 'close-the-ring',
    kind: 'leap',
    tx: target.x,
    tz: target.z,
    speed,
    targetId: target.id,
    stopOnChampion: false,
    breakOnStun: false,
    breakOnRoot: false,
    stabOnEnd: false,
    arrive: 'ring',
  };
  addStatus(f, {
    kind: 'untargetable',
    until: world.time + TAVREK.r.leap,
    amount: 1,
    decay: false,
    dur: TAVREK.r.leap,
  });
  addStatus(f, {
    kind: 'dispImmune',
    until: world.time + TAVREK.r.leap,
    amount: 1,
    decay: false,
    dur: TAVREK.r.leap,
  });
  if (target.cast?.interruptible) target.cast = null;
  if (target.attack?.cancellable) {
    target.attack = null;
    target.attackReadyAt = world.time;
  }
  f.cd.R = ranked(TAVREK.r.cooldown, world.ranks.r);
  f.casts += 1;
  logEvent(world, {
    tick: world.tick,
    kind: 'cast',
    src: f.id,
    dst: target.id,
    amount: 0,
    skill: 'R',
    extra: 'tavrek',
  });
  return { ok: true, reason: '' };
}

function startDive(world: World, f: Fighter, x: number, z: number): CastResult {
  if (rooted(f, world.time) || grounded(f, world.time)) return { ok: false, reason: 'rooted' };
  const aim = aimDir(f, x, z);
  let length = TAVREK.e.diveShort;
  for (const other of world.fighters) {
    if (other.id === f.id || other.dead) continue;
    if (dist(f.x, f.z, other.x, other.z) > TAVREK.e.diveSeek) continue;
    const toward = norm(other.x - f.x, other.z - f.z);
    if (toward.x * aim.x + toward.z * aim.z > 0.5) length = TAVREK.e.diveLong;
  }
  const speed = TAVREK.e.diveSpeedBase + TAVREK.e.diveSpeedMs * moveSpeed(f, world.time);
  f.dash = dashTo(f, aim, length, speed, {
    skill: 'anchor-dive',
    kind: 'dive',
    stopOnChampion: true,
    breakOnStun: true,
    breakOnRoot: false,
    stabOnEnd: false,
    arrive: 'dive',
    targetId: -1,
  });
  f.kit.perchUntil = -1;
  f.casts += 1;
  logEvent(world, {
    tick: world.tick,
    kind: 'cast',
    src: f.id,
    dst: -1,
    amount: 0,
    skill: 'E2',
    extra: 'tavrek',
  });
  return { ok: true, reason: '' };
}

function dashTo(
  f: Fighter,
  aim: { x: number; z: number },
  length: number,
  speed: number,
  rest: Omit<DashState, 'tx' | 'tz' | 'speed'>,
): DashState {
  return {
    ...rest,
    tx: f.x + aim.x * length,
    tz: f.z + aim.z * length,
    speed,
  };
}

export function spawnMissile(
  world: World,
  f: Fighter,
  spec: Omit<Missile, 'id' | 'ownerId' | 'x' | 'z' | 'alive'>,
): void {
  world.missiles.push({
    ...spec,
    id: world.nextMissile,
    ownerId: f.id,
    x: f.x,
    z: f.z,
    alive: true,
  });
  world.nextMissile += 1;
}

export function onCastFire(world: World, f: Fighter): void {
  const cast = f.cast;
  if (!cast) return;
  if (cast.kind === 'mirror-guard') {
    const aim = aimDir(f, cast.aimX, cast.aimZ);
    const stun = f.kit.parryImmobilize;
    spawnMissile(world, f, {
      skill: 'mirror-guard',
      kind: stun ? 'riposte-stun' : 'riposte-slow',
      ux: aim.x,
      uz: aim.z,
      speed: ORINEL.w.missileSpeed,
      radius: ORINEL.w.missileRadius,
      remaining: ORINEL.w.range,
      collidesUnits: true,
      collidesTerrain: true,
      stopOnChampion: true,
      blockedByParry: true,
      damage: ranked(ORINEL.w.damage, world.ranks.w) + ORINEL.w.apRatio * f.ap,
      damageType: 'magic',
      cc: stun ? 'stun' : 'slow',
      ccDur: ORINEL.w.cc,
      slow: ORINEL.w.slow,
      cripple: ORINEL.w.cripple,
    });
  }
}

export function onCastEnd(world: World, f: Fighter): void {
  const cast = f.cast;
  if (!cast) return;
  if (cast.kind === 'arc-sweep') {
    const aim = aimDir(f, cast.aimX, cast.aimZ);
    const half = cos(deg(TAVREK.w.halfAngleDeg));
    const base = ranked(TAVREK.w.damage, world.ranks.w) + TAVREK.w.bonusAd * bonusAd(f);
    const outerPct = ranked(TAVREK.w.outerHp, world.ranks.w) + TAVREK.w.outerPerAd * bonusAd(f);
    for (const other of world.fighters) {
      if (other.id === f.id || other.dead) continue;
      const dx = other.x - f.x;
      const dz = other.z - f.z;
      const d = hypot(dx, dz);
      if (d > TAVREK.w.length + other.radius || d < 1e-6) continue;
      const dot = (dx / d) * aim.x + (dz / d) * aim.z;
      if (dot < half) continue;
      const outer = d > TAVREK.w.inner;
      world.hits.push({
        src: f.id,
        dst: other.id,
        amount: base,
        type: 'physical',
        trueFraction: 0,
        skill: 'arc-sweep',
        cc: outer ? 'slow' : 'none',
        ccDur: outer ? TAVREK.w.slowDuration : 0,
        slow: outer ? TAVREK.w.slow : 0,
        cripple: 0,
        knock: 0,
        attack: false,
        vital: false,
      });
      if (outer) {
        world.hits.push({
          src: f.id,
          dst: other.id,
          amount: other.maxHp * outerPct,
          type: 'physical',
          trueFraction: 0,
          skill: 'arc-sweep-outer',
          cc: 'none',
          ccDur: 0,
          slow: 0,
          cripple: 0,
          knock: 0,
          attack: false,
          vital: false,
        });
      }
    }
  }
  if (cast.kind === 'mirror-guard') f.kit.parryUntil = world.time;
}

export function onDashEnd(
  world: World,
  f: Fighter,
  how: 'arrive' | 'wall' | 'hit' | 'break',
): void {
  const dash = f.dash;
  f.dash = null;
  f.vx = 0;
  f.vz = 0;
  if (!dash) return;
  if (how === 'break') return;
  if (dash.arrive === 'stab' && dash.stabOnEnd) {
    const victim = pickStab(world, f);
    if (victim) {
      world.hits.push({
        src: f.id,
        dst: victim.id,
        amount:
          ranked(ORINEL.q.damage, world.ranks.q) +
          ranked(ORINEL.q.bonusAd, world.ranks.q) * bonusAd(f),
        type: 'physical',
        trueFraction: 0,
        skill: 'keen-lunge',
        cc: 'none',
        ccDur: 0,
        slow: 0,
        cripple: 0,
        knock: 0,
        attack: false,
        vital: true,
      });
      f.cd.Q *= ORINEL.q.refund;
    }
  }
  if (dash.arrive === 'reel' && (how === 'arrive' || how === 'wall')) {
    f.kit.perchUntil = world.time + TAVREK.e.hang;
  }
  if (dash.arrive === 'dive') {
    const radius = TAVREK.e.hitRadius;
    const dmg = ranked(TAVREK.e.damage, world.ranks.e) + TAVREK.e.bonusAd * bonusAd(f);
    for (const other of world.fighters) {
      if (other.id === f.id || other.dead) continue;
      if (dist(f.x, f.z, other.x, other.z) > radius) continue;
      world.hits.push({
        src: f.id,
        dst: other.id,
        amount: dmg,
        type: 'physical',
        trueFraction: 0,
        skill: 'anchor-dive',
        cc: 'knockup',
        ccDur: TAVREK.e.stun,
        slow: 0,
        cripple: 0,
        knock: TAVREK.e.knockback,
        attack: false,
        vital: false,
      });
    }
    f.kit.asBonus = ranked(TAVREK.e.as, world.ranks.e);
    f.kit.asUntil = world.time + TAVREK.e.asDuration;
  }
  if (dash.arrive === 'ring') openRing(world, f, dash.targetId);
}

function pickStab(world: World, f: Fighter): Fighter | null {
  let best: Fighter | null = null;
  let bestScore = 1e9;
  for (const other of world.fighters) {
    if (other.id === f.id || other.dead) continue;
    const d = dist(f.x, f.z, other.x, other.z);
    if (d > ORINEL.q.stabRadius + other.radius) continue;
    const facing = other.kit.vitals.some(
      (v) => v.ownerId === f.id && world.time >= v.armedAt && facingDot(f, other, v.dir) >= COS_45,
    );
    const score = (facing ? 0 : 1000) + d;
    if (score < bestScore) {
      bestScore = score;
      best = other;
    }
  }
  return best;
}

function openRing(world: World, f: Fighter, targetId: number): void {
  const locked = world.fighters[targetId] ?? null;
  const victim = locked && !locked.dead ? locked : null;
  const radius = TAVREK.r.radius;
  const duration = ranked(TAVREK.r.duration, world.ranks.r);
  f.kit.ringUntil = world.time + duration;
  f.kit.ringX = f.x;
  f.kit.ringZ = f.z;
  f.kit.ringR = radius;
  f.kit.ringCaster = f.id;
  f.kit.ringTarget = victim?.id ?? -1;
  f.kit.ringLeftAt = -1;
  if (victim) {
    victim.kit.ringUntil = f.kit.ringUntil;
    victim.kit.ringX = f.x;
    victim.kit.ringZ = f.z;
    victim.kit.ringR = radius;
    victim.kit.ringCaster = f.id;
  }
  world.zones.push({
    kind: 'ring',
    x: f.x,
    z: f.z,
    r: radius,
    until: f.kit.ringUntil,
    ownerId: f.id,
    perSecond: 0,
    accrue: 0,
  });
  for (const other of world.fighters) {
    if (other.id === f.id || other.id === victim?.id || other.dead) continue;
    const dx = other.x - f.x;
    const dz = other.z - f.z;
    const d = hypot(dx, dz);
    if (d > radius) continue;
    const ux = d > 1e-6 ? dx / d : 1;
    const uz = d > 1e-6 ? dz / d : 0;
    const need = radius - d;
    const allow = travelLimit(other.x, other.z, ux, uz, need, other.radius, world.map);
    other.x += ux * allow;
    other.z += uz * allow;
  }
  logEvent(world, {
    tick: world.tick,
    kind: 'zone',
    src: f.id,
    dst: victim?.id ?? -1,
    amount: radius,
    skill: 'close-the-ring',
    extra: '',
  });
}

export function onMissileTerrain(world: World, missile: Missile): void {
  if (missile.kind !== 'hook') return;
  const owner = world.fighters[missile.ownerId];
  if (!owner || owner.dead) return;
  // The missile kisses the wall with its own radius. Reel the body to a
  // point where the fighter's radius is clear of that face, or the perch
  // is stuck inside the wall and the dive cannot leave.
  const back = norm(owner.x - missile.x, owner.z - missile.z);
  const gap = owner.radius - missile.radius + 4;
  owner.dash = {
    skill: 'wall-anchor',
    kind: 'reel',
    tx: missile.x + back.x * gap,
    tz: missile.z + back.z * gap,
    speed: TAVREK.e.reelSpeed,
    targetId: -1,
    stopOnChampion: false,
    breakOnStun: true,
    breakOnRoot: false,
    stabOnEnd: false,
    arrive: 'reel',
  };
}

export function afterHits(
  world: World,
  outcomes: {
    dealt: number;
    blocked: boolean;
    src: number;
    dst: number;
    skill: string;
    attack: boolean;
  }[],
): void {
  for (const outcome of outcomes) {
    const src = world.fighters[outcome.src];
    const dst = world.fighters[outcome.dst];
    if (!src || !dst) continue;
    if (outcome.skill === 'arc-sweep-outer' && outcome.dealt > 0 && !outcome.blocked) {
      healUnit(world, src.id, outcome.dealt * TAVREK.w.healRatio, 'arc-sweep');
    }
    if (
      !outcome.blocked &&
      outcome.dealt > 0 &&
      src.characterId === 'orinel' &&
      outcome.skill !== 'vital-mark'
    ) {
      procVital(world, src, dst);
    }
    if (outcome.attack && !outcome.blocked && src.characterId === 'tavrek' && src.kit.wardReady) {
      const kind = wardKind(src, dst);
      src.shield = src.maxHp * tavrekShieldPct(world.level);
      src.shieldType = kind;
      src.shieldUntil = world.time + TAVREK.passive.duration;
      src.kit.wardReady = false;
      src.kit.wardPendingCd = true;
      logEvent(world, {
        tick: world.tick,
        kind: 'shield',
        src: src.id,
        dst: src.id,
        amount: src.shield,
        skill: 'adaptive-ward',
        extra: kind,
      });
    }
  }
}

function wardKind(src: Fighter, dst: Fighter): 'physical' | 'magic' {
  const physW = dst.physDealt * (100 / (100 + (src.armor > 0 ? src.armor : 0)));
  const magW = dst.magicDealt * (100 / (100 + (src.mr > 0 ? src.mr : 0)));
  if (physW === 0 && magW === 0) return dst.primary === 'magic' ? 'magic' : 'physical';
  return physW >= magW ? 'physical' : 'magic';
}

function procVital(world: World, src: Fighter, dst: Fighter): void {
  let best = -1;
  let bestDot = COS_45 - 1e-6;
  for (let i = 0; i < dst.kit.vitals.length; i++) {
    const slot = dst.kit.vitals[i];
    if (!slot || slot.ownerId !== src.id) continue;
    if (world.time < slot.armedAt || world.time >= slot.expiresAt) continue;
    const dot = facingDot(src, dst, slot.dir);
    if (dot >= COS_45 && dot > bestDot) {
      bestDot = dot;
      best = i;
    }
  }
  if (best < 0) return;
  const slot = dst.kit.vitals[best];
  if (!slot) return;
  const pct = ORINEL.vital.maxHp + ORINEL.vital.perBonusAd * bonusAd(src);
  world.hits.push({
    src: src.id,
    dst: dst.id,
    amount: dst.maxHp * pct,
    type: 'true',
    trueFraction: 1,
    skill: 'vital-mark',
    cc: 'none',
    ccDur: 0,
    slow: 0,
    cripple: 0,
    knock: 0,
    attack: false,
    vital: false,
  });
  const heal = levelLerp(world.level, ORINEL.vital.healStart, ORINEL.vital.healEnd);
  healUnit(world, src.id, heal, 'vital-mark');
  const ms = ORINEL.r.msBase + ORINEL.r.msPerRank * world.ranks.r;
  src.kit.msBonus = ms;
  src.kit.msUntil = world.time + ORINEL.r.msDecay;
  src.kit.msDecay = true;
  if (slot.fromUlt) dst.kit.ultHits += 1;
  else dst.kit.nextVitalAt = world.time;
  dst.kit.vitals.splice(best, 1);
  dst.kit.lastVitalDir = slot.dir;
  if (slot.fromUlt && dst.kit.ultHits >= 4 && !dst.kit.ultResolved) {
    spawnVictory(world, src, dst);
  }
  logEvent(world, {
    tick: world.tick,
    kind: 'vital',
    src: src.id,
    dst: dst.id,
    amount: dst.maxHp * pct,
    skill: 'vital-mark',
    extra: slot.fromUlt ? 'ult' : 'mark',
  });
}

function spawnVictory(world: World, src: Fighter, at: Fighter): void {
  at.kit.ultResolved = true;
  src.kit.ultResolved = true;
  const per = ranked(ORINEL.r.healPerSecond, world.ranks.r) + ORINEL.r.healBonusAd * bonusAd(src);
  world.zones.push({
    kind: 'victory',
    x: at.x,
    z: at.z,
    r: ORINEL.r.healRadius,
    until: world.time + ORINEL.r.healDuration,
    ownerId: src.id,
    perSecond: per,
    accrue: 0,
  });
  logEvent(world, {
    tick: world.tick,
    kind: 'zone',
    src: src.id,
    dst: at.id,
    amount: per,
    skill: 'fourfold-claim',
    extra: 'victory',
  });
}

export function tickPassives(world: World): void {
  for (const f of world.fighters) {
    if (f.characterId !== 'orinel' || f.dead) continue;
    for (const enemy of world.fighters) {
      if (enemy.id === f.id || enemy.dead) continue;
      const inRange = dist(f.x, f.z, enemy.x, enemy.z) <= ORINEL.vital.radius;
      if (
        enemy.kit.ultArmAt >= 0 &&
        enemy.kit.ultCaster === f.id &&
        world.time >= enemy.kit.ultArmAt
      ) {
        enemy.kit.vitals = [0, 1, 2, 3].map((dir) => ({
          dir,
          armedAt: world.time,
          expiresAt: enemy.kit.ultUntil,
          fromUlt: true,
          ownerId: f.id,
        }));
        enemy.kit.ultArmAt = -1;
      }
      const ulting =
        enemy.kit.vitals.some((v) => v.fromUlt && v.ownerId === f.id) || enemy.kit.ultArmAt >= 0;
      if (ulting) continue;
      const idx = enemy.kit.vitals.findIndex((v) => !v.fromUlt && v.ownerId === f.id);
      if (idx >= 0) {
        const slot = enemy.kit.vitals[idx];
        if (slot && world.time >= slot.expiresAt) {
          enemy.kit.vitals.splice(idx, 1);
          if (inRange) addVital(world, f, enemy);
        }
      } else if (inRange && world.time >= enemy.kit.nextVitalAt) {
        addVital(world, f, enemy);
      }
      if (
        enemy.kit.ultUntil > 0 &&
        world.time < enemy.kit.ultUntil &&
        dist(f.x, f.z, enemy.x, enemy.z) <= ORINEL.r.near
      ) {
        const ms = ORINEL.r.msBase + ORINEL.r.msPerRank * world.ranks.r;
        if (!(f.kit.msDecay && f.kit.msUntil > world.time && f.kit.msBonus >= ms)) {
          f.kit.msBonus = ms;
          f.kit.msUntil = world.time + 0.05;
          f.kit.msDecay = false;
        }
      }
    }
  }
  for (const f of world.fighters) {
    if (f.characterId !== 'tavrek') continue;
    if (f.kit.wardPendingCd && (f.shield <= 0 || world.time >= f.shieldUntil)) {
      f.kit.wardPendingCd = false;
      f.shield = 0;
      f.shieldType = 'none';
      f.kit.wardCdUntil = world.time + tavrekShieldCd(world.level);
    }
    if (!f.kit.wardReady && !f.kit.wardPendingCd && world.time >= f.kit.wardCdUntil)
      f.kit.wardReady = true;
    if (f.kit.ringUntil > world.time && f.kit.ringCaster === f.id) {
      // Death starts the same one-second shutdown as walking out. A dead
      // caster standing inside the circle must not clear that timer.
      if (f.dead) {
        if (f.kit.ringLeftAt < 0) f.kit.ringLeftAt = world.time;
        else if (world.time >= f.kit.ringLeftAt + TAVREK.r.leaveGrace) endRing(world, f);
      } else {
        const outside = dist(f.x, f.z, f.kit.ringX, f.kit.ringZ) > f.kit.ringR;
        if (outside) {
          if (f.kit.ringLeftAt < 0) f.kit.ringLeftAt = world.time;
          else if (world.time >= f.kit.ringLeftAt + TAVREK.r.leaveGrace) endRing(world, f);
        } else f.kit.ringLeftAt = -1;
      }
    }
  }
  for (const zone of world.zones) {
    if (zone.kind !== 'victory' || world.time > zone.until) continue;
    zone.accrue += 0.01;
    if (zone.accrue + 1e-9 < 0.25) continue;
    zone.accrue -= 0.25;
    const tickHeal = zone.perSecond * 0.25;
    for (const f of world.fighters) {
      if (f.dead || f.id !== zone.ownerId) continue;
      if (dist(f.x, f.z, zone.x, zone.z) <= zone.r)
        healUnit(world, f.id, tickHeal, 'fourfold-claim');
    }
  }
  world.zones = world.zones.filter((z) => z.until > world.time);
}

function endRing(world: World, caster: Fighter): void {
  caster.kit.ringUntil = world.time;
  for (const f of world.fighters) {
    if (f.kit.ringCaster === caster.id) f.kit.ringUntil = world.time;
  }
  for (const zone of world.zones) {
    if (zone.kind === 'ring' && zone.ownerId === caster.id) zone.until = world.time;
  }
}

function addVital(world: World, owner: Fighter, enemy: Fighter): void {
  const dir = pickDir(world, enemy.kit.lastVitalDir);
  enemy.kit.lastVitalDir = dir;
  enemy.kit.vitals.push({
    dir,
    armedAt: world.time + ORINEL.vital.arm,
    expiresAt: world.time + ORINEL.vital.arm + ORINEL.vital.linger,
    fromUlt: false,
    ownerId: owner.id,
  });
}

function pickDir(world: World, previous: number): number {
  const options: number[] = [];
  for (let i = 0; i < 4; i++) if (i !== previous) options.push(i);
  const rng = rngOf(world);
  const index = rng.int(options.length);
  saveRng(world, rng);
  return options[index] ?? 0;
}

// A downed locked target is released so a later respawn is not pulled back
// into the circle. A downed caster starts the one-second zone end.
export function noteDowned(world: World, dead: Fighter): void {
  if (dead.kit.ringCaster >= 0 && dead.kit.ringCaster !== dead.id) {
    const caster = world.fighters[dead.kit.ringCaster];
    if (caster && caster.kit.ringTarget === dead.id) caster.kit.ringTarget = -1;
    dead.kit.ringUntil = world.time;
    dead.kit.ringR = 0;
    dead.kit.ringCaster = -1;
  }
  if (
    dead.kit.ringCaster === dead.id &&
    dead.kit.ringUntil > world.time &&
    dead.kit.ringLeftAt < 0
  ) {
    dead.kit.ringLeftAt = world.time;
  }
}

export function noteDeathVictory(world: World, dead: Fighter): void {
  if (dead.kit.ultCaster < 0 || dead.kit.ultHits < 1 || dead.kit.ultResolved) return;
  const src = world.fighters[dead.kit.ultCaster];
  if (!src) return;
  spawnVictory(world, src, dead);
}

export function clampRings(world: World): void {
  for (const f of world.fighters) {
    if (f.kit.ringUntil <= world.time || f.kit.ringR <= 0) continue;
    if (f.kit.ringCaster === f.id) continue;
    const dx = f.x - f.kit.ringX;
    const dz = f.z - f.kit.ringZ;
    const d = hypot(dx, dz);
    if (d > f.kit.ringR) {
      const ux = d > 1e-6 ? dx / d : 1;
      const uz = d > 1e-6 ? dz / d : 0;
      f.x = f.kit.ringX + ux * f.kit.ringR;
      f.z = f.kit.ringZ + uz * f.kit.ringR;
    }
  }
}

function aimDir(f: Fighter, x: number, z: number): { x: number; z: number } {
  return norm(x - f.x, z - f.z);
}

function face(f: Fighter, x: number, z: number): void {
  const n = norm(x - f.x, z - f.z);
  f.fx = n.x;
  f.fz = n.z;
}

export function publicParams(): {
  orinel: typeof ORINEL;
  tavrek: typeof TAVREK;
} {
  return { orinel: ORINEL, tavrek: TAVREK };
}
