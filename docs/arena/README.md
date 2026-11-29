# Combat Algorithm Arena V0.1

A 1v1 combat arena on the deterministic sim. Two original fighters, Orinel and Tavrek, share one action interface. An independent judge delays every command by 20 ms. The MOBA (lanes, items, gold, turrets) is still in the repo and is not this mode.

## Commands

Node 22 and pnpm 10, from the repo root:

```
pnpm install
pnpm arena
```

Then open the 3D duel on the Star Orchard:

http://127.0.0.1:5173/duel.html

`?map=light` uses the smaller orchard model. The flat debug view remains at http://127.0.0.1:5173/arena.html . Right click moves or attacks. Q W E R cast toward the cursor. The picture follows a fixed 100 Hz sim. It does not choose the tick.

`pnpm dev` serves the same page. Right click moves. Right click the opponent attacks. Q W E R cast toward the cursor. Hold a key to see range. Restart swaps character, opponent policy, seed, and spawns. Watch replay scrubs the last match.

```
pnpm arena:test
pnpm arena:batch
pnpm check
```

`pnpm arena:test` is the arena suite (mechanics, judge, replay, external protocol, 1000 matches). `pnpm arena:batch` reruns the 1000 and rewrites `docs/arena/batch/summary.json` plus `docs/arena/replays/sample.json`.

Headless play is `runMatch` in `src/arena/run.ts`. Two policies, one seed, one result. The old MOBA environment is still `pnpm env`.

## Layout

| Path | Role |
|---|---|
| `src/sim/arena/` | Combat engine, 100 Hz. No DOM, no wall clock. |
| `src/arena/` | Judge, match runner, baselines, batch, external protocol. |
| `src/client/arena/` | Canvas client. |
| `arena.html` | The page. |
| `docs/arena/character-spec.md` | Frozen kit. |
| `docs/arena/policy.md` | Policy API. |
| `docs/arena/acceptance-report.md` | What was run. |
| `docs/arena/known-issues.md` | Leftovers. |

Public product names are Orinel and Tavrek. The spec crosswalk uses upstream names only as source labels.

## Match rules

Each fighter has 3 lives. Defaults live on the match, not in a character: `lives` is 3 and `respawnDelay` is 2 seconds (`DEFAULT_LIVES`, `DEFAULT_RESPAWN_S`). A death clears the body (attack, cast, dash, crowd control, shield) and, about 2 seconds later, puts that fighter back on their original spawn at full health. Cooldowns stay. The first fighter to die 3 times loses (`reason: "lives"`). If both reach 3 deaths on the same tick, the match is a draw (`draw-lives`). If the clock runs out first, the match is still a draw (`draw-time`). Deaths are on the result and on each death event.
