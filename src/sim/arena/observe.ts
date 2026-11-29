import { grounded, rooted, stunned, untargetable } from './damage';
import { ORINEL, TAVREK } from './spec';
import type { Fighter, Observation, SkillKey, World } from './types';

// What a policy is allowed to see. No rng stream, no enemy cooldown numbers,
// no pending enemy commands (those live in the judge, not the world).

export function observe(world: World, id: number): Observation {
  const self = world.fighters[id];
  if (!self) throw new Error(`no fighter ${id}`);
  const enemies = world.fighters.filter((f) => f.id !== id).map((f) => viewOf(f, world.time));
  return {
    time: world.time,
    tick: world.tick,
    selfId: id,
    self: viewOf(self, world.time),
    selfCooldowns: { Q: self.cd.Q, W: self.cd.W, E: self.cd.E, R: self.cd.R },
    enemies,
    missiles: world.missiles
      .filter((m) => m.alive)
      .map((m) => ({
        ownerId: m.ownerId,
        x: m.x,
        z: m.z,
        ux: m.ux,
        uz: m.uz,
        speed: m.speed,
        radius: m.radius,
        skill: m.skill,
      })),
    zones: world.zones.map((z) => ({
      kind: z.kind,
      x: z.x,
      z: z.z,
      r: z.r,
      until: z.until,
      ownerId: z.ownerId,
    })),
    map: world.map,
    legal: legalOf(world, self),
    history: world.events.slice(-24),
    pendingSelf: null,
  };
}

function viewOf(f: Fighter, time: number): Observation['self'] {
  return {
    id: f.id,
    name: f.name,
    characterId: f.characterId,
    team: f.team,
    x: f.x,
    z: f.z,
    fx: f.fx,
    fz: f.fz,
    vx: f.vx,
    vz: f.vz,
    hp: f.hp,
    maxHp: f.maxHp,
    shield: f.shield,
    shieldType: f.shieldType,
    radius: f.radius,
    attackRange: f.attackRange + (time <= f.kit.rangeUntil ? f.kit.rangeBonus : 0),
    dead: f.dead,
    deaths: f.deaths,
    statuses: f.statuses.map((s) => ({ kind: s.kind, until: s.until, amount: s.amount })),
    casting: f.cast?.skill ?? '',
    castUntil: f.cast ? f.cast.duration - f.cast.elapsed : 0,
    aimX: f.cast?.aimX ?? 0,
    aimZ: f.cast?.aimZ ?? 0,
    dashing: f.dash?.kind ?? '',
    vitals: f.kit.vitals.map((v) => ({
      dir: v.dir,
      armed: time >= v.armedAt && time < v.expiresAt,
      fromUlt: v.fromUlt,
    })),
    perched: f.kit.perchUntil > time,
    wardReady: f.kit.wardReady,
    ringUntil: f.kit.ringUntil,
    ringX: f.kit.ringX,
    ringZ: f.kit.ringZ,
    ringR: f.kit.ringR,
  };
}

function legalOf(world: World, f: Fighter): Observation['legal'] {
  const locked = f.dead || stunned(f, world.time) || untargetable(f, world.time);
  const move = !locked && !rooted(f, world.time) && !(f.cast?.lockMove ?? false);
  const attack = !locked && !(f.cast?.lockAttack ?? false) && world.time >= f.kit.noBasicUntil;
  return {
    move,
    attack,
    Q: skillReady(world, f, 'Q'),
    W: skillReady(world, f, 'W'),
    E: skillReady(world, f, 'E'),
    R: skillReady(world, f, 'R'),
  };
}

function skillReady(world: World, f: Fighter, key: SkillKey): boolean {
  if (f.dead || stunned(f, world.time) || f.cast?.lockCast) return false;
  if (f.characterId === 'orinel') {
    if (key === 'Q') return f.cd.Q <= 0 && !rooted(f, world.time) && !grounded(f, world.time);
    if (key === 'W') return f.cd.W <= 0;
    if (key === 'E') return f.cd.E <= 0;
    return f.cd.R <= 0;
  }
  if (key === 'Q') {
    const recast =
      f.kit.qPendingRecast && world.time >= f.kit.qRecastAt && world.time <= f.kit.qRecastUntil;
    return recast || f.cd.Q <= 0;
  }
  if (key === 'W') return f.cd.W <= 0;
  if (key === 'E') {
    if (world.time < f.kit.perchUntil) return !rooted(f, world.time) && !grounded(f, world.time);
    return f.cd.E <= 0 && !grounded(f, world.time);
  }
  return f.cd.R <= 0;
}

export function skillCatalog(): { orinel: typeof ORINEL; tavrek: typeof TAVREK } {
  return { orinel: ORINEL, tavrek: TAVREK };
}
