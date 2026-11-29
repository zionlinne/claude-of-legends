// Reserved seams for modes V0.1 does not build.
// A later wave, terrain, or teamfight mode fills these records.
// The step function reads `active` and does nothing while it is false.

export interface MinionWaveSource {
  active: false;
}

export interface TeamfightSeat {
  active: false;
  teams: 2;
}

export const NO_MINIONS: MinionWaveSource = { active: false };
export const DUEL_TEAMS: TeamfightSeat = { active: false, teams: 2 };
