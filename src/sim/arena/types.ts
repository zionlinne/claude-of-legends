import type { CharacterId, Ranks, SharedStats } from './spec';

export type SkillKey = 'Q' | 'W' | 'E' | 'R';
export type DamageType = 'physical' | 'magic' | 'true';

export type Action =
  | { t: 'move'; x: number; z: number }
  | { t: 'attack'; targetId: number }
  | { t: 'skill'; key: SkillKey; x: number; z: number; targetId: number }
  | { t: 'stop' }
  | { t: 'cancel' };

export interface CombatEvent {
  tick: number;
  kind: string;
  src: number;
  dst: number;
  amount: number;
  skill: string;
  extra: string;
}

export interface VitalSlot {
  dir: number;
  armedAt: number;
  expiresAt: number;
  fromUlt: boolean;
  ownerId: number;
}

export interface KitState {
  vitals: VitalSlot[];
  lastVitalDir: number;
  nextVitalAt: number;
  ultArmAt: number;
  ultUntil: number;
  ultCaster: number;
  ultHits: number;
  ultResolved: boolean;
  bladeCharges: number;
  bladeUntil: number;
  parryUntil: number;
  parryImmobilize: boolean;
  wardReady: boolean;
  wardCdUntil: number;
  wardPendingCd: boolean;
  qEmpowerUntil: number;
  qRecastAt: number;
  qRecastUntil: number;
  qFirstAt: number;
  qPendingRecast: boolean;
  qAwaitSecond: boolean;
  perchUntil: number;
  asBonus: number;
  asUntil: number;
  msBonus: number;
  msUntil: number;
  msDecay: boolean;
  rangeBonus: number;
  rangeUntil: number;
  lockWindup: boolean;
  noBasicUntil: number;
  ghostUntil: number;
  ringUntil: number;
  ringX: number;
  ringZ: number;
  ringR: number;
  ringCaster: number;
  ringTarget: number;
  ringLeftAt: number;
}

export interface CastState {
  skill: SkillKey;
  kind: string;
  elapsed: number;
  duration: number;
  fireAt: number;
  fired: boolean;
  done: boolean;
  fresh: boolean;
  aimX: number;
  aimZ: number;
  targetId: number;
  lockMove: boolean;
  lockAttack: boolean;
  lockCast: boolean;
  interruptible: boolean;
}

export interface AttackState {
  targetId: number;
  remaining: number;
  fresh: boolean;
  cancellable: boolean;
  kind: string;
  trueFraction: number;
  amp: number;
}

export interface DashState {
  skill: string;
  kind: string;
  tx: number;
  tz: number;
  speed: number;
  targetId: number;
  stopOnChampion: boolean;
  breakOnStun: boolean;
  breakOnRoot: boolean;
  stabOnEnd: boolean;
  arrive: string;
}

export interface Status {
  kind:
    | 'stun'
    | 'root'
    | 'knockup'
    | 'slow'
    | 'cripple'
    | 'grounded'
    | 'untargetable'
    | 'dispImmune';
  until: number;
  amount: number;
  decay: boolean;
  dur: number;
}

export interface Intent {
  t: 'move' | 'attack' | 'idle';
  x: number;
  z: number;
  targetId: number;
}

export interface Fighter {
  id: number;
  name: string;
  characterId: CharacterId;
  team: number;
  primary: 'physical' | 'magic';
  x: number;
  z: number;
  fx: number;
  fz: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  ad: number;
  baseAd: number;
  ap: number;
  armor: number;
  mr: number;
  baseMs: number;
  radius: number;
  attackRange: number;
  baseAs: number;
  windupFraction: number;
  shield: number;
  shieldType: 'none' | 'physical' | 'magic' | 'all';
  shieldUntil: number;
  cd: Record<SkillKey, number>;
  attackReadyAt: number;
  attack: AttackState | null;
  cast: CastState | null;
  dash: DashState | null;
  statuses: Status[];
  intent: Intent;
  kit: KitState;
  dead: boolean;
  deaths: number;
  respawnAt: number;
  spawnX: number;
  spawnZ: number;
  spawnFx: number;
  spawnFz: number;
  damageDealt: number;
  damageTaken: number;
  healing: number;
  casts: number;
  hits: number;
  ccBlocked: number;
  physDealt: number;
  magicDealt: number;
}

export interface Missile {
  id: number;
  ownerId: number;
  skill: string;
  kind: string;
  x: number;
  z: number;
  ux: number;
  uz: number;
  speed: number;
  radius: number;
  remaining: number;
  collidesUnits: boolean;
  collidesTerrain: boolean;
  stopOnChampion: boolean;
  blockedByParry: boolean;
  damage: number;
  damageType: DamageType;
  cc: 'none' | 'stun' | 'slow' | 'knockup' | 'root';
  ccDur: number;
  slow: number;
  cripple: number;
  alive: boolean;
}

export interface Zone {
  kind: 'victory' | 'ring';
  x: number;
  z: number;
  r: number;
  until: number;
  ownerId: number;
  perSecond: number;
  accrue: number;
}

export interface Wall {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export interface ArenaMap {
  id: string;
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  walls: Wall[];
  spawns: { x: number; z: number; fx: number; fz: number }[];
}

export interface Hit {
  src: number;
  dst: number;
  amount: number;
  type: DamageType;
  trueFraction: number;
  skill: string;
  cc: 'none' | 'stun' | 'slow' | 'knockup' | 'root';
  ccDur: number;
  slow: number;
  cripple: number;
  knock: number;
  attack: boolean;
  vital: boolean;
}

export interface MatchResult {
  winner: number | null;
  reason: 'lives' | 'draw-time' | 'draw-lives';
  ticks: number;
  time: number;
  fighters: {
    id: number;
    name: string;
    characterId: CharacterId;
    hp: number;
    deaths: number;
    damageDealt: number;
    damageTaken: number;
    healing: number;
    casts: number;
    hits: number;
    ccBlocked: number;
  }[];
}

export interface World {
  tick: number;
  time: number;
  seed: number;
  rngState: number;
  map: ArenaMap;
  fighters: Fighter[];
  missiles: Missile[];
  zones: Zone[];
  events: CombatEvent[];
  hits: Hit[];
  result: MatchResult | null;
  ranks: Ranks;
  level: number;
  stats: SharedStats;
  maxTicks: number;
  lives: number;
  respawnDelay: number;
  logEvents: boolean;
  maxEvents: number;
  nextMissile: number;
}

export interface DueCommand {
  fighterId: number;
  action: Action;
  seq: number;
}

export interface ObsStatus {
  kind: string;
  until: number;
  amount: number;
}

export interface ObsFighter {
  id: number;
  name: string;
  characterId: CharacterId;
  team: number;
  x: number;
  z: number;
  fx: number;
  fz: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  shield: number;
  shieldType: string;
  radius: number;
  attackRange: number;
  dead: boolean;
  deaths: number;
  statuses: ObsStatus[];
  casting: string;
  castUntil: number;
  aimX: number;
  aimZ: number;
  dashing: string;
  vitals: { dir: number; armed: boolean; fromUlt: boolean }[];
  perched: boolean;
  wardReady: boolean;
  ringUntil: number;
  ringX: number;
  ringZ: number;
  ringR: number;
}

export interface ObsMissile {
  ownerId: number;
  x: number;
  z: number;
  ux: number;
  uz: number;
  speed: number;
  radius: number;
  skill: string;
}

export interface Observation {
  time: number;
  tick: number;
  selfId: number;
  self: ObsFighter;
  selfCooldowns: Record<SkillKey, number>;
  enemies: ObsFighter[];
  missiles: ObsMissile[];
  zones: { kind: string; x: number; z: number; r: number; until: number; ownerId: number }[];
  map: ArenaMap;
  legal: { move: boolean; attack: boolean; Q: boolean; W: boolean; E: boolean; R: boolean };
  history: CombatEvent[];
  // Filled by the judge for the viewer's own in-flight command. Never an enemy's.
  pendingSelf: Action | null;
}
