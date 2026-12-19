// Tungi ko'cha yorug'ligi: 400 dan ortiq ko'cha chirog'i ostidagi yorug' doira va mashina faralarining yo'lga tushgan nuri
// (shaderi — groundLight.js). Odam, mashina va devorlarni esa eng yaqin 3 ta chiroq haqiqiy yoritadi.
import * as THREE from 'three';
import { LAMPS } from './city.js';
import { GROUND, MAX_CARS, NL_MAX } from './groundLight.js';

const CAR_R = 170; // m: shundan uzoqdagi mashina nuri ko'rinmaydi
const REACH = 34; // m: haqiqiy chiroqlar shu masofagacha yonadi
const CELL = 1; // xarita katagi (m)
const ss = THREE.MathUtils.smoothstep;
const _v = new THREE.Vector3();

/** Hamma chiroqlarning yerdagi nuri — tepadan ko'rinishdagi bitta rasm (bir marta hisoblanadi) */
function bakeLamps() {
  let x1 = 1e9,
    z1 = 1e9,
    x2 = -1e9,
    z2 = -1e9;
  for (const l of LAMPS) {
    x1 = Math.min(x1, l.x - l.r - 2);
    x2 = Math.max(x2, l.x + l.r + 2);
    z1 = Math.min(z1, l.z - l.r - 2);
    z2 = Math.max(z2, l.z + l.r + 2);
  }
  const W = Math.ceil((x2 - x1) / CELL),
    H = Math.ceil((z2 - z1) / CELL);
  const sum = new Float32Array(W * H);
  for (const l of LAMPS) {
    const k = (0.6 * l.r * l.r) / (l.h * l.h); // balandlik qancha katta bo'lsa, doira shuncha keng va yumshoq
    const p = l.p / (l.h * l.h) / 3; // ko'cha chirog'iga nisbatan kuchi
    const cx = (l.x - x1) / CELL,
      cz = (l.z - z1) / CELL,
      R = l.r / CELL;
    for (let j = Math.max(0, Math.floor(cz - R)); j <= Math.min(H - 1, cz + R); j++)
      for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(W - 1, cx + R); i++) {
        const r2 = ((i + 0.5 - cx) ** 2 + (j + 0.5 - cz) ** 2) / (R * R);
        if (r2 >= 1) continue;
        const q = 1 + r2 * k;
        // chiroq ostida eng yorug', chetga qarab kamayadi (masofa kvadrati va tushish burchagi)
        sum[j * W + i] += (p / (q * q)) * (1 - ss(r2, 0.55, 1));
      }
  }
  const px = new Uint8Array(W * H);
  for (let i = 0; i < px.length; i++) px[i] = Math.min(255, Math.round(Math.sqrt(sum[i] / NL_MAX) * 255));
  const t = new THREE.DataTexture(px, W, H, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  GROUND.nlMap.value = t;
  GROUND.nlBox.value.set(x1, z1, 1 / (W * CELL), 1 / (H * CELL));
}

export class NightLights {
  constructor() {
    bakeLamps();
    this.near = []; // eng yaqin mashinalar: { c, d, half }
  }

  _add(c, half, cam, max) {
    if (c.body?.headBroken) return; // farasi singan
    const d = (c.x - cam.x) ** 2 + (c.z - cam.z) ** 2;
    if (d > CAR_R * CAR_R) return;
    const L = this.near;
    let i = L.length;
    while (i > 0 && L[i - 1].d > d) i--;
    if (i >= max) return;
    L.splice(i, 0, { c, d, half });
    if (L.length > max) L.pop();
  }

  update(night, cam, traffic, low) {
    const k = ss(night, 0.15, 0.9);
    GROUND.nlK.value = k;
    this.near.length = 0;
    if (k > 0.001) {
      const max = low ? 4 : MAX_CARS;
      if (traffic.player) this._add(traffic.player, 2.2, cam, max);
      for (const r of traffic.remote || []) this._add(r, 2.2, cam, max);
      for (const c of traffic.moving) this._add(c, c.half, cam, max);
    }
    this.near.forEach(({ c, half }, i) => {
      const s = Math.sin(c.ry),
        n = Math.cos(c.ry);
      GROUND.nlCar.value[i].set(c.x + s * half, c.z + n * half, s, n);
    });
    GROUND.nlCarN.value = this.near.length;
  }

  /**
   * O'yinchiga eng yaqin chiroqlar (3 ta haqiqiy PointLight uchun). Kuchi masofaga qarab silliq o'chib-yonadi:
   * 4-chiroq yaqinlashganda 3-chisi allaqachon so'ngan bo'ladi — sakrash bo'lmaydi.
   */
  apply(lights, pos, night) {
    const k = ss(night, 0.15, 0.9);
    const n = lights.length;
    const best = (this._best ||= []);
    best.length = 0;
    for (const l of LAMPS) {
      const d = Math.hypot(l.x - pos.x, l.z - pos.z);
      if (d > REACH + 8) continue;
      let i = best.length;
      while (i > 0 && best[i - 1].d > d) i--;
      if (i > n) continue;
      best.splice(i, 0, { l, d });
      if (best.length > n + 1) best.pop();
    }
    const R = Math.min(REACH, best[n]?.d ?? REACH);
    for (let i = 0; i < n; i++) {
      const b = best[i];
      if (!b || !k) {
        lights[i].intensity = 0;
        continue;
      }
      lights[i].color.setRGB(1, 0.86, 0.66);
      lights[i].position.copy(_v.set(b.l.x, b.l.y - 0.2, b.l.z));
      lights[i].distance = b.l.r * 2.2;
      lights[i].intensity = k * b.l.p * 1.5 * THREE.MathUtils.clamp((R - b.d) / 7, 0, 1);
    }
  }
}
