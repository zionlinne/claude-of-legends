import * as THREE from 'three';
import { Judge } from '../../arena/judge';
import { policyById } from '../../arena/policies';
import { unwrapDecide } from '../../arena/policy';
import { loadStarOrchardMatch } from '../../game/star_orchard';
import {
  type ChampionVisual,
  createChampionVisual,
  preloadChampionAssets,
} from '../../render/champions';
import { courtMap } from '../../sim/arena/map';
import { observe } from '../../sim/arena/observe';
import { predict } from '../../sim/arena/predict';
import { createReplayWorld, type Replay } from '../../sim/arena/replay';
import type { CharacterId } from '../../sim/arena/spec';
import { step } from '../../sim/arena/step';
import type { DueCommand, SkillKey, World } from '../../sim/arena/types';
import { createWorld } from '../../sim/arena/world';
import { hypot } from '../../sim/exact';
import { readDuelReplay } from './replay-file';
import { DuelVfx } from './vfx';
import { arenaToOrchard, DUEL_VISUALS, fromScene, takeSteps, toScene } from './place';

const stage = document.querySelector('#stage') as HTMLElement;
const statusEl = document.querySelector('#status') as HTMLElement;
const hud = document.querySelector('#hud') as HTMLElement;
const log = document.querySelector('#log') as HTMLElement;
const selfChar = document.querySelector('#selfChar') as HTMLSelectElement;
const enemyChar = document.querySelector('#enemyChar') as HTMLSelectElement;
const mind = document.querySelector('#mind') as HTMLSelectElement;
const replayFile = document.querySelector('#replay-file') as HTMLInputElement;
const restartButton = document.querySelector('#restart') as HTMLButtonElement;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setClearColor(0x0a1120, 1);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const effects = new DuelVfx(scene);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
scene.add(new THREE.HemisphereLight(0xc5d4ee, 0x3a3328, 1.1));
const sun = new THREE.DirectionalLight(0xfff2dd, 1.4);
sun.position.set(40, 80, 20);
scene.add(sun);

let world: World = createWorld();
let judge = new Judge();
let enemy = policyById('baseline-chaser');
let heightAt: (x: number, z: number) => number = () => 0;
let terrainRoot: THREE.Object3D | null = null;
const downRay = new THREE.Raycaster();
const down = new THREE.Vector3(0, -1, 0);
const bodies: (ChampionVisual | null)[] = [null, null];
const bodyIds: string[] = ['', ''];
let replayCommands: Map<number, DueCommand[]> | null = null;
let changingMatch = false;
let replayEnd = 0;
const grounds = new Map<string, number>();
let acc = 0;
let last = performance.now();
let pointer = { x: 0, z: 0 };

function characterOf(value: string): CharacterId {
  return value === 'tavrek' ? 'tavrek' : 'orinel';
}

async function ensureBodies(ids: readonly CharacterId[]): Promise<void> {
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i] ?? 'orinel';
    const want = DUEL_VISUALS[id];
    if (bodyIds[i] === want && bodies[i]) continue;
    const color = i === 0 ? 0xe36b8a : 0x6ec8c3;
    const next = await createChampionVisual(want, color, 0);
    const previous = bodies[i];
    if (previous) {
      scene.remove(previous.root);
      previous.dispose();
    }
    bodies[i] = next;
    if (next) scene.add(next.root);
    bodyIds[i] = want;
  }
}

function restart(): void {
  replayCommands = null;
  resetVisuals();
  world = createWorld({
    characters: [characterOf(selfChar.value), characterOf(enemyChar.value)],
    seed: 7,
  });
  judge = new Judge();
  enemy = policyById(mind.value);
  enemy.initialize?.({
    seed: world.seed,
    selfId: 1,
    characterId: world.fighters[1]?.characterId ?? 'tavrek',
  });
  log.textContent = 'Right click to move or attack. Q W E R cast toward the cursor.';
}

function resetVisuals(): void {
  effects.reset();
  acc = 0;
  grounds.clear();
}

function matchTick(): void {
  if (world.result || (replayCommands && world.tick >= replayEnd)) return;
  const previous = world.fighters.map((f) => ({
    dashing: f.dash !== null,
    interruptible: Boolean(f.cast?.interruptible || f.attack?.cancellable),
  }));
  if (replayCommands) {
    step(world, replayCommands.get(world.tick + 1) ?? []);
  } else {
    liveTick();
  }
  effects.tick(world, placeEffect, previous, (id) => bodies[id]?.playAttack());
  if (world.result) reportEnd();
  else if (replayCommands && world.tick >= replayEnd) log.textContent = 'Replay ended.';
}

function liveTick(): void {
  if (world.tick % 2 === 0) {
    const obs = observe(world, 1);
    obs.pendingSelf = judge.pending(1);
    const action = unwrapDecide(
      enemy.decide(obs, { predict: (script, ticks) => predict(world, script, ticks) }),
    ).action;
    judge.submit(1, action, world.tick);
  }
  step(world, judge.take(world.tick + 1));
}

function reportEnd(): void {
  const result = world.result;
  if (!result) return;
  const winner = result.winner;
  const name = winner === null ? 'Draw' : (world.fighters[winner]?.name ?? 'Winner');
  log.textContent = `${name} (${result.reason}) at ${result.time.toFixed(1)}s`;
}

function submit(action: Parameters<Judge['submit']>[1]): void {
  if (changingMatch || replayCommands || world.result || action === null) return;
  judge.submit(0, action, world.tick);
}

function placeFighter(id: number): void {
  const fighter = world.fighters[id];
  const body = bodies[id];
  if (!fighter || !body) return;
  const at = placeEffect(fighter.x, fighter.z);
  body.root.position.set(at.x, at.y, at.z);
  body.root.rotation.y = Math.atan2(fighter.fx, -fighter.fz);
  const speed = hypot(fighter.vx, fighter.vz);
  body.update(16, {
    moving: speed > 40,
    windingUp: fighter.cast !== null || fighter.attack !== null,
    dead: fighter.dead,
    speed: Math.min(6, speed / 80),
  });
}

function surfaceY(orchardX: number, orchardZ: number): number {
  const nav = heightAt(orchardX, orchardZ);
  if (!terrainRoot) return nav;
  const at = toScene(orchardX, orchardZ, 40);
  downRay.set(new THREE.Vector3(at.x, at.y, at.z), down);
  const hits = downRay.intersectObject(terrainRoot, true);
  let top = nav;
  for (const hit of hits) if (hit.point.y > top && hit.point.y < 40) top = hit.point.y;
  // The painted mesh often sits above the first solid the ray reports.
  // A meter of lift keeps the rig on the picture instead of in the bank.
  return top + 1;
}

function placeEffect(x: number, z: number): { x: number; y: number; z: number } {
  const ground = arenaToOrchard(x, z, world.map);
  // Share terrain samples across effects and the fighter/camera at the same spot.
  const key = `${ground.x},${ground.z}`;
  let height = grounds.get(key);
  if (height === undefined) {
    height = surfaceY(ground.x, ground.z);
    grounds.set(key, height);
  }
  return toScene(ground.x, ground.z, height);
}

function paint(): void {
  hud.innerHTML = world.fighters
    .map((f) => {
      const cds = (['Q', 'W', 'E', 'R'] as const)
        .map((key) => `<div class="cd">${f.cd[key] <= 0 ? key : f.cd[key].toFixed(0)}</div>`)
        .join('');
      const width = Math.max(0, Math.min(100, (100 * f.hp) / f.maxHp));
      return `<div class="who"><div>${f.name} ${f.deaths}/${world.lives}</div><div class="bar"><span style="width:${width}%"></span></div><div class="cds">${cds}</div></div>`;
    })
    .join('');
}

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const taken = takeSteps(dt, acc);
  acc = taken.leftover;
  grounds.clear();
  if (!changingMatch) {
    const ended = world.result || (replayCommands && world.tick >= replayEnd);
    if (ended) effects.advance(dt);
    else for (let i = 0; i < taken.steps; i++) matchTick();
  }
  const focus = world.fighters[0];
  if (focus) {
    const at = placeEffect(focus.x, focus.z);
    camera.position.set(at.x, at.y + 12, at.z + 8);
    camera.lookAt(at.x, at.y + 1, at.z);
  }
  for (let i = 0; i < bodies.length; i++) placeFighter(i);
  effects.sync(world, placeEffect);
  paint();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function resize(): void {
  const rect = stage.getBoundingClientRect();
  renderer.setSize(rect.width, rect.height);
  camera.aspect = rect.width / Math.max(1, rect.height);
  camera.updateProjectionMatrix();
  effects.resize(rect.height, camera.fov, renderer.getPixelRatio());
}

function aimFromEvent(event: MouseEvent): { x: number; z: number } {
  const rect = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, camera);
  const hit = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  ray.ray.intersectPlane(plane, hit);
  return fromScene(hit.x, hit.z, world.map);
}

function enemyNear(x: number, z: number): number {
  let best = -1;
  let bestD = 120;
  for (const fighter of world.fighters) {
    if (fighter.id === 0 || fighter.dead) continue;
    const d = hypot(x - fighter.x, z - fighter.z);
    if (d < bestD) {
      bestD = d;
      best = fighter.id;
    }
  }
  return best;
}

renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());
renderer.domElement.addEventListener('pointerdown', (event) => {
  if (event.button !== 2) return;
  const aim = aimFromEvent(event);
  pointer = aim;
  const target = enemyNear(aim.x, aim.z);
  if (target >= 0) submit({ t: 'attack', targetId: target });
  else submit({ t: 'move', x: aim.x, z: aim.z });
});
renderer.domElement.addEventListener('pointermove', (event) => {
  pointer = aimFromEvent(event);
});
window.addEventListener('keydown', (event) => {
  const key = event.key.toUpperCase();
  if (key === 'Q' || key === 'W' || key === 'E' || key === 'R') {
    const skill = key as SkillKey;
    const target = enemyNear(pointer.x, pointer.z);
    submit({ t: 'skill', key: skill, x: pointer.x, z: pointer.z, targetId: target });
  }
});
async function changeMatch(load: () => Promise<void>): Promise<void> {
  if (changingMatch) return;
  changingMatch = true;
  restartButton.disabled = replayFile.disabled = true;
  try {
    await load();
  } catch (error) {
    log.textContent = error instanceof Error ? error.message : 'Could not load the match.';
  } finally {
    changingMatch = false;
    restartButton.disabled = replayFile.disabled = false;
  }
}

restartButton.addEventListener('click', () => {
  void changeMatch(async () => {
    await ensureBodies([characterOf(selfChar.value), characterOf(enemyChar.value)]);
    restart();
  });
});

replayFile.addEventListener('change', () => {
  const file = replayFile.files?.[0];
  replayFile.value = '';
  if (!file) return;
  void changeMatch(async () => {
    const replay: Replay = readDuelReplay(await file.text());
    const nextWorld = createReplayWorld(replay);
    const commands = new Map<number, DueCommand[]>();
    for (const { effectiveTick, fighterId, action, seq } of replay.commands) {
      const due = commands.get(effectiveTick) ?? [];
      due.push({ fighterId, action, seq });
      commands.set(effectiveTick, due);
    }
    await ensureBodies(nextWorld.fighters.map((fighter) => fighter.characterId));
    resetVisuals();
    world = nextWorld;
    replayCommands = commands;
    replayEnd = replay.result.ticks;
    log.textContent = 'Playing recorded duel. Select Restart to return to live play.';
  });
});
window.addEventListener('resize', resize);

async function boot(): Promise<void> {
  resize();
  preloadChampionAssets(renderer);
  const loaded = await loadStarOrchardMatch((fraction) => {
    statusEl.textContent = `Loading the Star Orchard ${(fraction * 100).toFixed(0)}%`;
  });
  heightAt = (x, z) => loaded.terrain.heightAt(x, z);
  terrainRoot = loaded.terrain.root;
  scene.add(loaded.terrain.root);
  const court = courtMap();
  const stone = new THREE.MeshStandardMaterial({ color: 0x6d624f, roughness: 0.9 });
  for (const wall of court.walls) {
    const a = arenaToOrchard(wall.minX, wall.minZ, court);
    const b = arenaToOrchard(wall.maxX, wall.maxZ, court);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(
        Math.max(Math.abs(b.x - a.x), 0.6),
        2.6,
        Math.max(Math.abs(b.z - a.z), 0.6),
      ),
      stone,
    );
    const cx = (a.x + b.x) / 2;
    const cz = (a.z + b.z) / 2;
    const at = toScene(cx, cz, surfaceY(cx, cz) + 1.3);
    mesh.position.set(at.x, at.y, at.z);
    scene.add(mesh);
  }
  await ensureBodies([characterOf(selfChar.value), characterOf(enemyChar.value)]);
  restartButton.disabled = replayFile.disabled = false;
  statusEl.textContent =
    bodies[0] && bodies[1]
      ? 'Orinel and Tavrek on the Star Orchard'
      : 'The Star Orchard is up. A fighter model did not load.';
  restart();
  requestAnimationFrame(frame);
}

boot().catch((err: unknown) => {
  statusEl.textContent = err instanceof Error ? err.message : 'The Star Orchard did not load';
});
