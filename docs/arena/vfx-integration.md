# Duel visual effects

The baseline is the Combat Algorithm Arena branch of PR #1 at
`1553d2bd715df856cc2b19735cea13a15187212b`.

## Upstream source audit

[`vfx.html`](https://github.com/killian01/claude-of-legends/blob/main/vfx.html)
loads [`src/dev/vfx_showcase.ts`](https://github.com/killian01/claude-of-legends/blob/main/src/dev/vfx_showcase.ts).
The showcase starts the Star Orchard match, the MOBA simulation and its
renderer. Its scripted positions, casts and dummy targets exercise the
authored catalog and the data driven spell looks. The showcase deliberately
passes an empty hit list to the renderer, so the page is not evidence that
all hit effects or every champion ability have been exercised.

- The existing `ParticleCloud` and procedural atlas in `src/render/vfx/`
  provide sparks and trail samples in one pooled point cloud. The duel
  provides the positions, velocities and colors.
- `basicMat`, `flatRing`, `flatDisc` and `TimedEffects` provide ground
  shapes, fading slashes and transient mesh lifetime. The persistent area
  uses the live zone state for its radius and removal.
- The VFX system also implements shockwave shaders, lightning, decals,
  pillars and debris. The complete system uses its own wall clock, random
  accents and chart support. The duel uses a subset of its primitives with
  a simulation clock.
- The authored catalog, spell looks and projectile builders select
  effects through the MOBA world, spell tags, projectiles and zones. The
  duel supplies its own shaped missile mesh and presentation mapping,
  keyed by the arena missile ID and confirmed combat events.
- The existing Fenn and Torv model adapters supply movement, windup,
  attack and death clips for Orinel and Tavrek. There is no retargeting or
  new model download.

The repository's [MIT license](https://github.com/killian01/claude-of-legends/blob/main/LICENSE)
requires carrying the copyright and permission notice with the reused
source. [CREDITS.md](https://github.com/killian01/claude-of-legends/blob/main/CREDITS.md)
lists the existing KayKit and Quaternius rigs as CC0 and records their
provenance. It lists the original Sylra and Elowen effect GLBs under the
project license, while Meshy, Tripo and other generated assets can have
separate plan or output terms. This change adds no external assets. The
existing Basis Universal runtime remains covered by its Apache 2.0 notice.

## Reproduce

1. Install the locked dependencies with `pnpm install --frozen-lockfile`.
   Run `pnpm check`, `pnpm arena:test` and `pnpm build`.
2. Run `pnpm arena` and open `http://127.0.0.1:5173/duel.html`. Use
   right click to approach and attack, then use Q/W/E/R. Look for directional
   projectiles and their trails, blade arcs, gold guards, purple control
   and brighter interrupt effects, hit sparks and red knockout bursts.
3. Choose Tavrek and cast R on an opponent in range. The amber rim follows
   the simulation zone lifetime, including its delayed removal after the
   caster dies. Orinel's victory field uses cyan.
4. Select **Open replay** and choose a version 1 arena replay JSON from the
   same engine and specification. Compare visual beats with the same
   match. **Restart** returns to live play. Confirm that a mismatched
   replay is rejected without replacing the live match.

Live and replay advance the same simulation and send the same post-step
events and state to the effects adapter. Trail sampling is every two ticks.
Effects use the existing particle pool and shared missile geometry and
materials. Ground height lookups are shared within a frame, but moving
effects add sample points, so low-end GPU and terrain-raycast costs still
need measurement. Area circles are planar and may clip into uneven terrain.
Replays start at tick zero and use the existing reconstruction limits.
There is no timeline scrubbing or new replay file format.
