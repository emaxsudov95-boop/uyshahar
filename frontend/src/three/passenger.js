// Taksi yo'lovchisi: trotuar chetida qo'l ko'tarib kutadi, mashina to'xtagach yurib kelib eshikni ochadi va o'tiradi;
// manzilda eshikni ochib tushadi, rahmat aytadi va trotuar bo'ylab ketadi. Hammasi ko'rinib turadi.
import * as THREE from 'three';
import { CarDoorAnim, makePlayerAvatar, poseAvatar } from './carDoor.js';
import { strideY, surfaceY } from './layout.js';

const angTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const _z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion();
const HELLO = ["Assalomu alaykum! Yaxshi vaqtda keldingiz, ketdik.", "Salom, bo'shmisiz? Shu manzilga olib borib qo'ying.", "Assalomu alaykum! Sal tezroq bo'lsa, shoshib turibman."];
const BYE = ["Rahmat, omon bo'ling! Yo'lingiz bexatar bo'lsin.", "Mana yetib keldik. Katta rahmat!", "Juda yaxshi haydaysiz, rahmat sizga!"];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const NAMES_M = ['Jasur', 'Bekzod', 'Otabek', 'Sherzod'];
const NAMES_F = ['Malika', 'Nigora', 'Zilola', 'Shahnoza'];

export class TaxiPassenger {
  /** spot — { x, z, nx, nz } trotuardagi joy (n — yo'l tomonga birlik vektor) */
  constructor(street, spot) {
    this.street = street;
    this.world = street.world;
    this.state = 'wait';
    this.t = Math.random() * 3;
    this.speed = 0;
    this.sole = null;
    this.spot = spot;
    this.pos = new THREE.Vector3(spot.x + (spot.nx || 0) * 0.75, 0, spot.z + (spot.nz || 0) * 0.75);
    this.ry = Math.atan2(spot.nx || 0, spot.nz || 1);
    this._make();
  }

  _make() {
    const ppl = this.world.people;
    if (this.av || !ppl?.ready) return;
    this.av = makePlayerAvatar(ppl, Math.floor(Math.random() * ppl.types.length), 1, Math.floor(Math.random() * 900));
    if (!this.av) return;
    ppl.group.add(this.av.obj);
    this.name = pick(this.av.type.gender === 'f' ? NAMES_F : NAMES_M);
    this.av.obj.visible = this.state !== 'ride';
  }

  /** Mashina to'xtadi — yo'lovchi kelib o'tiradi */
  board(car) {
    if (!this.av) return (this.state = 'ride'); // model yuklanmagan — darhol
    this._say(pick(HELLO));
    if (car.kind === 'bus') return this._hide('ride');
    this.state = 'board';
    this.anim = new CarDoorAnim(this.street, 'enter', car, { av: this.av, side: -1, cam: false, from: this.pos.clone(), yaw: this.ry, pace: 1.9, far: 18, arms: 0.45 });
  }

  /** Manzil: eshikni ochib tushadi. spot — trotuardagi nuqta */
  leave(car, spot, side = -1) {
    this.spot = spot;
    this._make();
    if (!this.av) return (this.state = 'gone');
    if (car.kind === 'bus') {
      // avtobusdan: old eshik yonida paydo bo'ladi
      this.pos.set(car.x - Math.cos(car.ry) * 1.9, 0, car.z + Math.sin(car.ry) * 1.9);
      this.sole = surfaceY(this.pos.x, this.pos.z);
      return this._walkAway();
    }
    this.state = 'alight';
    this.anim = new CarDoorAnim(this.street, 'exit', car, { av: this.av, side, cam: false, arms: 0.45 });
  }

  get busy() {
    return this.state === 'board' || this.state === 'alight';
  }

  _hide(state) {
    this.state = state;
    if (this.av) this.av.obj.visible = false;
  }

  _say(text) {
    const H = this.world.hooks;
    H.onSubtitle?.({ name: this.name || "Yo'lovchi", text });
    clearTimeout(this._cc);
    this._cc = setTimeout(() => H.onSubtitle?.(null), 3600);
  }

  /** Trotuarga chiqib, uning bo'ylab uzoqlashadi */
  _walkAway() {
    const s = this.spot;
    // trotuar yo'nalishi (yo'lga perpendikulyarning yonboshi); yo'lovchi yaqinroq burchakdan teskari tomonga ketadi
    const tx = -(s.nz || 0),
      tz = s.nx || 0;
    const dir = s.far || 1;
    this.path = [
      { x: s.x - (s.nx || 0) * 0.4, z: s.z - (s.nz || 0) * 0.4 },
      { x: s.x - (s.nx || 0) * 0.6 + tx * dir * 34, z: s.z - (s.nz || 0) * 0.6 + tz * dir * 34 },
    ];
    this.state = 'away';
    this.awayT = 0;
  }

  update(dt) {
    this._make();
    const av = this.av;
    this.t += dt;
    if (this.anim) {
      const done = this.anim.update(Math.min(dt, 0.05));
      const p = this.anim.standing();
      this.pos.set(p.x, 0, p.z);
      if (done) {
        const was = this.state;
        this.ry = p.ry;
        this.sole = p.y;
        this.anim.dispose();
        this.anim = null;
        if (was === 'board') this._hide('ride');
        else {
          av.obj.visible = true;
          this._say(pick(this.bye || BYE));
          this._walkAway();
          this.pause = 1.5; // mashinaga qarab minnatdorchilik bildiradi
        }
      }
      return;
    }
    if (!av || this.state === 'ride' || this.state === 'gone') return;
    const cam = this.world.camera.position;
    const d = Math.hypot(cam.x - this.pos.x, cam.z - this.pos.z);
    av.obj.visible = d < 190;
    let want = 0,
      face = this.ry;
    if (this.state === 'wait') {
      // yaqinlashgan mashinaga qaraydi
      const c = this.street.driving;
      if (c && Math.hypot(c.x - this.pos.x, c.z - this.pos.z) < 45) face = Math.atan2(c.x - this.pos.x, c.z - this.pos.z);
      else face = Math.atan2(this.spot.nx || 0, this.spot.nz || 1);
    } else if (this.state === 'away') {
      this.awayT += dt;
      if (this.pause > 0) {
        this.pause -= dt;
        const c = this.street.driving;
        if (c) face = Math.atan2(c.x - this.pos.x, c.z - this.pos.z);
      } else {
        const p = this.path[0];
        if (!p || d > 70 || this.awayT > 45) return this.dispose();
        const dx = p.x - this.pos.x,
          dz = p.z - this.pos.z;
        const l = Math.hypot(dx, dz);
        if (l < 0.3) this.path.shift();
        else {
          face = Math.atan2(dx, dz);
          want = this.pace || 1.25;
        }
      }
    }
    this.ry = angTo(this.ry, face, Math.min(1, dt * 4));
    this.speed += (want - this.speed) * Math.min(1, dt * 4);
    this.pos.x += Math.sin(this.ry) * this.speed * dt;
    this.pos.z += Math.cos(this.ry) * this.speed * dt;
    const f = this.speed > 0.2 ? strideY(this.pos.x, this.pos.z, this.ry) : surfaceY(this.pos.x, this.pos.z);
    this.sole = this.sole === null ? f : this.sole + (f - this.sole) * Math.min(1, dt * 12);
    if (!av.obj.visible) return;
    av.sitW = 0;
    av.obj.position.set(this.pos.x, this.sole, this.pos.z);
    av.obj.rotation.set(0, this.ry, 0);
    // qo'l ko'tarib taksi to'xtatadi: yelka yonga-tepaga, bilak chayqaladi
    poseAvatar(av, dt, this.speed);
    if (this.state === 'wait') {
      const R = av.rig;
      const on = Math.min(1, Math.max(0, Math.sin(this.t * 0.9) * 2.2 + 1.1));
      const up = on * on * (3 - 2 * on);
      const arm = R.arm[1],
        fore = R.fore[1];
      if (arm && up > 0.01) {
        arm.quaternion.multiply(_q.setFromAxisAngle(_z, -1.75 * up));
        fore?.quaternion.multiply(_q.setFromAxisAngle(_z, (-0.25 + Math.sin(this.t * 7) * 0.22) * up));
      }
    }
  }

  dispose() {
    this.state = 'gone';
    if (this.bye) this.street.world.hooks.onSubtitle?.(null);
    clearTimeout(this._cc);
    if (this.anim) {
      this.anim.dispose();
      this.anim = null;
    }
    if (this.av) this.world.people.dropAvatar(this.av);
    this.av = null;
  }
}
