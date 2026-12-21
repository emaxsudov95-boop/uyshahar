// Ko'ldagi qayiqlar va suvdagi dachalar.
// Pirs yonidagi SENSEY BOATS kioskida qayiq sotib olinadi (abadiy sizniki) yoki bir martaga ijaraga olinadi:
// gidrotsikl, kater yoki yaxta. Qayiq to'lqinda chayqaladi, tezlashganda burni ko'tariladi, burilganda yonboshga
// egiladi, orqasida ko'pikli iz qoladi. Ko'l o'rtasida — ustunlar ustidagi dachalar: qayiqni bog'lab, terassada
// shezlongda dam olish mumkin. Qirg'oq, pirs yoki dacha yonida E bosib tushiladi; qayiq o'sha joyda kutib turadi.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { matVariant } from './materials.js';
import { BEACH, BRIDGE, FAR_SHORE, LAKE_Y, PIER, SHORE_Z, WORLD, bridgeDeck, bridgeX } from './layout.js';
import { BOATS } from '../../../backend/game/rules.js';
import { makePlayerAvatar } from './carDoor.js';
import { poseAvatar, rigAvatar } from './avatarPose.js';

/** SENSEY BOATS kioski (qumda, pirsning sharq tomonida) */
export const KIOSK = { x: PIER.x + 7.5, z: FAR_SHORE + 5 };
/** Yangi qayiq shu yerda — pirs yonida, suvda paydo bo'ladi */
const LAUNCH = { x: PIER.x + 6, z: PIER.z1 + 14, ry: Math.PI };

/** Suvdagi dachalar: deck — terassa sathi, dock — qayiq bog'lanadigan joy (deck'ning janubida) */
const DECK_Y = LAKE_Y + 1.15;
export const DACHAS = [0, 1, 2, 3, 4].map((i) => {
  const x = BEACH.x1 + 34 + i * 62,
    z = FAR_SHORE - 78 - (i % 2) * 14;
  return { i, x, z, w: 15, d: 11, x1: x - 7.5, x2: x + 7.5, z1: z - 5.5, z2: z + 5.5, dock: { x: x + 3.5, z: z - 5.5 - 6 } };
});
/** Dacha qayig'i bog'lanadigan ko'prikcha (deck'dan janubga 6 m) */
const dockRect = (D) => ({ x1: D.dock.x - 1.1, x2: D.dock.x + 1.1, z1: D.dock.z, z2: D.z1 + 0.1 });
const inRect = (r, x, z, m = 0) => x > r.x1 - m && x < r.x2 + m && z > r.z1 - m && z < r.z2 + m;

/** O'yinchi dacha terassasida yoki ko'prikchasidami — shu joydagi pol sathi (aks holda null) */
export function dachaFloor(x, z) {
  for (const D of DACHAS) if (inRect(D, x, z) || inRect(dockRect(D), x, z)) return DECK_Y;
  return null;
}

// har bir qayiq turi: o'lchami, rangi, haydovchi o'rni, kamera masofasi
const KINDS = {
  jet: { L: 3.2, W: 1.15, H: 0.55, color: 0xf2f2f0, stripe: 0xff5a1f, seat: [0, 0.62, -0.25], cam: 6.2, camY: 2.3, acc: 9, turn: 1.7, lean: 0.32 },
  kater: { L: 6.4, W: 2.3, H: 0.95, color: 0xf6f5f1, stripe: 0x1f6fd1, seat: [-0.45, 0.72, -0.4], cam: 10, camY: 3.4, acc: 6.5, turn: 1.15, lean: 0.16 },
  yacht: { L: 11.5, W: 3.8, H: 1.5, color: 0xfbfbf8, stripe: 0x14233a, seat: [-0.8, 2.25, -0.6], cam: 16, camY: 5.6, acc: 3.6, turn: 0.72, lean: 0.08 },
};

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

// ─────────────────────────── qayiq modeli ───────────────────────────
/** V shaklidagi korpus: ustki konturi (o'tkir burun, to'mtoq quyruq) pastga qarab torayadi */
function hullGeo(L, W, H) {
  const sh = new THREE.Shape();
  const n = 14;
  // ustki kontur: quyruq (−L/2) dan burun (+L/2) gacha chap tomon, keyin o'ng tomon
  const half = (t) => (W / 2) * (t < 0.55 ? 1 - 0.08 * (0.55 - t) : Math.cos(((t - 0.55) / 0.45) * Math.PI * 0.5) ** 0.75);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    sh.lineTo(-half(t) + 0, -L / 2 + t * L);
  }
  for (let i = n; i >= 0; i--) {
    const t = i / n;
    sh.lineTo(half(t), -L / 2 + t * L);
  }
  const g = new THREE.ExtrudeGeometry(sh, { depth: H, bevelEnabled: false, curveSegments: 1 });
  g.rotateX(-Math.PI / 2); // shakl XZ tekisligida, balandlik +Y bo'ylab; burun −Z ga qaradi
  g.rotateY(Math.PI); // burun +Z ga (oldinga)
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < H * 0.5) {
      // tubi: torayadi (V korpus), burun tomonda yuqoriga ko'tariladi
      const k = 1 - y / (H * 0.5);
      const zt = (p.getZ(i) + L / 2) / L; // 0 quyruq … 1 burun
      p.setX(i, p.getX(i) * (1 - 0.82 * k));
      p.setY(i, y + k * zt * zt * H * 0.45);
    }
  }
  g.computeVertexNormals();
  return g;
}

function makeBoat(kind) {
  const K = KINDS[kind];
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: K.color, roughness: 0.28, metalness: 0.05 });
  const stripe = new THREE.MeshStandardMaterial({ color: K.stripe, roughness: 0.35 });
  const teak = new THREE.MeshStandardMaterial({ color: 0xa8774b, roughness: 0.62 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.5, metalness: 0.3 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fc4d8, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
  const seatM = new THREE.MeshStandardMaterial({ color: 0xece7dc, roughness: 0.7 });
  const hull = new THREE.Mesh(hullGeo(K.L, K.W, K.H), white);
  hull.position.y = -K.H * 0.42;
  g.add(hull);
  // yon chiziq (suv chizig'i ustida)
  const band = new THREE.Mesh(hullGeo(K.L * 1.003, K.W * 1.012, K.H * 0.16), stripe);
  band.position.y = -K.H * 0.42 + K.H * 0.55;
  g.add(band);
  const box = (m, w, h, d, x, y, z, rx = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.rotation.x = rx;
    g.add(b);
    return b;
  };
  const top = K.H * 0.58;
  if (kind === 'jet') {
    // gidrotsikl: o'rindiq, rul, orqa platforma
    box(dark, 0.42, 0.2, 1.3, 0, top + 0.1, -0.35);
    box(stripe, 0.6, 0.28, 0.9, 0, top + 0.05, 0.75, -0.25);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 8), dark);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, top + 0.48, 0.45);
    g.add(bar);
    box(dark, 0.08, 0.35, 0.08, 0, top + 0.3, 0.5, -0.4);
  } else {
    // pastki pol (tik), o'rindiqlar, old oyna, rul, motor
    box(teak, K.W * 0.78, 0.04, K.L * 0.62, 0, top - 0.02, -K.L * 0.08);
    const rows = kind === 'yacht' ? [-0.38, -0.22] : [-0.3, -0.06];
    for (const r of rows) box(seatM, K.W * 0.7, 0.32, 0.55, 0, top + 0.16, K.L * r);
    box(seatM, 0.6, 0.38, 0.6, K.seat[0], top + 0.19, K.seat[2] * (kind === 'yacht' ? 1 : 1) + 0.05);
    const ws = new THREE.Mesh(new THREE.CylinderGeometry(K.W * 0.46, K.W * 0.46, 0.5, 20, 1, true, -0.9, 1.8), glass);
    ws.position.set(0, top + 0.42, K.L * 0.08);
    ws.scale.set(1, 1, 0.55);
    g.add(ws);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 6, 18), dark);
    wheel.position.set(K.seat[0], top + 0.62, K.seat[2] + 0.55);
    wheel.rotation.x = -0.9;
    g.add(wheel);
    box(dark, K.W * 0.22, 0.35, 0.3, K.seat[0], top + 0.3, K.seat[2] + 0.62);
    if (kind === 'yacht') {
      // ikkinchi qavat: kabina va tepa ko'prik (haydovchi tepada)
      box(white, K.W * 0.82, 1.25, K.L * 0.42, 0, top + 0.62, -K.L * 0.04);
      const win = new THREE.MeshStandardMaterial({ color: 0x1c2833, roughness: 0.08, metalness: 0.6 });
      for (const s of [-1, 1]) box(win, 0.02, 0.42, K.L * 0.34, s * K.W * 0.411, top + 0.85, -K.L * 0.04);
      box(win, K.W * 0.7, 0.42, 0.02, 0, top + 0.85, K.L * 0.17);
      box(teak, K.W * 0.86, 0.06, K.L * 0.46, 0, top + 1.28, -K.L * 0.06);
      box(white, K.W * 0.7, 0.05, K.L * 0.3, 0, top + 2.4, -K.L * 0.1);
      for (const sx of [-1, 1]) for (const sz of [-0.22, 0.02]) box(dark, 0.05, 1.1, 0.05, sx * K.W * 0.33, top + 1.85, K.L * sz);
      box(seatM, 0.7, 0.35, 0.6, K.seat[0], K.seat[1] - 0.18, K.seat[2]);
    } else {
      // qayiq orqasidagi motor
      box(dark, 0.42, 0.75, 0.45, 0, top + 0.05, -K.L / 2 - 0.12);
      box(stripe, 0.44, 0.2, 0.47, 0, top + 0.42, -K.L / 2 - 0.12);
    }
    // burun panjarasi
    for (const s of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, K.L * 0.28, 6), dark);
      r.rotation.x = Math.PI / 2;
      r.position.set(s * K.W * 0.32, top + 0.32, K.L * 0.3);
      g.add(r);
    }
  }
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = o.material !== glass;
      o.receiveShadow = true;
    }
  });
  return g;
}

// ─────────────────────────── ko'pikli iz ───────────────────────────
class Wake {
  constructor(n = 48) {
    this.n = n;
    this.pts = [];
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 2 * 3);
    this.a = new Float32Array(n * 2);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aA', new THREE.BufferAttribute(this.a, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < n - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        vertexShader: `attribute float aA; varying float vA; varying float vS;
          void main(){ vA = aA; vS = float(gl_VertexID % 2); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `varying float vA; varying float vS;
          void main(){ float e = abs(vS * 2.0 - 1.0); float edge = smoothstep(0.55, 0.95, e) + 0.25 * (1.0 - smoothstep(0.0, 0.35, e)); gl_FragColor = vec4(0.93, 0.97, 1.0, vA * edge * (1.0 - smoothstep(0.92, 1.0, e))); }`,
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }
  /** x,z — qayiq quyrug'i, ry — yo'nalish, w — iz kengligi, k — ko'pik kuchi (tezlikka bog'liq) */
  update(dt, x, z, ry, w, k) {
    const P = this.pts;
    for (const p of P) p.age += dt;
    const last = P[0];
    if (k > 0.05 && (!last || Math.hypot(last.x - x, last.z - z) > 0.9)) P.unshift({ x, z, ry, w, k, age: 0 });
    while (P.length > this.n || (P.length && P[P.length - 1].age > 7)) P.pop();
    this.mesh.visible = P.length > 1;
    if (!this.mesh.visible) return;
    for (let i = 0; i < this.n; i++) {
      const p = P[Math.min(i, P.length - 1)];
      const spread = p.w * (1 + p.age * 0.9);
      const cx = Math.cos(p.ry),
        cz = -Math.sin(p.ry);
      const y = LAKE_Y + 0.03;
      this.pos.set([p.x - cx * spread, y, p.z - cz * spread, p.x + cx * spread, y, p.z + cz * spread], i * 6);
      const a = i < P.length ? p.k * Math.max(0, 1 - p.age / 5) ** 2 * (i === 0 ? 0 : 1) : 0;
      this.a[i * 2] = this.a[i * 2 + 1] = a * 0.42;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.aA.needsUpdate = true;
  }
}

// ─────────────────────────── kiosk va dachalar (qo'zg'almas) ───────────────────────────
function signMat(text, bg, fg = '#fff') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 128);
  g.fillStyle = fg;
  g.font = '800 62px Manrope, "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 68, 480);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35, roughness: 0.7 });
  m.userData.ownUV = true;
  return m;
}

function buildStatic(boxes) {
  const b = new Builder();
  const M = {
    wood: matVariant('deckWood', 0xa98059),
    woodDark: matVariant('deckWood', 0x6f5236),
    white: matVariant('trimWhite', 0xf4f2ec),
    blue: matVariant('trimWhite', 0x1f6fd1),
    roof: matVariant('trimWhite', 0x2d5a7b, { roughness: 0.6 }),
    roofRed: matVariant('trimWhite', 0x9a3b2a, { roughness: 0.7 }),
    pole: matVariant('trimWhite', 0xdfe2e5, { roughness: 0.3, metalness: 0.6 }),
    glass: matVariant('trimWhite', 0x24323d, { roughness: 0.08, metalness: 0.6 }),
    cushion: matVariant('trimWhite', 0x2a7fd4, { roughness: 0.95 }),
    stilt: matVariant('trunk', 0x5f4a35),
  };
  const block = (x1, x2, z1, z2) => boxes.push({ x1, x2, z1, z2 });
  // ── SENSEY BOATS kioski ──
  const { x, z } = KIOSK;
  b.box(M.wood, 4.2, 0.12, 3.2, x, 0.08, z);
  b.box(M.white, 4.0, 2.4, 0.12, x, 1.3, z + 1.5);
  for (const s of [-1, 1]) b.box(M.white, 0.12, 2.4, 3.0, x + s * 1.95, 1.3, z);
  b.box(M.blue, 4.0, 1.0, 0.12, x, 0.62, z - 1.5);
  b.box(M.wood, 4.1, 0.08, 0.5, x, 1.15, z - 1.4);
  b.box(M.roof, 4.8, 0.14, 3.9, x, 2.6, z - 0.1);
  b.plane(signMat('SENSEY BOATS', '#1f6fd1'), 3.6, 0.9, x, 3.15, z - 1.56, { ry: Math.PI });
  b.box(M.white, 3.8, 1.0, 0.08, x, 3.15, z - 1.5);
  block(x - 2.1, x + 2.1, z - 1.6, z + 1.6);
  // qumdagi namoyish gidrotsikllari uchun taglik
  for (const s of [-1, 1]) b.box(M.woodDark, 1.4, 0.1, 3.4, x + s * 4.2, 0.1, z - 0.5);

  // ── suvdagi dachalar ──
  for (const D of DACHAS) {
    const { x: cx, z: cz } = D;
    b.push(cx, 0, cz);
    // ustunlar
    for (let sx = -7; sx <= 7; sx += 3.5) for (const sz of [-5, 0, 5]) b.cyl(M.stilt, 0.16, 0.18, 4, sx, DECK_Y - 2.1, sz, 8);
    // terassa
    b.box(M.wood, D.w, 0.16, D.d, 0, DECK_Y - 0.08, 0);
    for (let k = -7.2; k < 7.5; k += 0.5) b.box(M.woodDark, 0.02, 0.01, D.d - 0.1, k, DECK_Y + 0.005, 0);
    // uycha (orqa tomonda — shimolda), eshik va derazalar terassaga qaraydi
    b.box(M.white, 8, 3, 4.6, 0.5, DECK_Y + 1.5, 2.9);
    b.box(M.glass, 1.0, 2.0, 0.04, -1.2, DECK_Y + 1.0, 0.58);
    for (const wx of [1.6, 3.4]) b.box(M.glass, 1.2, 1.1, 0.04, wx, DECK_Y + 1.7, 0.58);
    b.box(M.glass, 1.4, 1.1, 0.04, -2.9, DECK_Y + 1.7, 0.58);
    // ikki nishabli tom
    for (const s of [-1, 1])
      b.box(D.i % 2 ? M.roofRed : M.roof, 8.8, 0.14, 3.0, 0.5, DECK_Y + 3.55, 2.9 + s * 1.25, 0, { rx: s * 0.55 });
    // panjara (ko'prikcha joyida ochiq)
    const rail = (x1, z1, x2, z2) => {
      const L = Math.hypot(x2 - x1, z2 - z1);
      b.box(M.white, x1 === x2 ? 0.07 : L, 0.07, x1 === x2 ? L : 0.07, (x1 + x2) / 2, DECK_Y + 1.0, (z1 + z2) / 2);
      for (let t = 0; t <= L; t += 1.5) b.box(M.white, 0.06, 1.0, 0.06, x1 + ((x2 - x1) * t) / L, DECK_Y + 0.5, z1 + ((z2 - z1) * t) / L);
    };
    rail(-7.4, -5.4, 2.3, -5.4);
    rail(4.7, -5.4, 7.4, -5.4);
    rail(-7.4, -5.4, -7.4, 5.4);
    rail(7.4, -5.4, 7.4, 5.4);
    // ikki shezlong va soyabon
    for (const lx of [-5.2, -3.6]) {
      b.box(M.white, 0.66, 0.05, 1.9, lx, DECK_Y + 0.35, -2.6);
      b.box(M.cushion, 0.6, 0.06, 1.1, lx, DECK_Y + 0.4, -3.0);
      b.box(M.cushion, 0.6, 0.06, 0.8, lx, DECK_Y + 0.62, -1.95, 0, { rx: -0.6 });
      for (const lz of [-3.4, -1.8]) b.box(M.pole, 0.05, 0.34, 0.05, lx, DECK_Y + 0.17, lz);
    }
    b.cyl(M.pole, 0.03, 0.03, 2.4, -4.4, DECK_Y + 1.2, -1.2, 6);
    b.add(new THREE.CylinderGeometry(0.05, 1.5, 0.42, 8, 1, true), M.blue, { x: -4.4, y: DECK_Y + 2.3, z: -1.2 });
    // stol va stullar
    b.cyl(M.woodDark, 0.5, 0.5, 0.05, 3.2, DECK_Y + 0.75, -2.2, 16);
    b.cyl(M.pole, 0.05, 0.05, 0.72, 3.2, DECK_Y + 0.37, -2.2, 6);
    b.pop();
    // qayiq bog'lanadigan ko'prikcha
    const R = dockRect(D);
    b.box(M.wood, R.x2 - R.x1, 0.14, R.z2 - R.z1, (R.x1 + R.x2) / 2, DECK_Y - 0.07, (R.z1 + R.z2) / 2);
    for (const s of [-1, 1]) b.cyl(M.stilt, 0.12, 0.14, 3, D.dock.x + s * 0.95, DECK_Y - 1.6, D.dock.z + 0.4, 8);
    // to'siqlar: uycha, shezlonglar, stol
    block(D.x - 3.5, D.x + 4.5, D.z + 0.55, D.z + 5.2);
    block(D.x - 5.6, D.x - 3.2, D.z - 3.6, D.z - 1.6);
    block(D.x + 2.6, D.x + 3.8, D.z - 2.8, D.z - 1.6);
  }
  const group = b.build({ name: 'boats-static' });
  return group;
}

// ─────────────────────────── boshqaruvchi ───────────────────────────
export class Boats {
  constructor(world) {
    this.world = world;
    this.boxes = [];
    this.group = buildStatic(this.boxes);
    this.dyn = new THREE.Group();
    this.dyn.name = 'boats';
    this.active = null; // o'yinchi boshqarayotgan qayiq
    this.parked = null; // o'yinchi tushib ketgan qayiq (kutib turadi)
    this.wake = new Wake();
    this.dyn.add(this.wake.mesh);
    // dacha shezlonglari: street.js _lieDown bilan bir xil (yotib dam olish)
    this.beds = [];
    for (const D of DACHAS)
      for (const lx of [-5.2, -3.6]) this.beds.push({ x: D.x + lx, z: D.z - 2.4, taken: null, eye: new THREE.Vector3(D.x + lx, DECK_Y + 1.05, D.z - 1.75), dacha: true });
    // namoyish uchun qumdagi ikki gidrotsikl
    for (const s of [-1, 1]) {
      const m = makeBoat('jet');
      m.position.set(KIOSK.x + s * 4.2, 0.45, KIOSK.z - 0.5);
      m.rotation.y = Math.PI;
      this.dyn.add(m);
    }
    this.t = 0;
  }

  get street() {
    return this.world.street;
  }

  // ─────────── suv va to'siqlar ───────────
  /** Qayiq (r — radius) shu nuqtada tura oladimi: ko'l ichida, ko'prik, pirs, dacha va qirg'oqqa urilmaydi */
  blocked(x, z, r) {
    if (z < SHORE_Z + 3 + r || z > FAR_SHORE - 11 + r * 0.3) return true;
    if (x < WORLD.x1 + 20 || x > WORLD.x2 - 20) return true;
    // ko'prik: baland joyidan ostidan o'tsa bo'ladi, ustunlariga urilmaydi
    const B = BRIDGE;
    if (Math.abs(x - bridgeX(z)) < B.w / 2 + r + 1) {
      if (bridgeDeck(z) < 4.6) return true;
      for (let zz = B.z1 + B.ramp + 20; zz < B.z2 - B.ramp; zz += 36) if (Math.hypot(x - bridgeX(zz), z - zz) < 2.4 + r) return true;
      for (const zp of [B.z1 + 160, B.z2 - 160]) if (Math.abs(z - zp) < 1.6 + r && Math.abs(Math.abs(x - bridgeX(zp)) - (B.w / 2 + 0.9)) < 1.2 + r) return true;
    }
    if (Math.abs(x - PIER.x) < PIER.w / 2 + r + 0.3 && z > PIER.z1 - r - 0.3) return true;
    for (const D of DACHAS) if (inRect(D, x, z, r + 0.3) || inRect(dockRect(D), x, z, r * 0.6)) return true;
    return false;
  }

  /** Piyoda o'yinchi uchun: dacha terassasida yurish (ko'l ustida bo'lsa ham to'siq emas) */
  onDeck(x, z, r = 0) {
    for (const D of DACHAS) if (inRect(D, x, z, -r) || inRect(dockRect(D), x, z, -r * 0.5)) return true;
    return false;
  }

  /** Dacha yonidagi bo'sh shezlong */
  nearBed(pos) {
    if (!pos || pos.y < DECK_Y - 0.3) return null;
    let best = null,
      bd = 1.6;
    for (const bed of this.beds) {
      if (bed.taken) continue;
      const d = Math.hypot(pos.x - bed.x, pos.z - (bed.z - 0.8));
      if (d < bd) {
        bd = d;
        best = bed;
      }
    }
    return best;
  }

  _nearKiosk(pos) {
    return Math.hypot(pos.x - KIOSK.x, pos.z - (KIOSK.z - 2.2)) < 3.2;
  }
  _nearParked(pos) {
    const P = this.parked;
    return P && Math.hypot(pos.x - P.x, pos.z - P.z) < KINDS[P.kind].L * 0.5 + 3;
  }

  /** Piyoda yurganda ko'rsatiladigan maslahat */
  prompt(pos) {
    if (this._nearParked(pos)) return `E — ${BOATS[this.parked.kind].name}ga chiqish`;
    if (this._nearKiosk(pos)) return 'E — SENSEY BOATS: qayiq sotib olish yoki ijaraga olish 🚤';
    if (this.nearBed(pos)) return 'E — dachada shezlongga yotib dam olish 🌅';
    return null;
  }

  /** Piyoda E bosdi: to'xtab turgan qayiqqa chiqish yoki kioskda qayiq tanlash */
  interact(pos) {
    if (this._nearParked(pos)) {
      this.board(this.parked);
      return true;
    }
    if (this._nearKiosk(pos)) {
      this.world.releaseInput?.();
      this.world.hooks.onBoatShop?.();
      return true;
    }
    return false;
  }

  // ─────────── qayiqni suvga tushirish va minish ───────────
  /** Kioskda tanlangan qayiq pirs yonida paydo bo'ladi, o'yinchi darhol unga o'tiradi */
  launch(kind, rented = false) {
    if (!KINDS[kind]) return;
    this._dropParked();
    const st = this.street;
    if (st.driving) st.exitCar();
    if (st.resting) st._standUp();
    const B = { kind, rented, x: LAUNCH.x, z: LAUNCH.z, ry: LAUNCH.ry, speed: 0, yawV: 0, roll: 0, pitch: 0, mesh: makeBoat(kind) };
    // yaxta katta — pirsdan uzoqroqda
    if (kind === 'yacht') B.x += 4;
    this.dyn.add(B.mesh);
    this.board(B);
    this.world.hooks.onToast?.(`${BOATS[kind].emoji} ${BOATS[kind].name} suvda! W — gaz, S — orqaga, A/D — rul, Shift — tezroq. Qirg'oq, pirs yoki dacha yonida E — tushish`);
  }

  board(B) {
    const st = this.street;
    if (this.parked === B) this.parked = null;
    this.active = B;
    B.speed = 0;
    st.boat = B;
    st.swimming = false;
    st.prompt = 'E — qayiqdan tushish (qirg\'oq, pirs yoki dacha yonida)';
    st.world.traffic.pedestrian = null;
    this.camYaw = 0;
    this.camPitch = 0;
    this._cam = null;
    // haydovchi: o'yinchining o'z modeli o'rindiqda
    if (!this.av && this.world.people?.ready) this.av = makePlayerAvatar(this.world.people, st._seed());
    if (this.av) {
      const K = KINDS[B.kind];
      const R = rigAvatar(this.av);
      this.av.sitW = 1;
      this.av.obj.visible = true;
      B.mesh.add(this.av.obj);
      this.av.obj.position.set(K.seat[0], K.seat[1] - (R.hipH || 0.9) * 0.55, K.seat[2]);
      this.av.obj.rotation.set(0, 0, 0);
    }
    this._engine(true);
    st.emit();
  }

  /** E — qayiqdan tushish: yaqin qirg'oq, pirs yoki dacha bo'lsa */
  leave() {
    const B = this.active;
    if (!B) return;
    const st = this.street;
    if (Math.abs(B.speed) > 3) return this.world.hooks.onToast?.('Avval to\'xtang (S)');
    const spot = this._landing(B);
    if (!spot) return this.world.hooks.onToast?.("🚤 Bu yerda tushib bo'lmaydi — qirg'oq, pirs yoki dacha ko'prikchasi yoniga boring");
    this._unseat();
    this.active = null;
    this.parked = B;
    B.speed = 0;
    st.boat = null;
    st.pos.set(spot.x, st.floor(spot.x, spot.z), spot.z);
    st.vy = 0;
    st.yaw = spot.yaw ?? B.ry + Math.PI;
    st.pitch = -0.05;
    st.prompt = null;
    this._engine(false);
    st._place();
    st.emit();
  }

  /** Yaqin tushish joyi: pirs, plyaj sayozligi, dacha ko'prikchasi yoki shahar sohili */
  _landing(B) {
    const st = this.street;
    const ok = (x, z) => !st.blocked(x, z, 0.35);
    // pirs: qayiq yonida
    if (Math.abs(B.x - PIER.x) < 6 && B.z > PIER.z1 - 4) {
      const z = Math.max(PIER.z1 + 0.6, Math.min(FAR_SHORE - 2, B.z));
      const x = PIER.x + Math.sign(B.x - PIER.x) * 0.6;
      if (ok(x, z)) return { x, z, yaw: Math.PI };
    }
    // dacha ko'prikchasi
    for (const D of DACHAS)
      if (Math.hypot(B.x - D.dock.x, B.z - D.dock.z) < 6) return { x: D.dock.x, z: D.dock.z + 0.8, yaw: Math.PI };
    // plyaj: sayoz suvga tushadi (qirg'oqqa qarab)
    if (B.x > BEACH.x1 + 2 && B.x < BEACH.x2 - 2 && B.z > FAR_SHORE - 18) {
      const z = FAR_SHORE - 10;
      if (ok(B.x, z)) return { x: B.x, z, yaw: Math.PI };
    }
    // shahar sohili (sohil bo'yi maydoni)
    if (B.z < SHORE_Z + 9) {
      const z = SHORE_Z - 3.2;
      if (ok(B.x, z)) return { x: B.x, z, yaw: 0 };
    }
    return null;
  }

  _unseat() {
    if (this.av?.obj.parent) this.av.obj.parent.remove(this.av.obj);
  }

  _dropParked() {
    if (!this.parked) return;
    this.dyn.remove(this.parked.mesh);
    this.parked = null;
  }

  /** Ko'chadan chiqildi yoki boshqa qayiq olindi: ijaraga olingani qaytariladi */
  reset() {
    if (this.active) {
      this._unseat();
      this._engine(false);
      this.dyn.remove(this.active.mesh);
      this.active = null;
      this.street.boat = null;
    }
    this._dropParked();
    this.wake.update(0, 0, 0, 0, 0, 0);
  }

  look(dyaw, dpitch) {
    this.camYaw = THREE.MathUtils.clamp((this.camYaw || 0) + dyaw, -2.8, 2.8);
    this.camPitch = THREE.MathUtils.clamp((this.camPitch || 0) + dpitch, -0.5, 0.6);
    this._lookT = 1.6;
  }

  // ─────────── ovoz: motor shovqini (WebAudio, fayl yuklanmaydi) ───────────
  _engine(on) {
    try {
      if (on && this.street.audio && !this.street.audio.enabled) on = false;
      const ac = this.world.audioCtx();
      if (on && !this.snd) {
        const o = ac.createOscillator();
        o.type = 'sawtooth';
        const o2 = ac.createOscillator();
        o2.type = 'square';
        const f = ac.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 420;
        const g = ac.createGain();
        g.gain.value = 0;
        o.connect(f);
        o2.connect(f);
        f.connect(g).connect(ac.destination);
        o.start();
        o2.start();
        this.snd = { o, o2, f, g };
      } else if (!on && this.snd) {
        const s = this.snd;
        this.snd = null;
        s.g.gain.setTargetAtTime(0, ac.currentTime, 0.15);
        setTimeout(() => {
          s.o.stop();
          s.o2.stop();
        }, 700);
      }
    } catch {
      this.snd = null;
    }
  }

  // ─────────── kadr ───────────
  /** Har kadr (world.js): to'xtab turgan qayiq chayqaladi, iz so'nadi */
  update(dt, cam) {
    this.t += dt;
    const P = this.parked;
    if (P) this._float(P, dt);
    if (!this.active) this.wake.update(dt, 0, 0, 0, 0, 0);
    // uzoqdan qaralsa — dinamik qism chizilmaydi
    const near = Math.hypot(cam.x - KIOSK.x, cam.z - (FAR_SHORE - 60)) < 420 || !!this.active;
    this.dyn.visible = near;
  }

  _float(B, dt) {
    const K = KINDS[B.kind];
    const t = this.t;
    const v = Math.abs(B.speed);
    // tezlashganda burun ko'tariladi (planirovka), to'lqinda chayqaladi
    const bowUp = Math.min(0.12, v * 0.006) * (K.L < 4 ? 0.6 : 1);
    B.pitch += (bowUp + Math.sin(t * 1.3 + B.x) * 0.012 - B.pitch) * Math.min(1, dt * 3);
    const y = LAKE_Y + 0.12 + Math.sin(t * 1.1 + B.z * 0.1) * 0.05 + Math.min(0.12, v * 0.006);
    B.mesh.position.set(B.x, y, B.z);
    B.mesh.rotation.set(-B.pitch, B.ry, B.roll + Math.sin(t * 0.9 + B.x) * 0.02, 'YXZ');
  }

  /** O'yinchi qayiqni boshqarmoqda (street.js update dan) */
  drive(dt, inp) {
    const B = this.active;
    if (!B) return;
    const K = KINDS[B.kind];
    const S = BOATS[B.kind];
    const st = this.street;
    const top = S.top / 3.6;
    const k = this.world.keys;
    let throttle = inp.f * (inp.mag || 1);
    const steer = -inp.s;
    const nitro = k.has('shift') ? 1.35 : 1;
    if (throttle > 0) B.speed += K.acc * nitro * throttle * Math.max(0.1, 1 - (B.speed / top) ** 2) * dt;
    else if (throttle < 0) B.speed += (B.speed > 0 ? -K.acc * 1.4 : -K.acc * 0.5) * -throttle * dt;
    // suv qarshiligi: gaz qo'yilsa sekin to'xtaydi
    B.speed -= Math.sign(B.speed) * Math.min(Math.abs(B.speed), (0.6 + Math.abs(B.speed) * 0.09) * dt);
    B.speed = THREE.MathUtils.clamp(B.speed, -top * 0.25, top * (nitro > 1 ? 1.08 : 1));
    // rul: joyida ham sekin buriladi (motor), tezlikda ko'proq; yonboshga egiladi
    const turn = steer * K.turn * (0.25 + Math.min(1, Math.abs(B.speed) / 6) * 0.75) * (B.speed < -0.1 ? -1 : 1);
    B.yawV += (turn - B.yawV) * Math.min(1, dt * 2.5); // suvda inersiya bilan
    B.ry += B.yawV * dt;
    B.roll += (-B.yawV * K.lean * Math.min(1, Math.abs(B.speed) / 8) - B.roll) * Math.min(1, dt * 3);
    // siljish: biroz yon tomonga "sirpanadi"
    const fx = Math.sin(B.ry),
      fz = Math.cos(B.ry);
    const r = K.W * 0.5 + 0.4;
    const nx = B.x + fx * B.speed * dt,
      nz = B.z + fz * B.speed * dt;
    // burun va quyruq ham tekshiriladi (uzun yaxta)
    const free = (x, z) => !this.blocked(x, z, r) && !this.blocked(x + fx * K.L * 0.4, z + fz * K.L * 0.4, r * 0.6) && !this.blocked(x - fx * K.L * 0.4, z - fz * K.L * 0.4, r * 0.6);
    if (free(nx, nz)) {
      B.x = nx;
      B.z = nz;
    } else {
      if (Math.abs(B.speed) > 4) {
        st._splash?.(Math.min(1, Math.abs(B.speed) / 15));
        this.world.hooks.onToast?.('💥 Ehtiyot bo\'ling!');
      }
      B.speed *= -0.25;
    }
    this._float(B, dt);
    // haydovchi: rulni ushlab o'tiradi
    if (this.av) poseAvatar(this.av, dt, 0, { arms: 1, lean: Math.min(0.15, Math.abs(B.speed) * 0.006) });
    // iz: quyruqdan, tezlikka qarab
    const v = Math.abs(B.speed);
    this.wake.update(dt, B.x - fx * K.L * 0.48, B.z - fz * K.L * 0.48, B.ry, K.W * 0.35, Math.min(1, v / 9));
    // motor ovozi
    if (this.snd) {
      const ac = this.world.audioCtx();
      const rpm = 0.25 + Math.min(1, v / top) * 0.75 + Math.max(0, throttle) * 0.12;
      const base = B.kind === 'yacht' ? 38 : B.kind === 'jet' ? 70 : 52;
      this.snd.o.frequency.setTargetAtTime(base * (1 + rpm * 2.2), ac.currentTime, 0.08);
      this.snd.o2.frequency.setTargetAtTime(base * 0.5 * (1 + rpm * 2.2), ac.currentTime, 0.08);
      this.snd.f.frequency.setTargetAtTime(300 + rpm * 900, ac.currentTime, 0.1);
      this.snd.g.gain.setTargetAtTime(0.035 + rpm * 0.05, ac.currentTime, 0.1);
    }
    // kamera: orqada va tepada, sichqoncha bilan aylantiriladi (qo'yib yuborilsa — asta orqaga qaytadi)
    if ((this._lookT = (this._lookT || 0) - dt) <= 0) {
      this.camYaw *= Math.exp(-1.8 * dt);
      this.camPitch *= Math.exp(-1.8 * dt);
    }
    const yaw = B.ry + this.camYaw;
    const dist = K.cam * (1 + Math.min(0.25, v * 0.01));
    const ch = K.camY + this.camPitch * K.cam * 0.6;
    _v.set(B.x - Math.sin(yaw) * dist, LAKE_Y + ch, B.z - Math.cos(yaw) * dist);
    if (!this._cam) this._cam = _v.clone();
    this._cam.lerp(_v, Math.min(1, dt * 6));
    const cam = this.world.camera;
    cam.position.copy(this._cam);
    cam.lookAt(_w.set(B.x + fx * K.L * 0.3, LAKE_Y + K.camY * 0.35, B.z + fz * K.L * 0.3));
    st.pos.set(B.x, LAKE_Y + 0.4, B.z); // do'stlar, xarita va tovushlar uchun o'yinchi joyi
    st.yaw = B.ry + Math.PI;
    this.world.engine.focusShadows(_w.set(B.x, 0, B.z), K.L < 4 ? 30 : 45);
  }

  /** UI uchun: qayiq nomi va tezligi */
  state() {
    const B = this.active;
    return B ? { kind: B.kind, name: BOATS[B.kind].name, emoji: BOATS[B.kind].emoji, speed: Math.round(Math.abs(B.speed) * 3.6) } : null;
  }
}
