# Reuse inventory

Evaluated on this fork before the arena was added. Node v22.23.4, `pnpm install`, then:

- `pnpm exec vitest run tests/architecture.test.ts tests/determinism.test.ts`: 18 passed.
- `pnpm exec node scripts/build_env.mjs` then one `{"t":"info"}` on `dist-env/env.cjs`: contract 0, 10 seats, a full 5v5 roster. Headless mode works.
- The Vite client is the existing MOBA shell (`pnpm dev`). The arena page is a second entry so that shell stays runnable.

The lane game stays. Stripping items, gold, XP, turrets, and waves out of `src/sim/` would break the pinned MOBA tests and throw away working systems. V0.1 does not instantiate those systems. The arena match has no economy, no levels, no turrets, and no minions.

## Reuse as-is

| Piece | Where | Why it stays |
|---|---|---|
| Seeded RNG | `src/sim/rng.ts` | Same mulberry32 stream. The arena stores `rng.state` on the world. |
| Exact length and trig | `src/sim/exact.ts` | Replay re-simulates. The arena does not call `Math.hypot` or `Math.sin`. |
| Policy idea | `src/sim/policy.ts`, ADR 0002 | A policy is a pure function of an observation. The arena contract is a smaller sibling, not a fork of the 5v5 observation. |
| Headless shape | `headless/` | NDJSON request/response. The external hook in `src/arena/external.ts` is the same idea for one duel. |
| Test runner | Vitest, `pnpm check` | Arena tests live beside the old suite. |
| License and credits | `LICENSE`, `CREDITS.md` | Kept. Upstream copyright stays. |

## Reuse with a change

| Piece | Change |
|---|---|
| Clock | The lane game stays at 20 Hz (`TICK_RATE` in `src/sim/types.ts`). A 20 Hz step is 50 ms, so a 20 ms judge delay cannot be an integer tick there. The arena clock is 100 Hz in `src/sim/arena/spec.ts` (`DT = 0.01`). Both clocks use `Rng` and `exact.ts`. |
| Action delay | The old decision budget is 5 ticks at 20 Hz. The arena judge (`src/arena/judge.ts`) queues every command and releases it 2 ticks later. The sim does not trust the caller. |
| Movement and dashes | `src/sim/movement.ts` and `src/sim/dashes.ts` are built for the MOBA unit, path, and spell effect stack. The arena has its own swept AABB and circle tests in `src/sim/arena/motion.ts`, same continuous-collision idea, sized for two bodies and a few walls. |
| Cast windup | The MOBA already has cast windup and a visible telegraph. The arena reimplements windup, winddown, attack cancel, and CC interrupt on a smaller unit so the Fiora-like and Camille-like timings fit in 10 ms steps. |

## Built new

The duel itself: court map, damage and shields, status priority, the two kits, the judge, replay, batch runner, and the canvas client. Kits are data in `src/sim/arena/spec.ts` plus casts that only emit generic hits, missiles, dashes, and statuses. Orinel's parry does not name Tavrek. Tavrek's hook is a missile that collides with terrain and dies if a parry touches it. The stun on the dive is a knockup hit. The parry consumes immobilizing CC and the riposte reads that flag.

Minion waves, richer terrain, and teamfights are reserved as `src/sim/arena/extensions.ts` and are inactive.

## What was not rewritten

The MOBA sim, renderer, server, accounts, and ladder. Changing their tick rate or deleting items would be a different project. The arena does not import `three`, the DOM, or the network.
