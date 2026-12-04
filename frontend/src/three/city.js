// Shahar muhiti: yer, yo'llar, trotuarlar, chiroqlar, markaziy bog', sohil bo'yi, ko'l,
// uzoqdagi shahar siluetlari va Sensey Tower minorasi.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { mat } from './materials.js';
import { rng } from './textures.js';
import { BLOCKS, EDGE, EDGE_N, EDGE_X, PARK, PLOT_W, ROADS_X, ROADS_Z, ROAD_W, SHORE_Z, SIDEWALK_W, TOWER } from './layout.js';

const SW_H = 0.15; // trotuar balandligi

export function buildCity(trees) {
  const b = new Builder();
  const r = rng(2026);

  // ── Yer ──
  b.flat('lawnDark', 3400, 1700 + SHORE_Z, 0, 0, -(1700 - SHORE_Z) / 2 - SHORE_Z + SHORE_Z, {});
  // ── Ko'l ──
  b.flat('seaWater', 6000, 3000, 0, -0.55, SHORE_Z + 1500 - 10);
  // qarama-qarshi qirg'oq
  b.flat('lawnDark', 6000, 2000, 0, 0.4, 560 + 1000);

  buildRoads(b, r);
  buildSidewalks(b);
  buildLamps(b);
  buildPark(b, trees, r);
  buildWaterfront(b, trees, r);
  buildOutskirts(trees, r);
  buildSkyline(b, r);

  const group = b.build({ name: 'city' });
  // Ulkan tekisliklar soyani yuzaki qabul qiladi, lekin soya tashlamasin
  group.traverse((o) => {
    if (o.isMesh && ['lawnDark', 'seaWater', 'concreteDark', 'skyline'].includes(o.name)) o.castShadow = false;
  });
  return group;
}

function buildRoads(b, r) {
  const y = 0.02;
  const half = ROAD_W / 2;
  for (const zr of ROADS_Z) {
    for (let i = 0; i < ROADS_X.length - 1; i++) {
      const x1 = ROADS_X[i] + half,
        x2 = ROADS_X[i + 1] - half;
      const len = x2 - x1,
        cx = (x1 + x2) / 2;
      b.flat('asphalt', len, ROAD_W, cx, y, zr);
      roadMarkings(b, 'x', cx, zr, len);
    }
  }
  for (const xr of ROADS_X) {
    for (let i = 0; i < ROADS_Z.length - 1; i++) {
      const z1 = ROADS_Z[i] + half,
        z2 = ROADS_Z[i + 1] - half;
      const len = z2 - z1,
        cz = (z1 + z2) / 2;
      b.flat('asphalt', ROAD_W, len, xr, y, cz);
      roadMarkings(b, 'z', xr, cz, len);
    }
  }
  for (const xr of ROADS_X) for (const zr of ROADS_Z) b.flat('asphalt', ROAD_W, ROAD_W, xr, y, zr);
}

function roadMarkings(b, axis, c1, c2, len) {
  const y = 0.03;
  const L = (w, d, x, z) => (axis === 'x' ? b.flat('roadLine', w, d, x, y, z) : b.flat('roadLine', d, w, z, y, x));
  // c1 — yo'l bo'ylab markaz, c2 — ko'ndalang markaz
  const along = axis === 'x' ? c1 : c2;
  const across = axis === 'x' ? c2 : c1;
  // markaziy uzuq chiziq
  for (let s = -len / 2 + 6; s < len / 2 - 6; s += 6) L(3, 0.14, along + s + 1.5, across);
  // chekka chiziqlar
  L(len - 8, 0.12, along, across - ROAD_W / 2 + 0.45);
  L(len - 8, 0.12, along, across + ROAD_W / 2 - 0.45);
  // piyodalar o'tish joylari (zebra)
  for (const end of [-1, 1]) {
    const base = along + end * (len / 2 - 2.2);
    for (let k = 0; k < 8; k++) L(2.6, 0.5, base, across - ROAD_W / 2 + 1 + k * 1.15);
    L(0.3, ROAD_W / 2 - 0.6, base - end * 2.0, across + end * (ROAD_W / 4));
  }
}

function sidewalkRing(b, cx, cz, inner, outer) {
  const w = outer - inner,
    o = (inner + outer) / 2;
  b.box('sidewalk', outer * 2, SW_H, w, cx, SW_H / 2, cz - o);
  b.box('sidewalk', outer * 2, SW_H, w, cx, SW_H / 2, cz + o);
  b.box('sidewalk', w, SW_H, inner * 2, cx - o, SW_H / 2, cz);
  b.box('sidewalk', w, SW_H, inner * 2, cx + o, SW_H / 2, cz);
  // bordyur
  const c = 0.16;
  b.box('curb', outer * 2, SW_H + 0.03, c, cx, (SW_H + 0.03) / 2, cz - outer + c / 2);
  b.box('curb', outer * 2, SW_H + 0.03, c, cx, (SW_H + 0.03) / 2, cz + outer - c / 2);
  b.box('curb', c, SW_H + 0.03, outer * 2, cx - outer + c / 2, (SW_H + 0.03) / 2, cz);
  b.box('curb', c, SW_H + 0.03, outer * 2, cx + outer - c / 2, (SW_H + 0.03) / 2, cz);
}

function buildSidewalks(b) {
  const inner = PLOT_W / 2,
    outer = inner + SIDEWALK_W;
  for (const bl of [...BLOCKS, PARK]) sidewalkRing(b, bl.x, bl.z, inner, outer);
  // shahar tashqarisidagi trotuarlar
  const w = SIDEWALK_W;
  const zLen = EDGE - EDGE_N,
    zMid = (EDGE + EDGE_N) / 2;
  b.box('sidewalk', (EDGE_X + w) * 2, SW_H, w, 0, SW_H / 2, EDGE_N - w / 2);
  b.box('sidewalk', w, SW_H, zLen, -EDGE_X - w / 2, SW_H / 2, zMid);
  b.box('sidewalk', w, SW_H, zLen, EDGE_X + w / 2, SW_H / 2, zMid);
}

function lamp(b, x, z, ry) {
  const y0 = SW_H;
  b.cyl('lampPole', 0.07, 0.11, 7, x, y0 + 3.5, z, 10);
  b.cyl('lampPole', 0.16, 0.18, 0.4, x, y0 + 0.2, z, 10);
  b.push(x, y0, z, ry);
  b.box('lampPole', 0.08, 0.08, 1.6, 0, 6.9, 0.75);
  b.box('lampPole', 0.36, 0.12, 0.7, 0, 6.85, 1.5);
  b.box('lampHead', 0.3, 0.03, 0.6, 0, 6.78, 1.5);
  b.pop();
}

function buildLamps(b) {
  const off = ROAD_W / 2 + 0.6;
  const x0 = ROADS_X[0] + 5,
    x1 = ROADS_X[ROADS_X.length - 1] - 5;
  const z0 = ROADS_Z[0] + 5,
    z1 = ROADS_Z[ROADS_Z.length - 1] - 5;
  for (const zr of ROADS_Z)
    for (let x = x0; x <= x1; x += 25) {
      if (ROADS_X.some((xr) => Math.abs(xr - x) < 8 || Math.abs(xr - x - 12) < 8)) continue;
      lamp(b, x, zr - off, 0);
      lamp(b, x + 12, zr + off, Math.PI);
    }
  for (const xr of ROADS_X)
    for (let z = z0; z <= z1; z += 25) {
      if (ROADS_Z.some((zr) => Math.abs(zr - z) < 8 || Math.abs(zr - z - 12) < 8)) continue;
      lamp(b, xr - off, z + 12, Math.PI / 2);
      lamp(b, xr + off, z, -Math.PI / 2);
    }
}

export function bench(b, x, y, z, ry) {
  b.push(x, y, z, ry);
  for (let i = 0; i < 4; i++) b.box('benchWood', 1.8, 0.04, 0.1, 0, 0.45, -0.18 + i * 0.12);
  for (let i = 0; i < 3; i++) b.box('benchWood', 1.8, 0.1, 0.03, 0, 0.62 + i * 0.12, -0.27, 0, { rx: -0.15 });
  for (const sx of [-0.75, 0.75]) {
    b.box('metalBlack', 0.06, 0.45, 0.5, sx, 0.225, -0.02);
    b.box('metalBlack', 0.06, 0.5, 0.05, sx, 0.7, -0.29);
  }
  b.pop();
}

function buildPark(b, trees, r) {
  const { x, z, size } = PARK;
  const h = size / 2;
  b.flat('lawn', size, size, x, 0.02, z);
  // yo'laklar
  b.box('pavers', size, 0.05, 3.2, x, 0.045, z);
  b.box('pavers', 3.2, 0.05, size, x, 0.045, z);
  // fontan atrofidagi aylana maydon
  b.add(new THREE.CylinderGeometry(10, 10, 0.06, 48), 'stoneSlabs', { x, y: 0.05, z });
  // fontan
  b.add(new THREE.CylinderGeometry(5.2, 5.4, 0.7, 40, 1, true), 'fountainStone', { x, y: 0.4, z });
  b.add(new THREE.CylinderGeometry(4.8, 4.8, 0.7, 40, 1, true), 'fountainStone', { x, y: 0.4, z });
  b.add(new THREE.RingGeometry(4.8, 5.4, 40), 'fountainStone', { x, y: 0.75, z, rx: -Math.PI / 2 });
  b.add(new THREE.CircleGeometry(4.8, 40), 'poolTile', { x, y: 0.08, z, rx: -Math.PI / 2 });
  b.add(new THREE.CircleGeometry(4.8, 40), 'poolWater', { x, y: 0.55, z, rx: -Math.PI / 2 });
  b.cyl('fountainStone', 0.45, 0.6, 1.8, x, 1.2, z, 20);
  b.cyl('fountainStone', 1.6, 0.4, 0.35, x, 2.2, z, 28);
  b.add(new THREE.CircleGeometry(1.5, 28), 'poolWater', { x, y: 2.36, z, rx: -Math.PI / 2 });
  b.cyl('fountainStone', 0.12, 0.2, 0.8, x, 2.7, z, 12);
  b.cyl('poolWater', 0.05, 0.14, 1.4, x, 3.4, z, 10);
  // skameykalar
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    bench(b, x + Math.cos(a) * 8.6, 0.08, z + Math.sin(a) * 8.6, -a - Math.PI / 2);
  }
  // gulzorlar va daraxtlar
  for (const [qx, qz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const cx = x + qx * h * 0.55,
      cz = z + qz * h * 0.55;
    b.add(new THREE.CylinderGeometry(3, 3.1, 0.3, 32), 'curb', { x: cx, y: 0.15, z: cz });
    b.add(new THREE.CircleGeometry(2.85, 32), 'soil', { x: cx, y: 0.31, z: cz, rx: -Math.PI / 2 });
    for (let k = 0; k < 40; k++) {
      const a = r() * Math.PI * 2,
        rr = Math.sqrt(r()) * 2.6;
      b.sphere(['flowerRed', 'flowerYellow', 'flowerWhite'][k % 3], 0.13, cx + Math.cos(a) * rr, 0.42, cz + Math.sin(a) * rr, { seg: 6, segY: 4 });
    }
    trees.add('round', cx, cz, 1.15, 0.3);
    for (let k = 0; k < 4; k++) trees.add('round', x + qx * (h - 4 - r() * 6), z + qz * (6 + r() * (h - 12)), 1);
    for (let k = 0; k < 3; k++) trees.add('bush', x + qx * (5 + r() * (h - 9)), z + qz * (h - 3), 1);
  }
  // park chiroqlari
  for (const [dx, dz] of [
    [0, -18],
    [0, 18],
    [-18, 0],
    [18, 0],
  ]) {
    b.cyl('lampPole', 0.06, 0.08, 3.6, x + dx + 2.2, 1.8, z + dz + 2.2, 8);
    b.sphere('lampHead', 0.25, x + dx + 2.2, 3.7, z + dz + 2.2, { seg: 12, segY: 8 });
  }
}

function buildWaterfront(b, trees, r) {
  const z1 = EDGE,
    z2 = SHORE_Z - 2;
  const X = EDGE_X + 60;
  // sohil bo'yi maydoni
  b.box('stoneSlabs', X * 2, SW_H, z2 - z1, 0, SW_H / 2, (z1 + z2) / 2);
  // dengiz devori
  b.box('fountainStone', X * 2, 2.0, 2, 0, -0.8, z2 + 1);
  b.box('fountainStone', X * 2, 0.12, 2.3, 0, 0.26, z2 + 1);
  // panjara
  for (let x = -X + 1; x < X; x += 2.5) b.box('metalRail', 0.05, 1.05, 0.05, x, 0.8, z2 + 1.6);
  b.box('metalRail', X * 2, 0.06, 0.08, 0, 1.32, z2 + 1.6);
  b.box('metalRail', X * 2, 0.02, 0.02, 0, 0.95, z2 + 1.6);
  b.box('metalRail', X * 2, 0.02, 0.02, 0, 0.6, z2 + 1.6);
  // sohilning ikki chetida qumli plyaj
  for (const s of [-1, 1]) {
    b.flat('sand', 1500, z2 - z1 + 4, s * (X + 750), 0.03, (z1 + z2) / 2 + 2);
    b.add(new THREE.PlaneGeometry(1500, 18), 'sand', { x: s * (X + 750), y: -0.45, z: z2 + 10, rx: -Math.PI / 2 + 0.06 });
  }
  // palmalar, skameykalar, chiroqlar
  for (let x = -X + 8; x < X; x += 16) {
    if (Math.abs(x - TOWER.x) < TOWER.w / 2 + 6) continue;
    trees.add('palm', x, z2 - 3, 1, SW_H);
    trees.add('palm', x + 8, z1 + 3, 0.9, SW_H);
    bench(b, x + 4, SW_H, z2 - 1.2, Math.PI);
  }
  for (let x = -X + 4; x < X; x += 20) {
    b.cyl('lampPole', 0.07, 0.1, 4.2, x, SW_H + 2.1, z2 - 0.5, 10);
    b.sphere('lampHead', 0.28, x, SW_H + 4.35, z2 - 0.5, { seg: 12, segY: 8 });
  }
}

function buildOutskirts(trees, r) {
  // shahar tashqarisidagi o'rmon
  for (let i = 0; i < 1900; i++) {
    const x = (r() - 0.5) * 1200,
      z = EDGE_N + 10 - Math.pow(r(), 1.4) * 520 + (r() < 0.5 ? r() * 640 : 0);
    if (Math.abs(x) < EDGE_X + 8 && z > EDGE_N - 8) continue;
    if (z > EDGE + SIDEWALK_W - 2) continue;
    trees.add(r() < 0.35 ? 'tall' : 'round', x, z, 0.9 + r() * 0.5);
  }
  // ko'cha bo'yidagi daraxtlar (trotuarlarda)
  for (const bl of [...BLOCKS, PARK]) {
    const o = PLOT_W / 2 + SIDEWALK_W - 0.9;
    for (let s = -24; s <= 24; s += 16) {
      trees.add('round', bl.x + s, bl.z - o, 0.75, SW_H);
      trees.add('round', bl.x + s + 8, bl.z + o, 0.75, SW_H);
      trees.add('round', bl.x - o, bl.z + s + 8, 0.75, SW_H);
      trees.add('round', bl.x + o, bl.z + s, 0.75, SW_H);
    }
  }
}

function buildSkyline(b, r) {
  // Ko'lning narigi qirg'og'idagi osmono'par binolar
  for (let i = 0; i < 90; i++) {
    const x = (r() - 0.5) * 1700;
    const z = 600 + r() * 380;
    const center = Math.exp(-Math.pow(x / 500, 2));
    const h = 25 + r() * 70 + center * r() * 150;
    const w = 18 + r() * 26,
      d = 18 + r() * 26;
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    // UV: 1 deraza ≈ 3 m
    for (let f = 0; f < 6; f++) {
      const faceW = f < 2 ? d : w;
      for (let k = 0; k < 4; k++) {
        const idx = f * 4 + k;
        if (f === 2 || f === 3) uv.setXY(idx, 0.01, 0.99);
        else uv.setXY(idx, uv.getX(idx) * (faceW / 48) + r() * 0, uv.getY(idx) * (h / 96));
      }
    }
    b.add(geo, 'skyline', { x, y: 0.4 + h / 2, z, ry: (r() - 0.5) * 0.3, ownUV: true });
    if (h > 120) b.box('lampHead', 1, 3, 1, x, h + 2, z);
  }
}

/** Sensey Tower — har bir qavati alohida mesh (interyer turi uchun yashirish mumkin) */
export function buildTower() {
  const group = new THREE.Group();
  group.name = 'tower';
  const { x, z, w, d, floors, floorH, baseH } = TOWER;
  group.position.set(x, 0, z);
  const pb = new Builder();
  // podium (lobbi)
  pb.box('frameBlack', w + 6, 0.6, d + 6, 0, baseH - 0.3, 0);
  pb.box('glassCityLit', w + 2, baseH - 0.8, d + 2, 0, (baseH - 0.6) / 2 + 0.15, 0);
  for (let i = -3; i <= 3; i++) {
    pb.box('towerFrame', 0.25, baseH - 0.6, 0.25, i * ((w + 2) / 6), (baseH - 0.6) / 2, -(d + 2) / 2);
    pb.box('towerFrame', 0.25, baseH - 0.6, 0.25, i * ((w + 2) / 6), (baseH - 0.6) / 2, (d + 2) / 2);
  }
  pb.box('stoneSlabs', w + 14, 0.2, d + 14, 0, 0.1, 0);
  pb.box('frameBlack', 10, 0.35, 4, 0, 4.2, -(d + 2) / 2 - 2);
  pb.box('lampHead', 9.6, 0.02, 3.6, 0, 4.02, -(d + 2) / 2 - 2);
  // burchak ustunlari
  const H = baseH + floors * floorH;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) pb.box('towerFrame', 0.7, H - baseH + 1.5, 0.7, sx * (w / 2), baseH + (H - baseH + 1.5) / 2, sz * (d / 2));
  // tepa qism (toj)
  pb.box('towerFrame', w + 0.6, 0.5, d + 0.6, 0, H + 0.25, 0);
  pb.box('frameBlack', w - 6, 4, d - 6, 0, H + 2.5, 0);
  for (let i = -5; i <= 5; i++) pb.box('towerFrame', 0.2, 6, 0.4, i * (w / 10), H + 3, -d / 2);
  pb.box('lampHead', 0.4, 4, 0.4, 0, H + 6.5, 0);
  group.add(pb.build({ name: 'towerBase' }));

  // yozuv
  const sign = makeSign('SENSEY TOWER');
  sign.position.set(0, baseH - 1.7, -(d + 2) / 2 - 0.05);
  sign.rotation.y = Math.PI;
  group.add(sign);

  const floorsMeshes = [];
  const r = rng(77);
  for (let i = 0; i < floors; i++) {
    const geo = new THREE.BoxGeometry(w, floorH, d);
    const uv = geo.attributes.uv;
    const shift = Math.floor(r() * 8) / 8;
    for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * 3 + shift);
    const m = new THREE.Mesh(geo, mat('towerGlass'));
    m.position.y = baseH + i * floorH + floorH / 2;
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.floor = i + 1;
    group.add(m);
    floorsMeshes.push(m);
  }
  const crown = group.children[0];
  return {
    group,
    floors: floorsMeshes,
    /** k-qavatdan boshlab yuqorini yashirish (k=0 — hammasi ko'rinadi) */
    cutFrom(k) {
      for (const m of floorsMeshes) m.visible = !k || m.userData.floor < k;
      crown.visible = true;
      sign.visible = true;
      group.userData.cut = k;
    },
  };
}

function makeSign(text) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0)';
  g.fillRect(0, 0, 1024, 128);
  g.font = '600 78px "Cormorant Garamond", Georgia, serif';
  g.fillStyle = '#f2e6d0';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.letterSpacing = '18px';
  g.fillText(text, 512, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, emissive: 0xffe6c0, emissiveMap: t, emissiveIntensity: 0.6, roughness: 0.4 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.75), m);
  return mesh;
}

/** Bo'sh uchastka uchun "Sotuvda" taxtasi */
export function makePlotSign(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f4efe6';
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#1b1d21';
  g.fillRect(0, 0, 512, 60);
  g.fillStyle = '#e8d9bd';
  g.font = '700 30px Manrope, sans-serif';
  g.textAlign = 'center';
  g.fillText('UYSHAHAR', 256, 41);
  g.fillStyle = '#1b1d21';
  g.font = '600 44px "Cormorant Garamond", Georgia, serif';
  g.fillText(text, 256, 140);
  g.font = '500 24px Manrope, sans-serif';
  g.fillStyle = '#6b6258';
  g.fillText("Uy qurish uchun bo'sh uchastka", 256, 196);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const grp = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 0.06), [
    mat('trimWhite'), mat('trimWhite'), mat('trimWhite'), mat('trimWhite'),
    new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }),
    mat('trimWhite'),
  ]);
  board.position.y = 1.9;
  board.castShadow = true;
  grp.add(board);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.5, 0.08), mat('metalBlack'));
    post.position.set(sx * 1.05, 1.25, -0.06);
    post.castShadow = true;
    grp.add(post);
  }
  return grp;
}
