// Shahardagi bitta uchastka: uy binosi (alohida obyekt) va hovli (barcha hovlilar bitta umumiy mesh'da).
import * as THREE from 'three';
import { buildShell } from './houseShell.js';
import { makePlan, floorY, FLOOR_H } from './plan.js';
import { PLOT_D, PLOT_W } from './layout.js';
import { makePlotSign } from './city.js';
import { rng } from './textures.js';
import { matVariant } from './materials.js';
import { yardDetails } from './houseDetails.js';

/** Hovlidagi mashina turargohi (lokal: o'ng old burchakda, uy hech qachon bu yerga yetmaydi — eng keng uy ham x < 10.1) */
const PAD = { x1: PLOT_W / 2 - 9.6, x2: PLOT_W / 2 - 2.2, z1: PLOT_D / 2 - 6.6, z2: PLOT_D / 2 - 0.3 };
let padSign = null;
const PAD_BAYS =[PAD.x1 + (PAD.x2 - PAD.x1) / 4, PAD.x1 + (3 * (PAD.x2 - PAD.x1)) / 4];

/** Uyning uchastka ichidagi joylashuvi (lokal koordinatalarda, old tomoni +z) */
export function housePlacement(plan) {
  const gw = plan.garage ? plan.garage.x2 - plan.garage.x1 : 0;
  const total = plan.W + gw;
  return { hx: -total / 2 + plan.W / 2 - 2, hz: PLOT_D / 2 - 7.5 - plan.D / 2 };
}

/** Uy binosi, ko'rinmas bosish qutisi, narx belgisi nuqtasi va hovlidagi mashinalar */
export function buildBuilding(plot, property) {
  const root = new THREE.Group();
  root.name = 'plot' + plot.id;
  root.position.set(plot.x, 0, plot.z);
  root.rotation.y = plot.rot;
  const r = rng(plot.id * 131 + 7);
  const parked = [];

  if (!property) {
    const sign = makePlotSign(`${plot.id}-uchastka`);
    sign.position.set(0, 0, PLOT_D / 2 - 2.5);
    root.add(sign);
    // bo'sh uchastkani bosish uchun (uy qurish rejimi)
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(PLOT_W - 2, 2, PLOT_D - 2), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.y = 1;
    root.add(proxy);
    return { root, building: null, parked, plan: null, empty: true, proxy, pinLocal: new THREE.Vector3(0, 4, PLOT_D / 2 - 2.5) };
  }

  const plan = makePlan(property);
  const { hx, hz } = housePlacement(plan);
  const front = hz + plan.zF;

  if (plan.garage) {
    const g = plan.garage;
    const gx1 = hx + g.x1,
      gx2 = hx + g.x2;
    if (r() < 0.75) parked.push({ x: (gx1 + gx2) / 2 + (g.cars > 1 ? -1.4 : 0), z: front + 3.3, ry: Math.PI });
    const inside = g.cars === 1 ? [(gx1 + gx2) / 2] : [gx1 + 1.75, gx2 - 1.75];
    for (const x of inside) parked.push({ x, z: hz + (g.z1 + g.z2) / 2 + 0.2, ry: 0, garage: true });
  }
  // hovlidagi ochiq turargoh (2 joy, uyning o'ng tomonida — buildLot chizadi)
  const rp = rng(plot.id * 389 + 11);
  for (const x of PAD_BAYS) if (rp() < 0.38) parked.push({ x, z: PAD.z2 - 3.3, ry: Math.PI + (rp() - 0.5) * 0.08 });

  const building = new THREE.Group();
  building.name = 'building';
  building.position.set(hx, 0, hz);
  const shell = buildShell(plan, property, { city: true });
  building.add(shell.group);
  root.add(building);

  const height = floorY(plan.floors - 1) + FLOOR_H + 1.5;
  const gw = plan.garage ? plan.garage.x2 - plan.garage.x1 : 0;
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(plan.W + gw + 1, height, plan.D + 1), new THREE.MeshBasicMaterial({ visible: false }));
  proxy.position.set(hx + gw / 2, height / 2, hz);
  root.add(proxy);

  return {
    root,
    building,
    parked,
    plan,
    proxy,
    garageDoors: shell.garageDoors,
    placement: { hx, hz },
    pinLocal: new THREE.Vector3(hx + gw / 4, height + 1.5, hz),
    empty: false,
  };
}

/**
 * Hovlini umumiy Builder'ga (dunyo koordinatalarida) va daraxtlarni umumiy Trees'ga qo'shadi.
 */
export function buildLot(lot, trees, plot, property, plan) {
  const setKey = 'plot' + plot.id;
  const cos = Math.cos(plot.rot),
    sin = Math.sin(plot.rot);
  const tree = (type, lx, lz, s = 1, y = 0) => trees.add(type, plot.x + lx * cos + lz * sin, plot.z - lx * sin + lz * cos, s, y, setKey);
  const r = rng(plot.id * 977 + 3);
  const hw = PLOT_W / 2,
    hd = PLOT_D / 2;

  lot.push(plot.x, 0, plot.z, plot.rot);
  // to'siqlar (orqa va yon tomonlarda jonli to'siq)
  lot.boxB('hedge', PLOT_W - 1, 1.6, 0.9, 0, 0, -hd + 0.6);
  lot.boxB('hedge', 0.9, 1.4, PLOT_D - 3, -hw + 0.6, 0, -0.5);
  lot.boxB('hedge', 0.9, 1.4, PLOT_D - 3, hw - 0.6, 0, -0.5);

  if (!property || !plan) {
    for (let i = 0; i < 5; i++) tree('round', -hw + 4 + r() * (PLOT_W - 8), -hd + 3 + r() * 8, 0.9);
    lot.boxB('hedge', PLOT_W - 2, 0.7, 0.7, 0, 0, hd - 0.6);
    lot.pop();
    return;
  }

  const { hx, hz } = housePlacement(plan);
  const front = hz + plan.zF;
  const fd = plan.frontDoor;

  // old tomondagi past to'siq (yo'lak va mashina yo'li uchun bo'shliq qoldirib)
  const gaps = [[hx + fd.x - 1.2, hx + fd.x + 1.2], [PAD.x1 - 0.1, PAD.x2 + 0.1]];
  if (plan.garage) gaps.push([hx + plan.garage.x1 - 0.3, hx + plan.garage.x2 + 0.3]);
  gaps.sort((a, b) => a[0] - b[0]);
  let cur = -hw + 0.2;
  for (const [s, e] of gaps) {
    if (s - cur > 0.5) lot.boxB('hedge', s - cur, 0.75, 0.6, (s + cur) / 2, 0, hd - 0.5);
    cur = e;
  }
  if (hw - 0.2 - cur > 0.5) lot.boxB('hedge', hw - 0.2 - cur, 0.75, 0.6, (hw - 0.2 + cur) / 2, 0, hd - 0.5);

  // kirish yo'lagi va bog' chiroqlari
  for (let z = front + 1.2; z < hd - 0.3; z += 1.1) lot.boxB('stoneSlabs', 1.4, 0.05, 0.9, hx + fd.x, 0, z);
  for (let z = front + 2; z < hd - 1; z += 2.6)
    for (const s of [-1, 1]) {
      lot.cyl('lampPole', 0.05, 0.06, 0.6, hx + fd.x + s * 1.1, 0.3, z, 8);
      lot.box('lampHead', 0.09, 0.08, 0.09, hx + fd.x + s * 1.1, 0.62, z);
    }
  lot.boxB('metalBlack', 0.08, 1.0, 0.08, hx + fd.x + 1.7, 0, hd - 0.9);
  lot.boxB('frameBlack', 0.3, 0.25, 0.45, hx + fd.x + 1.7, 1.0, hd - 0.9);

  if (plan.garage) {
    const g = plan.garage;
    const gx1 = hx + g.x1,
      gx2 = hx + g.x2;
    lot.boxB('pavers', gx2 - gx1 + 0.6, 0.05, hd - front, (gx1 + gx2) / 2, 0, (front + hd) / 2);
  }
  for (let x = hx - plan.W / 2 + 0.8; x < hx + fd.x - 1.4; x += 1.6) tree('bush', x, front + 0.9, 0.6);

  yardDetails(lot, plan, { hx, front, hd, id: plot.id });

  // mashinalar uchun ochiq turargoh: plitka, oq chiziqlar, g'ildirak to'xtatgichlar va kichik "P" belgisi
  {
    const { x1, x2, z1, z2 } = PAD;
    const cz = (z1 + z2) / 2;
    lot.boxB('pavers', x2 - x1, 0.05, z2 - z1, (x1 + x2) / 2, 0, cz);
    for (const x of [x1 + 0.08, (x1 + x2) / 2, x2 - 0.08]) lot.box('roadLine', 0.1, 0.012, z2 - z1 - 1.0, x, 0.056, cz + 0.45);
    for (const x of PAD_BAYS) lot.boxB('curb', 1.6, 0.1, 0.18, x, 0.05, z1 + 0.55);
    lot.cyl('metalBlack', 0.035, 0.035, 1.6, x2 + 0.35, 0.8, z1 + 0.4, 8);
    lot.box((padSign ||= matVariant('cabinetWhite', 0x1d5fbf, { roughness: 0.5 })), 0.42, 0.42, 0.03, x2 + 0.35, 1.62, z1 + 0.4);
  }

  // orqa hovli: basseyn yoki terrasa
  const back = hz + plan.zB;
  const yardDepth = back - (-hd + 1.2);
  if (plan.pool && yardDepth > 5) {
    const pw = Math.min(9, plan.W - 2),
      pd = Math.min(3.8, yardDepth - 2.6);
    const cx = hx - 0.5,
      cz = back - 1.3 - pd / 2 - 0.4;
    const dw = pw + 3.2,
      dd = pd + 2.4;
    const top = 0.32;
    lot.boxB('deckWood', dw, top, (dd - pd) / 2, cx, 0, cz - pd / 2 - (dd - pd) / 4);
    lot.boxB('deckWood', dw, top, (dd - pd) / 2 + 0.9, cx, 0, cz + pd / 2 + (dd - pd) / 4 + 0.45);
    lot.boxB('deckWood', (dw - pw) / 2, top, pd, cx - pw / 2 - (dw - pw) / 4, 0, cz);
    lot.boxB('deckWood', (dw - pw) / 2, top, pd, cx + pw / 2 + (dw - pw) / 4, 0, cz);
    lot.flat('poolTile', pw, pd, cx, 0.02, cz);
    lot.box('poolTile', pw, top, 0.04, cx, top / 2, cz - pd / 2 + 0.02);
    lot.box('poolTile', pw, top, 0.04, cx, top / 2, cz + pd / 2 - 0.02);
    lot.box('poolTile', 0.04, top, pd, cx - pw / 2 + 0.02, top / 2, cz);
    lot.box('poolTile', 0.04, top, pd, cx + pw / 2 - 0.02, top / 2, cz);
    lot.flat('poolWater', pw, pd, cx, top - 0.06, cz);
    lot.box('concrete', pw + 0.5, 0.05, 0.25, cx, top + 0.025, cz - pd / 2 - 0.12);
    lot.box('concrete', pw + 0.5, 0.05, 0.25, cx, top + 0.025, cz + pd / 2 + 0.12);
    lot.box('concrete', 0.25, 0.05, pd, cx - pw / 2 - 0.12, top + 0.025, cz);
    lot.box('concrete', 0.25, 0.05, pd, cx + pw / 2 + 0.12, top + 0.025, cz);
    for (let i = 0; i < 2; i++) {
      lot.push(cx - pw / 2 + 1.2 + i * 1.1, top, cz - pd / 2 - 0.95, 0);
      lot.box('trimWhite', 0.7, 0.08, 1.9, 0, 0.3, 0);
      lot.box('fabricWhite', 0.64, 0.08, 1.3, 0, 0.38, 0.28);
      lot.box('fabricWhite', 0.64, 0.08, 0.6, 0, 0.55, -0.6, 0, { rx: -0.6 });
      for (const sx of [-0.3, 0.3]) for (const sz of [-0.8, 0.8]) lot.boxB('trimWhite', 0.04, 0.26, 0.04, sx, 0, sz);
      lot.pop();
    }
    lot.cyl('metalBlack', 0.025, 0.025, 2.4, cx - pw / 2 + 3.4, top + 1.2, cz - pd / 2 - 1.0, 8);
    lot.add(new THREE.ConeGeometry(1.4, 0.5, 8, 1, true), 'fabricWhite', { x: cx - pw / 2 + 3.4, y: top + 2.3, z: cz - pd / 2 - 1.0 });
  } else if (yardDepth > 4) {
    const cx = hx - plan.W / 4,
      cz = back - 2;
    lot.boxB('deckWood', 6, 0.25, 3.6, cx, 0, cz);
    lot.push(cx, 0.25, cz, 0);
    lot.boxB('oak', 1.8, 0.05, 0.9, 0, 0.7, 0);
    for (const sx of [-0.8, 0.8]) for (const sz of [-0.38, 0.38]) lot.boxB('metalBlack', 0.04, 0.7, 0.04, sx, 0, sz);
    for (const sx of [-0.55, 0.55])
      for (const sz of [-0.75, 0.75]) {
        lot.boxB('oak', 0.45, 0.04, 0.45, sx, 0.44, sz);
        lot.boxB('oak', 0.45, 0.45, 0.04, sx, 0.46, sz + (sz > 0 ? 0.2 : -0.2));
      }
    lot.pop();
    tree('bush', cx - 3.6, cz, 0.8);
  }
  lot.pop();

  // hovlidagi daraxtlar
  tree('round', -hw + 3.5, -hd + 3.5, 1.05);
  tree('round', hw - 4, -hd + 4, 0.95);
  const front2 = r() < 0.5 ? 'tall' : 'round'; // (o'ng old burchakda endi turargoh — daraxt yo'q, tasodif ketma-ketligi saqlanadi)
  void front2;
  tree('tall', -hw + 2.5, hd - 3, 0.8);
  if (!plan.garage || hx + plan.garage.x2 < hw - 9) tree('round', hw - 8, 0, 0.9);
}
