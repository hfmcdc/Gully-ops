import * as THREE from 'three';
import { buildKeralaMap, BuiltMap } from './keralaMap';
import { buildAllColliders, AABB, SPAWN_POINTS } from './mapLayout';
import { createRemotePlayerRig, createWeaponViewmodels, RemotePlayerRig, WeaponViewmodels } from './models';
import { fpsSound } from './sound';
import { PlayerState, RoundPhase, ShotEventPayload, Team, Vec3, WeaponId } from '../types';

export interface HudTelemetry {
  ammo: number;
  reserve: number;
  weapon: WeaponId;
  reloading: boolean;
  locked: boolean;
  spread: number;
  x: number;
  z: number;
  yaw: number;
}

interface Tracer {
  line: THREE.Line;
  life: number;
}

interface EngineCallbacks {
  onSendTransform: (data: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    moving: boolean;
    sprinting: boolean;
  }) => void;
  onSendShot: (data: {
    origin: Vec3;
    endPoint: Vec3;
    hitPlayerId: string | null;
    headshot: boolean;
  }) => void;
  onTelemetry: (data: HudTelemetry) => void;
  onPointerLockChange: (locked: boolean) => void;
}

export const IS_TOUCH = window.matchMedia('(pointer: coarse)').matches;

const EYE_HEIGHT = 1.68;
const PLAYER_RADIUS = 0.42;
const PLAYER_HEIGHT = 1.9;
const WALK_SPEED = 6.2;
const SPRINT_SPEED = 9.4;
const JUMP_VELOCITY = 10.3;
const GRAVITY = 19.5;
const JUMP_BUFFER_SECONDS = 0.15;
const WEAPON_STATS: Record<
  WeaponId,
  { mag: number; reserve: number; cooldown: number; auto: boolean; kick: number; pitchKick: number; reload: number }
> = {
  pistol: { mag: 12, reserve: 48, cooldown: 0.24, auto: false, kick: 0.05, pitchKick: 0.012, reload: 1.05 },
  ak47: { mag: 30, reserve: 90, cooldown: 0.115, auto: true, kick: 0.08, pitchKick: 0.009, reload: 1.4 },
};

export class GullyEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private map: BuiltMap;
  private colliders: AABB[];
  private callbacks: EngineCallbacks;

  private viewmodels: WeaponViewmodels;
  private weaponGroup: THREE.Group;
  private muzzleFlash: THREE.Mesh;
  private muzzleTimer = 0;
  private recoilKick = 0;
  private bobPhase = 0;
  private stepTimer = 0;

  // Local player physics state
  private pos = new THREE.Vector3(0, 0, 31);
  private velY = 0;
  private jumpBuffer = 0;
  private grounded = true;
  private yaw = 0;
  private pitch = 0;
  private alive = true;
  private activeMatch = false;
  private phase: RoundPhase = 'prep';
  private barriersActive = false;
  private myId: string | null = null;
  private myTeam: Team = 'blue';

  // Weapon state
  private weapon: WeaponId = 'pistol';
  private ammo = WEAPON_STATS.pistol.mag;
  private reserve = WEAPON_STATS.pistol.reserve;
  private reloading = false;
  private reloadTimer = 0;
  private fireTimer = 0;
  private mouseDown = false;
  private spread = 0;

  // Input keys
  private keys = new Set<string>();
  private locked = IS_TOUCH;

  // Network sync
  private remoteRigs = new Map<string, RemotePlayerRig>();
  private remoteTargets = new Map<string, PlayerState>();
  private sendTimer = 0;
  private hudTimer = 0;
  private tracers: Tracer[] = [];
  private raycaster = new THREE.Raycaster();
  private rafId = 0;
  private lastTime = performance.now();
  private lobbyAngle = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      72,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.08,
      200,
    );
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.map = buildKeralaMap(this.scene);
    this.colliders = buildAllColliders();

    this.viewmodels = createWeaponViewmodels();
    this.weaponGroup = this.viewmodels.root;
    this.muzzleFlash = this.viewmodels.muzzleFlash;
    this.weaponGroup.visible = false;
    this.camera.add(this.weaponGroup);

    this.bindEvents();
    this.lastTime = performance.now();
    this.loop();
  }

  public setIdentity(
    playerId: string,
    team: Team,
    x: number,
    y: number,
    z: number,
    yaw: number,
    weapon: WeaponId = 'pistol',
  ) {
    this.myId = playerId;
    this.myTeam = team;
    this.pos.set(x, y, z);
    this.yaw = yaw;
    this.pitch = 0;
    this.velY = 0;
    this.jumpBuffer = 0;
    this.grounded = true;
    this.alive = true;
    this.activeMatch = true;
    this.setWeapon(weapon);
    this.weaponGroup.visible = true;
    this.pushHud();
  }

  public setWeapon(weapon: WeaponId) {
    this.weapon = weapon;
    const stats = WEAPON_STATS[weapon];
    this.ammo = stats.mag;
    this.reserve = stats.reserve;
    this.reloading = false;
    this.reloadTimer = 0;
    this.viewmodels.setActive(weapon);
    this.pushHud();
  }

  public setRoundPhase(phase: RoundPhase, barriersActive: boolean) {
    this.phase = phase;
    this.barriersActive = barriersActive;
    this.map.barrierMeshes.forEach((m) => {
      m.visible = barriersActive;
    });
  }

  public respawnAt(x: number, y: number, z: number, yaw: number, weapon?: WeaponId) {
    this.pos.set(x, y, z);
    this.yaw = yaw;
    this.pitch = 0;
    this.velY = 0;
    this.jumpBuffer = 0;
    this.grounded = true;
    this.alive = true;
    this.setWeapon(weapon ?? this.weapon);
    this.weaponGroup.visible = true;
    this.pushHud();
  }

  public setAlive(alive: boolean) {
    this.alive = alive;
    this.weaponGroup.visible = this.activeMatch && alive;
    if (!alive) {
      this.mouseDown = false;
    }
  }

  public setMatchMode(active: boolean) {
    this.activeMatch = active;
    this.weaponGroup.visible = active && this.alive;
    if (!active) {
      this.exitPointerLock();
    }
  }

  public requestPointerLock() {
    fpsSound.unlock();
    if (IS_TOUCH) return;
    const el = this.renderer.domElement;
    if (el && document.pointerLockElement !== el) {
      try {
        void el.requestPointerLock();
      } catch {
        // Ignore browser rejection
      }
    }
  }

  public exitPointerLock() {
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
  }

  public setKey(code: string, down: boolean) {
    if (code === 'Space' && down && !this.keys.has(code)) {
      this.jumpBuffer = JUMP_BUFFER_SECONDS;
    }
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  public look(dx: number, dy: number) {
    if (!this.activeMatch || !this.alive) return;
    this.yaw -= dx * 0.0022;
    this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch - dy * 0.0022));
  }

  public trigger(down: boolean) {
    fpsSound.unlock();
    this.mouseDown = down; // holding keeps the AK-47 firing
    if (down) this.fire();
  }

  public reload() {
    this.startReload();
  }

  public syncPlayers(players: PlayerState[]) {
    const present = new Set<string>();
    for (const p of players) {
      if (p.id === this.myId) continue;
      present.add(p.id);
      this.remoteTargets.set(p.id, p);

      let rig = this.remoteRigs.get(p.id);
      if (!rig) {
        rig = createRemotePlayerRig(p.id, p.name, p.team);
        rig.group.position.set(p.x, p.y, p.z);
        this.scene.add(rig.group);
        this.remoteRigs.set(p.id, rig);
      }
      rig.group.visible = p.alive;
      rig.setHp(p.hp / p.maxHp);
    }

    for (const [id, rig] of this.remoteRigs.entries()) {
      if (!present.has(id)) {
        this.scene.remove(rig.group);
        this.remoteRigs.delete(id);
        this.remoteTargets.delete(id);
      }
    }
  }

  public spawnRemoteShot(evt: ShotEventPayload) {
    const start = new THREE.Vector3(evt.origin.x, evt.origin.y, evt.origin.z);
    const end = new THREE.Vector3(evt.endPoint.x, evt.endPoint.y, evt.endPoint.z);
    this.createTracer(start, end, evt.shooterTeam === 'red' ? 0xf87171 : 0x60a5fa);

    const dist = start.distanceTo(this.pos);
    const vol = Math.max(0.08, 1 - dist / 48);
    fpsSound.playGunshot(vol * 0.72, evt.weapon);
  }

  public resetToTeamSpawn() {
    const sp = SPAWN_POINTS[this.myTeam][0];
    this.respawnAt(sp.x, sp.y, sp.z, sp.yaw);
  }

  private createTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex: number) {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.085 });
  }

  private startReload() {
    const stats = WEAPON_STATS[this.weapon];
    if (this.reloading || this.ammo >= stats.mag || this.reserve <= 0) return;
    this.reloading = true;
    this.reloadTimer = stats.reload;
    fpsSound.playReload();
    this.pushHud();
  }

  private fire() {
    if (!this.alive || !this.activeMatch || this.phase !== 'live' || this.reloading || this.fireTimer > 0) return;
    if (this.ammo <= 0) {
      this.startReload();
      return;
    }

    const stats = WEAPON_STATS[this.weapon];
    this.ammo -= 1;
    this.fireTimer = stats.cooldown;
    this.recoilKick = stats.kick;
    this.spread = Math.min(1, this.spread + (this.weapon === 'ak47' ? 0.28 : 0.2));
    this.muzzleTimer = 0.045;
    (this.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 0.92;
    this.muzzleFlash.rotation.z = Math.random() * Math.PI;
    fpsSound.playGunshot(1, this.weapon);

    this.pitch = Math.min(1.42, this.pitch + stats.pitchKick);

    // Cast bullet ray from exact screen center
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);

    const enemyMeshes: THREE.Object3D[] = [];
    for (const [id, rig] of this.remoteRigs.entries()) {
      const target = this.remoteTargets.get(id);
      if (target && target.alive && target.team !== this.myTeam) {
        enemyMeshes.push(...rig.hitMeshes);
      }
    }

    const targets = [...enemyMeshes, ...this.map.bulletColliders];
    const hits = this.raycaster.intersectObjects(targets, true);

    const muzzleWorld = new THREE.Vector3();
    this.muzzleFlash.getWorldPosition(muzzleWorld);

    let endPoint = this.raycaster.ray.origin
      .clone()
      .add(this.raycaster.ray.direction.clone().multiplyScalar(85));
    let hitPlayerId: string | null = null;
    let headshot = false;

    if (hits.length > 0) {
      const hit = hits[0];
      endPoint = hit.point.clone();
      const data = hit.object.userData as { playerId?: string; headshot?: boolean };
      if (data && data.playerId) {
        hitPlayerId = data.playerId;
        headshot = Boolean(data.headshot);
      }
    }

    this.createTracer(muzzleWorld, endPoint, 0xffe494);

    this.callbacks.onSendShot({
      origin: { x: muzzleWorld.x, y: muzzleWorld.y, z: muzzleWorld.z },
      endPoint: { x: endPoint.x, y: endPoint.y, z: endPoint.z },
      hitPlayerId,
      headshot,
    });

    if (this.ammo === 0 && this.reserve > 0) {
      this.startReload();
    }
    this.pushHud();
  }

  private resolveHorizontalCollisions(nx: number, nz: number, y: number): { x: number; z: number } {
    let x = nx;
    let z = nz;
    // Enforce temporary courtyard exit barriers during prep phase
    if (this.barriersActive) {
      if (this.myTeam === 'red' && z > -21.75) z = -21.75;
      if (this.myTeam === 'blue' && z < 21.75) z = 21.75;
    }
    for (const box of this.colliders) {
      if (y + PLAYER_HEIGHT <= box.minY || y >= box.maxY) continue;
      const closestX = Math.max(box.minX, Math.min(x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = PLAYER_RADIUS - dist;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        } else {
          // Fallback push out nearest axis
          const penL = Math.abs(x - box.minX);
          const penR = Math.abs(box.maxX - x);
          const penN = Math.abs(z - box.minZ);
          const penS = Math.abs(box.maxZ - z);
          const minPen = Math.min(penL, penR, penN, penS);
          if (minPen === penL) x = box.minX - PLAYER_RADIUS;
          else if (minPen === penR) x = box.maxX + PLAYER_RADIUS;
          else if (minPen === penN) z = box.minZ - PLAYER_RADIUS;
          else z = box.maxZ + PLAYER_RADIUS;
        }
      }
    }
    return { x, z };
  }

  private pushHud() {
    this.callbacks.onTelemetry({
      ammo: this.ammo,
      reserve: this.reserve,
      weapon: this.weapon,
      reloading: this.reloading,
      locked: this.locked,
      spread: this.spread,
      x: this.pos.x,
      z: this.pos.z,
      yaw: this.yaw,
    });
  }

  private updateMovement(dt: number) {
    if (!this.activeMatch || !this.alive) return;

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const move = new THREE.Vector3();

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(forward);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(forward);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(right);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(right);

    const moving = move.lengthSq() > 0.001;
    const sprinting = moving && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;

    if (moving) {
      move.normalize().multiplyScalar(speed * dt);
      const nextX = this.resolveHorizontalCollisions(this.pos.x + move.x, this.pos.z, this.pos.y);
      const nextZ = this.resolveHorizontalCollisions(nextX.x, this.pos.z + move.z, this.pos.y);
      this.pos.x = nextZ.x;
      this.pos.z = nextZ.z;

      this.bobPhase += dt * (sprinting ? 13 : 9.2);
      this.spread = Math.min(0.65, this.spread + dt * 1.1);
      if (this.grounded) {
        this.stepTimer -= dt;
        if (this.stepTimer <= 0) {
          fpsSound.playFootstep(sprinting);
          this.stepTimer = sprinting ? 0.31 : 0.44;
        }
      }
    }

    if (this.jumpBuffer > 0 && this.grounded) {
      this.velY = JUMP_VELOCITY;
      this.grounded = false;
      this.jumpBuffer = 0;
    }
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    const prevY = this.pos.y;
    this.velY -= GRAVITY * dt;
    this.pos.y += this.velY * dt;
    // Stand on the ground, or on any crate we were already above
    let floor = 0;
    for (const box of this.colliders) {
      if (!box.climbable || prevY < box.maxY - 0.001) continue;
      const dx = this.pos.x - Math.max(box.minX, Math.min(this.pos.x, box.maxX));
      const dz = this.pos.z - Math.max(box.minZ, Math.min(this.pos.z, box.maxZ));
      const supportRadius = PLAYER_RADIUS + 0.02;
      if (dx * dx + dz * dz <= supportRadius * supportRadius) floor = Math.max(floor, box.maxY);
    }
    this.grounded = false;
    if (this.pos.y <= floor) {
      this.pos.y = floor;
      this.velY = 0;
      this.grounded = true;
    }

    // Apply camera position + subtle head bob
    const bobY = moving && this.grounded ? Math.sin(this.bobPhase) * 0.045 : 0;
    this.camera.position.set(this.pos.x, this.pos.y + EYE_HEIGHT + bobY, this.pos.z);

    const euler = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);

    // Weapon viewmodel sway, recoil & reload animation
    this.recoilKick = Math.max(0, this.recoilKick - dt * 0.48);
    const swayX = moving && this.grounded ? Math.cos(this.bobPhase * 0.5) * 0.012 : 0;
    const swayY = moving && this.grounded ? Math.abs(Math.sin(this.bobPhase)) * 0.014 : 0;
    const reloadTotal = WEAPON_STATS[this.weapon].reload;
    const reloadDip = this.reloading ? Math.sin((1 - this.reloadTimer / reloadTotal) * Math.PI) * 0.16 : 0;

    this.weaponGroup.position.set(0.28 + swayX, -0.25 - swayY - reloadDip, -0.34 + this.recoilKick);
    this.weaponGroup.rotation.x = this.reloading ? -0.45 : this.recoilKick * 2.1;
    this.weaponGroup.rotation.z = sprinting ? 0.12 : 0;

    // Broadcast local state at ~20 Hz
    this.sendTimer -= dt;
    if (this.sendTimer <= 0) {
      this.sendTimer = 0.05;
      this.callbacks.onSendTransform({
        x: this.pos.x,
        y: this.pos.y,
        z: this.pos.z,
        yaw: this.yaw,
        pitch: this.pitch,
        moving,
        sprinting,
      });
    }
  }

  private loop = () => {
    this.rafId = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    // Swaying coconut tree canopies
    const t = now * 0.0011;
    this.map.swayingCanopies.forEach((c, idx) => {
      c.rotation.z = Math.sin(t + idx * 0.9) * 0.045;
      c.rotation.x = Math.cos(t * 0.8 + idx) * 0.032;
    });

    if (!this.activeMatch) {
      // Sweeping golden-hour Kerala Town lobby flyover
      this.lobbyAngle += dt * 0.14;
      const rx = Math.sin(this.lobbyAngle) * 20;
      const rz = Math.cos(this.lobbyAngle) * 24;
      this.camera.position.set(rx, 11.5, rz);
      this.camera.lookAt(2, 2.2, 0);
    } else {
      this.fireTimer = Math.max(0, this.fireTimer - dt);
      this.spread = Math.max(0, this.spread - dt * 1.9);

      if (this.reloading) {
        this.reloadTimer -= dt;
        if (this.reloadTimer <= 0) {
          const magMax = WEAPON_STATS[this.weapon].mag;
          const need = magMax - this.ammo;
          const load = Math.min(need, this.reserve);
          this.ammo += load;
          this.reserve -= load;
          this.reloading = false;
          this.pushHud();
        }
      }

      if (this.mouseDown && this.locked && WEAPON_STATS[this.weapon].auto) {
        this.fire();
      }

      this.updateMovement(dt);
    }

    // Muzzle flash fade
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        (this.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 0;
      }
    }

    // Update remote players smoothly
    for (const [id, rig] of this.remoteRigs.entries()) {
      const target = this.remoteTargets.get(id);
      if (!target) continue;
      rig.group.position.lerp(new THREE.Vector3(target.x, target.y, target.z), Math.min(1, dt * 14));
      rig.group.rotation.y = target.yaw;
      if (target.moving) {
        const swing = Math.sin(now * 0.011 * (target.sprinting ? 1.35 : 1)) * 0.48;
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;
      } else {
        rig.leftLeg.rotation.x *= 0.85;
        rig.rightLeg.rotation.x *= 0.85;
      }
    }

    // Fade tracers
    for (let i = this.tracers.length - 1; i >= 0; i -= 1) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        (tr.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (tr.line.material as THREE.LineBasicMaterial).opacity = tr.life / 0.085;
      }
    }

    // Throttled HUD update
    this.hudTimer -= dt;
    if (this.hudTimer <= 0 && this.activeMatch) {
      this.hudTimer = 0.06;
      this.pushHud();
    }

    this.renderer.render(this.scene, this.camera);
  };

  private onResize = () => {
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.setKey(e.code, true);
    if (e.code === 'KeyR' && this.activeMatch) {
      this.startReload();
    }
    if (e.code === 'Space' && this.activeMatch) {
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.setKey(e.code, false);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.locked || !this.activeMatch || !this.alive) return;
    const sens = 0.0022;
    this.yaw -= e.movementX * sens;
    this.pitch -= e.movementY * sens;
    this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch));
  };

  private onMouseDown = (e: MouseEvent) => {
    if (IS_TOUCH || e.button !== 0 || !this.activeMatch) return;
    if (!this.locked) {
      this.requestPointerLock();
      return;
    }
    this.mouseDown = true;
    this.fire();
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseDown = false;
  };

  private onPointerLockChange = () => {
    this.locked = document.pointerLockElement === this.renderer.domElement;
    if (!this.locked) this.mouseDown = false;
    this.callbacks.onPointerLockChange(this.locked);
    this.pushHud();
  };

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  public dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
