import { Judge } from '../../arena/judge';
import { policyById } from '../../arena/policies';
import { type BattlePolicy, unwrapDecide } from '../../arena/policy';
import { stateHash } from '../../sim/arena/hash';
import { observe } from '../../sim/arena/observe';
import { predict } from '../../sim/arena/predict';
import {
  createReplayWorld,
  dueForTick,
  type Replay,
  type ReplayCommand,
  replayHeader,
} from '../../sim/arena/replay';
import { type CharacterId, ORINEL, TAVREK } from '../../sim/arena/spec';
import { step } from '../../sim/arena/step';
import type { SkillKey, World } from '../../sim/arena/types';
import { createWorld } from '../../sim/arena/world';
import { hypot } from '../../sim/exact';

const canvas = document.querySelector('#view') as HTMLCanvasElement;
const hud = document.querySelector('#hud') as HTMLElement;
const log = document.querySelector('#log') as HTMLElement;
const ctx = canvas.getContext('2d');
if (!ctx) throw new Error('canvas');

const selfChar = document.querySelector('#selfChar') as HTMLSelectElement;
const enemyChar = document.querySelector('#enemyChar') as HTMLSelectElement;
const enemyMind = document.querySelector('#enemyMind') as HTMLSelectElement;
const seedInput = document.querySelector('#seed') as HTMLInputElement;
const swapInput = document.querySelector('#swap') as HTMLInputElement;
const speedInput = document.querySelector('#speed') as HTMLSelectElement;
const scrub = document.querySelector('#scrub') as HTMLInputElement;

let world: World = createWorld();
let judge = new Judge();
let enemy: BattlePolicy = policyById('baseline-chaser');
let mode: 'live' | 'replay' = 'live';
let replay: Replay | null = null;
let commands: ReplayCommand[] = [];
let held: SkillKey | '' = '';
let mouse = { x: 0, z: 0, on: false };
let acc = 0;
let last = performance.now();

const g = ctx;

function restart(): void {
  const characters: [CharacterId, CharacterId] = [
    selfChar.value === 'tavrek' ? 'tavrek' : 'orinel',
    enemyChar.value === 'orinel' ? 'orinel' : 'tavrek',
  ];
  world = createWorld({
    seed: Number(seedInput.value) || 1,
    characters,
    swapSpawns: swapInput.checked,
    logEvents: true,
  });
  judge = new Judge();
  enemy = policyById(enemyMind.value);
  enemy.initialize?.({ seed: world.seed, selfId: 1, characterId: characters[1] });
  commands = [];
  mode = 'live';
  replay = null;
  acc = 0;
  log.textContent =
    'Right click to move. Right click the opponent to attack. Q W E R cast toward the cursor.';
}

function finishReplay(): void {
  const header = replayHeader(world, [
    { id: 'human', version: '0.1.0' },
    { id: enemy.id, version: enemy.version },
  ]);
  header.fighters = header.fighters.map((f, i) => ({
    ...f,
    x: commands.length ? f.x : f.x,
    policyId: i === 0 ? 'human' : enemy.id,
  }));
  // Spawns are the positions at the end unless we kept origins. Record from the
  // first hash world by rebuilding is done in watch(), which uses stored origins.
  replay = {
    ...header,
    commands,
    events: world.events,
    hashes: [{ tick: world.tick, hash: stateHash(world) }],
    result: world.result ?? {
      winner: null,
      reason: 'draw-time',
      ticks: world.tick,
      time: world.time,
      fighters: [],
    },
    decisions: [],
  };
}

const origins: { x: number; z: number }[] = [];

function rememberOrigins(): void {
  origins.splice(0, origins.length, ...world.fighters.map((f) => ({ x: f.x, z: f.z })));
}

function liveTick(): void {
  if (world.result) return;
  if (world.tick % 2 === 0) {
    const obs = observe(world, 1);
    obs.pendingSelf = judge.pending(1);
    const action = unwrapDecide(
      enemy.decide(obs, { predict: (script, ticks) => predict(world, script, ticks) }),
    ).action;
    const report = judge.submit(1, action, world.tick);
    if (report.command) commands.push({ ...report.command });
  }
  step(world, judge.take(world.tick + 1));
  if (world.result) {
    finishReplay();
    if (replay) {
      replay.fighters = replay.fighters.map((f, i) => ({
        ...f,
        x: origins[i]?.x ?? f.x,
        z: origins[i]?.z ?? f.z,
      }));
    }
    log.textContent = resultLine();
  }
}

function resultLine(): string {
  const result = world.result;
  if (!result) return 'In progress';
  if (result.winner === null) return `Draw (${result.reason}) at ${result.time.toFixed(1)}s`;
  const name = world.fighters[result.winner]?.name ?? 'winner';
  return `${name} wins by ${result.reason} at ${result.time.toFixed(1)}s`;
}

function submitHuman(action: Parameters<Judge['submit']>[1]): void {
  if (mode !== 'live' || world.result || action === null) return;
  const report = judge.submit(0, action, world.tick);
  if (report.command) commands.push({ ...report.command });
}

function resize(): void {
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.floor(rect.width * devicePixelRatio));
  canvas.height = Math.max(1, Math.floor(rect.height * devicePixelRatio));
}

function camera(): { scale: number; ox: number; oy: number } {
  const map = world.map;
  const w = canvas.width;
  const h = canvas.height;
  const pad = 36 * devicePixelRatio;
  const scale = Math.min(
    (w - pad * 2) / (map.maxX - map.minX),
    (h - pad * 2) / (map.maxZ - map.minZ),
  );
  const ox = (w - (map.maxX - map.minX) * scale) / 2;
  const oy = (h - (map.maxZ - map.minZ) * scale) / 2;
  return { scale, ox, oy };
}

function toScreen(x: number, z: number): { sx: number; sy: number } {
  const cam = camera();
  return {
    sx: cam.ox + (x - world.map.minX) * cam.scale,
    sy: cam.oy + (z - world.map.minZ) * cam.scale,
  };
}

function toWorld(sx: number, sy: number): { x: number; z: number } {
  const rect = canvas.getBoundingClientRect();
  const cam = camera();
  const px = (sx - rect.left) * devicePixelRatio;
  const py = (sy - rect.top) * devicePixelRatio;
  return {
    x: world.map.minX + (px - cam.ox) / cam.scale,
    z: world.map.minZ + (py - cam.oy) / cam.scale,
  };
}

function draw(): void {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#141b24';
  const a = toScreen(world.map.minX, world.map.minZ);
  const b = toScreen(world.map.maxX, world.map.maxZ);
  g.fillRect(a.sx, a.sy, b.sx - a.sx, b.sy - a.sy);
  g.strokeStyle = '#2a3848';
  g.strokeRect(a.sx, a.sy, b.sx - a.sx, b.sy - a.sy);
  g.fillStyle = '#31445a';
  for (const wall of world.map.walls) {
    const p = toScreen(wall.minX, wall.minZ);
    const q = toScreen(wall.maxX, wall.maxZ);
    g.fillRect(p.sx, p.sy, q.sx - p.sx, q.sy - p.sy);
  }
  for (const zone of world.zones) {
    const p = toScreen(zone.x, zone.z);
    const r = zone.r * camera().scale;
    g.beginPath();
    g.arc(p.sx, p.sy, r, 0, Math.PI * 2);
    g.strokeStyle =
      zone.kind === 'victory' ? 'rgba(120, 220, 140, 0.8)' : 'rgba(110, 200, 195, 0.8)';
    g.lineWidth = 2;
    g.stroke();
  }
  for (const missile of world.missiles) {
    const p = toScreen(missile.x, missile.z);
    g.fillStyle = missile.ownerId === 0 ? '#ffd0dc' : '#d6fff8';
    g.beginPath();
    g.arc(p.sx, p.sy, Math.max(3, missile.radius * camera().scale), 0, Math.PI * 2);
    g.fill();
  }
  const self = world.fighters[0];
  if (self && held) drawRange(self.x, self.z, rangeOf(self.characterId, held));
  if (self) drawRange(self.x, self.z, self.attackRange + (world.fighters[1]?.radius ?? 0), true);
  for (const f of world.fighters) drawFighter(f.id);
  paintHud();
}

function rangeOf(id: CharacterId, key: SkillKey): number {
  if (id === 'orinel') {
    if (key === 'Q') return ORINEL.q.dashMax;
    if (key === 'W') return ORINEL.w.range;
    if (key === 'R') return ORINEL.r.range;
    return 80;
  }
  if (key === 'W') return TAVREK.w.length;
  if (key === 'E') return TAVREK.e.hookRange;
  if (key === 'R') return TAVREK.r.range;
  return 80;
}

function drawRange(x: number, z: number, radius: number, faint = false): void {
  const p = toScreen(x, z);
  g.beginPath();
  g.arc(p.sx, p.sy, radius * camera().scale, 0, Math.PI * 2);
  g.strokeStyle = faint ? 'rgba(255,255,255,0.15)' : 'rgba(255, 214, 120, 0.9)';
  g.lineWidth = faint ? 1 : 2;
  g.stroke();
}

function drawFighter(id: number): void {
  const f = world.fighters[id];
  if (!f) return;
  const p = toScreen(f.x, f.z);
  const rad = Math.max(8, f.radius * camera().scale);
  g.save();
  g.translate(p.sx, p.sy);
  g.rotate(Math.atan2(f.fz, f.fx));
  g.fillStyle = f.characterId === 'orinel' ? '#e36b8a' : '#6ec8c3';
  if (f.dead) g.globalAlpha = 0.35;
  g.beginPath();
  if (f.characterId === 'orinel') {
    g.moveTo(rad, 0);
    g.lineTo(-rad * 0.6, rad * 0.55);
    g.lineTo(-rad * 0.2, 0);
    g.lineTo(-rad * 0.6, -rad * 0.55);
  } else {
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
  }
  g.closePath();
  g.fill();
  g.restore();
  if (world.time < f.kit.parryUntil) {
    g.strokeStyle = '#fff3c4';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(p.sx, p.sy, rad + 6, 0, Math.PI * 2);
    g.stroke();
  }
  for (const vital of f.kit.vitals) {
    if (world.time < vital.armedAt) continue;
    const dir = vital.dir;
    const ang = (Math.PI / 2) * dir - Math.PI / 2;
    g.strokeStyle = vital.fromUlt ? '#ffe08a' : '#ffb45c';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(p.sx, p.sy, rad + 4, ang - 0.5, ang + 0.5);
    g.stroke();
  }
  g.fillStyle = '#e7eef8';
  g.font = `${12 * devicePixelRatio}px sans-serif`;
  g.fillText(f.name, p.sx - rad, p.sy - rad - 16);
  const bw = rad * 2;
  g.fillStyle = '#0d1218';
  g.fillRect(p.sx - rad, p.sy - rad - 12, bw, 6);
  g.fillStyle = '#d24b4b';
  g.fillRect(p.sx - rad, p.sy - rad - 12, bw * (f.hp / f.maxHp), 6);
  if (f.shield > 0) {
    g.fillStyle = '#7eb6ff';
    g.fillRect(p.sx - rad, p.sy - rad - 12, bw * Math.min(1, f.shield / f.maxHp), 6);
  }
}

function paintHud(): void {
  hud.innerHTML = world.fighters
    .map((f) => {
      const cds = (['Q', 'W', 'E', 'R'] as const)
        .map((key) => {
          const cd = f.cd[key];
          const ready = cd <= 0;
          return `<div class="cd ${ready ? 'ready' : 'down'}">${ready ? key : cd.toFixed(0)}</div>`;
        })
        .join('');
      return `<div class="who"><div class="name">${f.name} ${f.deaths}/${world.lives}</div><div class="bar"><span class="hp" style="width:${(100 * f.hp) / f.maxHp}%"></span><span class="sh" style="width:${(100 * f.shield) / f.maxHp}%"></span></div><div class="cds">${cds}</div></div>`;
    })
    .join('');
}

function enemyUnderCursor(): number {
  let best = -1;
  let bestD = 70;
  for (const f of world.fighters) {
    if (f.id === 0 || f.dead) continue;
    const d = hypot(mouse.x - f.x, mouse.z - f.z);
    if (d < bestD) {
      bestD = d;
      best = f.id;
    }
  }
  return best;
}

canvas.addEventListener('contextmenu', (event) => event.preventDefault());
canvas.addEventListener('pointermove', (event) => {
  mouse = { ...toWorld(event.clientX, event.clientY), on: true };
});
canvas.addEventListener('pointerdown', (event) => {
  mouse = { ...toWorld(event.clientX, event.clientY), on: true };
  if (event.button !== 2) return;
  const target = enemyUnderCursor();
  if (target >= 0) submitHuman({ t: 'attack', targetId: target });
  else submitHuman({ t: 'move', x: mouse.x, z: mouse.z });
});
window.addEventListener('keydown', (event) => {
  const key = event.key.toUpperCase();
  if (key === 'Q' || key === 'W' || key === 'E' || key === 'R') {
    held = key;
    const target = enemyUnderCursor();
    submitHuman({ t: 'skill', key, x: mouse.x, z: mouse.z, targetId: target });
  }
  if (event.key === 'Escape') submitHuman({ t: 'stop' });
  if (event.key === ' ') {
    speedInput.value = speedInput.value === '0' ? '1' : '0';
  }
});
window.addEventListener('keyup', (event) => {
  if (event.key.toUpperCase() === held) held = '';
});
document.querySelector('#restart')?.addEventListener('click', () => {
  restart();
  rememberOrigins();
});
document.querySelector('#watch')?.addEventListener('click', () => {
  if (!replay) return;
  world = createReplayWorld(replay);
  mode = 'replay';
  scrub.max = String(replay.result.ticks || 1);
  log.textContent = 'Replay. Pause, slow, or fast, or drag the timeline.';
});
scrub.addEventListener('input', () => {
  if (!replay) return;
  const target = Number(scrub.value);
  world = createReplayWorld(replay);
  mode = 'replay';
  while (world.tick < target && !world.result) {
    step(world, dueForTick(replay, world.tick + 1));
  }
});
window.addEventListener('resize', resize);

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const speed = Number(speedInput.value);
  if (speed > 0) {
    acc += dt * speed;
    let guard = 0;
    while (acc >= 0.01 && guard < 40) {
      acc -= 0.01;
      guard += 1;
      if (mode === 'live') liveTick();
      else if (replay) step(world, dueForTick(replay, world.tick + 1));
    }
  }
  if (replay && mode === 'replay') scrub.value = String(world.tick);
  draw();
  requestAnimationFrame(frame);
}

restart();
rememberOrigins();
resize();
requestAnimationFrame(frame);
