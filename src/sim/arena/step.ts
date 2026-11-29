// One tick of the arena. Order is part of the rules:
//   1. cooldowns and expired statuses
//   2. due commands, fighter id then sequence (call order does not matter)
//   3. dashes, then walking
//   4. missiles, continuous against units and walls
//   5. advance cast and attack timers
//   6. flush hits so far (a stun lands before a windup fires)
//   7. cancel anything a stun now interrupts, then fire completed windups
//   8. flush again, including vital follow-ups
//   9. passives, ring clamp, deaths, time limit
// Damage in one flush is computed from the pre-flush body, then applied in
// source id order. Two killing blows in the same flush both land.

import { hypot } from '../exact';
import {
  afterHits,
  applyCommand,
  clampRings,
  fireAttack,
  noteDeathVictory,
  noteDowned,
  onCastEnd,
  onCastFire,
  onDashEnd,
  onMissileTerrain,
  tickPassives,
  tryStartAttack,
} from './characters';
import { clearExpired, moveSpeed, resolveHit, rooted, stunned, untargetable } from './damage';
import { norm, rayCircleEntry } from './math';
import { travelLimit } from './motion';
import { DT } from './spec';
import type { DueCommand, Fighter, World } from './types';
import { logEvent, resultOf } from './world';

export function step(world: World, due: readonly DueCommand[]): void {
  if (world.result) return;
  world.tick += 1;
  world.time = world.tick * DT;
  for (const f of world.fighters) {
    for (const key of ['Q', 'W', 'E', 'R'] as const) {
      if (f.cd[key] > 0) f.cd[key] = f.cd[key] - DT > 0 ? f.cd[key] - DT : 0;
    }
    clearExpired(f, world.time);
    f.vx = 0;
    f.vz = 0;
  }
  const ordered = [...due].sort((a, b) => a.fighterId - b.fighterId || a.seq - b.seq);
  for (const command of ordered) {
    const result = applyCommand(world, command.fighterId, command.action);
    logEvent(world, {
      tick: world.tick,
      kind: result.ok ? 'command' : 'illegal',
      src: command.fighterId,
      dst: -1,
      amount: 0,
      skill: command.action.t,
      extra: result.ok ? '' : result.reason,
    });
  }
  moveAll(world);
  clampRings(world);
  moveMissiles(world);
  advanceTimers(world);
  flush(world);
  resolveTimers(world);
  flush(world);
  tickPassives(world);
  clampRings(world);
  resolveDeaths(world);
  if (!world.result && world.tick >= world.maxTicks) {
    world.result = {
      ...resultOf(world),
      winner: null,
      reason: 'draw-time',
      ticks: world.tick,
      time: world.time,
    };
  }
}

function moveAll(world: World): void {
  // Positions are sampled once so a later id does not walk toward someone
  // who already stepped this tick.
  const poses = world.fighters.map((f) => ({ x: f.x, z: f.z, dead: f.dead }));
  for (const f of world.fighters) moveFighter(world, f, poses);
}

function moveFighter(
  world: World,
  f: Fighter,
  poses: readonly { x: number; z: number; dead: boolean }[],
): void {
  if (f.dead) return;
  if (f.dash) {
    moveDash(world, f, poses);
    return;
  }
  if (stunned(f, world.time) || rooted(f, world.time) || f.cast?.lockMove) return;
  if (f.intent.t === 'attack') {
    const target = world.fighters[f.intent.targetId];
    const pose = poses[f.intent.targetId];
    if (!target || !pose || target.dead || pose.dead) {
      f.intent = { t: 'idle', x: f.x, z: f.z, targetId: -1 };
      return;
    }
    const bonus = world.time <= f.kit.rangeUntil ? f.kit.rangeBonus : 0;
    const reach = f.attackRange + bonus + target.radius;
    if (hypot(pose.x - f.x, pose.z - f.z) <= reach) {
      if (!f.attack && !f.cast?.lockAttack) tryStartAttack(world, f, target.id);
      return;
    }
    stepToward(world, f, pose.x, pose.z);
    return;
  }
  if (f.intent.t === 'move') {
    if (hypot(f.intent.x - f.x, f.intent.z - f.z) < 4) {
      f.intent = { t: 'idle', x: f.x, z: f.z, targetId: -1 };
      return;
    }
    stepToward(world, f, f.intent.x, f.intent.z);
  }
}

function stepToward(world: World, f: Fighter, x: number, z: number): void {
  const n = norm(x - f.x, z - f.z);
  const speed = moveSpeed(f, world.time);
  const want = speed * DT;
  let ux = n.x;
  let uz = n.z;
  let allow = travelLimit(f.x, f.z, ux, uz, want, f.radius, world.map);
  if (allow < want * 0.4) {
    const xStep = travelLimit(f.x, f.z, ux >= 0 ? 1 : -1, 0, want, f.radius, world.map);
    const zStep = travelLimit(f.x, f.z, 0, uz >= 0 ? 1 : -1, want, f.radius, world.map);
    if (xStep >= zStep && xStep > 0.05) {
      ux = ux >= 0 ? 1 : -1;
      uz = 0;
      allow = xStep;
    } else if (zStep > 0.05) {
      ux = 0;
      uz = uz >= 0 ? 1 : -1;
      allow = zStep;
    }
  }
  f.x += ux * allow;
  f.z += uz * allow;
  f.vx = (ux * allow) / DT;
  f.vz = (uz * allow) / DT;
  if (allow > 0.1 && (ux !== 0 || uz !== 0)) {
    const face = norm(ux, uz);
    f.fx = face.x;
    f.fz = face.z;
  }
}

function moveDash(
  world: World,
  f: Fighter,
  poses: readonly { x: number; z: number; dead: boolean }[],
): void {
  const dash = f.dash;
  if (!dash) return;
  if (dash.breakOnStun && stunned(f, world.time)) {
    onDashEnd(world, f, 'break');
    return;
  }
  if (dash.breakOnRoot && rooted(f, world.time)) {
    onDashEnd(world, f, 'break');
    return;
  }
  if (dash.kind === 'leap') {
    const pose = poses[dash.targetId];
    if (pose && !pose.dead) {
      dash.tx = pose.x;
      dash.tz = pose.z;
    }
  }
  const dx = dash.tx - f.x;
  const dz = dash.tz - f.z;
  const remain = hypot(dx, dz);
  if (remain < 1) {
    onDashEnd(world, f, 'arrive');
    return;
  }
  const ux = dx / remain;
  const uz = dz / remain;
  const want = Math.min(dash.speed * DT, remain);
  let stop = travelLimit(f.x, f.z, ux, uz, want, f.radius, world.map);
  let championHit = false;
  if (dash.stopOnChampion) {
    for (const other of world.fighters) {
      if (other.id === f.id || other.dead || untargetable(other, world.time)) continue;
      const pose = poses[other.id] ?? other;
      const t = rayCircleEntry(f.x, f.z, ux, uz, stop, pose.x, pose.z, f.radius + other.radius);
      if (t !== null && t < stop) {
        stop = t;
        championHit = true;
      }
    }
  }
  f.x += ux * stop;
  f.z += uz * stop;
  f.vx = (ux * stop) / DT;
  f.vz = (uz * stop) / DT;
  f.fx = ux;
  f.fz = uz;
  if (championHit) onDashEnd(world, f, 'hit');
  else if (stop + 1e-4 < want && stop + 1e-4 < remain) onDashEnd(world, f, 'wall');
  else if (hypot(dash.tx - f.x, dash.tz - f.z) < 1.5) onDashEnd(world, f, 'arrive');
}

function moveMissiles(world: World): void {
  for (const missile of world.missiles) {
    if (!missile.alive) continue;
    const want = Math.min(missile.speed * DT, missile.remaining);
    let best = want;
    let mode: 'fly' | 'terrain' | 'unit' | 'parry' = 'fly';
    let unitId = -1;
    if (missile.collidesTerrain) {
      const lim = travelLimit(
        missile.x,
        missile.z,
        missile.ux,
        missile.uz,
        want,
        missile.radius,
        world.map,
      );
      if (lim + 1e-4 < want) {
        best = lim;
        mode = 'terrain';
      }
    }
    for (const other of world.fighters) {
      if (other.id === missile.ownerId || other.dead) continue;
      const parry = world.time < other.kit.parryUntil;
      const cares = missile.collidesUnits || (missile.blockedByParry && parry);
      if (!cares) continue;
      const t = rayCircleEntry(
        missile.x,
        missile.z,
        missile.ux,
        missile.uz,
        best,
        other.x,
        other.z,
        missile.radius + other.radius,
      );
      if (t === null || t > best) continue;
      best = t;
      unitId = other.id;
      mode = parry && missile.blockedByParry ? 'parry' : 'unit';
    }
    missile.x += missile.ux * best;
    missile.z += missile.uz * best;
    missile.remaining -= best;
    if (mode === 'parry') {
      const other = world.fighters[unitId];
      if (other) {
        other.ccBlocked += 1;
        if (missile.cc === 'stun' || missile.cc === 'knockup' || missile.cc === 'root') {
          other.kit.parryImmobilize = true;
        }
        logEvent(world, {
          tick: world.tick,
          kind: 'parry',
          src: missile.ownerId,
          dst: other.id,
          amount: 0,
          skill: missile.skill,
          extra: 'projectile',
        });
      }
      missile.alive = false;
    } else if (mode === 'unit') {
      world.hits.push({
        src: missile.ownerId,
        dst: unitId,
        amount: missile.damage,
        type: missile.damageType,
        trueFraction: missile.damageType === 'true' ? 1 : 0,
        skill: missile.skill,
        cc: missile.cc,
        ccDur: missile.ccDur,
        slow: missile.slow,
        cripple: missile.cripple,
        knock: 0,
        attack: false,
        vital: false,
      });
      if (missile.stopOnChampion) missile.alive = false;
    } else if (mode === 'terrain') {
      missile.alive = false;
      onMissileTerrain(world, missile);
    } else if (missile.remaining <= 1e-4) missile.alive = false;
  }
  world.missiles = world.missiles.filter((m) => m.alive);
}

function advanceTimers(world: World): void {
  for (const f of world.fighters) {
    if (f.cast) {
      if (!f.cast.fresh) f.cast.elapsed += DT;
      f.cast.fresh = false;
      f.cast.done = f.cast.elapsed + 1e-9 >= f.cast.duration;
    }
    if (f.attack) {
      if (!f.attack.fresh) f.attack.remaining -= DT;
      f.attack.fresh = false;
    }
  }
}

function resolveTimers(world: World): void {
  for (const f of world.fighters) {
    if (stunned(f, world.time)) {
      if (f.cast?.interruptible) {
        f.cast = null;
        if (f.kit.parryUntil > world.time) f.kit.parryUntil = world.time;
      }
      if (f.attack?.cancellable) {
        f.attack = null;
        f.attackReadyAt = world.time;
      }
    }
    if (f.cast && !f.cast.fired && f.cast.fireAt >= 0 && f.cast.elapsed + 1e-9 >= f.cast.fireAt) {
      f.cast.fired = true;
      onCastFire(world, f);
    }
    if (f.cast?.done) {
      onCastEnd(world, f);
      f.cast = null;
    }
    if (f.attack && f.attack.remaining <= 1e-9) fireAttack(world, f);
  }
}

function flush(world: World): void {
  let guard = 0;
  while (world.hits.length > 0 && guard < 6) {
    const batch = world.hits.splice(0, world.hits.length);
    const outcomes = batch.map((hit) => resolveHit(world, hit));
    afterHits(world, outcomes);
    guard += 1;
  }
}

function clearBody(f: Fighter): void {
  f.attack = null;
  f.cast = null;
  f.dash = null;
  f.statuses = [];
  f.shield = 0;
  f.shieldType = 'none';
  f.shieldUntil = -1;
  f.intent = { t: 'idle', x: f.x, z: f.z, targetId: -1 };
  f.vx = 0;
  f.vz = 0;
}

function resolveDeaths(world: World): void {
  const died: Fighter[] = [];
  for (const f of world.fighters) {
    if (f.dead || f.hp > 0) continue;
    f.hp = 0;
    f.dead = true;
    f.deaths += 1;
    clearBody(f);
    noteDowned(world, f);
    if (f.deaths < world.lives) f.respawnAt = world.time + world.respawnDelay;
    else f.respawnAt = -1;
    died.push(f);
    logEvent(world, {
      tick: world.tick,
      kind: 'death',
      src: f.id,
      dst: f.id,
      amount: f.deaths,
      skill: '',
      extra: String(f.deaths),
    });
  }
  for (const f of died) noteDeathVictory(world, f);
  if (!world.result) {
    const out = died.filter((f) => f.deaths >= world.lives);
    if (out.length >= 2) {
      world.result = {
        ...resultOf(world),
        winner: null,
        reason: 'draw-lives',
        ticks: world.tick,
        time: world.time,
      };
    } else if (out.length === 1) {
      const winner = world.fighters.find((f) => f.id !== out[0]?.id);
      world.result = {
        ...resultOf(world),
        winner: winner?.id ?? null,
        reason: 'lives',
        ticks: world.tick,
        time: world.time,
      };
    }
  }
  if (world.result) return;
  for (const f of world.fighters) {
    if (!f.dead || f.respawnAt < 0 || world.time + 1e-9 < f.respawnAt) continue;
    if (f.deaths >= world.lives) continue;
    f.x = f.spawnX;
    f.z = f.spawnZ;
    f.fx = f.spawnFx;
    f.fz = f.spawnFz;
    f.hp = f.maxHp;
    f.dead = false;
    f.respawnAt = -1;
    clearBody(f);
    logEvent(world, {
      tick: world.tick,
      kind: 'respawn',
      src: f.id,
      dst: f.id,
      amount: f.deaths,
      skill: '',
      extra: '',
    });
  }
}
