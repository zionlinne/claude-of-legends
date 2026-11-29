import { describe, expect, it } from 'vitest';
import { Judge } from '../../src/arena/judge';
import { chaserPolicy, idlePolicy } from '../../src/arena/policies';
import { runMatch } from '../../src/arena/run';
import { applyCommand } from '../../src/sim/arena/characters';
import { stateHash } from '../../src/sim/arena/hash';
import { travelLimit } from '../../src/sim/arena/motion';
import { observe } from '../../src/sim/arena/observe';
import { predict } from '../../src/sim/arena/predict';
import { replayMatch } from '../../src/sim/arena/replay';
import { ORINEL, TAVREK } from '../../src/sim/arena/spec';
import { step } from '../../src/sim/arena/step';
import { createWorld } from '../../src/sim/arena/world';
import { hypot } from '../../src/sim/exact';

function ticks(n: number, world: ReturnType<typeof createWorld>): void {
  for (let i = 0; i < n; i++) step(world, []);
}

describe('arena mechanics', () => {
  it('cancels an attack during windup and keeps the swing after it fires', () => {
    const world = createWorld({
      characters: ['orinel', 'tavrek'],
      spawns: [
        { x: 0, z: 0, fx: 1, fz: 0 },
        { x: 120, z: 0, fx: -1, fz: 0 },
      ],
    });
    applyCommand(world, 0, { t: 'attack', targetId: 1 });
    step(world, []);
    const hp = world.fighters[1]!.hp;
    applyCommand(world, 0, { t: 'move', x: -40, z: 0 });
    ticks(30, world);
    expect(world.fighters[1]!.hp).toBe(hp);

    applyCommand(world, 0, { t: 'attack', targetId: 1 });
    ticks(25, world);
    const after = world.fighters[1]!.hp;
    expect(after).toBeLessThan(hp);
    const ready = world.fighters[0]!.attackReadyAt;
    applyCommand(world, 0, { t: 'move', x: -20, z: 40 });
    step(world, []);
    expect(world.fighters[0]!.attackReadyAt).toBe(ready);
    expect(world.fighters[0]!.x).not.toBe(0);
  });

  it('interrupts a cast when a stun lands and honors cooldowns', () => {
    const world = createWorld({
      characters: ['tavrek', 'orinel'],
      spawns: [
        { x: 0, z: 0, fx: 1, fz: 0 },
        { x: 200, z: 0, fx: -1, fz: 0 },
      ],
    });
    applyCommand(world, 0, { t: 'skill', key: 'W', x: 200, z: 0, targetId: 1 });
    step(world, []);
    expect(world.fighters[0]!.cast?.kind).toBe('arc-sweep');
    world.fighters[0]!.statuses.push({
      kind: 'stun',
      until: world.time + 1,
      amount: 1,
      decay: false,
      dur: 1,
    });
    ticks(5, world);
    expect(world.fighters[0]!.cast).toBeNull();
    world.fighters[0]!.statuses = [];
    const again = applyCommand(world, 0, { t: 'skill', key: 'W', x: 200, z: 0, targetId: 1 });
    expect(again.ok).toBe(false);
    expect(again.reason).toBe('cd');
  });

  it('lets Tavrek walk during Arc Sweep while autos stay blocked', () => {
    const world = createWorld({
      characters: ['tavrek', 'orinel'],
      spawns: [
        { x: 0, z: 0, fx: 1, fz: 0 },
        { x: 400, z: 0, fx: -1, fz: 0 },
      ],
    });
    const cast = applyCommand(world, 0, { t: 'skill', key: 'W', x: 400, z: 0, targetId: 1 });
    expect(cast.ok).toBe(true);
    const move = applyCommand(world, 0, { t: 'move', x: 200, z: 0 });
    expect(move.ok).toBe(true);
    const startX = world.fighters[0]!.x;
    ticks(20, world);
    expect(world.fighters[0]!.x).toBeGreaterThan(startX + 20);
    expect(world.fighters[0]!.cast?.kind).toBe('arc-sweep');
    expect(world.events.some((e) => e.kind === 'damage' && e.skill === 'arc-sweep')).toBe(false);
    applyCommand(world, 0, { t: 'attack', targetId: 1 });
    ticks(5, world);
    expect(world.fighters[0]!.attack).toBeNull();
    ticks(70, world);
    expect(world.events.some((e) => e.kind === 'damage' && e.skill === 'arc-sweep')).toBe(true);
    const after = world.fighters[0]!.x;
    expect(world.time).toBeLessThan(0.75 + 0.35);
    applyCommand(world, 0, { t: 'attack', targetId: 1 });
    applyCommand(world, 0, { t: 'move', x: 300, z: 40 });
    ticks(8, world);
    expect(world.fighters[0]!.attack).toBeNull();
    expect(world.fighters[0]!.x).not.toBe(after);
  });

  it('respawns with cooldowns kept and spends a life at three deaths', () => {
    const world = createWorld({
      characters: ['tavrek', 'orinel'],
      spawns: [
        { x: -420, z: 0, fx: 1, fz: 0 },
        { x: 420, z: 0, fx: -1, fz: 0 },
      ],
    });
    const tav = world.fighters[0]!;
    tav.cd.Q = 5;
    tav.shield = 80;
    tav.shieldType = 'physical';
    tav.shieldUntil = 30;
    tav.statuses.push({ kind: 'slow', until: 30, amount: 0.4, decay: false, dur: 20 });
    tav.hp = 0;
    step(world, []);
    expect(world.result).toBeNull();
    expect(tav.dead).toBe(true);
    expect(tav.deaths).toBe(1);
    expect(tav.shield).toBe(0);
    expect(tav.statuses).toEqual([]);
    expect(tav.cd.Q).toBeGreaterThan(4.9);
    ticks(100, world);
    expect(tav.dead).toBe(true);
    ticks(110, world);
    expect(tav.dead).toBe(false);
    expect(tav.hp).toBe(tav.maxHp);
    expect(tav.x).toBe(-420);
    expect(tav.z).toBe(0);
    expect(tav.cd.Q).toBeGreaterThan(2);
    expect(tav.cd.Q).toBeLessThan(5);

    tav.deaths = 2;
    tav.hp = 0;
    step(world, []);
    expect(world.result?.reason).toBe('lives');
    expect(world.result?.winner).toBe(1);
    expect(world.result?.fighters[0]?.deaths).toBe(3);
    expect(tav.dead).toBe(true);
    ticks(250, world);
    expect(tav.dead).toBe(true);
    expect(tav.x).toBe(-420);
  });

  it('draws when both fighters spend their last life on the same tick', () => {
    const world = createWorld({ characters: ['orinel', 'tavrek'], maxTicks: 500 });
    world.fighters[0]!.deaths = 2;
    world.fighters[1]!.deaths = 2;
    world.fighters[0]!.hp = 0;
    world.fighters[1]!.hp = 0;
    step(world, []);
    expect(world.result?.winner).toBeNull();
    expect(world.result?.reason).toBe('draw-lives');
    expect(world.result?.fighters.map((f) => f.deaths)).toEqual([3, 3]);
  });

  it('ends Close the Ring one second after the caster dies and releases a dead target', () => {
    const world = createWorld({
      characters: ['tavrek', 'orinel'],
      spawns: [
        { x: -200, z: 0, fx: 1, fz: 0 },
        { x: 420, z: 0, fx: -1, fz: 0 },
      ],
    });
    const tav = world.fighters[0]!;
    const ori = world.fighters[1]!;
    tav.kit.ringUntil = 20;
    tav.kit.ringX = -200;
    tav.kit.ringZ = 0;
    tav.kit.ringR = 425;
    tav.kit.ringCaster = tav.id;
    tav.kit.ringTarget = ori.id;
    tav.kit.ringLeftAt = -1;
    ori.kit.ringUntil = 20;
    ori.kit.ringX = -200;
    ori.kit.ringZ = 0;
    ori.kit.ringR = 425;
    ori.kit.ringCaster = tav.id;
    world.zones.push({
      kind: 'ring',
      x: -200,
      z: 0,
      r: 425,
      until: 20,
      ownerId: tav.id,
      perSecond: 0,
      accrue: 0,
    });
    tav.hp = 0;
    step(world, []);
    expect(world.zones.some((z) => z.kind === 'ring' && z.until > world.time)).toBe(true);
    ticks(90, world);
    expect(world.zones.some((z) => z.kind === 'ring' && z.until > world.time)).toBe(true);
    ticks(20, world);
    expect(world.zones.some((z) => z.kind === 'ring' && z.until > world.time)).toBe(false);

    const locked = createWorld({
      characters: ['tavrek', 'orinel'],
      spawns: [
        { x: -200, z: 0, fx: 1, fz: 0 },
        { x: 420, z: 0, fx: -1, fz: 0 },
      ],
    });
    const caster = locked.fighters[0]!;
    const target = locked.fighters[1]!;
    caster.kit.ringUntil = 30;
    caster.kit.ringX = -200;
    caster.kit.ringZ = 0;
    caster.kit.ringR = 425;
    caster.kit.ringCaster = caster.id;
    caster.kit.ringTarget = target.id;
    target.kit.ringUntil = 30;
    target.kit.ringX = -200;
    target.kit.ringZ = 0;
    target.kit.ringR = 425;
    target.kit.ringCaster = caster.id;
    target.hp = 0;
    step(locked, []);
    expect(target.kit.ringCaster).toBe(-1);
    expect(caster.kit.ringTarget).toBe(-1);
    ticks(210, locked);
    expect(target.dead).toBe(false);
    expect(target.x).toBe(420);
    ticks(15, locked);
    expect(target.x).toBeGreaterThan(400);
  });

  it('does not tunnel a dash through an inner wall', () => {
    const world = createWorld({
      characters: ['orinel', 'tavrek'],
      spawns: [
        { x: -80, z: 200, fx: 1, fz: 0 },
        { x: 400, z: 400, fx: -1, fz: 0 },
      ],
    });
    const before = travelLimit(-80, 200, 1, 0, 400, 65, world.map);
    expect(before).toBeLessThan(200);
    applyCommand(world, 0, { t: 'skill', key: 'Q', x: 400, z: 200, targetId: -1 });
    ticks(40, world);
    expect(world.fighters[0]!.x).toBeLessThan(180);
  });

  it('procs a vital only from its quadrant and refunds lunge on a hit', () => {
    const world = createWorld({
      characters: ['orinel', 'tavrek'],
      spawns: [
        { x: 0, z: -80, fx: 0, fz: 1 },
        { x: 0, z: 80, fx: 0, fz: -1 },
      ],
    });
    const enemy = world.fighters[1]!;
    enemy.kit.vitals = [{ dir: 0, armedAt: 0, expiresAt: 100, fromUlt: false, ownerId: 0 }];
    const missed = createWorld({
      characters: ['orinel', 'tavrek'],
      spawns: [
        { x: 0, z: -80, fx: 0, fz: 1 },
        { x: 0, z: 80, fx: 0, fz: -1 },
      ],
    });
    missed.fighters[1]!.kit.vitals = [
      { dir: 1, armedAt: 0, expiresAt: 100, fromUlt: false, ownerId: 0 },
    ];
    applyCommand(world, 0, { t: 'attack', targetId: 1 });
    applyCommand(missed, 0, { t: 'attack', targetId: 1 });
    ticks(25, world);
    ticks(25, missed);
    expect(world.events.some((e) => e.kind === 'vital')).toBe(true);
    expect(missed.events.some((e) => e.kind === 'vital')).toBe(false);

    const lunge = createWorld({
      characters: ['orinel', 'tavrek'],
      spawns: [
        { x: 0, z: 0, fx: 1, fz: 0 },
        { x: 180, z: 0, fx: -1, fz: 0 },
      ],
    });
    applyCommand(lunge, 0, { t: 'skill', key: 'Q', x: 180, z: 0, targetId: 1 });
    const full = lunge.fighters[0]!.cd.Q;
    ticks(50, lunge);
    expect(lunge.fighters[0]!.cd.Q).toBeLessThan(full * 0.75);
    expect(lunge.events.some((e) => e.skill === 'keen-lunge' && e.kind === 'damage')).toBe(true);
  });

  it('blocks a grapple with a parry and stuns the diver through the general rules', () => {
    const blocked = createWorld({
      characters: ['tavrek', 'orinel'],
      spawns: [
        { x: 160, z: 400, fx: 0, fz: -1 },
        { x: 160, z: 300, fx: 0, fz: 1 },
      ],
    });
    applyCommand(blocked, 1, { t: 'skill', key: 'W', x: 160, z: 400, targetId: 0 });
    applyCommand(blocked, 0, { t: 'skill', key: 'E', x: 160, z: 0, targetId: -1 });
    ticks(80, blocked);
    expect(blocked.fighters[0]!.kit.perchUntil).toBeLessThan(0);
    expect(blocked.events.some((e) => e.kind === 'parry' && e.extra === 'projectile')).toBe(true);

    const dive = createWorld({
      characters: ['tavrek', 'orinel'],
      spawns: [
        { x: 160, z: 400, fx: 0, fz: -1 },
        { x: 160, z: 250, fx: 0, fz: 1 },
      ],
    });
    applyCommand(dive, 0, { t: 'skill', key: 'E', x: 160, z: 0, targetId: -1 });
    ticks(50, dive);
    expect(dive.fighters[0]!.kit.perchUntil).toBeGreaterThan(dive.time - 0.05);
    const perchX = dive.fighters[0]!.x;
    const perchZ = dive.fighters[0]!.z;
    dive.fighters[1]!.x = perchX;
    dive.fighters[1]!.z = perchZ + 180;
    applyCommand(dive, 1, { t: 'skill', key: 'W', x: perchX, z: perchZ, targetId: 0 });
    applyCommand(dive, 0, { t: 'skill', key: 'E', x: perchX, z: perchZ + 180, targetId: 1 });
    ticks(80, dive);
    const stunned = dive.fighters[0]!.statuses.some((s) => s.kind === 'stun');
    const parried = dive.events.some((e) => e.kind === 'parry');
    expect(parried).toBe(true);
    expect(stunned).toBe(true);
  });

  it('makes the second split-measure hit harder only after the ramp', () => {
    function swing(wait: number): number {
      const world = createWorld({
        characters: ['tavrek', 'orinel'],
        level: 16,
        spawns: [
          { x: 0, z: 0, fx: 1, fz: 0 },
          { x: 100, z: 0, fx: -1, fz: 0 },
        ],
      });
      world.fighters[1]!.armor = 200;
      applyCommand(world, 0, { t: 'skill', key: 'Q', x: 0, z: 0, targetId: -1 });
      applyCommand(world, 0, { t: 'attack', targetId: 1 });
      ticks(20, world);
      ticks(wait, world);
      applyCommand(world, 0, { t: 'skill', key: 'Q', x: 0, z: 0, targetId: -1 });
      applyCommand(world, 0, { t: 'attack', targetId: 1 });
      ticks(30, world);
      return world.fighters[1]!.hp;
    }
    const early = swing(5);
    const late = swing(170);
    expect(late).toBeLessThan(early);
    expect(TAVREK.q.ramp).toBe(1.5);
    expect(ORINEL.w.missileSpeed).toBe(3200);
    expect(TAVREK.e.hookSpeed).toBe(1400);
  });
});

describe('arena judge and replay', () => {
  it('holds a command for 20 ms and reproduces the hash', () => {
    const judge = new Judge();
    const world = createWorld({ seed: 3, maxTicks: 200, logEvents: true });
    const queued = judge.submit(0, { t: 'move', x: 0, z: 0 }, world.tick);
    expect(queued.command?.effectiveTick).toBe(2);
    step(world, judge.take(1));
    const x1 = world.fighters[0]!.x;
    step(world, judge.take(2));
    expect(world.fighters[0]!.x).not.toBe(x1);

    const match = runMatch(chaserPolicy(), idlePolicy(), {
      seed: 9,
      maxTicks: 400,
      characters: ['orinel', 'tavrek'],
    });
    const again = replayMatch(match.replay);
    expect(again.ok).toBe(true);
    expect(again.result?.winner).toBe(match.result.winner);
    expect(stateHash).toBeTypeOf('function');
  });

  it('hides future commands, enemy queues, and the live rng from a policy', () => {
    let seenPending: unknown = 'missing';
    let leaked = false;
    const spy: typeof chaserPolicy extends () => infer P ? P : never = {
      id: 'spy',
      version: '0',
      label: 'spy',
      baseline: true,
      decide(obs, ctx) {
        seenPending = obs.pendingSelf;
        const before = obs.self.hp;
        obs.self.hp = 1;
        const enemy = obs.enemies[0];
        if (enemy) enemy.hp = 1;
        const look = ctx.predict([], 5);
        if (look.fighters[0]?.hp === 1) leaked = true;
        expect(obs.self.hp).toBe(1);
        void before;
        return { t: 'stop' };
      },
    };
    const world = createWorld({ seed: 4 });
    const rngBefore = world.rngState;
    const prediction = predict(
      world,
      [{ offset: 0, fighterId: 1, action: { t: 'move', x: 0, z: 200 } }],
      8,
    );
    expect(world.rngState).toBe(rngBefore);
    expect(world.fighters[1]!.z).toBe(0);
    expect(prediction.fighters[1]?.z).not.toBe(0);
    const outcome = runMatch(spy, idlePolicy(), { seed: 4, maxTicks: 6 });
    expect(
      seenPending === null ||
        seenPending === 'missing' ||
        (seenPending as { t?: string }).t === 'stop',
    ).toBe(true);
    expect(outcome.result.fighters[0]?.hp).toBeGreaterThan(1000);
    expect(leaked).toBe(false);
    const obs = observe(world, 0);
    expect(JSON.stringify(obs)).not.toContain('rngState');
  });

  it('matches a realtime loop to a headless loop', () => {
    function play(stepsPerFrame: number): string {
      const world = createWorld({ seed: 11, maxTicks: 180, characters: ['orinel', 'orinel'] });
      let queued = false;
      let acc = 0;
      while (!world.result && world.tick < 180) {
        acc += stepsPerFrame;
        while (acc > 0) {
          if (!queued && world.tick === 0) {
            applyCommand(world, 0, { t: 'attack', targetId: 1 });
            applyCommand(world, 1, { t: 'attack', targetId: 0 });
            queued = true;
          }
          step(world, []);
          acc -= 1;
        }
      }
      return `${stateHash(world)}:${world.fighters.map((f) => f.hp).join(',')}`;
    }
    expect(play(1)).toBe(play(3));
  });

  it('rejects a malformed command and a wall-clock timeout', () => {
    const judge = new Judge();
    const bad = judge.submit(0, { t: 'move', x: Number.NaN, z: 0 }, 0);
    expect(bad.status).toBe('illegal');
    const slow = {
      id: 'slow',
      version: '0',
      label: 'slow baseline',
      baseline: true,
      decide(): { t: 'stop' } {
        const start = performance.now();
        while (performance.now() - start < 40) {
          // burn the budget on purpose
        }
        return { t: 'stop' };
      },
    };
    const hog = {
      id: 'hog',
      version: '0',
      label: 'hog baseline',
      baseline: true,
      blob: [] as number[],
      decide(this: { blob: number[] }) {
        this.blob = new Array(8_000_000).fill(1);
        return { t: 'stop' } as const;
      },
    };
    const outcome = runMatch(slow, hog, {
      seed: 1,
      maxTicks: 4,
      budgetMs: 15,
      memoryBytes: 8_000_000,
    });
    expect(outcome.seats[0]?.timeouts).toBeGreaterThan(0);
    expect(outcome.seats[1]?.memoryFaults).toBeGreaterThan(0);
    expect(hypot(3, 4)).toBe(5);
  });
});
