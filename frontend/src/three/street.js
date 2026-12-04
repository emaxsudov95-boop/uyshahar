// Ko'chada yurish va mashina haydash: shaharda birinchi shaxs ko'rinishida piyoda yurish,
// sakrash, uylarga kirish, turgan mashinaga o'tirib haydash yoki mashina chaqirish.
import * as THREE from 'three';
import { PARK, SHORE_Z, TOWER } from './layout.js';

const EYE = 1.7;
const GRAVITY = 20;
const JUMP_V = 6.8;
const CAR_R = 1.7;
const COLORS = [0x8a1c1c, 0x2b3f5c, 0xf2f2f0, 0x14161a, 0x3c4a3a, 0xc9b79c];

export class StreetMode {
  constructor(world) {
    this.world = world;
    this.active = false;
    this.driving = null;
    this.pos = new THREE.Vector3();
    this.vy = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.bob = 0;
    this.chaseYaw = 0;
    this.prompt = null;
    this._uiT = 0;
  }

  // ─────────── to'siqlar: uylar, minora, fontan, ko'l ───────────
  buildObstacles() {
    const boxes = [];
    const v = new THREE.Vector3();
    for (const e of this.world.plotEntries.values()) {
      if (!e.plan || !e.placement) continue;
      const p = e.plan;
      const { hx, hz } = e.placement;
      const x1 = hx + p.xL - 0.35,
        x2 = hx + (p.garage ? p.garage.x2 : p.xR) + 0.35;
      const z1 = hz + p.zB - 0.35,
        z2 = hz + p.zF + 0.35;
      e.root.updateMatrixWorld(true);
      const xs = [],
        zs = [];
      for (const [lx, lz] of [
        [x1, z1],
        [x2, z1],
        [x1, z2],
        [x2, z2],
      ]) {
        e.root.localToWorld(v.set(lx, 0, lz));
        xs.push(v.x);
        zs.push(v.z);
      }
      const door = e.root.localToWorld(new THREE.Vector3(hx + p.frontDoor.x, 0, hz + p.zF + 1.0));
      boxes.push({ x1: Math.min(...xs), x2: Math.max(...xs), z1: Math.min(...zs), z2: Math.max(...zs), entry: e, door });
    }
    const tw = TOWER.w / 2 + 1.6,
      td = TOWER.d / 2 + 1.6;
    boxes.push({ x1: TOWER.x - tw, x2: TOWER.x + tw, z1: TOWER.z - td, z2: TOWER.z + td });
    this.boxes = boxes;
  }

  blocked(x, z, r) {
    for (const b of this.boxes) if (x > b.x1 - r && x < b.x2 + r && z > b.z1 - r && z < b.z2 + r) return true;
    if (Math.hypot(x - PARK.x, z - PARK.z) < 5.5 + r) return true; // fontan
    if (z > SHORE_Z - 2.4) return true; // ko'l
    return Math.abs(x) > 700 || z < -760;
  }

  _freeSpot(x, z, r) {
    if (!this.blocked(x, z, r)) return { x, z };
    for (let rad = 1; rad < 40; rad += 1)
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const nx = x + Math.cos(a) * rad,
          nz = z + Math.sin(a) * rad;
        if (!this.blocked(nx, nz, r)) return { x: nx, z: nz };
      }
    return { x: PARK.x, z: PARK.z + 12 };
  }

  // ─────────── kirish / chiqish ───────────
  enter(at) {
    const w = this.world;
    this.buildObstacles();
    let start = at;
    if (!start) {
      const sel = w.entries.get(w.selected);
      const box = sel && this.boxes.find((b) => b.entry === sel);
      start = box ? box.door.clone() : new THREE.Vector3(PARK.x, 0, PARK.z + 12);
    }
    const spot = this._freeSpot(start.x, start.z, 0.4);
    this.pos.set(spot.x, 0, spot.z);
    this.vy = 0;
    const dir = w.controls.target.clone().sub(w.camera.position).setY(0);
    this.yaw = dir.lengthSq() > 0.01 ? Math.atan2(-dir.x, -dir.z) : 0;
    this.pitch = 0;
    this.active = true;
    w.tweens = [];
    w.controls.autoRotate = false;
    w.controls.enabled = false;
    w.camera.fov = 70;
    w.camera.near = 0.1;
    w.camera.updateProjectionMatrix();
    w.pinLayer.style.display = 'none';
    w.ring.visible = false;
    w.band.visible = false;
    this._place();
    this.emit();
  }

  exit() {
    const w = this.world;
    if (this.driving) this.exitCar();
    this.active = false;
    w.setGameMode(false);
    w.traffic.pedestrian = null;
    w.camera.fov = 42;
    w.camera.near = 0.5;
    w.camera.updateProjectionMatrix();
    // kamerani o'yinchi turgan joy ustiga qaytaramiz
    const back = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    w.controls.target.copy(this.pos);
    w.camera.position.copy(this.pos).addScaledVector(back, 30).add(new THREE.Vector3(0, 24, 0));
    w.controls.enabled = true;
    w.controls.update();
    w.pinLayer.style.display = '';
    this.prompt = null;
    this.emit();
  }

  emit() {
    const c = this.driving;
    this.world.hooks.onStreet?.(
      this.active ? { active: true, driving: !!c, speed: c ? Math.round(Math.abs(c.speed) * 3.6) : 0, prompt: this.prompt } : null
    );
  }

  // ─────────── boshqaruv ───────────
  look(dyaw, dpitch) {
    if (this.driving) {
      this.chaseYaw = THREE.MathUtils.clamp(this.chaseYaw + dyaw, -2.6, 2.6);
      return;
    }
    this.yaw += dyaw;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dpitch, -1.35, 1.35);
  }

  jump() {
    if (this.driving) {
      if (this.driving.y <= 0.035) this.driving.vy = 5.5;
      return;
    }
    if (this.pos.y <= 0.001) this.vy = JUMP_V;
  }

  interact() {
    if (this.driving) return this.exitCar();
    if (this._nearCar) {
      const car = this.world.traffic.takeParked(this._nearCar.key, this._nearCar.index);
      if (car) return this.enterCar({ ...car });
    }
    if (this._nearDoor) return this.enterHouse(this._nearDoor.entry);
  }

  summonCar() {
    if (this.driving) return;
    if (!this.world.traffic.ready) return this.world.hooks.onToast?.('Mashina modeli hali yuklanmoqda…');
    const rx = Math.cos(this.yaw),
      rz = -Math.sin(this.yaw); // o'ng tomon
    const spot = this._freeSpot(this.pos.x + rx * 3.2, this.pos.z + rz * 3.2, CAR_R);
    // mashina o'yinchi qaragan tomonga qarab turadi
    const ry = Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw));
    this.enterCar({ x: spot.x, z: spot.z, ry, color: COLORS[Math.floor(Math.random() * COLORS.length)] });
  }

  enterCar(car) {
    this.driving = { x: car.x, z: car.z, y: 0.03, ry: car.ry, speed: 0, color: car.color, spin: 0, vy: 0 };
    this.world.traffic.setPlayer(this.driving);
    this.world.traffic.pedestrian = null;
    this.chaseYaw = 0;
    this.world.setGameMode(false);
    this.prompt = 'E — mashinadan tushish';
    this.emit();
  }

  exitCar() {
    const c = this.driving;
    if (!c) return;
    const rx = Math.cos(c.ry),
      rz = -Math.sin(c.ry);
    const spot = this._freeSpot(c.x - rx * 2.4, c.z - rz * 2.4, 0.4);
    this.pos.set(spot.x, 0, spot.z);
    this.yaw = Math.atan2(-Math.sin(c.ry), -Math.cos(c.ry));
    this.pitch = -0.05;
    this.world.traffic.setPlayer(null);
    this.world.traffic.setParked('player', [{ x: c.x, z: c.z, ry: c.ry, color: c.color }]);
    this.driving = null;
    this.prompt = null;
    this.emit();
  }

  enterHouse(entry) {
    const w = this.world;
    const id = entry.property?._id;
    if (!id || id === 'draft') return;
    w.streetReturn = this.pos.clone();
    this.exit();
    w.enterTour(id).then(() => {
      const hall = w.tour?.interior.rooms.find((r) => r.type === 'hall');
      if (hall) w.goRoom(hall.id);
    });
  }

  // ─────────── kadr yangilanishi ───────────
  update(dt) {
    if (!this.active) return;
    if (this.driving) this._updateCar(dt);
    else this._updateWalk(dt);
    this._uiT += dt;
    if (this._uiT > 0.15) {
      this._uiT = 0;
      this.emit();
    }
  }

  _updateWalk(dt) {
    const k = this.world.keys;
    const f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const s = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    if (f || s) {
      const speed = (k.has('shift') ? 5.2 : 2.3) * dt;
      const fx = -Math.sin(this.yaw),
        fz = -Math.cos(this.yaw);
      const rx = -fz,
        rz = fx;
      let mx = fx * f + rx * s,
        mz = fz * f + rz * s;
      const len = Math.hypot(mx, mz);
      mx = (mx / len) * speed;
      mz = (mz / len) * speed;
      if (!this.blocked(this.pos.x + mx, this.pos.z, 0.35)) this.pos.x += mx;
      if (!this.blocked(this.pos.x, this.pos.z + mz, 0.35)) this.pos.z += mz;
      if (this.pos.y <= 0) this.bob += dt * (k.has('shift') ? 14 : 9);
    }
    // sakrash va tortishish kuchi
    this.vy -= GRAVITY * dt;
    this.pos.y = Math.max(0, this.pos.y + this.vy * dt);
    if (this.pos.y === 0) this.vy = Math.max(0, this.vy);
    this.world.traffic.pedestrian = this.pos;

    // yaqin atrofda nima bor: mashina yoki uy eshigi
    this._nearCar = this.world.traffic.nearestParked(this.pos.x, this.pos.z, 3.6);
    this._nearDoor = null;
    if (!this._nearCar)
      for (const b of this.boxes)
        if (b.door && b.entry?.property && Math.hypot(b.door.x - this.pos.x, b.door.z - this.pos.z) < 3.2) {
          this._nearDoor = b;
          break;
        }
    const prompt = this._nearCar
      ? 'E — mashinaga o\'tirish'
      : this._nearDoor
        ? `E — uyga kirish: ${this._nearDoor.entry.property.title}`
        : null;
    if (prompt !== this.prompt) {
      this.prompt = prompt;
      this.emit();
    }
    this._place();
  }

  _place() {
    const cam = this.world.camera;
    const bob = this.pos.y > 0 ? 0 : Math.sin(this.bob) * 0.035;
    cam.position.set(this.pos.x, this.pos.y + EYE + bob, this.pos.z);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.world.engine.focusShadows(this.pos, 45);
  }

  _updateCar(dt) {
    const c = this.driving;
    const k = this.world.keys;
    const throttle = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const steer = (k.has('a') || k.has('arrowleft') ? 1 : 0) - (k.has('d') || k.has('arrowright') ? 1 : 0);
    const boost = k.has('shift') ? 1.5 : 1;
    if (throttle > 0) c.speed += (c.speed < 0 ? 16 : 9 * boost) * dt;
    else if (throttle < 0) c.speed -= (c.speed > 0 ? 18 : 6) * dt;
    else c.speed *= Math.max(0, 1 - 0.9 * dt);
    c.speed = THREE.MathUtils.clamp(c.speed, -7, 24 * boost);
    if (Math.abs(c.speed) < 0.05 && !throttle) c.speed = 0;
    c.ry += steer * 1.9 * THREE.MathUtils.clamp(c.speed / 7, -1, 1) * dt;
    const nx = c.x + Math.sin(c.ry) * c.speed * dt,
      nz = c.z + Math.cos(c.ry) * c.speed * dt;
    if (this.blocked(nx, nz, CAR_R)) c.speed *= -0.25;
    else {
      c.x = nx;
      c.z = nz;
    }
    c.vy -= 18 * dt;
    c.y = Math.max(0.03, c.y + c.vy * dt);
    if (c.y <= 0.03) c.vy = Math.max(0, c.vy);
    c.spin -= (c.speed * dt) / 0.34;
    // kuzatuvchi kamera (mashina orqasida)
    this.chaseYaw *= 1 - Math.min(1, dt * 0.8);
    const a = c.ry + this.chaseYaw;
    const desired = new THREE.Vector3(c.x - Math.sin(a) * 7.5, c.y + 3.0, c.z - Math.cos(a) * 7.5);
    const cam = this.world.camera;
    cam.position.lerp(desired, 1 - Math.exp(-dt * 6));
    cam.lookAt(c.x + Math.sin(c.ry) * 2, c.y + 1.1, c.z + Math.cos(c.ry) * 2);
    this.pos.set(c.x, 0, c.z);
    this.world.engine.focusShadows(this.pos, 60);
  }
}
