import { Rng } from '../rng';
import { courtMap } from './map';
import {
  type CharacterId,
  characterBaseAd,
  characterName,
  characterPrimary,
  DEFAULT_LIVES,
  DEFAULT_MAX_TICKS,
  DEFAULT_RESPAWN_S,
  DEFAULT_STATS,
  MAX_RANKS,
  type Ranks,
  type SharedStats,
  windupFraction,
} from './spec';
import type { CombatEvent, Fighter, Intent, KitState, MatchResult, SkillKey, World } from './types';

export interface CreateOptions {
  seed?: number;
  characters?: [CharacterId, CharacterId];
  stats?: Partial<SharedStats>;
  ranks?: Partial<Ranks>;
  level?: number;
  maxTicks?: number;
  lives?: number;
  respawnDelay?: number;
  logEvents?: boolean;
  spawns?: { x: number; z: number; fx: number; fz: number }[];
  swapSpawns?: boolean;
}

export function emptyKit(): KitState {
  return {
    vitals: [],
    lastVitalDir: -1,
    nextVitalAt: 0,
    ultArmAt: -1,
    ultUntil: -1,
    ultCaster: -1,
    ultHits: 0,
    ultResolved: false,
    bladeCharges: 0,
    bladeUntil: -1,
    parryUntil: -1,
    parryImmobilize: false,
    wardReady: false,
    wardCdUntil: 0,
    wardPendingCd: false,
    qEmpowerUntil: -1,
    qRecastAt: -1,
    qRecastUntil: -1,
    qFirstAt: -1,
    qPendingRecast: false,
    qAwaitSecond: false,
    perchUntil: -1,
    asBonus: 0,
    asUntil: -1,
    msBonus: 0,
    msUntil: -1,
    msDecay: false,
    rangeBonus: 0,
    rangeUntil: -1,
    lockWindup: false,
    noBasicUntil: -1,
    ghostUntil: -1,
    ringUntil: -1,
    ringX: 0,
    ringZ: 0,
    ringR: 0,
    ringCaster: -1,
    ringTarget: -1,
    ringLeftAt: -1,
  };
}

function emptyIntent(): Intent {
  return { t: 'idle', x: 0, z: 0, targetId: -1 };
}

export function createWorld(options: CreateOptions = {}): World {
  const stats: SharedStats = { ...DEFAULT_STATS, ...options.stats };
  const ranks: Ranks = { ...MAX_RANKS, ...options.ranks };
  const characters = options.characters ?? ['orinel', 'tavrek'];
  const map = courtMap();
  const spawns = options.spawns ?? map.spawns;
  const order = options.swapSpawns ? [1, 0] : [0, 1];
  const rng = new Rng(options.seed ?? 1);
  const fighters: Fighter[] = [0, 1].map((id) => {
    const characterId = characters[id] ?? 'orinel';
    const spawn = spawns[order[id] ?? 0] ?? map.spawns[id] ?? map.spawns[0]!;
    const kit = emptyKit();
    if (characterId === 'tavrek') kit.wardReady = true;
    return {
      id,
      name: characterName(characterId),
      characterId,
      team: id,
      primary: characterPrimary(characterId),
      x: spawn.x,
      z: spawn.z,
      fx: spawn.fx,
      fz: spawn.fz,
      vx: 0,
      vz: 0,
      hp: stats.hp,
      maxHp: stats.hp,
      ad: stats.ad,
      baseAd: characterBaseAd(characterId),
      ap: stats.ap,
      armor: stats.armor,
      mr: stats.mr,
      baseMs: stats.ms,
      radius: stats.radius,
      attackRange: stats.attackRange,
      baseAs: stats.baseAs,
      windupFraction: windupFraction(characterId),
      shield: 0,
      shieldType: 'none',
      shieldUntil: -1,
      cd: { Q: 0, W: 0, E: 0, R: 0 },
      attackReadyAt: 0,
      attack: null,
      cast: null,
      dash: null,
      statuses: [],
      intent: emptyIntent(),
      kit,
      dead: false,
      deaths: 0,
      respawnAt: -1,
      spawnX: spawn.x,
      spawnZ: spawn.z,
      spawnFx: spawn.fx,
      spawnFz: spawn.fz,
      damageDealt: 0,
      damageTaken: 0,
      healing: 0,
      casts: 0,
      hits: 0,
      ccBlocked: 0,
      physDealt: 0,
      magicDealt: 0,
    };
  });
  return {
    tick: 0,
    time: 0,
    seed: options.seed ?? 1,
    rngState: rng.state,
    map,
    fighters,
    missiles: [],
    zones: [],
    events: [],
    hits: [],
    result: null,
    ranks,
    level: options.level ?? 1,
    stats,
    maxTicks: options.maxTicks ?? DEFAULT_MAX_TICKS,
    lives: options.lives ?? DEFAULT_LIVES,
    respawnDelay: options.respawnDelay ?? DEFAULT_RESPAWN_S,
    logEvents: options.logEvents ?? true,
    maxEvents: 4000,
    nextMissile: 1,
  };
}

export function rngOf(world: World): Rng {
  const rng = new Rng(1);
  rng.state = world.rngState;
  return rng;
}

export function saveRng(world: World, rng: Rng): void {
  world.rngState = rng.state;
}

export function fighter(world: World, id: number): Fighter | null {
  return world.fighters[id] ?? null;
}

export function logEvent(world: World, event: CombatEvent): void {
  if (!world.logEvents) return;
  world.events.push(event);
  if (world.events.length > world.maxEvents) world.events.shift();
}

export function cdOf(f: Fighter, key: SkillKey): number {
  return f.cd[key];
}

export function resultOf(world: World): MatchResult {
  return {
    winner: world.result?.winner ?? null,
    reason: world.result?.reason ?? 'draw-time',
    ticks: world.tick,
    time: world.time,
    fighters: world.fighters.map((f) => ({
      id: f.id,
      name: f.name,
      characterId: f.characterId,
      hp: f.hp,
      deaths: f.deaths,
      damageDealt: f.damageDealt,
      damageTaken: f.damageTaken,
      healing: f.healing,
      casts: f.casts,
      hits: f.hits,
      ccBlocked: f.ccBlocked,
    })),
  };
}
