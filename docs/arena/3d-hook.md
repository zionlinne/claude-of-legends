# Hooking the duel into the 3D client

The 1v1 is played in the browser on the Star Orchard, with the same Three.js stack as the 5v5. Start it with `pnpm arena` or `pnpm dev`, then open http://127.0.0.1:5173/duel.html . Add `?map=light` when the full orchard model is more than you want to download.

The 5v5 is still the page at `/` and still steps at 20 Hz. Headless matches still go through `runMatch` and the judge. They do not import the renderer.

## Reused

- Star Orchard download and terrain parse: `loadStarOrchardMatch` and `loadTerrain`. Towers and lanes stay in the model as scenery. They do not score the duel.
- Champion rigs: `createChampionVisual` on the CC0 bodies already shipped for Fenn (`fenn`, hooded rogue) and Torv (`torv`, stone colossus). The HUD names are Orinel and Tavrek. The model ids are not shown.
- The camera offset the match renderer uses (above and behind the focus) and the same z mirror (`scene z = 156 - orchard z`), including `scene.position.z = 156`.
- The rig's own animation driver (`ChampionVisual.update`): run, cast windup, death, and the revive when a life comes back.

## Adapted

- The duel does not mount `Renderer`. That class only reads an `IWorld` of the 20 Hz MOBA (units, projectiles, items, the shop). Building a fake `IWorld` would either lie about the sim or pull the 5v5 clock into the duel. `duel.html` owns a small scene instead and places the orchard and the two rigs in it.
- Arena meters are drawn onto the orchard through `src/client/duel/place.ts`. A frame may run several 10 ms steps. It never steps by the frame delta. `tests/arena/duel_place.test.ts` pins that, and pins that the 5v5 tick rate is still 20.
- Inner walls of the court are stone boxes on top of the orchard so the hook still has terrain you can see. They are the sim's walls, not the orchard's navmesh. The orchard's own collision is not the combat collision.
- Clicks use a ground plane, not the match cursor lock. Skill missiles are plain spheres, not the spell catalog, because that catalog is keyed to the MOBA's ability records.
- The rig is lifted about a meter above the ray hit. The orchard's painted ground often sits above the first surface the ray reports, and without the lift the body stands in the bank.
- The HUD is the same idea as the flat page (health, deaths out of 3, cooldowns), not the 5v5 shop HUD. Gold, items, and XP are not on this screen.

## Not hooked

- The full match HUD, shop, fog of war, and ability VFX catalog. They read MOBA units.
- Minion waves and tower attacks. The model still shows the towers. They do not shoot and they do not decide the winner.
- One shared `Renderer` instance for both modes. Isolating the duel keeps a change here from moving the 5v5.
