// SENSEY CAR WASH — sohil bo'yidagi avtomoyka: mashina g'arbdan tunnelga kiradi, E bosilsa xizmat tanlanadi.
// Yuvishda mashina konveyerda sekin yuradi: suv sepiladi, ko'pik, aylanuvchi cho'tkalar, chayish va havo bilan quritish.
// Ta'mirlashda ezilgan kuzov to'g'rilanadi, oyna va faralar almashtiriladi.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { matVariant } from './materials.js';
import { CARWASH, groundY } from './layout.js';
import { repairBody } from './carCrash.js';

const C = CARWASH;
const HL = C.len / 2,
  HW = C.w / 2;
const FY = 0.16; // pol (sohil maydoni ustida)

/** Tunnel devorlari va ustunlari — yurish/haydashda to'siq (street.js) */
export const CARWASH_BOXES = [];
const wx = (x) => C.x + x;
const wz = (z) => C.z + z;
// ikki yon devor (ichkarida 7 m yo'lak), kirish va chiqish ochiq
CARWASH_BOXES.push({ x1: wx(-HL), x2: wx(HL), z1: wz(-HW - 0.35), z2: wz(-HW + 0.05), wash: true });
CARWASH_BOXES.push({ x1: wx(-HL), x2: wx(HL), z1: wz(HW - 0.05), z2: wz(HW + 0.35), wash: true });
// to'lov kioski va narxlar taxtasi
CARWASH_BOXES.push({ x1: wx(-HL - 3.2), x2: wx(-HL - 2.2), z1: wz(-HW - 1.8), z2: wz(-HW - 0.8), wash: true });
CARWASH_BOXES.push({ x1: wx(-HL - 5.5), x2: wx(-HL - 3.5), z1: wz(-HW - 2.7), z2: wz(-HW - 2.5), wash: true });

function canvasMat(w, h, draw, emissive = 0.5, extra = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: emissive, roughness: 0.45, ...extra });
  m.userData.ownUV = true;
  return m;
}

/** "SENSEY CAR WASH" — ko'k fonda oq yozuv, suv tomchisi belgisi */
const signMat = () =>
  canvasMat(1024, 160, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, '#0d4fa8');
    grd.addColorStop(1, '#1aa3d8');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.font = '800 92px Manrope, "Segoe UI", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('SENSEY CAR WASH', w / 2 + 40, h / 2 + 4);
    // tomchi
    g.beginPath();
    g.moveTo(96, 28);
    g.bezierCurveTo(60, 80, 56, 100, 96, 130);
    g.bezierCurveTo(136, 100, 132, 80, 96, 28);
    g.fill();
  }, 0.9);

const priceMat = () =>
  canvasMat(512, 360, (g, w, h) => {
    g.fillStyle = '#0f1b2d';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1aa3d8';
    g.fillRect(0, 0, w, 70);
    g.fillStyle = '#fff';
    g.font = '700 40px Manrope, Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText('XIZMATLAR', w / 2, 50);
    g.textAlign = 'left';
    g.font = '600 34px Manrope, Arial, sans-serif';
    const rows = [
      ['🧽 Yuvish', '$60'],
      ["🔧 Ta'mirlash", 'dan $150'],
      ["✨ To'liq servis", '−10%'],
    ];
    rows.forEach(([a, b], i) => {
      g.fillStyle = '#e8f2ff';
      g.fillText(a, 28, 130 + i * 70);
      g.textAlign = 'right';
      g.fillStyle = '#7fd3ff';
      g.fillText(b, w - 28, 130 + i * 70);
      g.textAlign = 'left';
    });
    g.fillStyle = '#9fb3c8';
    g.font = '500 24px Manrope, Arial, sans-serif';
    g.fillText('Tunnelga kiring va E tugmasini bosing', 28, h - 24);
  }, 0.7);

/** Cho'tka tuklari: ko'k-oq vertikal tolalar */
function bristleMat(c1, c2) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  for (let x = 0; x < 128; x += 2) {
    g.fillStyle = Math.random() < 0.5 ? c1 : c2;
    g.fillRect(x, 0, 2, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 1, envMapIntensity: 0.3 });
}

/** Suv tomchilari va ko'pik zarralari */
class Spray {
  constructor(group, n, color, size, opacity) {
    this.p = Array.from({ length: n }, () => ({ life: 1, max: 1, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, stick: 0 }));
    this.pos = new Float32Array(n * 3).fill(-50);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const cv = document.createElement('canvas');
    cv.width = cv.height = 32;
    const g = cv.getContext('2d');
    const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.75)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 32, 32);
    this.pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, map: new THREE.CanvasTexture(cv), transparent: true, opacity, depthWrite: false }));
    this.pts.frustumCulled = false;
    group.add(this.pts);
    this.i = 0;
    this.alive = 0;
  }

  emit(x, y, z, vx, vy, vz, max, stick = 0) {
    const q = this.p[this.i];
    this.i = (this.i + 1) % this.p.length;
    Object.assign(q, { x, y, z, vx, vy, vz, life: 0, max, stick });
    this.alive = 3;
  }

  update(dt, floor) {
    if (this.alive <= 0) return;
    this.alive -= dt;
    this.p.forEach((q, i) => {
      if (q.life < q.max) {
        q.life += dt;
        if (!q.stick) {
          q.vy -= 9.8 * dt;
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.z += q.vz * dt;
          if (q.y < floor) q.life = q.max;
        } else {
          // ko'pik mashinaga yopishib, sekin pastga oqadi
          q.y -= dt * 0.12;
          q.x += q.vx * dt;
        }
      }
      const dead = q.life >= q.max;
      this.pos[i * 3] = q.x;
      this.pos[i * 3 + 1] = dead ? -50 : q.y;
      this.pos[i * 3 + 2] = q.z;
    });
    this.pts.geometry.attributes.position.needsUpdate = true;
  }
}

export class CarWash {
  constructor() {
    const b = new Builder();
    const paintBlue = matVariant('cabinetWhite', 0x1a5fb4, { roughness: 0.4, metalness: 0.3 });
    const white = matVariant('cabinetWhite', 0xf2f4f6, { roughness: 0.5 });
    const steelM = matVariant('cabinetWhite', 0xa9adb2, { roughness: 0.45, metalness: 0.5, envMapIntensity: 0.4 });
    const tile = matVariant('wallTile', 0xdfe8ee);
    const floor = matVariant('concreteDark', 0x4a4f55, { roughness: 0.35 });
    const sign = signMat();
    const price = priceMat();
    b.push(C.x, 0, C.z, 0);
    // pol: nam beton, o'rtada drenaj panjarasi, g'ildirak yo'naltirgichlari
    b.box(floor, C.len + 6, 0.06, C.w, 0, FY - 0.02, 0);
    b.box('metalBlack', C.len - 2, 0.02, 0.5, 0, FY + 0.02, 0);
    for (const s of [-1, 1]) b.box(steelM, C.len - 1, 0.12, 0.12, 0, FY + 0.06, s * 1.55);
    // yon devorlar: pastda kafel, tepada yarim shaffof panel; ustunlar va tom
    for (const s of [-1, 1]) {
      b.box(tile, C.len, 1.3, 0.3, 0, FY + 0.65, s * (HW + 0.15));
      b.box('glassRail', C.len, C.h - 1.6, 0.06, 0, FY + 1.3 + (C.h - 1.6) / 2, s * (HW + 0.15));
      for (let x = -HL; x <= HL + 0.01; x += C.len / 4) b.box(paintBlue, 0.32, C.h, 0.42, x, FY + C.h / 2, s * (HW + 0.15));
    }
    b.box(white, C.len + 1.2, 0.35, C.w + 1.4, 0, FY + C.h + 0.17, 0); // tom
    b.box(paintBlue, C.len + 1.4, 0.7, 0.12, 0, FY + C.h - 0.1, -(HW + 0.76)); // yon karniz
    b.box(paintBlue, C.len + 1.4, 0.7, 0.12, 0, FY + C.h - 0.1, HW + 0.76);
    // kirish va chiqish ustidagi yozuv
    for (const s of [-1, 1]) {
      b.box(paintBlue, 0.14, 1.0, C.w + 1.4, s * (HL + 0.62), FY + C.h + 0.25, 0);
      b.add(new THREE.PlaneGeometry(C.w + 1.2, 0.94), sign, { x: s * (HL + 0.7), y: FY + C.h + 0.25, z: 0, ry: s * Math.PI / 2, ownUV: true });
    }
    // yon tomonda ham katta yozuv (ko'chadan ko'rinadi)
    b.add(new THREE.PlaneGeometry(C.len * 0.8, 1.25), sign, { x: 0, y: FY + C.h + 1.05, z: -(HW + 0.1), ry: Math.PI, ownUV: true });
    b.box(paintBlue, C.len * 0.8 + 0.3, 1.45, 0.12, 0, FY + C.h + 1.05, -(HW + 0.02));
    // ichkaridagi LED chiroqlar
    for (const s of [-1, 1]) b.box('led', C.len - 1, 0.05, 0.12, 0, FY + C.h - 0.05, s * (HW - 0.6));
    // suv purkagich arkalari (kirishda va oxirida)
    for (const ax of [-HL + 1.6, HL - 2.2]) {
      for (const s of [-1, 1]) b.cyl(steelM, 0.06, 0.06, 2.9, ax, FY + 1.45, s * (HW - 0.45), 8);
      b.cyl(steelM, 0.06, 0.06, C.w - 0.9, ax, FY + 2.9, 0, 8, { rx: Math.PI / 2 });
    }
    // quritgich (havo puflagich) — oxirida tepada
    b.box(white, 1.0, 0.5, C.w - 1.2, HL - 1.0, FY + 3.3, 0);
    b.box('metalBlack', 0.9, 0.06, C.w - 1.4, HL - 1.0, FY + 3.03, 0);
    // to'lov kioski va narxlar taxtasi
    b.push(-HL - 2.7, FY, -HW - 1.3, Math.PI / 2);
    b.box(paintBlue, 1.0, 1.6, 0.8, 0, 0.8, 0);
    b.box('screen', 0.6, 0.42, 0.02, 0, 1.25, 0.41);
    b.box('metalBlack', 0.3, 0.06, 0.02, 0, 0.85, 0.41);
    b.pop();
    b.push(-HL - 4.5, FY, -HW - 2.6, 0);
    for (const s of [-1, 1]) b.cyl('lampPole', 0.05, 0.05, 2.6, s * 0.95, 1.3, 0, 8);
    b.add(new THREE.PlaneGeometry(1.9, 1.34), price, { x: 0, y: 2.0, z: 0.04, ownUV: true });
    b.add(new THREE.PlaneGeometry(1.9, 1.34), price, { x: 0, y: 2.0, z: -0.04, ry: Math.PI, ownUV: true });
    b.pop();
    // chiqishdagi svetofor (yashil — tayyor)
    b.box('frameBlack', 0.3, 0.7, 0.24, HL - 0.3, FY + 3.6, HW - 0.5);
    b.pop();
    this.group = b.build({ name: 'carwash' });

    // aylanuvchi cho'tkalar (alohida mesh)
    const blueB = bristleMat('#14438a', '#3f78c9');
    const redB = bristleMat('#8f1f1a', '#c94a3f');
    this.brushes = [];
    const brushGeo = new THREE.CylinderGeometry(0.55, 0.55, 2.3, 28, 1, true);
    for (const [bx, m] of [
      [-2.4, blueB],
      [2.0, redB],
    ]) {
      for (const s of [-1, 1]) {
        const mesh = new THREE.Mesh(brushGeo, m);
        mesh.position.set(wx(bx), FY + 1.3, wz(s * (HW - 0.9)));
        mesh.castShadow = true;
        this.group.add(mesh);
        this.brushes.push({ mesh, side: s, home: s * (HW - 0.9), x: bx, vertical: true });
      }
      // osma tom cho'tkasi (gorizontal)
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, C.w - 1.6, 28, 1, true), m);
      top.rotation.x = Math.PI / 2;
      top.position.set(wx(bx + 1.1), FY + 2.6, wz(0));
      this.group.add(top);
      this.brushes.push({ mesh: top, x: bx + 1.1, vertical: false, home: FY + 2.6 });
    }
    // chiqish svetofori chiroqlari
    this.lightRed = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a1a, emissiveIntensity: 0.1 });
    this.lightGreen = new THREE.MeshStandardMaterial({ color: 0x002200, emissive: 0x2cff7a, emissiveIntensity: 2.5 });
    for (const [m, y] of [
      [this.lightRed, 3.75],
      [this.lightGreen, 3.45],
    ]) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), m);
      s.position.set(wx(HL - 0.3 - 0.13), FY + y, wz(HW - 0.5));
      this.group.add(s);
    }
    this.water = new Spray(this.group, 700, 0x9fb8d0, 0.08, 0.6);
    this.foam = new Spray(this.group, 900, 0xd8dde2, 0.2, 0.85);
    this.job = null;
  }

  /** Mashina tunnel ichida (xizmat ko'rsatish joyida) turibdimi */
  inBay(c) {
    return c && Math.abs(c.x - C.x) < HL - 1 && Math.abs(c.z - C.z) < HW - 0.8;
  }

  /** Xizmatni boshlash: kind — 'wash' | 'repair' | 'full' */
  start(kind, car, { onDone, audio } = {}) {
    const wash = kind !== 'repair';
    const repair = kind !== 'wash';
    // mashina tunnel o'qiga to'g'rilanadi (sharqqa qarab), konveyer boshiga qo'yiladi
    const fx = Math.sin(car.ry);
    const dirE = fx >= 0 ? 1 : -1;
    this.job = { t: 0, car, kind, wash, repair, dir: dirE, x0: car.x, z0: car.z, ry0: car.ry, dirt0: car.dirt || 0, onDone, audio, repaired: false, dur: wash ? 9 : 2.6 };
    car.washing = true;
    car.speed = 0;
    this._setLight(false);
  }

  _setLight(ready) {
    this.lightGreen.emissiveIntensity = ready ? 2.5 : 0.08;
    this.lightRed.emissiveIntensity = ready ? 0.1 : 2.5;
  }

  update(dt, time) {
    const j = this.job;
    // cho'tkalar: ish paytida tez aylanadi, bo'sh turganda — sekin
    const spin = j?.wash ? 14 : 0.4;
    for (const br of this.brushes) {
      if (br.vertical) br.mesh.rotation.y += spin * dt * br.side;
      else br.mesh.rotation.y += spin * dt;
    }
    this.water.update(dt, FY);
    this.foam.update(dt, FY);
    if (!j) return;
    j.t += dt;
    const c = j.car;
    const T = j.t;
    // ta'mirlash: avval kuzov to'g'rilanadi (uchqunlar va "tiq-tiq")
    if (j.repair && !j.repaired && T > (j.wash ? 0.4 : 1.2)) {
      j.repaired = true;
      c.dmg = 0;
      if (c.body) repairBody(c.body);
      j.audio?.door(true);
    }
    // konveyer: mashina tunnel bo'ylab yuradi
    const ry = j.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    const k = Math.min(1, T / 1.2);
    c.ry = j.ry0 + Math.atan2(Math.sin(ry - j.ry0), Math.cos(ry - j.ry0)) * k;
    const startX = C.x - j.dir * (HL - 3.2);
    const travel = j.wash ? Math.min(1, Math.max(0, (T - 0.8) / (j.dur - 1.6))) : 0;
    const tx = startX + j.dir * travel * (C.len - 6.4);
    c.x += (tx - c.x) * Math.min(1, dt * 3);
    c.z += (C.z - c.z) * Math.min(1, dt * 3);
    c.y = groundY(c.x, c.z) + 0.03;
    c.speed = 0;
    c.spin -= (travel > 0 && travel < 1 ? 1.4 : 0) * dt / 0.34;
    if (j.wash) {
      // bosqichlar: suv (0.8–2.8) → ko'pik (2.4–4.6) → cho'tkalar (4–7) → chayish (6.4–7.6) → quritish (7.6–9)
      const lx = c.x - C.x; // mashina markazi tunnelda
      const emit = (n, fn) => {
        for (let i = 0; i < n; i++) fn();
      };
      if (T > 0.8 && T < 2.8) emit(12, () => this._jet(c, 0xcfe6ff));
      if (T > 2.4 && T < 4.6)
        emit(10, () => {
          const a = Math.random();
          const side = Math.random() < 0.5 ? -1 : 1;
          this.foam.emit(c.x + (Math.random() - 0.5) * 4.2, FY + 0.4 + Math.random() * 1.0, c.z + side * (0.9 + Math.random() * 0.1) * (a < 0.3 ? 0.4 : 1), (Math.random() - 0.5) * 0.05, 0, 0, 3.5 + Math.random() * 2, 1);
        });
      if (T > 6.4 && T < 7.6) emit(14, () => this._jet(c, 0xe6f4ff));
      // cho'tkalar mashina tomonga yaqinlashadi
      for (const br of this.brushes) {
        const near = Math.abs(lx - br.x) < 2.6 && T > 3.6 && T < 7.4;
        if (br.vertical) {
          const target = near ? br.side * 1.45 : br.home;
          const z = br.mesh.position.z - C.z;
          br.mesh.position.z = C.z + z + (target - z) * Math.min(1, dt * 4);
        } else {
          const target = near ? FY + 1.95 : br.home;
          br.mesh.position.y += (target - br.mesh.position.y) * Math.min(1, dt * 4);
        }
      }
      // loy asta yuviladi
      c.dirt = Math.max(0, j.dirt0 * (1 - Math.min(1, Math.max(0, (T - 2.5) / 4.5))));
      if (c.body) c.body.u.dirt.value = c.dirt;
      // quritgich: havo oqimi (mayda tomchilar orqaga uchadi)
      if (T > 7.6 && T < 9) emit(6, () => this.water.emit(c.x + (Math.random() - 0.5) * 3, FY + 1.3 + Math.random() * 0.4, c.z + (Math.random() - 0.5) * 1.8, -j.dir * (2 + Math.random() * 3), 0.5, (Math.random() - 0.5) * 2, 0.4));
    }
    if (T >= j.dur) {
      c.washing = false;
      if (j.wash) c.dirt = 0;
      this.job = null;
      for (const br of this.brushes) {
        if (br.vertical) br.mesh.position.z = C.z + br.home;
        else br.mesh.position.y = br.home;
      }
      this._setLight(true);
      j.onDone?.(j.kind);
    }
  }

  /** Purkagichdan mashinaga suv oqimi */
  _jet(c, color) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const top = Math.random() < 0.35;
    const sx = c.x + (Math.random() - 0.5) * 4.4;
    if (top) this.water.emit(sx, FY + 2.85, C.z + (Math.random() - 0.5) * 2.2, 0, -4 - Math.random() * 3, 0, 0.6);
    else this.water.emit(sx, FY + 0.5 + Math.random() * 1.8, C.z + side * (HW - 0.5), (Math.random() - 0.5) * 0.6, 0.5 + Math.random(), -side * (5 + Math.random() * 3), 0.55);
    void color;
  }
}
