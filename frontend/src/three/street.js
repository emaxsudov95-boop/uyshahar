// Ko'chada yurish va mashina haydash: shaharda birinchi shaxs ko'rinishida piyoda yurish,
// sakrash, uylarga kirish, turgan mashinaga o'tirib haydash yoki mashina chaqirish.
// Ko'prik orqali narigi viloyatdagi qishloqqa o'tish, poyga va ishlar (missions.js).
import * as THREE from 'three';
import { BRIDGE, BUSINESS_AREA, FAR_SHORE, PARK, RACE, SHORE_Z, SKYSCRAPERS, TOWER, WORLD, bridgeX, groundY, mahallaAt, streetAt } from './layout.js';
import { towerName } from '../utils.js';
import { SKYLINE_BOXES } from './city.js';
import { Race, Jobs } from './missions.js';
import { SPECS } from './carModels.js';
import { CarAudio } from './carAudio.js';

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
    this._netT = 0;
    this.carColor = COLORS[Math.floor(Math.random() * COLORS.length)];
    this.race = new Race(this);
    this.jobs = new Jobs(this);
  }

  // ─────────── to'siqlar: uylar, minoralar, fontan, ko'l ───────────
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
    // minoralar (eshigi shimol tomonda): Sensey Tower, biznes markaz, Markaz Tower
    for (const s of [TOWER, ...SKYSCRAPERS]) {
      const hw = s.w / 2 + 1.6,
        hd = s.d / 2 + 1.6;
      const slot = s.slot || 0;
      const whole = slot && [...this.world.entries.values()].find((e) => e.kind === 'building' && e.spec.slot === slot);
      const hasUnits = this.world.properties.some((p) => p.kind === 'apartment' && (p.slot || 0) === slot);
      const entry = whole || (hasUnits ? { towerSlot: slot, property: { title: `${towerName(slot)} (qavatlar)` } } : null);
      boxes.push({ x1: s.x - hw, x2: s.x + hw, z1: s.z - hd, z2: s.z + hd, entry, door: entry ? new THREE.Vector3(s.x, 0, s.z + (s.rot ? 1 : -1) * (hd + 1.2)) : null });
    }
    for (const b of SKYLINE_BOXES) boxes.push(b);
    this.boxes = boxes;
  }

  /** Ko'prik ustidami (to'siqlar orasida) */
  onBridge(x, z, r = 0) {
    const B = BRIDGE;
    return Math.abs(x - bridgeX(z)) < B.w / 2 - 0.7 - r && z > B.z1 - 2 && z < B.z2 + 2;
  }

  blocked(x, z, r) {
    for (const b of this.boxes) if (x > b.x1 - r && x < b.x2 + r && z > b.z1 - r && z < b.z2 + r) return true;
    // ko'l: faqat ko'prik orqali o'tiladi
    if (z > SHORE_Z - 2.4 - r && z < FAR_SHORE + 2 + r && !this.onBridge(x, z, r)) return true;
    return x < WORLD.x1 || x > WORLD.x2 || z < WORLD.z1 || z > WORLD.z2;
  }

  _freeSpot(x, z, r) {
    if (!this.blocked(x, z, r)) return { x, z };
    for (let rad = 1; rad < 40; rad += 1)
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const nx = x + Math.cos(a) * rad,
          nz = z + Math.sin(a) * rad;
        if (!this.blocked(nx, nz, r)) return { x: nx, z: nz };
      }
    return { x: PARK.x, z: PARK.z + 24 };
  }

  // ─────────── kirish / chiqish ───────────
  enter(at) {
    const w = this.world;
    this.buildObstacles();
    let start = at;
    if (!start) {
      const sel = w.entries.get(w.selected);
      const box = sel && this.boxes.find((b) => b.entry === sel && b.door);
      start = box ? box.door.clone() : new THREE.Vector3(PARK.x, 0, PARK.z + 24);
    }
    const spot = this._freeSpot(start.x, start.z, 0.4);
    this.pos.set(spot.x, groundY(spot.x, spot.z), spot.z);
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
    w.camera.far = Math.max(w.camera.far, 2600);
    w.camera.updateProjectionMatrix();
    w.pinLayer.style.display = 'none';
    w.ring.visible = false;
    w.band.visible = false;
    // mashina va shahar ovozlari (birinchi marta — foydalanuvchi bosganda yaratiladi)
    try {
      this.audio ||= new CarAudio(w);
      this.audio.setActive(true);
    } catch {
      this.audio = null;
    }
    this._place();
    this.emit();
  }

  exit() {
    const w = this.world;
    this.race.cancel(true);
    this.jobs.cancel(true);
    if (this.driving) this.exitCar();
    this.audio?.setActive(false);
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
    this.world.hooks.onPresence?.({ x: this.pos.x, y: this.pos.y, z: this.pos.z, ry: 0, mode: 'away' });
    this.emit();
  }

  emit() {
    const c = this.driving;
    this.world.hooks.onStreet?.(
      this.active
        ? {
            active: true,
            driving: !!c,
            speed: c ? Math.round(Math.abs(c.speed) * 3.6) : 0,
            car: c ? { name: c.stats.name, top: c.stats.top } : null,
            prompt: this.prompt,
            race: this.race.state(),
            job: this.jobs.state(),
            area: this.areaName(),
            sound: this.audio ? this.audio.enabled : true,
          }
        : null
    );
  }

  areaName() {
    const { x, z } = this.pos;
    if (z > SHORE_Z && z < FAR_SHORE) return "Ko'prik";
    if (z >= FAR_SHORE) return x < BRIDGE.x + 135 ? 'Qishloq (Bog\'li viloyat)' : 'Narigi qirg\'oq';
    if (z < RACE.cz + RACE.r + 15) return 'Poyga trassasi';
    if (x > BUSINESS_AREA.x1 - 4) return 'Biznes markaz';
    // shahar ichida: mahalla va ko'cha nomi
    const m = mahallaAt(x, z);
    const st = streetAt(x, z);
    if (m) return st ? `${m.name} mahallasi · ${st}` : `${m.name} mahallasi`;
    if (z > SHORE_Z - 45) return st ? `Sohil bo'yi · ${st}` : "Sohil bo'yi";
    if (z < 0 && Math.abs(x) < 60) return 'Shimoliy maydon · Elyor Tower';
    return st || 'Sensey City';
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
      if (this.driving.y <= groundY(this.driving.x, this.driving.z) + 0.035) this.driving.vy = 5.5;
      return;
    }
    if (this.pos.y <= groundY(this.pos.x, this.pos.z) + 0.001) this.vy = JUMP_V;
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
    this.enterCar({ x: spot.x, z: spot.z, ry, color: this.carColor });
  }

  /** Mashinani to'g'ridan-to'g'ri biror joyga qo'yish (poyga starti) */
  placeCar(x, z, ry) {
    if (!this.driving) this.enterCar({ x, z, ry, color: this.carColor });
    const c = this.driving;
    Object.assign(c, { x, z, ry, speed: 0, vy: 0, y: groundY(x, z) + 0.03 });
    this.chaseYaw = 0;
    this.world.camera.position.set(x - Math.sin(ry) * 7.5, c.y + 3, z - Math.cos(ry) * 7.5);
  }

  /** H — signal (faqat mashinada) */
  horn(on) {
    if (on && !this.driving) return;
    this.audio?.horn(on, this.driving?.soundKind);
  }

  /** Ovozni yoqish/o'chirish */
  toggleSound() {
    const on = this.audio ? this.audio.toggle() : false;
    this.emit();
    return on;
  }

  enterCar(car) {
    // har bir mashina turining o'z maksimal tezligi va tezlanishi bor (Ferrari — 300, avtobus — 120 km/soat)
    let kind = car.kind || 'sport';
    if (kind === 'sport' && !this.world.traffic.hasSport) kind = 'sedan';
    const stats = SPECS[kind] || SPECS.sedan;
    this.driving = { x: car.x, z: car.z, y: groundY(car.x, car.z) + 0.03, ry: car.ry, speed: 0, color: car.color, kind: car.kind, spin: 0, vy: 0, stats, soundKind: kind, throttle: 0, hit: 0 };
    this.audio?.startEngine(kind); // o't oldirish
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
    this.race.cancel();
    const rx = Math.cos(c.ry),
      rz = -Math.sin(c.ry);
    const spot = this._freeSpot(c.x - rx * 2.4, c.z - rz * 2.4, 0.4);
    this.pos.set(spot.x, groundY(spot.x, spot.z), spot.z);
    this.yaw = Math.atan2(-Math.sin(c.ry), -Math.cos(c.ry));
    this.pitch = -0.05;
    this.audio?.stopEngine();
    this.audio?.horn(false);
    this.world.traffic.setPlayer(null);
    this.world.traffic.setParked('player', [{ x: c.x, y: groundY(c.x, c.z) + 0.03, z: c.z, ry: c.ry, color: c.color, kind: c.kind }]);
    this.driving = null;
    this.prompt = null;
    this.emit();
  }

  enterHouse(entry) {
    const w = this.world;
    if (entry?.towerSlot !== undefined) {
      // minora eshigi: ko'chadan chiqib, shu binoning qavatlar ro'yxatini ochamiz
      this.exit();
      w.hooks.onSelectTower?.(entry.towerSlot);
      return;
    }
    const id = entry?.property?._id;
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
    this.race.update(dt);
    this.jobs.update(dt);
    this.audio?.update(dt, this);
    this._uiT += dt;
    if (this._uiT > 0.15) {
      this._uiT = 0;
      this.emit();
    }
    // do'stlarga joylashuvimizni yuboramiz (sekundiga 6 marta)
    this._netT += dt;
    if (this._netT > 0.16) {
      this._netT = 0;
      const c = this.driving;
      this.world.hooks.onPresence?.(
        c
          ? { x: c.x, y: c.y, z: c.z, ry: c.ry, mode: 'car', color: c.color }
          : { x: this.pos.x, y: this.pos.y, z: this.pos.z, ry: Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw)), mode: 'walk' }
      );
    }
  }

  _updateWalk(dt) {
    const k = this.world.keys;
    const f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const s = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    const ground0 = groundY(this.pos.x, this.pos.z);
    const onGround = this.pos.y <= ground0 + 0.02;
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
      const ppl = this.world.people; // odamlar orasidan "o'tib ketmaymiz"
      if (!this.blocked(this.pos.x + mx, this.pos.z, 0.35) && !ppl.hit(this.pos.x + mx, this.pos.z, this.pos.x, this.pos.z)) this.pos.x += mx;
      if (!this.blocked(this.pos.x, this.pos.z + mz, 0.35) && !ppl.hit(this.pos.x, this.pos.z + mz, this.pos.x, this.pos.z)) this.pos.z += mz;
      if (onGround) this.bob += dt * (k.has('shift') ? 14 : 9);
    }
    // sakrash va tortishish kuchi (ko'prik qiyaligida yer sathi balandroq)
    const ground = groundY(this.pos.x, this.pos.z);
    if (onGround && this.vy <= 0 && Math.abs(ground - ground0) < 0.4) {
      this.pos.y = ground;
      this.vy = 0;
    } else {
      this.vy -= GRAVITY * dt;
      this.pos.y = Math.max(ground, this.pos.y + this.vy * dt);
      if (this.pos.y === ground) this.vy = Math.max(0, this.vy);
    }
    this.world.traffic.pedestrian = this.pos;

    // yaqin atrofda nima bor: mashina yoki uy eshigi
    this._nearCar = this.world.traffic.nearestParked(this.pos.x, this.pos.z, 3.6);
    this._nearDoor = null;
    if (!this._nearCar)
      for (const b of this.boxes)
        if (b.door && b.entry?.property && Math.hypot(b.door.x - this.pos.x, b.door.z - this.pos.z) < 3.4) {
          this._nearDoor = b;
          break;
        }
    const prompt =
      this.jobs.prompt() ||
      (this._nearCar
        ? "E — mashinaga o'tirish"
        : this._nearDoor
          ? `E — ichkariga kirish: ${this._nearDoor.entry.property.title}`
          : null);
    if (prompt !== this.prompt) {
      this.prompt = prompt;
      this.emit();
    }
    this._place();
  }

  _place() {
    const cam = this.world.camera;
    const ground = groundY(this.pos.x, this.pos.z);
    const bob = this.pos.y > ground + 0.02 ? 0 : Math.sin(this.bob) * 0.035;
    cam.position.set(this.pos.x, this.pos.y + EYE + bob, this.pos.z);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.world.engine.focusShadows(this.pos, 45);
  }

  _updateCar(dt) {
    const c = this.driving;
    const k = this.world.keys;
    const locked = this.race.locked();
    const throttle = locked ? 0 : (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const steer = (k.has('a') || k.has('arrowleft') ? 1 : 0) - (k.has('d') || k.has('arrowright') ? 1 : 0);
    const S = c.stats;
    const top = S.top / 3.6; // m/s
    const nitro = k.has('shift') ? 1.45 : 1; // Shift — tezroq tezlanish
    c.throttle = throttle;
    c.nitro = nitro > 1;
    if (throttle > 0) {
      if (c.speed < 0) c.speed += 22 * dt;
      else {
        // tezlik oshgan sari havo qarshiligi: maksimumga yaqinlashganda sekinroq tezlanadi
        const r = c.speed / top;
        c.speed += S.acc * nitro * Math.max(0.12, 1 - r * r) * dt;
      }
    } else if (throttle < 0) c.speed -= (c.speed > 0 ? 26 : 6) * dt;
    else if (locked) c.speed *= Math.max(0, 1 - 6 * dt);
    else c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), (1.2 + Math.abs(c.speed) * 0.12) * dt); // gaz qo'yib yuborilsa — sekin to'xtaydi
    c.speed = THREE.MathUtils.clamp(c.speed, -8, top);
    if (Math.abs(c.speed) < 0.05 && !throttle) c.speed = 0;
    // katta tezlikda rul yumshoqroq (aks holda 300 km/soatda boshqarib bo'lmaydi)
    c.ry += (steer * 1.9 * THREE.MathUtils.clamp(c.speed / 7, -1, 1) * dt) / (1 + Math.abs(c.speed) / 45);
    const fx = Math.sin(c.ry),
      fz = Math.cos(c.ry);
    const nx = c.x + fx * c.speed * dt,
      nz = c.z + fz * c.speed * dt;
    const g0 = groundY(c.x, c.z) + 0.03;
    const onGround = c.y <= g0 + 0.02;
    // to'siq ichida qolib ketgan bo'lsa (masalan, tor joyda paydo bo'lsa) — chiqib ketishiga ruxsat
    const stuck = this.blocked(c.x, c.z, CAR_R);
    if (stuck || !this.blocked(nx, nz, CAR_R)) {
      c.x = nx;
      c.z = nz;
    } else if (!this.blocked(nx, c.z, CAR_R)) {
      // devor/panjara bo'ylab sirpanish — urilish burchagiga qarab tezlik kamayadi
      c.x = nx;
      c.hit = Math.abs(c.speed) * (1 - Math.abs(fx)) * 0.6; // ovoz uchun zarba kuchi
      c.speed *= 1 - (1 - Math.abs(fx)) * Math.min(1, 6 * dt);
    } else if (!this.blocked(c.x, nz, CAR_R)) {
      c.z = nz;
      c.hit = Math.abs(c.speed) * (1 - Math.abs(fz)) * 0.6;
      c.speed *= 1 - (1 - Math.abs(fz)) * Math.min(1, 6 * dt);
    } else {
      c.hit = Math.abs(c.speed);
      c.speed *= -0.25;
    }
    const g = groundY(c.x, c.z) + 0.03;
    if (onGround && c.vy <= 0 && Math.abs(g - g0) < 0.6) {
      c.y = g;
      c.vy = 0;
    } else {
      c.vy -= 18 * dt;
      c.y = Math.max(g, c.y + c.vy * dt);
      if (c.y <= g) {
        if (c.vy < -4) c.hit = Math.max(c.hit || 0, -c.vy * 0.7); // yerga urilib tushdi
        c.vy = Math.max(0, c.vy);
      }
    }
    c.spin -= (c.speed * dt) / 0.34;
    // kuzatuvchi kamera (mashina orqasida)
    this.chaseYaw *= 1 - Math.min(1, dt * 0.8);
    const a = c.ry + this.chaseYaw;
    const desired = new THREE.Vector3(c.x - Math.sin(a) * 7.5, c.y + 3.0, c.z - Math.cos(a) * 7.5);
    const cam = this.world.camera;
    cam.position.lerp(desired, 1 - Math.exp(-dt * 6));
    cam.lookAt(c.x + Math.sin(c.ry) * 2, c.y + 1.1, c.z + Math.cos(c.ry) * 2);
    this.pos.set(c.x, c.y - 0.03, c.z);
    this.world.engine.focusShadows(this.pos, 60);
    const prompt = this.jobs.prompt() || this.race.prompt() || 'E — mashinadan tushish';
    if (prompt !== this.prompt) {
      this.prompt = prompt;
      this.emit();
    }
  }
}
