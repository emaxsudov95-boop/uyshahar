// Yo'l harakati nazorati: shahar ko'chalarida tezlik radarlari (ustunda kamera, tezlik oshsa chaqnaydi)
// va chorrahalardagi svetoforlar (qizilda chorrahaga kirilsa — jarima). Jarima serverda yechiladi (main.js → onFine).
import * as THREE from 'three';
import { Builder } from './builder.js';
import { mat, matVariant } from './materials.js';
import { LIGHTS } from './city.js';
import { ROADS_X, ROADS_Z, ROAD_W, SHORE_Z, WEST_X } from './layout.js';
import { SPEED_LIMIT } from '../../../backend/game/rules.js';

// radarlar: axis 'z' — z = road bo'ylab ketgan (sharq-g'arb) ko'chada, x = at nuqtada; axis 'x' — x = road ko'chada, z = at
export const RADARS = [
  { axis: 'z', road: ROADS_Z[2], at: 0, side: 1 }, // Amir Temur shoh ko'chasi — markaziy park yonida
  { axis: 'z', road: ROADS_Z[3], at: 160, side: -1 }, // Mustaqillik shoh ko'chasi
  { axis: 'z', road: ROADS_Z[4], at: -160, side: -1 }, // Sohil ko'chasi
  { axis: 'z', road: ROADS_Z[1], at: 240, side: 1 }, // Navoiy ko'chasi
  { axis: 'x', road: ROADS_X[3], at: 80, side: 1 }, // Beruniy ko'chasi
  { axis: 'x', road: ROADS_X[5], at: -160, side: -1 }, // Al-Xorazmiy ko'chasi
  { axis: 'x', road: ROADS_X[8], at: 0, side: 1 }, // Oybek ko'chasi
  { axis: 'x', road: ROADS_X[1], at: -80, side: -1 }, // Furqat ko'chasi
].map((r) => ({ ...r, limit: SPEED_LIMIT }));

const CROSS_X = [...ROADS_X, ...WEST_X]; // svetoforli chorrahalar (x): eski shahar va yangi shahar
const POLE_OFF = ROAD_W / 2 + 1.1; // ustun yo'l chetidan trotuarda
const WARN_DIST = 250; // radar shuncha metr oldinda bo'lsa — haydovchiga aytiladi
const BEEP_DIST = 160; // tezlik oshgan bo'lsa — shu masofadan "pip-pip" (radar-detektor kabi)

/** Radar ustunining dunyo koordinatalari va yo'nalishi */
function radarPose(r) {
  const off = r.side * POLE_OFF;
  // ry: lokal −x (qo'l) yo'l ustiga qaraydi
  if (r.axis === 'z') return { x: r.at, z: r.road + off, ry: r.side > 0 ? -Math.PI / 2 : Math.PI / 2 };
  return { x: r.road + off, z: r.at, ry: r.side > 0 ? 0 : Math.PI };
}

function limitSignMat(limit) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(128, 128, 124, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#d42a1f';
  g.lineWidth = 30;
  g.beginPath();
  g.arc(128, 128, 106, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#111';
  g.font = '800 118px Manrope, "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(limit), 128, 136);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.5, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.08 });
  m.userData.ownUV = true;
  return m;
}

function radarBadgeMat() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#1f4fa8';
  g.fillRect(0, 0, 256, 160);
  g.strokeStyle = '#fff';
  g.lineWidth = 8;
  g.strokeRect(8, 8, 240, 144);
  // kamera belgisi
  g.fillStyle = '#fff';
  g.fillRect(70, 52, 92, 56);
  g.beginPath();
  g.moveTo(162, 70);
  g.lineTo(196, 54);
  g.lineTo(196, 106);
  g.lineTo(162, 90);
  g.fill();
  g.fillStyle = '#1f4fa8';
  g.beginPath();
  g.arc(116, 80, 16, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  g.font = '700 26px Manrope, Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText('RADAR', 128, 140);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.06 });
  m.userData.ownUV = true;
  return m;
}

export class TrafficLaw {
  constructor() {
    const b = new Builder();
    const sign = limitSignMat(SPEED_LIMIT);
    const badge = radarBadgeMat();
    const housing = matVariant('frameBlack', 0x2a2d31, { roughness: 0.5, metalness: 0.3 });
    const lens = matVariant('blackGlass', 0x05070a, { roughness: 0.05 });
    this.flashMat = new THREE.MeshStandardMaterial({ color: 0xf4f6ff, emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.3 });
    this.flashes = [];
    for (const r of RADARS) {
      const p = radarPose(r);
      r.pose = p;
      r.cool = 0;
      r.flash = 0;
      b.push(p.x, 0.15, p.z, p.ry);
      b.cyl('lampPole', 0.11, 0.15, 6.2, 0, 3.1, 0, 10);
      b.box('lampPole', 3.4, 0.14, 0.14, -1.7, 6.0, 0); // yo'l ustiga chiqqan qo'l
      // kamera korpusi: ikki tomonga (ikkala yo'nalishni ham o'lchaydi)
      b.box(housing, 0.42, 0.36, 0.95, -3.0, 5.72, 0);
      b.box(housing, 0.5, 0.05, 1.1, -3.0, 5.93, 0); // soyabon
      for (const s of [-1, 1]) b.cyl(lens, 0.09, 0.09, 0.05, -3.0, 5.7, s * 0.49, 14, { rx: Math.PI / 2 });
      // tezlik cheklovi belgisi va "RADAR" taxtachasi (ikki tomonda)
      for (const s of [-1, 1]) {
        b.add(new THREE.CircleGeometry(0.42, 32), sign, { x: 0, y: 3.2, z: s * 0.17, ry: s > 0 ? 0 : Math.PI, ownUV: true });
        b.add(new THREE.PlaneGeometry(0.62, 0.39), badge, { x: 0, y: 2.55, z: s * 0.17, ry: s > 0 ? 0 : Math.PI, ownUV: true });
      }
      b.box('frameBlack', 0.06, 0.95, 0.3, 0, 2.95, 0);
      b.pop();
      // chaqnash chirog'i (alohida mesh — har radar o'zi yonadi)
      const fm = this.flashMat.clone();
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.06), fm);
      const ca = Math.cos(p.ry),
        sa = Math.sin(p.ry);
      // lokal (−3.0, 5.42, ±0.5) → dunyo
      f.position.set(p.x + -3.0 * ca, 5.47, p.z - -3.0 * sa);
      f.rotation.y = p.ry;
      f.scale.z = 18; // ikki tomonga chiqib turadi
      r.flashMesh = f;
      this.flashes.push(f);
    }
    this.group = b.build({ name: 'trafficLaw' });
    for (const f of this.flashes) this.group.add(f);
    // chaqnoq nuri: world.js umumiy chiroqlardan birini beradi. O'z chirog'i bo'lsa, metroda u yashiringanda chiroqlar soni
    // o'zgarib, hamma shader qaytadan tayyorlanardi (o'yin 1-2 soniya qotardi)
    this.light = null;
    this.prev = null;
    this.redCool = 0;
  }

  /**
   * Oldindagi radar: mashina radar turgan ko'cha bo'ylab unga qarab ketayotgan bo'lsa (WARN_DIST ichida).
   * this.ahead = { dist, limit } (HUD uchun); yangi radar yaqinlashganda onWarn(limit, dist),
   * tezlik cheklovdan oshsa — onBeep() (yaqinlashgan sari tezroq).
   */
  _ahead(c, kmh, dt, onWarn, onBeep) {
    const dir = Math.abs(c.speed) > 0.5 ? Math.sign(c.speed) : 1; // orqaga yurganda — orqadagi radar
    const fx = Math.sin(c.ry) * dir,
      fz = Math.cos(c.ry) * dir;
    let best = null;
    let bd = WARN_DIST;
    for (const r of RADARS) {
      const lat = r.axis === 'z' ? c.z - r.road : c.x - r.road;
      if (Math.abs(lat) > ROAD_W / 2 + 1) continue;
      const along = r.axis === 'z' ? fx : fz; // ko'cha bo'ylab harakat (kesib o'tayotgan bo'lsa — emas)
      if (Math.abs(along) < 0.6) continue;
      const d = (r.at - (r.axis === 'z' ? c.x : c.z)) * Math.sign(along);
      if (d < -6 || d >= bd) continue; // orqada qoldi (o'tayotganda 6 m gacha ko'rinib turadi)
      bd = d;
      best = r;
    }
    if (!best) {
      this.ahead = null;
      this._beepT = 0;
      return;
    }
    this.ahead = { dist: Math.max(0, Math.round(bd)), limit: best.limit };
    if (best.warnCool <= 0 && bd > 0) {
      best.warnCool = 25; // shu radar haqida qayta-qayta aytmaslik
      onWarn?.(best.limit, Math.round(bd / 10) * 10);
    }
    if (kmh > best.limit && bd > 0 && bd < BEEP_DIST) {
      this._beepT = (this._beepT || 0) - dt;
      if (this._beepT <= 0) {
        onBeep?.();
        this._beepT = 0.16 + 0.55 * (bd / BEEP_DIST);
      }
    } else this._beepT = 0;
  }

  /** Har kadr: c — haydalayotgan mashina (yoki null); onFine(kind, info), onFlash(), onWarn(limit, dist), onBeep() */
  update(dt, c, { onFine, onFlash, onWarn, onBeep } = {}) {
    this.redCool = Math.max(0, this.redCool - dt);
    let lit = null;
    for (const r of RADARS) {
      r.cool = Math.max(0, r.cool - dt);
      r.warnCool = Math.max(0, (r.warnCool || 0) - dt);
      if (r.flash > 0) {
        r.flash = Math.max(0, r.flash - dt);
        // ikki marta qisqa chaqnash
        const t = 0.5 - r.flash;
        const on = (t < 0.08 || (t > 0.16 && t < 0.24)) ? 1 : 0;
        r.flashMesh.material.emissiveIntensity = 0.05 + on * 60;
        if (on) lit = r;
      }
    }
    const l = this.light;
    if (lit && l) {
      // rangi, joyi va kuchi har kadr boshida qayta qo'yiladi (world.js) — qaytarish shart emas
      l.color.setHex(0xffffff);
      l.position.set(lit.flashMesh.position.x, 5.2, lit.flashMesh.position.z);
      l.distance = 40;
      l.intensity = 2000;
    }
    if (!c) {
      this.prev = null;
      this.ahead = null;
      return;
    }
    const kmh = Math.abs(c.speed) * 3.6;
    const prev = this.prev;
    this.prev = { x: c.x, z: c.z };
    if (c.z > SHORE_Z) this.ahead = null;
    else this._ahead(c, kmh, dt, onWarn, onBeep);
    if (!prev || c.z > SHORE_Z) return;
    // ── tezlik radarlari: radar chizig'ini kesib o'tganda o'lchaydi ──
    for (const r of RADARS) {
      const lat = r.axis === 'z' ? c.z - r.road : c.x - r.road;
      if (Math.abs(lat) > ROAD_W / 2 + 1) continue;
      const a0 = r.axis === 'z' ? prev.x - r.at : prev.z - r.at;
      const a1 = r.axis === 'z' ? c.x - r.at : c.z - r.at;
      if (Math.sign(a0) === Math.sign(a1) || Math.abs(a0 - a1) > 30) continue;
      if (kmh > r.limit + 4 && r.cool <= 0) {
        r.cool = 12;
        r.flash = 0.5;
        onFlash?.();
        onFine?.('speed', { speed: Math.round(kmh), limit: r.limit });
      }
    }
    // ── svetofor: qizil chiroqda chorrahaga kirish ──
    if (kmh < 8 || this.redCool > 0) return;
    const dx = c.x - prev.x,
      dz = c.z - prev.z;
    const ns = Math.abs(dz) > Math.abs(dx); // shimol-janub yo'nalishida ketyapti (x = const ko'chada)
    const light = LIGHTS[ns ? 'ns' : 'ew'];
    if (light !== 'r') return;
    const half = ROAD_W / 2;
    const roadsAlong = ns ? CROSS_X : ROADS_Z; // turgan ko'chasi
    const cross = ns ? ROADS_Z : CROSS_X; // kesib o'tadigan ko'chalar
    const lat = ns ? c.x : c.z;
    if (!roadsAlong.some((r) => Math.abs(lat - r) < half)) return;
    const p0 = ns ? prev.z : prev.x,
      p1 = ns ? c.z : c.x;
    const dir = Math.sign(p1 - p0);
    for (const r of cross) {
      const d0 = (r - p0) * dir,
        d1 = (r - p1) * dir;
      if (d0 > half && d1 <= half) {
        this.redCool = 8;
        onFlash?.();
        onFine?.('redlight', { speed: Math.round(kmh) });
        return;
      }
    }
  }
}
