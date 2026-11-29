// Frozen character spec for arena V0.1.
// Sources (read 2026-11-29):
//   Data Dragon 16.23.1 champion JSON (Fiora, Camille)
//   CommunityDragon latest fiora.bin.json and camille.bin.json
//   wiki.leagueoflegends.com/en-us/Fiora/LoL and Camille/LoL
// Rank arrays are bin index 1..rank (Data Dragon cooldown tables match).
// Missile speeds and other implicit timings are the bin / wiki values.
// Explicit damage and cooldown numbers live here so a balance pass can edit
// them without touching resolution code.

export const SPEC_VERSION = '16.23.1-2026-11-29';
export const ENGINE_VERSION = 'arena-0.1.0';

export const TICK_RATE = 100;
export const DT = 1 / TICK_RATE;
// 20 ms of sim time. The judge enforces this; the sim itself does not.
export const ACTION_DELAY_S = 0.02;
export const ACTION_DELAY_TICKS = 2;

export const DEFAULT_MAX_TICKS = 60 * TICK_RATE;
// A downed fighter returns after this many seconds, until they have spent
// every life. Both are match config, not character logic.
export const DEFAULT_RESPAWN_S = 2;
export const DEFAULT_LIVES = 3;

export interface SharedStats {
  hp: number;
  ad: number;
  ap: number;
  armor: number;
  mr: number;
  ms: number;
  baseAs: number;
  attackRange: number;
  radius: number;
}

// Suggested duel baselines. Character logic reads these off the fighter.
export const DEFAULT_STATS: SharedStats = {
  hp: 2000,
  ad: 120,
  ap: 0,
  armor: 60,
  mr: 40,
  ms: 350,
  baseAs: 1,
  attackRange: 150,
  radius: 65,
};

export interface Ranks {
  q: number;
  w: number;
  e: number;
  r: number;
}

export const MAX_RANKS: Ranks = { q: 5, w: 5, e: 5, r: 3 };

export function ranked(values: readonly number[], rank: number): number {
  const i = rank - 1;
  const v = values[i];
  if (v === undefined) return values[values.length - 1] ?? 0;
  return v;
}

export function levelLerp(level: number, start: number, end: number): number {
  const t = (clampLevel(level) - 1) / 17;
  return start + (end - start) * t;
}

export function clampLevel(level: number): number {
  if (level < 1) return 1;
  if (level > 18) return 18;
  return level;
}

// Camille shield percent and passive cooldown, bin breakpoints.
export function tavrekShieldPct(level: number): number {
  const lv = clampLevel(level);
  let pct = 0.1;
  if (lv >= 7) pct += 0.05;
  if (lv >= 13) pct += 0.05;
  return pct;
}

export function tavrekShieldCd(level: number): number {
  const lv = clampLevel(level);
  let cd = 14;
  if (lv >= 7) cd -= 3;
  if (lv >= 13) cd -= 3;
  return cd;
}

// 40% at level 1, +4% per level, reaching 100% at level 16 (bin curve).
export function tavrekTrueFraction(level: number): number {
  const steps = (level < 1 ? 1 : level > 16 ? 16 : level) - 1;
  const v = 0.4 + 0.04 * steps;
  return v > 1 ? 1 : v;
}

export const ORINEL = {
  id: 'orinel' as const,
  name: 'Orinel',
  title: 'Vital Duelist',
  primary: 'physical' as const,
  // Official base AD, used only to define bonus AD. The fighting AD is shared.
  baseAd: 66,
  windupCast: 0.2,
  windupTotal: 1.45,
  q: {
    cooldown: [13, 11.25, 9.5, 7.75, 6],
    damage: [70, 80, 90, 100, 110],
    bonusAd: [0.9, 0.95, 1, 1.05, 1.1],
    dashMin: 50,
    dashMax: 400,
    stabRadius: 360,
    refund: 0.5,
    speedBase: 1100,
    speedBonusPos: 3.5,
    speedCap: 1600,
    speedBonusNeg: 3,
    speedFloor: 850,
  },
  w: {
    cooldown: [24, 22, 20, 18, 16],
    damage: [110, 150, 190, 230, 270],
    apRatio: 1,
    parry: 0.75,
    stabAt: 0.5,
    missileSpeed: 3200,
    missileRadius: 70,
    range: 750,
    cc: 2,
    slow: 0.5,
    cripple: 0.25,
  },
  e: {
    cooldown: [11, 10, 9, 8, 7],
    window: 3,
    slow: 0.3,
    slowDuration: 1,
    as: [0.5, 0.6, 0.7, 0.8, 0.9],
    second: [1.6, 1.7, 1.8, 1.9, 2],
    bonusRange: 25,
  },
  r: {
    cooldown: [110, 90, 70],
    range: 500,
    markDelay: 0.5,
    duration: 8,
    near: 500,
    healRadius: 600,
    healDuration: 5,
    healPerSecond: [80, 105, 130],
    healBonusAd: 0.7,
    msBase: 0.2,
    msPerRank: 0.1,
    msDecay: 1.85,
  },
  vital: {
    radius: 1100,
    arm: 1.75,
    linger: 13.25,
    maxHp: 0.03,
    perBonusAd: 0.0004,
    healStart: 35,
    healEnd: 100,
  },
};

export const TAVREK = {
  id: 'tavrek' as const,
  name: 'Tavrek',
  title: 'Grapple Warden',
  primary: 'physical' as const,
  baseAd: 68,
  windupCast: 0.3,
  windupTotal: 1.552,
  q: {
    cooldown: [9, 8, 7, 6, 5],
    tad: [0.2, 0.25, 0.3, 0.35, 0.4],
    ms: [0.25, 0.3, 0.35, 0.4, 0.45],
    msDuration: 1,
    empowerWindow: 4,
    recastDelay: 0.25,
    recastWindow: 3.5,
    ramp: 1.5,
    amp: 2,
    bonusRange: 50,
  },
  w: {
    cooldown: [12, 11.5, 11, 10.5, 10],
    damage: [60, 85, 110, 135, 160],
    bonusAd: 0.6,
    charge: 0.75,
    recover: 0.35,
    length: 650,
    inner: 325,
    halfAngleDeg: 35,
    outerHp: [0.07, 0.075, 0.08, 0.085, 0.09],
    outerPerAd: 0.00025,
    healRatio: 1,
    slow: 0.8,
    slowDuration: 2,
  },
  e: {
    cooldown: [16, 15, 14, 13, 12],
    hookSpeed: 1400,
    hookRadius: 15,
    hookRange: 800,
    reelSpeed: 1050,
    diveSpeedBase: 1050,
    diveSpeedMs: 1,
    diveShort: 400,
    diveLong: 800,
    diveSeek: 1400,
    hang: 1,
    stun: 0.75,
    hitRadius: 130,
    knockback: 300,
    damage: [60, 90, 120, 150, 180],
    bonusAd: 0.75,
    as: [0.4, 0.45, 0.5, 0.55, 0.6],
    asDuration: 5,
  },
  r: {
    cooldown: [140, 115, 90],
    range: 475,
    leap: 0.5,
    radius: 425,
    duration: [2.5, 3.25, 4],
    currentHp: [0.04, 0.06, 0.08],
    leaveGrace: 1,
    tetherSpeed: 1200,
  },
  passive: {
    duration: 2,
  },
};

export type CharacterId = typeof ORINEL.id | typeof TAVREK.id;

export function characterBaseAd(id: CharacterId): number {
  return id === 'orinel' ? ORINEL.baseAd : TAVREK.baseAd;
}

export function characterPrimary(id: CharacterId): 'physical' | 'magic' {
  return id === 'orinel' ? ORINEL.primary : TAVREK.primary;
}

export function characterName(id: CharacterId): string {
  return id === 'orinel' ? ORINEL.name : TAVREK.name;
}

export function windupFraction(id: CharacterId): number {
  if (id === 'orinel') return ORINEL.windupCast / ORINEL.windupTotal;
  return TAVREK.windupCast / TAVREK.windupTotal;
}
