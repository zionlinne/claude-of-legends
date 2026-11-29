import type { Action, Observation } from '../sim/arena/types';
import { hypot } from '../sim/exact';
import type { BattlePolicy } from './policy';

// Development baselines. They are not contest entries and they do not encode
// a matchup-specific combo. The chaser walks in, presses ready skills toward
// the enemy, and parries when a missile is close or health is low.

export function idlePolicy(): BattlePolicy {
  return {
    id: 'baseline-idle',
    version: '0.1.0',
    label: 'Baseline idle',
    baseline: true,
    decide(): Action {
      return { t: 'stop' };
    },
  };
}

export function chaserPolicy(): BattlePolicy {
  return {
    id: 'baseline-chaser',
    version: '0.1.0',
    label: 'Baseline chaser',
    baseline: true,
    decide(obs): Action {
      const enemy = obs.enemies.find((unit) => !unit.dead);
      if (!enemy || obs.self.dead) return { t: 'stop' };
      const d = hypot(enemy.x - obs.self.x, enemy.z - obs.self.z);
      if (obs.self.characterId === 'orinel' && obs.legal.W && (hurt(obs) || missileClose(obs))) {
        return { t: 'skill', key: 'W', x: enemy.x, z: enemy.z, targetId: enemy.id };
      }
      if (obs.legal.R && d < 520) {
        return { t: 'skill', key: 'R', x: enemy.x, z: enemy.z, targetId: enemy.id };
      }
      if (obs.legal.E) {
        if (obs.self.characterId === 'tavrek' && obs.self.perched) {
          return { t: 'skill', key: 'E', x: enemy.x, z: enemy.z, targetId: enemy.id };
        }
        if (obs.self.characterId === 'tavrek') {
          const wallX = obs.self.x < 0 ? -180 : 180;
          return { t: 'skill', key: 'E', x: wallX, z: 180, targetId: -1 };
        }
        return { t: 'skill', key: 'E', x: obs.self.x, z: obs.self.z, targetId: obs.self.id };
      }
      if (obs.legal.Q) {
        return { t: 'skill', key: 'Q', x: enemy.x, z: enemy.z, targetId: enemy.id };
      }
      if (obs.legal.attack && d <= obs.self.attackRange + enemy.radius) {
        return { t: 'attack', targetId: enemy.id };
      }
      return { t: 'move', x: enemy.x, z: enemy.z };
    },
  };
}

function hurt(obs: Observation): boolean {
  return obs.self.hp < obs.self.maxHp * 0.45;
}

function missileClose(obs: Observation): boolean {
  for (const missile of obs.missiles) {
    if (missile.ownerId === obs.self.id) continue;
    if (hypot(missile.x - obs.self.x, missile.z - obs.self.z) < 220) return true;
  }
  return false;
}

export function policyById(id: string): BattlePolicy {
  if (id === 'baseline-idle') return idlePolicy();
  return chaserPolicy();
}
