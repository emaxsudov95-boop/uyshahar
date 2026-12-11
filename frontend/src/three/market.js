// SENSEY MARKET — City Mall ichidagi supermarketda haqiqiy xarid (birinchi shaxs ko'rinishida):
//  1) kirish yonidagi aravachalardan birini olasiz (E) — u oldingizda yuradi, javon va devorlarga kirib ketmaydi;
//  2) istalgan javon, muzlatkich, aksiya tokchasi yoki meva yashigiga qarab E — o'sha mahsulotdan BITTA dona
//     aravachaga tushadi (Q — oxirgisini qaytarish). Do'kondagi har bir mahsulot olinadi;
//  3) kassaga borib E — mahsulotlar lentaga qo'yiladi, kassir skanerlaydi ("pip"), chek yig'iladi;
//  4) chek oynasida to'laysiz (hooks.onMarketPay → /api/game/shop) — xarid uyingizdagi muzlatkichga tushadi.
// To'lanmagan mahsulot bilan do'kondan chiqib bo'lmaydi.
import * as THREE from 'three';
import { MARKET } from './mall.js';
import { FOODS } from '../../../backend/game/rules.js';
import { PROD, productGeo, productMesh, goodsMaterial, tagBatch, cartGeos, cartMats } from './marketGoods.js';

const { FY } = MARKET;
const UP = new THREE.Vector3(0, 1, 0);
const MAX_ITEMS = 40;
const CART_D = 0.98; // o'yinchidan aravacha markazigacha (m)
const CORRAL_N = 7; // har qatordagi aravachalar soni
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const ease = (t) => t * t * (3 - 2 * t);
const GAP = 0.012;

// aravacha ichidagi joylar (3×3 katak, ustma-ust taxlanadi)
const SLOTS = [];
for (const z of [-0.27, 0, 0.27]) for (const x of [-0.17, 0, 0.17]) SLOTS.push([x, z]);

/** Bo'limning yo'nalishlari: N — yo'lakka qaragan normal, T — javon bo'ylab (mahsulotning eni) */
const axes = (z) => {
  const th = Math.atan2(z.nx, z.nz); // mahsulotning +z (oldi) → (nx, nz)
  return { th, tx: Math.cos(th), tz: -Math.sin(th) };
};

export class Market {
  constructor(world) {
    this.world = world;
    this.cart = null; // { group, items: [{ id, mesh, slot, h }] }
    this.cartYaw = 0;
    this.stage = 'shop'; // shop | scan | pay
    this.busy = false;
    this.flights = [];
    this.scan = null;
    this.scanned = [];
    this.token = 0;
    this.hinted = false;
    this.warnT = 0;
    this._v = new THREE.Vector3();
    const [ox, oz] = MARKET.toWorld(0, 0);
    this.group = new THREE.Group(); // mahalliy koordinatalarda: javondagi mahsulotlar, narxlar, aravachalar
    this.group.name = 'market';
    this.group.position.set(ox, 0, oz);
    world.scene.add(this.group);
    const [cx, cz] = MARKET.toWorld(MARKET.center.x, MARKET.center.z);
    this.center = new THREE.Vector3(cx, 2, cz);
    this._buildDisplays();
    this._buildTags();
    this._buildCorral();
  }

  // ─────────── ko'rinish: javondagi mahsulotlar, narx yorliqlari, aravachalar ───────────
  /** Har bir bo'limni o'sha mahsulot bilan to'ldiradi (mahsulot turi boshiga bitta instanced mesh) */
  _buildDisplays() {
    const lists = new Map();
    const M4 = new THREE.Matrix4(),
      Q = new THREE.Quaternion(),
      V = new THREE.Vector3(),
      S = new THREE.Vector3(1, 1, 1);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const z of MARKET.zones) {
      if (z.kind === 'bin') continue; // mevalar yashiklarda (mall.js)
      const d = PROD[z.id];
      const { th, tx, tz } = axes(z);
      const rows = THREE.MathUtils.clamp(Math.floor(z.depth / (d.d + GAP)), 1, d.d < 0.05 ? 5 : 2);
      const cols = Math.max(1, Math.floor((z.w - 0.06) / (d.w + GAP)));
      const stack = d.h < 0.09 ? Math.max(1, Math.min(d.stack ?? 4, Math.floor(0.3 / (d.h + 0.004)))) : 1;
      const span = cols * (d.w + GAP);
      if (!lists.has(z.id)) lists.set(z.id, []);
      const out = lists.get(z.id);
      for (const y of z.levels)
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++) {
            if (r === 0 && rnd() < 0.06) continue; // biri sotib olingan — bo'sh joy
            const back = 0.012 + d.d / 2 + r * (d.d + GAP);
            const lat = -span / 2 + (c + 0.5) * (d.w + GAP);
            Q.setFromAxisAngle(UP, th + (rnd() - 0.5) * 0.06);
            for (let k = 0; k < stack; k++) {
              V.set(z.x - z.nx * back + tx * lat, y + k * (d.h + 0.004), z.z - z.nz * back + tz * lat);
              out.push(M4.compose(V, Q, S).clone());
            }
          }
    }
    const mat = goodsMaterial();
    this.displays = [];
    for (const [id, m] of lists) {
      const im = new THREE.InstancedMesh(productGeo(id), mat, m.length);
      m.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.receiveShadow = true;
      im.castShadow = false;
      this.group.add(im);
      this.displays.push(im);
    }
  }

  _buildTags() {
    const T = tagBatch();
    for (const z of MARKET.zones) {
      if (z.kind === 'bin') {
        T.add(z.id, true, z.x, FY + 1.6, 11.115, Math.PI, 0.8, 0.46);
        continue;
      }
      const { th } = axes(z);
      const fx = z.x + z.nx * 0.035,
        fz = z.z + z.nz * 0.035;
      if (z.kind === 'freezer') {
        T.add(z.id, false, z.x + 0.1, z.levels[2] - 0.07, z.z, th, 0.26, 0.13);
        T.add(z.id, true, MARKET.freezerFront + 0.02, FY + 2.34, z.z, th, 0.5, 0.3);
      } else if (z.kind === 'end') {
        for (const y of z.levels) T.add(z.id, false, fx, y - 0.055, fz, th, 0.26, 0.13);
        T.add(z.id, true, z.x, FY + 1.68, z.z + z.nz * 0.02, th, 0.56, 0.34);
      } else {
        for (const y of z.levels) T.add(z.id, false, fx, y - 0.055, fz, th, 0.26, 0.13);
        T.add(z.id, true, z.shelf + z.nx * 0.2, FY + 2.27, z.z, th, 0.56, 0.34);
      }
    }
    this.tags = T.build();
    this.group.add(this.tags);
  }

  /** Kirish yonidagi aravachalar: ikki qator, bir-biriga kiritib qo'yilgan (olganda biri yo'qoladi) */
  _buildCorral() {
    const geos = cartGeos();
    const mats = cartMats();
    this.cartGeo = geos;
    this.corral = MARKET.corralRows.map((x) => {
      const parts = Object.keys(geos).map((k) => {
        const im = new THREE.InstancedMesh(geos[k], mats[k], CORRAL_N);
        const m = new THREE.Matrix4();
        for (let i = 0; i < CORRAL_N; i++) im.setMatrixAt(i, m.makeTranslation(x, FY, 6.0 + i * 0.3));
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        im.castShadow = k !== 'net';
        this.group.add(im);
        return im;
      });
      return { x, n: CORRAL_N, parts };
    });
  }
  _corralSet(row, n) {
    row.n = n;
    for (const im of row.parts) im.count = n;
  }

  _makeCart() {
    const g = new THREE.Group();
    const mats = cartMats();
    for (const k of Object.keys(this.cartGeo)) {
      const m = new THREE.Mesh(this.cartGeo[k], mats[k]);
      m.castShadow = k !== 'net';
      g.add(m);
    }
    return g;
  }

  // ─────────── aravacha ───────────
  get pos() {
    return this.world.street.pos;
  }
  _local() {
    return MARKET.toLocal(this.pos.x, this.pos.z);
  }
  inMarket() {
    const [x, z] = this._local();
    const a = MARKET.area;
    return x > a.x1 && x < a.x2 && z > a.z1 && z < a.z2;
  }
  get count() {
    return this.cart ? this.cart.items.length : 0;
  }
  total() {
    return this.cart ? this.cart.items.reduce((s, it) => s + FOODS[it.id].price, 0) : 0;
  }

  /** Aravacha (o'yinchi px,pz da, aravacha yo'nalishi cyaw) javon/devorga tegmaydimi — savatning 6 nuqtasi tekshiriladi */
  _cartFree(px, pz, cyaw) {
    const fx = Math.sin(cyaw),
      fz = Math.cos(cyaw);
    const st = this.world.street;
    for (const a of [-0.4, 0.02, 0.45])
      for (const b of [-0.21, 0.21]) {
        const d = CART_D + a;
        if (st.blocked(px + fx * d + fz * b, pz + fz * d - fx * b, 0.09)) return false;
      }
    return true;
  }

  takeCart() {
    if (this.cart) return;
    const row = this.corral.reduce((a, b) => (b.n > a.n ? b : a));
    if (!row.n) return this.world.hooks.onToast?.("🛒 Hozircha bo'sh aravacha yo'q");
    this._corralSet(row, row.n - 1);
    const group = this._makeCart();
    this.world.scene.add(group);
    this.cart = { group, items: [], heights: SLOTS.map(() => 0) };
    // aravachani bo'sh tomonga qo'yamiz (o'yinchi o'sha tomonga buriladi)
    const st = this.world.street;
    let yaw = st.yaw;
    for (const o of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, Math.PI])
      if (this._cartFree(this.pos.x, this.pos.z, st.yaw + o + Math.PI)) {
        yaw = st.yaw + o;
        break;
      }
    st.yaw = yaw;
    this.cartYaw = yaw + Math.PI;
    this._placeCart(1);
    // aravachani ko'rish uchun nigoh biroz pastga
    if (st.pitch > -0.22) st.pitch = -0.3;
    this.world.hooks.onToast?.("🛒 Aravacha olindi. Istalgan mahsulotga qarab E — bitta dona aravachaga, Q — oxirgisini qaytarish. Keyin kassaga boring");
    this._changed();
  }

  /** Aravachani joyiga qaytarish (ichidagilar javonga qaytadi) */
  drop(msg) {
    this.token++;
    for (const f of this.flights) f.mesh.removeFromParent();
    this.flights = [];
    if (this.scan) for (const it of this.scan.items) it.mesh.removeFromParent();
    this.scan = null;
    this.scanned = [];
    if (this.cart) {
      this.cart.group.removeFromParent();
      const row = this.corral.reduce((a, b) => (b.n < a.n ? b : a));
      this._corralSet(row, Math.min(CORRAL_N, row.n + 1));
    }
    this.cart = null;
    this.stage = 'shop';
    this.busy = false;
    if (msg) this.world.hooks.onToast?.(msg);
    this._changed();
  }

  _placeCart(k) {
    const g = this.cart.group;
    const st = this.world.street;
    const px = this.pos.x,
      pz = this.pos.z;
    const diff = angDiff(st.yaw + Math.PI, this.cartYaw);
    let next = this.cartYaw + diff * k;
    // burilganda aravacha javonga kirib ketmasin: tegadigan bo'lsa — tegmaydigan eng katta burchakkacha
    if (!this._cartFree(px, pz, next) && this._cartFree(px, pz, this.cartYaw)) {
      let lo = 0,
        hi = 1;
      for (let i = 0; i < 6; i++) {
        const mid = (lo + hi) / 2;
        if (this._cartFree(px, pz, this.cartYaw + diff * k * mid)) lo = mid;
        else hi = mid;
      }
      next = this.cartYaw + diff * k * lo;
    }
    this.cartYaw = next;
    const fx = Math.sin(this.cartYaw),
      fz = Math.cos(this.cartYaw);
    g.position.set(px + fx * CART_D, FY, pz + fz * CART_D);
    g.rotation.y = this.cartYaw;
  }

  /** street.js yurishda so'raydi: o'yinchi (x, z) ga o'ta oladimi */
  blocks(x, z) {
    if (!this.cart || this.busy) return false;
    const [lx] = MARKET.toLocal(x, z);
    // to'lanmagan mahsulot bilan do'kondan chiqib bo'lmaydi
    if (this.cart.items.length && lx > MARKET.area.x2 - 0.5) {
      if (performance.now() - this.warnT > 3500) {
        this.warnT = performance.now();
        this.world.hooks.onToast?.("💳 Aravachada to'lanmagan mahsulot bor — avval kassada to'lang (yoki Q bilan javonga qaytaring)");
      }
      return true;
    }
    return !this._cartFree(x, z, this.cartYaw) && this._cartFree(this.pos.x, this.pos.z, this.cartYaw);
  }

  // ─────────── mahsulot tanlash ───────────
  /** O'yinchi qarab turgan mahsulot bo'limi: nigoh chizig'i bo'lim yuzasini kesib o'tgan joy */
  _target() {
    const [px, pz] = this._local();
    const yaw = this.world.street.yaw;
    const fx = -Math.sin(yaw),
      fz = -Math.cos(yaw);
    let best = null,
      bt = 2.3;
    for (const z of MARKET.zones) {
      const dn = fx * z.nx + fz * z.nz; // nigoh yuzaga qarab ketyaptimi
      if (dn > -0.25) continue;
      const t = ((z.x - px) * z.nx + (z.z - pz) * z.nz) / dn;
      if (t < 0.05 || t > bt) continue;
      const hx = px + fx * t,
        hz = pz + fz * t;
      const { tx, tz } = axes(z);
      if (Math.abs((hx - z.x) * tx + (hz - z.z) * tz) > z.w / 2 + 0.02) continue;
      bt = t;
      best = z;
    }
    if (best) return best;
    // nigoh chetroqda bo'lsa — eng yaqin, ko'proq qaralgan bo'lim
    let bs = -Infinity;
    for (const z of MARKET.zones) {
      const { tx, tz } = axes(z);
      const l = THREE.MathUtils.clamp((px - z.x) * tx + (pz - z.z) * tz, -z.w / 2, z.w / 2);
      const qx = z.x + tx * l,
        qz = z.z + tz * l;
      const dx = qx - px,
        dz = qz - pz;
      const d = Math.hypot(dx, dz);
      if (d > 1.8 || d < 0.05) continue;
      if ((px - qx) * z.nx + (pz - qz) * z.nz < 0.15) continue; // bo'limning orqa tomonida
      const cos = (dx * fx + dz * fz) / d;
      if (cos < 0.6) continue;
      const score = cos - d * 0.12;
      if (score > bs) {
        bs = score;
        best = z;
      }
    }
    return best;
  }

  _checkout() {
    const [px, pz] = this._local();
    for (const zc of MARKET.checkouts) if (px > -17.8 && px < -12.4 && Math.abs(pz - (zc - 0.95)) < 0.9) return zc;
    return null;
  }

  _nearCorral() {
    const [px, pz] = this._local();
    const c = MARKET.corral;
    return Math.hypot(px - c.x, pz - c.z) < 2.3;
  }

  pick(zone) {
    if (!this.cart || this.busy) return;
    if (this.cart.items.length >= MAX_ITEMS) {
      this.world.hooks.onToast?.(`🛒 Aravacha to'ldi (${MAX_ITEMS} ta) — kassaga boring`);
      return;
    }
    const d = PROD[zone.id];
    const mesh = productMesh(zone.id);
    const [wx, wz] = MARKET.toWorld(zone.x - zone.nx * 0.15, zone.z - zone.nz * 0.15);
    // mahsulot o'yinchining ko'z balandligiga yaqin tokchadan olinadi
    const lv = zone.levels ? zone.levels.reduce((a, b) => (Math.abs(b - 1.05) < Math.abs(a - 1.05) ? b : a)) : FY + 0.95;
    const from = new THREE.Vector3(wx, lv + 0.02, wz);
    mesh.position.copy(from);
    mesh.rotation.y = Math.atan2(zone.nx, zone.nz);
    this.world.scene.add(mesh);
    // aravachadagi eng past katak
    const H = this.cart.heights;
    let si = 0;
    for (let i = 1; i < H.length; i++) if (H[i] < H[si] - 0.01) si = i;
    const [sx, sz] = SLOTS[si];
    const local = new THREE.Vector3(sx + (Math.random() - 0.5) * 0.04, 0.452 + H[si], sz + (Math.random() - 0.5) * 0.04);
    H[si] += d.h + 0.004;
    const item = { id: zone.id, mesh, slot: si, h: d.h + 0.004, zone };
    this.cart.items.push(item);
    this.flights.push({ mesh, from, local, t: 0, dur: 0.42, item, ry: (Math.random() - 0.5) * 0.5 });
    this._changed();
  }

  removeLast() {
    if (!this.cart || this.busy || !this.cart.items.length) return false;
    const it = this.cart.items.pop();
    this.cart.heights[it.slot] = Math.max(0, this.cart.heights[it.slot] - it.h);
    this.flights = this.flights.filter((f) => f.item !== it);
    const z = it.zone;
    const [wx, wz] = MARKET.toWorld(z.x - z.nx * 0.2, z.z - z.nz * 0.2);
    const from = new THREE.Vector3();
    it.mesh.getWorldPosition(from);
    this.world.scene.attach(it.mesh);
    this.flights.push({ mesh: it.mesh, from, to: new THREE.Vector3(wx, FY + 1.0, wz), t: 0, dur: 0.35, back: true });
    this.world.hooks.onToast?.(`↩ ${FOODS[it.id].emoji} ${FOODS[it.id].name} javonga qaytarildi`);
    this._changed();
    return true;
  }

  // ─────────── kassa ───────────
  _startCheckout(zc) {
    const st = this.world.street;
    this.stage = 'scan';
    this.busy = true;
    this.scanned = [];
    const lane = zc - 0.95;
    const [tx, tz] = MARKET.toWorld(-13.55, lane);
    const [cx, cz] = MARKET.toWorld(-15.35, lane);
    // uchib ketayotganlari darhol aravachadagi joyiga tushadi
    for (const f of this.flights.filter((q) => q.item)) {
      this.cart.group.add(f.mesh);
      f.mesh.position.copy(f.local);
      f.mesh.rotation.set(0, f.ry, 0);
    }
    this.flights = this.flights.filter((f) => !f.item);
    this.scan = {
      zc,
      t: 0,
      next: 0.9,
      queue: [...this.cart.items],
      items: [],
      from: { x: this.pos.x, z: this.pos.z, yaw: st.yaw, pitch: st.pitch },
      to: { x: tx, z: tz, yaw: Math.PI, pitch: -0.46 },
      cartTo: { x: cx, z: cz, yaw: Math.PI / 2 },
      cartFrom: { x: this.cart.group.position.x, z: this.cart.group.position.z, yaw: this.cartYaw },
      done: 0,
      wait: 0,
    };
    this.world.hooks.onToast?.('🧾 Kassir mahsulotlarni skanerlayapti…');
    this._changed();
  }

  _updateScan(dt) {
    const S = this.scan;
    const st = this.world.street;
    S.t += dt;
    // o'yinchi kassa oldiga, aravacha yon tomonga o'tadi
    if (S.t < 0.9) {
      const k = ease(Math.min(1, S.t / 0.8));
      st.pos.x = S.from.x + (S.to.x - S.from.x) * k;
      st.pos.z = S.from.z + (S.to.z - S.from.z) * k;
      st.yaw = S.from.yaw + angDiff(S.to.yaw, S.from.yaw) * k;
      st.pitch = S.from.pitch + (S.to.pitch - S.from.pitch) * k;
      const g = this.cart.group;
      g.position.x = S.cartFrom.x + (S.cartTo.x - S.cartFrom.x) * k;
      g.position.z = S.cartFrom.z + (S.cartTo.z - S.cartFrom.z) * k;
      g.rotation.y = this.cartYaw = S.cartFrom.yaw + angDiff(S.cartTo.yaw, S.cartFrom.yaw) * k;
    }
    // navbatdagi mahsulot aravachadan lentaga
    S.next -= dt;
    if (S.next <= 0 && S.queue.length) {
      S.next = 0.5;
      const it = S.queue.pop();
      const from = new THREE.Vector3();
      it.mesh.getWorldPosition(from);
      this.world.scene.attach(it.mesh);
      it.lane = { t: 0, from, z: S.zc - 0.05 + (Math.random() - 0.5) * 0.16, x: -14.1, scanned: false, ry: it.mesh.rotation.y };
      S.items.push(it);
    }
    const beltY = FY + 0.882;
    for (const it of S.items) {
      const L = it.lane;
      L.t += dt;
      if (L.t < 0.35) {
        // aravachadan lenta boshiga uchib tushadi
        const k = ease(L.t / 0.35);
        const [wx, wz] = MARKET.toWorld(L.x, L.z);
        it.mesh.position.set(L.from.x + (wx - L.from.x) * k, L.from.y + (beltY - L.from.y) * k + Math.sin(Math.PI * k) * 0.25, L.from.z + (wz - L.from.z) * k);
        it.mesh.rotation.y = L.ry + angDiff(0, L.ry) * k;
        continue;
      }
      // lenta bo'ylab skanerga, keyin qadoqlash joyiga
      if (L.x < -12.45) L.x = Math.min(-12.45, L.x + 0.95 * dt);
      else if (!L.bag) {
        L.bag = true;
        L.bx = -11.95 + (Math.random() - 0.5) * 0.4;
        L.bz = S.zc + (Math.random() - 0.5) * 0.4;
        L.bt = 0;
      }
      if (!L.scanned && L.x >= -13.0) {
        L.scanned = true;
        this.scanned.push(it.id);
        this.world.street.audio?.scanBeep();
        this._changed();
      }
      if (L.bag) {
        L.bt += dt;
        const k = ease(Math.min(1, L.bt / 0.4));
        const [ax, az] = MARKET.toWorld(L.x, L.z);
        const [bx, bz] = MARKET.toWorld(L.bx, L.bz);
        it.mesh.position.set(ax + (bx - ax) * k, beltY + 0.005 + Math.sin(Math.PI * k) * 0.08, az + (bz - az) * k);
        if (k >= 1 && !L.done) {
          L.done = true;
          S.done++;
        }
      } else {
        const [wx, wz] = MARKET.toWorld(L.x, L.z);
        it.mesh.position.set(wx, beltY, wz);
      }
    }
    // hammasi skanerlandi — chek va to'lov
    if (!S.queue.length && S.done >= S.items.length && S.items.length) {
      S.wait += dt;
      if (S.wait > 0.5 && this.stage === 'scan') this._pay();
    }
  }

  async _pay() {
    this.stage = 'pay';
    this._changed();
    const tok = this.token;
    const counts = {};
    for (const id of this.scanned) counts[id] = (counts[id] || 0) + 1;
    const items = Object.entries(counts).map(([id, qty]) => ({ id, qty }));
    let ok = false;
    try {
      ok = await (this.world.hooks.onMarketPay?.({ items, total: this.total() }) ?? false);
    } catch {
      ok = false;
    }
    if (tok !== this.token || !this.cart) return; // o'yinchi ko'chadan chiqib ketgan
    if (ok) {
      // xarid qadoqlandi — aravacha joyiga qaytadi
      this.world.street.audio?.chime();
      this.drop();
      return;
    }
    // to'lanmadi — mahsulotlar aravachaga qaytadi
    const S = this.scan;
    this.cart.heights = SLOTS.map(() => 0);
    for (const it of S.items) {
      const H = this.cart.heights;
      let si = 0;
      for (let i = 1; i < H.length; i++) if (H[i] < H[si] - 0.01) si = i;
      it.slot = si;
      this.cart.group.attach(it.mesh);
      it.mesh.position.set(SLOTS[si][0], 0.452 + H[si], SLOTS[si][1]);
      it.mesh.rotation.set(0, (Math.random() - 0.5) * 0.5, 0);
      H[si] += it.h;
      delete it.lane;
    }
    this.cart.items = [...S.items].reverse();
    this.scan = null;
    this.scanned = [];
    this.stage = 'shop';
    this.busy = false;
    this._changed();
  }

  // ─────────── street.js bilan aloqa ───────────
  prompt() {
    if (!this.world.street.active || this.world.street.driving || !this.inMarket()) return null;
    if (this.stage === 'scan') return '🧾 Kassir mahsulotlarni skanerlayapti…';
    if (this.stage === 'pay') return "💳 Chekni tekshirib to'lang";
    if (this.cart?.items.length && this._checkout() != null) return `E — 💳 Kassa: mahsulotlarni lentaga qo'yish (${this.cart.items.length} ta · $${this.total()})`;
    const z = this._target();
    if (z) {
      const it = FOODS[z.id];
      return this.cart ? `E — ${it.emoji} ${it.name} · $${it.price} → aravachaga (1 dona)` : `${it.emoji} ${it.name} · $${it.price} — avval kirish yonidan aravacha oling`;
    }
    if (this._nearCorral()) return this.cart ? (this.cart.items.length ? null : 'E — 🛒 aravachani joyiga qaytarish') : 'E — 🛒 aravacha olish';
    return this.cart ? null : '🛒 Xarid uchun kirish yonidagi aravachani oling';
  }

  /** E bosildi: supermarket ichida bo'lsa — true (boshqa amal bajarilmaydi) */
  interact() {
    if (!this.inMarket()) return false;
    if (this.busy) return true;
    if (this.cart?.items.length) {
      const zc = this._checkout();
      if (zc != null) {
        this._startCheckout(zc);
        return true;
      }
    }
    const z = this._target();
    if (z) {
      if (this.cart) this.pick(z);
      else this.world.hooks.onToast?.('🛒 Avval aravacha oling — ular kirish yonida turibdi');
      return true;
    }
    if (this._nearCorral()) {
      if (!this.cart) this.takeCart();
      else if (!this.cart.items.length) this.drop('🛒 Aravacha joyiga qaytarildi');
      return true;
    }
    return true;
  }

  state() {
    if (!this.cart && this.stage === 'shop') return null;
    const group = (ids) => {
      const m = new Map();
      for (const id of ids) m.set(id, (m.get(id) || 0) + 1);
      return [...m].map(([id, qty]) => ({ id, qty, name: FOODS[id].name, emoji: FOODS[id].emoji, price: FOODS[id].price }));
    };
    const ids = this.cart ? this.cart.items.map((i) => i.id) : [];
    return {
      cart: !!this.cart,
      stage: this.stage,
      count: ids.length,
      total: this.total(),
      items: group(ids),
      scanned: this.stage === 'shop' ? [] : this.scanned.map((id) => ({ id, name: FOODS[id].name, emoji: FOODS[id].emoji, price: FOODS[id].price })),
      scanTotal: this.scanned.reduce((s, id) => s + FOODS[id].price, 0),
    };
  }

  /** City Mall ichida yurganda — ship chiroqlari (eng yaqin 3 tasi) va yumshoq umumiy yorug'lik; tunda kuchliroq */
  lights(pos, night = 0) {
    const mall = this.world.mall;
    if (!pos || !mall?.inside(pos.x, pos.z)) return null;
    const [lx, lz] = MARKET.toLocal(pos.x, pos.z);
    const gx = Math.round((lx + 1.5) / 5) * 5 - 1.5,
      gz = Math.round((lz - 0.5) / 5) * 5 + 0.5;
    const spots = [
      [gx, gz],
      [gx + (lx > gx ? 5 : -5), gz],
      [gx, gz + (lz > gz ? 5 : -5)],
    ].map(([x, z]) => {
      const [wx, wz] = MARKET.toWorld(x, z);
      return new THREE.Vector3(wx, FY + 5.4, wz);
    });
    return { spots, power: 7 + night * 14, dist: 14, ambient: 0.5 + night * 0.55 };
  }

  _changed() {
    this.world.street?.emit();
  }

  update(dt, cam) {
    // javondagi minglab mahsulot faqat yaqinda chiziladi
    const near = !cam || cam.distanceTo(this.center) < 75;
    if (this.group.visible !== near) this.group.visible = near;
    const st = this.world.street;
    if (!st?.active || st.driving) {
      if (this.cart) this.drop();
      return;
    }
    const inside = this.inMarket();
    if (inside && !this.hinted && !this.cart) {
      this.hinted = true;
      this.world.hooks.onToast?.("🛒 SENSEY MARKET: kirish yonidagi aravachani oling (E), istalgan mahsulotni tanlang va kassada to'lang");
    }
    if (!this.cart) return;
    // bo'sh aravacha bilan do'kondan chiqildi — o'zi joyiga qaytadi
    if (!inside && !this.cart.items.length && !this.busy) return this.drop('🛒 Aravacha joyiga qaytarildi');
    if (this.scan) this._updateScan(dt);
    else this._placeCart(Math.min(1, dt * 9));
    // uchayotgan mahsulotlar
    for (const f of [...this.flights]) {
      f.t += dt;
      const k = ease(Math.min(1, f.t / f.dur));
      if (f.back) {
        f.mesh.position.lerpVectors(f.from, f.to, k);
        f.mesh.position.y += Math.sin(Math.PI * k) * 0.25;
        f.mesh.scale.setScalar(1 - k * 0.6);
        if (k >= 1) {
          f.mesh.removeFromParent();
          this.flights.splice(this.flights.indexOf(f), 1);
        }
        continue;
      }
      const to = this.cart.group.localToWorld(this._v.copy(f.local));
      f.mesh.position.lerpVectors(f.from, to, k);
      f.mesh.position.y += Math.sin(Math.PI * k) * 0.35;
      if (k >= 1) {
        this.cart.group.add(f.mesh);
        f.mesh.position.copy(f.local);
        f.mesh.rotation.set(0, f.ry, 0);
        this.flights.splice(this.flights.indexOf(f), 1);
        st.audio?.thud();
      }
    }
  }
}
