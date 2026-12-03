// Shahardagi bitta uchastka: hovli (gazon, yo'lak, to'siq, basseyn, daraxtlar) va uy binosi.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { buildShell } from './houseShell.js';
import { makePlan, floorY, FLOOR_H } from './plan.js';
import { PLOT_D, PLOT_W } from './layout.js';
import { Trees } from './trees.js';
import { makePlotSign } from './city.js';
import { rng } from './textures.js';

/** Uyning uchastka ichidagi joylashuvi (lokal koordinatalarda, old tomoni +z) */
export function housePlacement(plan) {
  const gw = plan.garage ? plan.garage.x2 - plan.garage.x1 : 0;
  const total = plan.W + gw;
  return { hx: -total / 2 + plan.W / 2 - 2, hz: PLOT_D / 2 - 7.5 - plan.D / 2 };
}

export function buildPlot(plot, property) {
  const root = new THREE.Group();
  root.name = 'plot' + plot.id;
  root.position.set(plot.x, 0, plot.z);
  root.rotation.y = plot.rot;
  const lot = new Builder();
  const trees = new Trees();
  const r = rng(plot.id * 131 + 7);
  const parked = [];

  // to'siqlar (orqa va yon tomonlarda jonli to'siq)
  const hw = PLOT_W / 2,
    hd = PLOT_D / 2;
  lot.boxB('hedge', PLOT_W - 1, 1.6, 0.9, 0, 0, -hd + 0.6);
  lot.boxB('hedge', 0.9, 1.4, PLOT_D - 3, -hw + 0.6, 0, -0.5);
  lot.boxB('hedge', 0.9, 1.4, PLOT_D - 3, hw - 0.6, 0, -0.5);

  if (!property) {
    const sign = makePlotSign(`${plot.id}-uchastka`);
    sign.position.set(0, 0, hd - 2.5);
    root.add(sign);
    for (let i = 0; i < 5; i++) trees.add('round', -hw + 4 + r() * (PLOT_W - 8), -hd + 3 + r() * 8, 0.9);
    lot.boxB('hedge', PLOT_W - 2, 0.7, 0.7, 0, 0, hd - 0.6);
    root.add(trees.build());
    const lotMesh = lot.build({ name: 'lot' });
    root.add(lotMesh);
    return { root, building: null, lot: lotMesh, trees, parked, plan: null, empty: true };
  }

  const plan = makePlan(property);
  const { hx, hz } = housePlacement(plan);
  const front = hz + plan.zF; // uy old devori
  const fd = plan.frontDoor;

  // old tomondagi past to'siq (yo'lak va mashina yo'li uchun bo'shliq qoldirib)
  const gaps = [[hx + fd.x - 1.2, hx + fd.x + 1.2]];
  if (plan.garage) gaps.push([hx + plan.garage.x1 - 0.3, hx + plan.garage.x2 + 0.3]);
  gaps.sort((a, b) => a[0] - b[0]);
  let cur = -hw + 0.2;
  for (const [s, e] of gaps) {
    if (s - cur > 0.5) lot.boxB('hedge', s - cur, 0.75, 0.6, (s + cur) / 2, 0, hd - 0.5);
    cur = e;
  }
  if (hw - 0.2 - cur > 0.5) lot.boxB('hedge', hw - 0.2 - cur, 0.75, 0.6, (hw - 0.2 + cur) / 2, 0, hd - 0.5);

  // kirish yo'lagi (tosh plitalar)
  for (let z = front + 1.2; z < hd - 0.3; z += 1.1) lot.boxB('stoneSlabs', 1.4, 0.05, 0.9, hx + fd.x, 0, z);
  // bog' chiroqlari
  for (let z = front + 2; z < hd - 1; z += 2.6)
    for (const s of [-1, 1]) {
      lot.cyl('lampPole', 0.05, 0.06, 0.6, hx + fd.x + s * 1.1, 0.3, z, 8);
      lot.box('lampHead', 0.09, 0.08, 0.09, hx + fd.x + s * 1.1, 0.62, z);
    }
  // pochta qutisi
  lot.boxB('metalBlack', 0.08, 1.0, 0.08, hx + fd.x + 1.7, 0, hd - 0.9);
  lot.boxB('frameBlack', 0.3, 0.25, 0.45, hx + fd.x + 1.7, 1.0, hd - 0.9);

  // mashina yo'li
  if (plan.garage) {
    const g = plan.garage;
    const gx1 = hx + g.x1,
      gx2 = hx + g.x2;
    lot.boxB('pavers', gx2 - gx1 + 0.6, 0.05, hd - front, (gx1 + gx2) / 2, 0, (front + hd) / 2);
    // hovlida turgan mashina
    if (r() < 0.75) parked.push({ x: (gx1 + gx2) / 2 + (g.cars > 1 ? -1.4 : 0), z: front + 3.3, ry: Math.PI });
    // garaj ichidagi mashinalar (eshik ochilganda ko'rinadi)
    const inside = [];
    if (g.cars === 1) inside.push((gx1 + gx2) / 2);
    else inside.push(gx1 + 1.75, gx2 - 1.75);
    for (const x of inside) parked.push({ x, z: hz + (g.z1 + g.z2) / 2 + 0.2, ry: 0, garage: true });
  }

  // uy oldidagi gulzor/butalar
  for (let x = hx - plan.W / 2 + 0.8; x < hx + fd.x - 1.4; x += 1.6) trees.add('bush', x, front + 0.9, 0.6);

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
    // terrasa (pool atrofida)
    lot.boxB('deckWood', dw, top, (dd - pd) / 2, cx, 0, cz - pd / 2 - (dd - pd) / 4);
    lot.boxB('deckWood', dw, top, (dd - pd) / 2 + 0.9, cx, 0, cz + pd / 2 + (dd - pd) / 4 + 0.45);
    lot.boxB('deckWood', (dw - pw) / 2, top, pd, cx - pw / 2 - (dw - pw) / 4, 0, cz);
    lot.boxB('deckWood', (dw - pw) / 2, top, pd, cx + pw / 2 + (dw - pw) / 4, 0, cz);
    // basseyn devorlari va tubi
    lot.flat('poolTile', pw, pd, cx, 0.02, cz);
    lot.box('poolTile', pw, top, 0.04, cx, top / 2, cz - pd / 2 + 0.02);
    lot.box('poolTile', pw, top, 0.04, cx, top / 2, cz + pd / 2 - 0.02);
    lot.box('poolTile', 0.04, top, pd, cx - pw / 2 + 0.02, top / 2, cz);
    lot.box('poolTile', 0.04, top, pd, cx + pw / 2 - 0.02, top / 2, cz);
    lot.flat('poolWater', pw, pd, cx, top - 0.06, cz);
    // chetidagi tosh hoshiya
    lot.box('concrete', pw + 0.5, 0.05, 0.25, cx, top + 0.025, cz - pd / 2 - 0.12);
    lot.box('concrete', pw + 0.5, 0.05, 0.25, cx, top + 0.025, cz + pd / 2 + 0.12);
    lot.box('concrete', 0.25, 0.05, pd, cx - pw / 2 - 0.12, top + 0.025, cz);
    lot.box('concrete', 0.25, 0.05, pd, cx + pw / 2 + 0.12, top + 0.025, cz);
    // shezlonglar va soyabon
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
    // terrasa va ovqatlanish to'plami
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
    trees.add('bush', cx - 3.6, cz, 0.8);
  }

  // hovlidagi daraxtlar
  trees.add('round', -hw + 3.5, -hd + 3.5, 1.05);
  trees.add('round', hw - 4, -hd + 4, 0.95);
  trees.add(r() < 0.5 ? 'tall' : 'round', hw - 3.5, hd - 4, 0.85);
  trees.add('tall', -hw + 2.5, hd - 3, 0.8);
  if (!plan.garage || hx + plan.garage.x2 < hw - 9) trees.add('round', hw - 8, 0, 0.9);

  root.add(trees.build());
  const lotMesh = lot.build({ name: 'lot' });
  root.add(lotMesh);

  // bino
  const building = new THREE.Group();
  building.name = 'building';
  building.position.set(hx, 0, hz);
  const shell = buildShell(plan, property, { city: true });
  building.add(shell.group);
  root.add(building);

  // bosish uchun ko'rinmas quti
  const height = floorY(plan.floors - 1) + FLOOR_H + 1.5;
  const gw = plan.garage ? plan.garage.x2 - plan.garage.x1 : 0;
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(plan.W + gw + 1, height, plan.D + 1),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  proxy.position.set(hx + gw / 2, height / 2, hz);
  root.add(proxy);

  return {
    root,
    building,
    lot: lotMesh,
    trees,
    parked,
    plan,
    proxy,
    garageDoors: shell.garageDoors,
    placement: { hx, hz },
    pinLocal: new THREE.Vector3(hx + gw / 4, height + 1.5, hz),
    empty: false,
  };
}
