import * as THREE from 'three';
import { ParticleCloud } from '../../render/vfx/particles';
import { basicMat, flatDisc, flatRing } from '../../render/vfx/shapes';
import { SPRITE } from '../../render/vfx/sprites';
import { disposeEffect, TimedEffects } from '../../render/vfx/timed';
import { DT } from '../../sim/arena/spec';
import type { Fighter, World, Zone } from '../../sim/arena/types';

type Point = { x: number; y: number; z: number };
type Place = (x: number, z: number) => Point;
const STEEL = 0x75eaff;
const AMBER = 0xffa64a;
const GUARD = 0xffe583;
const CONTROL = 0xe29aff;
const ATTACKS = new Set(['basic', 'blade1', 'blade2', 'split1', 'split2']);
const colorOf = (f?: Fighter) => (f?.characterId === 'orinel' ? STEEL : AMBER);

export class DuelVfx {
  private readonly particles: ParticleCloud;
  private readonly timed: TimedEffects;
  private readonly missiles = new Map<number, THREE.Mesh>();
  private readonly zones = new Map<Zone, THREE.Group>();
  private readonly boltGeometry = new THREE.OctahedronGeometry(1);
  private readonly boltMaterials = [basicMat(STEEL, 0.95), basicMat(AMBER, 0.95)] as const;
  private elapsed = 0;

  constructor(private readonly scene: THREE.Scene) {
    this.particles = new ParticleCloud(scene);
    this.timed = new TimedEffects(scene);
  }

  resize(height: number, fov: number, pixelRatio: number): void {
    this.particles.setViewport(height, THREE.MathUtils.degToRad(fov), pixelRatio);
  }

  reset(): void {
    this.timed.dispose();
    this.particles.update(10);
    for (const mesh of this.missiles.values()) this.scene.remove(mesh);
    this.missiles.clear();
    for (const group of this.zones.values()) {
      this.scene.remove(group);
      disposeEffect(group);
    }
    this.zones.clear();
    this.elapsed = 0;
  }

  advance(dt: number): void {
    this.elapsed += dt * 1000;
    this.particles.update(dt);
    this.timed.update(this.elapsed);
  }

  private ring(at: Point, color: number, radius: number, duration: number): void {
    const mesh = flatRing(radius * 0.78, radius, color, 0.9, 0);
    mesh.position.set(at.x, at.y + 0.14, at.z);
    this.timed.attach(mesh, duration, (age) => {
      const progress = age / duration;
      mesh.scale.setScalar(0.4 + 0.85 * progress);
      (mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - progress);
    }, this.elapsed);
  }

  private sparks(at: Point, color: number, count: number, size: number, seed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (seed + i) * 2.399963;
      const speed = 2 + (i % 5);
      this.particles.spawn({
        ...at, y: at.y + 0.9, vx: Math.cos(angle) * speed, vz: Math.sin(angle) * speed,
        vy: 2 + (i % 4), gravity: 9, life: 0.28 + (i % 5) * 0.045,
        size0: size, size1: 0.03, color0: 0xffffff, color1: color, sprite: SPRITE.fleck,
      });
    }
  }

  private slash(from: Point, to: Point, color: number): void {
    const heading = Math.atan2(to.z - from.z, to.x - from.x);
    const geometry = new THREE.RingGeometry(0.8, 1.55, 28, 1, -0.95, 1.9);
    const mesh = new THREE.Mesh(geometry, basicMat(color, 0.95));
    geometry.rotateX(Math.PI / 2);
    mesh.position.set(from.x, from.y + 0.95, from.z);
    this.timed.attach(mesh, 190, (age) => {
      mesh.rotation.y = -heading + 0.65 - age / 140;
      mesh.material.opacity = 0.95 * (1 - age / 190);
    }, this.elapsed);
  }

  private trail(at: Point, color: number, size: number, lift: number): void {
    this.particles.spawn({
      ...at, y: at.y + lift, life: 0.24, size0: size, size1: size * 0.35,
      color0: color, alpha0: 0.85, alpha1: 0, sprite: SPRITE.glow,
    });
  }

  // Feed the same post-step events and state to live and recorded matches.
  tick(
    world: World,
    place: Place,
    previous: readonly { dashing: boolean; interruptible: boolean }[],
    attack: (id: number) => void,
  ): void {
    this.advance(DT);
    let start = world.events.length;
    while (start > 0 && world.events[start - 1]?.tick === world.tick) start--;
    for (let i = start; i < world.events.length; i++) {
      const event = world.events[i]!;
      const source = world.fighters[event.src];
      const target = world.fighters[event.dst];
      const color = colorOf(source);
      if (event.kind === 'damage' && target && event.amount > 0) {
        this.sparks(place(target.x, target.z), color, 11, 0.22, world.tick + i - start);
        if (source && ATTACKS.has(event.skill)) {
          this.slash(place(source.x, source.z), place(target.x, target.z), color);
          attack(source.id);
        }
      } else if (event.kind === 'parry' && target) {
        const at = place(target.x, target.z);
        this.ring(at, GUARD, 2.1, 350);
        this.sparks(at, GUARD, 16, 0.32, world.tick);
        if (source && ATTACKS.has(event.skill)) {
          this.slash(place(source.x, source.z), at, color);
          attack(source.id);
        }
      } else if (event.kind === 'cast' && source?.characterId === 'orinel' && event.skill === 'W') {
        this.ring(place(source.x, source.z), GUARD, 1.5, 450);
      } else if (event.kind === 'shield' && source) {
        this.ring(place(source.x, source.z), GUARD, 1.65, 280);
      } else if (event.kind === 'immune' && target) {
        this.ring(place(target.x, target.z), GUARD, 1.65, 280);
      } else if (event.kind === 'cc' && target &&
          ['stun', 'root', 'knockup'].includes(event.extra)) {
        const at = place(target.x, target.z);
        this.ring(at, CONTROL, 2.25, 380);
        if (event.extra !== 'root' && previous[target.id]?.interruptible &&
            !target.attack && !target.cast && !target.dead) {
          this.sparks(at, CONTROL, 20, 0.38, world.tick);
        }
      } else if (event.kind === 'death' && source) {
        const at = place(source.x, source.z);
        this.ring(at, 0xff4b61, 3.3, 700);
        this.sparks(at, 0xff4b61, 26, 0.42, world.tick);
      }
    }
    if (world.tick % 2 === 0) {
      for (const shot of world.missiles) {
        this.trail(place(shot.x, shot.z), colorOf(world.fighters[shot.ownerId]), 0.66, 1.2);
      }
      for (const fighter of world.fighters) {
        if (fighter.dash || previous[fighter.id]?.dashing) {
          this.trail(place(fighter.x, fighter.z), colorOf(fighter), 0.95, 0.28);
        }
      }
    }
  }

  sync(world: World, place: Place): void {
    const liveMissiles = new Set<number>();
    for (const shot of world.missiles) {
      liveMissiles.add(shot.id);
      let mesh = this.missiles.get(shot.id);
      if (!mesh) {
        const material = this.boltMaterials[colorOf(world.fighters[shot.ownerId]) === STEEL ? 0 : 1];
        mesh = new THREE.Mesh(this.boltGeometry, material);
        mesh.scale.set(0.95, 0.14, 0.29);
        this.scene.add(mesh);
        this.missiles.set(shot.id, mesh);
      }
      const at = place(shot.x, shot.z);
      mesh.position.set(at.x, at.y + 1.2, at.z);
      mesh.rotation.y = Math.atan2(shot.uz, shot.ux);
    }
    for (const [id, mesh] of this.missiles) {
      if (liveMissiles.has(id)) continue;
      this.scene.remove(mesh);
      this.missiles.delete(id);
    }
    const liveZones = new Set(world.zones);
    for (const zone of world.zones) {
      if (this.zones.has(zone)) continue;
      const center = place(zone.x, zone.z);
      const color = zone.kind === 'ring' ? AMBER : STEEL;
      const group = new THREE.Group();
      group.add(flatDisc(1, color, 0.18, 0), flatRing(0.94, 1, color, 0.95, 0.02));
      group.position.set(center.x, center.y + 0.08, center.z);
      const edge = place(zone.x + zone.r, zone.z + zone.r);
      group.scale.set(Math.abs(edge.x - center.x), 1, Math.abs(edge.z - center.z));
      this.scene.add(group);
      this.zones.set(zone, group);
    }
    for (const [zone, group] of this.zones) {
      if (liveZones.has(zone)) continue;
      this.scene.remove(group);
      disposeEffect(group);
      this.zones.delete(zone);
    }
  }
}
