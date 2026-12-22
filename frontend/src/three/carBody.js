// Realistik yengil mashina kuzovi: tekis "cho'zilgan" profil emas, balki kesimlar bo'ylab to'qilgan egri sirt —
// yelka chizig'i, botiq eshiklar, bo'rtgan g'ildirak qanotlari, yumaloq bamperlar, qiya oynalar, LED chiroqlar.
// Lokal o'qlar: +z — mashina oldi, y — yuqori, x — kenglik (metr). O'lchamlar SPECS'dan (carModels.js).
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const { clamp, smoothstep: ss, lerp } = THREE.MathUtils;

/** Har tur uchun uslub: lean — oynalarning ichkariga qiyaligi, tail — orqa chiroq shakli, flare — qanot bo'rtishi */
const LOOK = {
  sedan: { lean: 0.15, tail: 'bar', flare: 0.03, plan: 0.17 },
  taxi: { lean: 0.15, tail: 'bar', flare: 0.03, plan: 0.17 },
  coupe: { lean: 0.2, tail: 'full', flare: 0.055, plan: 0.2, wing: true, quad: true },
  hatch: { lean: 0.13, tail: 'c', flare: 0.035, plan: 0.17 },
  suv: { lean: 0.11, tail: 'full', flare: 0.04, plan: 0.13, clad: true, rails: true },
  van: { lean: 0.05, tail: 'v', flare: 0.02, plan: 0.12 },
  pickup: { lean: 0.11, tail: 'v', flare: 0.045, plan: 0.12, clad: true },
};
const PLATES = ['01 S 777 AA', '01 K 055 BA', '10 A 221 CB', '01 Z 909 KA', '30 M 418 DA', '01 T 300 AT', '25 V 612 EA', '40 P 184 FA', '01 B 100 BB'];

/** Davlat raqamlari — bitta rasmda ustma-ust */
let plateTex = null;
export function plateTexture() {
  if (plateTex) return plateTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64 * PLATES.length;
  const g = c.getContext('2d');
  PLATES.forEach((t, i) => {
    const y = i * 64;
    g.fillStyle = '#f4f4f0';
    g.fillRect(0, y, 256, 64);
    g.strokeStyle = '#1c1c1c';
    g.lineWidth = 4;
    g.strokeRect(4, y + 4, 248, 56);
    g.fillStyle = '#141414';
    g.font = '800 38px "Arial Narrow", Manrope, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t, 118, y + 34, 200);
    // O'zbekiston bayrog'i
    g.fillStyle = '#1eb5e0';
    g.fillRect(224, y + 14, 20, 8);
    g.fillStyle = '#ffffff';
    g.fillRect(224, y + 22, 20, 8);
    g.fillStyle = '#2fa84f';
    g.fillRect(224, y + 30, 20, 8);
    g.fillStyle = '#1b4fa0';
    g.font = '800 11px Arial';
    g.fillText('UZ', 234, y + 48);
  });
  plateTex = new THREE.CanvasTexture(c);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  plateTex.anisotropy = 4;
  return plateTex;
}

const flat = (g) => (g.index ? g.toNonIndexed() : g);
/** rows × cols nuqtalar to'ri → uchburchaklar. flip — tashqi tomonini ag'darish */
function grid(P, flip = false) {
  const pos = [],
    uv = [];
  const push = (a) => (pos.push(a[0], a[1], a[2]), uv.push(0, 0));
  for (let i = 0; i < P.length - 1; i++)
    for (let j = 0; j < P[i].length - 1; j++) {
      const a = P[i][j],
        b = P[i][j + 1],
        c = P[i + 1][j + 1],
        d = P[i + 1][j];
      for (const t of flip ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) push(t);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export function buildCar(kind, S, low = false) {
  const Q = LOOK[kind] || LOOK.sedan;
  const { L, W, c, belt, roof, wr, axF, axR, noseY, tailY, wsBase, wsTop, roofEnd, rearBase } = S;
  const h = L / 2,
    ra = wr + 0.065,
    CR = 0.035; // kapot va yon devor orasidagi yumaloqlik
  const out = { paint: [], glass: [], dark: [], chrome: [], plate: [], lit: [], head: [], tail: [] };
  const box = (l, w, hh, d, x, y, z, round = 0, rx = 0, ry = 0) => {
    const g = round && !low ? new RoundedBoxGeometry(w, hh, d, 2, Math.min(round, w / 2 - 0.001, hh / 2 - 0.001, d / 2 - 0.001)) : new THREE.BoxGeometry(w, hh, d);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    out[l].push(flat(g));
  };

  // ───────── kuzov funksiyalari ─────────
  /** kapot / oyna osti / bagaj balandligi */
  const topY = (z) => {
    if (z > wsBase) return belt + 0.04 + (noseY - belt - 0.04) * Math.pow(clamp((z - wsBase) / (h - wsBase), 0, 1), 1.75);
    if (z < rearBase) return belt + (tailY - belt) * clamp((rearBase - z) / Math.max(0.05, rearBase + h), 0, 1);
    return belt + 0.04 * ss(z, rearBase, wsBase);
  };
  const zEnd = (u, s) => s * (h - 0.02 - Q.plan * Math.pow(Math.abs(u), 2.7)); // bamperning yuqoridan ko'rinishi
  const plan = (z) => 1 - 0.1 * Math.pow(ss(z, h - 1.05, h), 1.6) - 0.055 * Math.pow(ss(-z, h - 0.9, h), 1.6);
  /** yon devorning markazdan masofasi (z, y) nuqtada */
  const sideX = (z, y) => {
    const T = topY(z) - CR,
      hw = (W / 2) * plan(z),
      sh = Math.min(belt - 0.15, T - 0.07);
    let x = hw;
    if (y >= sh) x -= 0.052 * Math.pow(clamp((y - sh) / Math.max(0.05, T - sh), 0, 1), 1.8);
    else {
      const q = clamp((sh - y) / Math.max(0.05, sh - c), 0, 1);
      x -= 0.034 * Math.sin(Math.PI * Math.min(1, q / 0.8)) + 0.055 * ss(q, 0.84, 1);
    }
    for (const ax of [axF, axR]) {
      const rr = Math.hypot(z - ax, y - wr);
      x += Q.flare * (ax === axR ? 1.15 : 1) * Math.exp(-(((rr - ra) / 0.13) ** 2)) * ss(y, c - 0.02, c + 0.16);
    }
    return x;
  };
  const botY = (z) => {
    for (const ax of [axF, axR]) {
      const d = Math.abs(z - ax);
      if (d < ra) return Math.max(c, wr + Math.sqrt(ra * ra - d * d));
    }
    return c + 0.05 * ss(Math.abs(z), h - 0.45, h);
  };

  // kesimlar: bir tekis + g'ildirak arkalari atrofida zich
  const zs = new Set();
  const zF = zEnd(1, 1),
    zR = zEnd(1, -1);
  const N = low ? 13 : 30;
  for (let i = 0; i <= N; i++) zs.add(+lerp(zR, zF, i / N).toFixed(4));
  for (const ax of [axF, axR]) {
    const A = low ? 7 : 14;
    for (let k = 0; k <= A; k++) {
      const a = (k / A) * Math.PI;
      if (wr + ra * Math.sin(a) >= c - 0.03) zs.add(+(ax + ra * Math.cos(a)).toFixed(4));
    }
    for (const s of [-1, 1]) zs.add(+(ax + s * (ra + 0.004)).toFixed(4));
  }
  for (const z of [wsBase, rearBase]) if (z > zR + 0.02 && z < zF - 0.02) zs.add(+z.toFixed(4));
  const Z = [...zs].sort((a, b) => a - b).filter((z, i, l) => z >= zR && z <= zF && (i === 0 || z - l[i - 1] > 0.003));
  Z[0] = zR;
  Z[Z.length - 1] = zF;
  const V = low ? [0, 0.12, 0.45, 0.78, 1] : [0, 0.05, 0.14, 0.28, 0.42, 0.56, 0.68, 0.8, 0.9, 1];
  const U = low ? [-1, -0.93, -0.5, 0, 0.5, 0.93, 1] : [-1, -0.985, -0.95, -0.85, -0.65, -0.35, 0, 0.35, 0.65, 0.85, 0.95, 0.985, 1];

  const P = [];
  // yon devorlar
  for (const s of [-1, 1])
    P.push(
      grid(
        Z.map((z) => {
          const b = botY(z),
            t = topY(z) - CR;
          return V.map((v) => {
            const y = lerp(b, Math.max(t, b + 0.02), v);
            return [s * sideX(z, y), y, z];
          });
        }),
        s > 0
      )
    );
  // ustki sirt: kapot, bagaj (o'rtasi biroz bo'rtgan, kapotda ikki qirra)
  const deck = (z0, u) => {
    const k = (z0 - zR) / (zF - zR);
    const a = Math.abs(u);
    const z = lerp(zEnd(u, -1) + 0.05 * (1 - a ** 4), zEnd(u, 1) - 0.075 * (1 - a ** 4), k);
    const T = topY(z);
    let y = T - CR * a ** 9 + 0.018 * (1 - a * a);
    if (z > wsBase) y += 0.016 * Math.exp(-(((a - 0.6) / 0.13) ** 2)) * ss(z, wsBase, wsBase + 0.3) * ss(h - z, 0.05, 0.5);
    return [sideX(z0, topY(z0) - CR) * u, a === 1 ? topY(z0) - CR : y, z];
  };
  P.push(grid(Z.map((z) => U.map((u) => deck(z, u))), false));
  // bamperlar
  const face = (s, u, y, yt) => {
    const z1 = s > 0 ? zF : zR,
      a = Math.abs(u),
      v = clamp((y - c) / Math.max(0.05, yt - c), 0, 1);
    const inn = (1 - a ** 4) * (0.075 * ss(v, 0.72, 1) + 0.06 * (1 - ss(v, 0, 0.3)) - 0.012 * Math.sin(Math.PI * v));
    return [sideX(z1, y) * u, y, s > 0 ? zEnd(u, 1) - inn : zEnd(u, -1) + (inn * (s < 0 ? 0.05 / 0.075 : 1))];
  };
  const faceTop = (s, u) => deck(s > 0 ? zF : zR, u)[1];
  for (const s of [-1, 1]) {
    const b = botY(s > 0 ? zF : zR);
    P.push(
      grid(
        V.map((v) => U.map((u) => {
          const t = faceTop(s, u);
          const p = face(s, u, lerp(b, t, v), t);
          if (v === 1) return [p[0], t, deck(s > 0 ? zF : zR, u)[2]];
          return p;
        })),
        s > 0
      )
    );
  }
  const shell = mergeGeometries(P, false);
  out.paint.push(toCreasedNormals(shell, low ? 0.9 : 0.62));

  // kapot va bagaj choklari
  if (!low) {
    const seam = (za, zb, u) => {
      const rows = [];
      for (let i = 0; i <= 12; i++) {
        const z = lerp(za, zb, i / 12);
        rows.push([-0.006, 0.006].map((e) => {
          const d = deck(z, u + e);
          return [d[0], d[1] + 0.003, d[2]];
        }));
      }
      out.dark.push(grid(rows, false));
    };
    const cross = (z, u) => {
      const rows = [];
      for (let i = 0; i <= 12; i++) {
        const uu = lerp(-u, u, i / 12);
        rows.push([0.006, -0.006].map((e) => {
          const d = deck(z + e, uu);
          return [d[0], d[1] + 0.003, d[2]];
        }));
      }
      out.dark.push(grid(rows, false));
    };
    for (const u of [-0.88, 0.88]) seam(wsBase + 0.06, zF - 0.06, u);
    if (rearBase + h > 0.45 && !S.bed) {
      for (const u of [-0.86, 0.86]) seam(zR + 0.02, rearBase - 0.03, u);
      cross(rearBase - 0.04, 0.86);
    }
  }

  /** Bamper sirtiga yopishgan bezak: u0..u1, y0..y1, off — sirtdan chiqishi */
  const patch = (l, s, u0, u1, y0, y1, off, nu = 6, taper = 0) => {
    const zz = s > 0 ? zF : zR,
      rows = [],
      nv = low ? 2 : Math.max(2, Math.ceil((y1 - y0) / 0.035));
    if (off < 0.012) off += (y1 - y0) * 0.03; // baland bezak egri sirtga botib qolmasin
    for (let j = 0; j <= nv; j++) {
      const row = [];
      for (let i = 0; i <= nu; i++) {
        const f = i / nu,
          u = lerp(u0, u1, f);
        const tp = taper * (u0 < 0 && u1 > 0 ? Math.abs(f * 2 - 1) : u0 >= 0 ? 1 - f : f);
        const y = lerp(y0 + tp, y1 - tp, j / nv);
        const p = face(s, u, y, faceTop(s, u));
        const n = Math.abs(u) ** 4 * 0.5;
        row.push([p[0] + Math.sign(u) * off * n, p[1], p[2] + s * off]);
      }
      rows.push(row);
    }
    out[l].push(grid(rows, s > 0));
    // chetlari ochiq qolmasin: tor "devorcha"
    const edge = (list) => grid([list, list.map(([x, y, z]) => [x, y, z - s * (off + 0.02)])], s < 0);
    if (!low) out[l].push(edge(rows[nv]), edge([...rows[0]].reverse()));
  };
  /** Yon devor bo'ylab ingichka chiziq (eshik choki, molding) */
  const line = (l, pts, w, off) => {
    for (const s of [-1, 1]) {
      const rows = pts.map(([z, y], i) => {
        const a = pts[Math.max(0, i - 1)],
          b = pts[Math.min(pts.length - 1, i + 1)];
        const dz = b[0] - a[0],
          dy = b[1] - a[1],
          q = Math.hypot(dz, dy) || 1;
        return [-1, 1].map((e) => {
          const zz = z + (e * w * dy) / q / 2,
            yy = y - (e * w * dz) / q / 2;
          return [s * (sideX(zz, yy) + off), yy, zz];
        });
      });
      const g = grid(rows, false);
      // tashqariga qarasin
      const n = g.attributes.normal;
      if (n.getX(0) * s < 0) out[l].push(grid(rows, true));
      else out[l].push(g);
    }
  };

  // ───────── salon: oynalar, ustunlar, tom ─────────
  const gw = (sideX(0, belt) - 0.012) * 2;
  const lean = (g) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = clamp((p.getY(i) - belt) / (roof - belt), 0, 1.15);
      // oldi va orqasi ham yuqoridan ko'rinishda biroz yumaloq
      const x = p.getX(i) * (1 - Q.lean * k);
      p.setX(i, x);
    }
    return g;
  };
  const extrude = (l, shape, width, bt, bs) => {
    const depth = Math.max(0.01, width - 2 * bt);
    let g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelSegments: low ? 1 : 4, curveSegments: low ? 5 : 14 });
    g.rotateY(-Math.PI / 2);
    g.translate(depth / 2, 0, 0);
    out[l].push(toCreasedNormals(lean(flat(g)), 0.7));
  };
  const gs = new THREE.Shape();
  gs.moveTo(wsBase + 0.04, belt - 0.03);
  gs.quadraticCurveTo(wsTop + (wsBase - wsTop) * 0.24, roof - 0.03, wsTop, roof - 0.015);
  gs.quadraticCurveTo((wsTop + roofEnd) / 2, roof + 0.03, roofEnd, roof - 0.015);
  gs.quadraticCurveTo(rearBase + (roofEnd - rearBase) * 0.18, roof - 0.05, rearBase, belt - 0.03);
  gs.closePath();
  extrude('glass', gs, gw, 0.05, 0.018);
  const z1 = wsTop - 0.02,
    z2 = roofEnd + 0.02,
    zm = (z1 + z2) / 2,
    rs = new THREE.Shape();
  rs.moveTo(z1 + 0.05, roof - 0.045);
  rs.quadraticCurveTo(zm, roof + 0.012, z2 - 0.05, roof - 0.045);
  rs.lineTo(z2, roof + 0.005);
  rs.quadraticCurveTo(zm, roof + 0.062, z1, roof + 0.005);
  rs.closePath();
  extrude('paint', rs, gw + 0.03, 0.045, 0.02);
  const px = gw / 2 + 0.004;
  const strut = (l, x, za, ya, zb, yb, t, w) => {
    const g = new THREE.BoxGeometry(w, t, Math.hypot(zb - za, yb - ya), 1, 1, 5);
    g.rotateX(-Math.atan2(yb - ya, zb - za));
    g.translate(x, (ya + yb) / 2, (za + zb) / 2);
    out[l].push(lean(flat(g)));
  };
  // oyna egri chizig'i bo'ylab ustunlar
  const curve = (p0, p1, p2, t) => [0, 1].map((i) => (1 - t) * (1 - t) * p0[i] + 2 * t * (1 - t) * p1[i] + t * t * p2[i]);
  const arc = (p0, p1, p2, tk, w) => {
    const M = low ? 2 : 6;
    // qalin ustun oynadan tashqariga chiqmasin — salon markazi tomonga suriladi
    const at = (t) => {
      const p = curve(p0, p1, p2, t),
        q = curve(p0, p1, p2, Math.min(1, t + 0.02)),
        o = curve(p0, p1, p2, Math.max(0, t - 0.02));
      let nz = q[1] - o[1],
        ny = -(q[0] - o[0]);
      const n = Math.hypot(nz, ny) || 1,
        sg = nz * (zm - p[0]) + ny * ((belt + roof) / 2 - p[1]) < 0 ? -1 : 1;
      const e = 0.028 * sg,
        d = tk * (tk > 0.1 ? 0.4 + 0.6 * ss(t, 0, 0.45) : 1) * sg - e; // orqa ustun tomdan pastga kengayadi
      return [[p[0] - (nz / n) * e, p[1] - (ny / n) * e], [p[0] + (nz / n) * d, p[1] + (ny / n) * d]];
    };
    for (const s of [-1, 1]) {
      const rows = [];
      for (let i = 0; i <= M; i++) {
        const [o, q] = at(i / M);
        const X = (y, e) => s * (px + e) * (1 - Q.lean * clamp((y - belt) / (roof - belt), 0, 1.15));
        rows.push([[X(o[1], -w), o[1], o[0]], [X(o[1], 0.014), o[1], o[0]], [X(q[1], 0.014), q[1], q[0]], [X(q[1], -w), q[1], q[0]]]);
      }
      const mid = grid(rows.map((r) => r.slice(1, 3)));
      out.paint.push(toCreasedNormals(grid(rows, mid.attributes.normal.getX(0) * s < 0), 0.7));
    }
  };
  arc([wsBase + 0.02, belt - 0.02], [wsTop + (wsBase - wsTop) * 0.24, roof - 0.03], [wsTop, roof - 0.012], 0.065, 0.05);
  arc([roofEnd, roof - 0.012], [rearBase + (roofEnd - rearBase) * 0.18, roof - 0.05], [rearBase + 0.02, belt - 0.02], S.doors === 2 ? 0.2 : 0.14, 0.05);
  if (S.doors === 4 && !S.panel) {
    const zb = wsTop + (roofEnd - wsTop) * 0.46;
    for (const s of [-1, 1]) strut('dark', s * (px + 0.002), zb - 0.02, belt - 0.02, zb + 0.02, roof - 0.01, 0.1, 0.045);
  }
  for (const s of [-1, 1]) {
    // oyna ostidagi xrom chiziq
    const rb = rearBase + (S.doors === 2 ? 0.42 : 0.2);
    box('chrome', 0.014, 0.014, wsBase - rb - 0.1, s * (gw / 2 + 0.016), belt + 0.022, (wsBase + rb) / 2);
    // tom relslari
    if (Q.rails) box('chrome', 0.035, 0.035, wsTop - roofEnd - 0.3, s * (gw / 2) * (1 - Q.lean) * 0.94, roof + 0.075, zm, 0.012);
  }
  if (S.panel) {
    const g = new THREE.BoxGeometry(gw + 0.03, roof - belt + 0.02, 0.75 - rearBase, 1, 2, 1);
    g.translate(0, (roof + belt) / 2, (0.75 + rearBase) / 2);
    out.paint.push(lean(flat(g)));
  }
  if (S.bed) {
    const a = -h + 0.14,
      b = rearBase - 0.12;
    box('dark', W - 0.26, 0.02, b - a, 0, belt + 0.03, (a + b) / 2);
    for (const s of [-1, 1]) box('paint', 0.09, 0.09, b - a, s * (W / 2 - 0.13), belt + 0.045, (a + b) / 2, 0.03);
    box('paint', W - 0.24, 0.09, 0.08, 0, belt + 0.045, a, 0.03);
    box('paint', W - 0.22, 0.32, 0.07, 0, belt + 0.16, b + 0.03, 0.02);
  }
  if (S.sign) {
    box('lit', 0.6, 0.17, 0.2, 0, roof + 0.16, zm, 0.05);
    box('dark', 0.66, 0.03, 0.26, 0, roof + 0.068, zm);
  }

  // ───────── oldi ─────────
  const yN = faceTop(1, 0.7); // kapot labi
  const hy1 = yN - 0.045,
    hy0 = hy1 - (kind === 'van' || kind === 'pickup' || kind === 'suv' ? 0.15 : 0.105);
  for (const s of [-1, 1]) {
    const a = s > 0 ? 0.52 : -0.97,
      b = s > 0 ? 0.97 : -0.52;
    patch('dark', 1, a, b, hy0, hy1, 0.006, 5, 0.012); // fara korpusi
    patch('head', 1, s > 0 ? 0.57 : -0.94, s > 0 ? 0.94 : -0.57, hy1 - 0.036, hy1 - 0.014, 0.014, 5); // LED chiziq
    patch('head', 1, s > 0 ? 0.62 : -0.8, s > 0 ? 0.8 : -0.62, hy0 + 0.018, hy0 + 0.05, 0.014, 3); // linza
    patch('dark', 1, s > 0 ? 0.62 : -0.93, s > 0 ? 0.93 : -0.62, c + 0.12, c + 0.24, 0.008, 4, 0.02); // yon havo olgich
  }
  const gy1 = hy1 - 0.03,
    gy0 = c + 0.3;
  if (gy1 - gy0 > 0.06) {
    patch('dark', 1, -0.46, 0.46, gy0, gy1, 0.008, 8, 0.03); // radiator panjarasi
    if (!low) for (let k = 1; k <= 4; k++) patch('chrome', 1, -0.42, 0.42, lerp(gy0, gy1, k / 5) - 0.004, lerp(gy0, gy1, k / 5) + 0.004, 0.026, 8);
    patch('chrome', 1, -0.47, 0.47, gy1 - 0.008, gy1 + 0.006, 0.027, 8);
  }
  patch('dark', 1, -0.6, 0.6, c + 0.07, c + 0.19, 0.008, 8, 0.02); // pastki havo olgich
  patch('dark', 1, -0.97, 0.97, c + 0.052, c + 0.075, 0.035, 10); // splitter

  // ───────── orqasi ─────────
  const yT = faceTop(-1, 0.7) - 0.05;
  const T = (l, u0, u1, y0, y1, o, n = 6) => patch(l, -1, u0, u1, y0, y1, o, n);
  if (Q.tail === 'full') {
    T('dark', -0.95, 0.95, yT - 0.15, yT, 0.006, 12);
    T('tail', -0.93, 0.93, yT - 0.05, yT - 0.022, 0.014, 12);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      const a = 0.9 - k * 0.11;
      T('tail', s > 0 ? a - 0.075 : -a, s > 0 ? a : -a + 0.075, yT - 0.125, yT - 0.068, 0.014, 2);
    }
  } else if (Q.tail === 'bar') {
    T('dark', -0.95, 0.95, yT - 0.13, yT, 0.006, 12);
    T('tail', -0.92, 0.92, yT - 0.034, yT - 0.018, 0.013, 12);
    for (const s of [-1, 1]) T('tail', s > 0 ? 0.6 : -0.93, s > 0 ? 0.93 : -0.6, yT - 0.11, yT - 0.05, 0.014, 4);
  } else if (Q.tail === 'c') {
    for (const s of [-1, 1]) {
      const r = (a, b) => (s > 0 ? [a, b] : [-b, -a]);
      T('dark', ...r(0.58, 0.96), yT - 0.2, yT, 0.006, 4);
      T('tail', ...r(0.61, 0.94), yT - 0.04, yT - 0.015, 0.014, 4);
      T('tail', ...r(0.61, 0.94), yT - 0.185, yT - 0.16, 0.014, 4);
      T('tail', ...r(0.87, 0.94), yT - 0.185, yT - 0.015, 0.0145, 1);
    }
  } else {
    for (const s of [-1, 1]) {
      const r = (a, b) => (s > 0 ? [a, b] : [-b, -a]);
      T('dark', ...r(0.82, 0.99), yT - 0.42, yT, 0.006, 2);
      T('tail', ...r(0.84, 0.97), yT - 0.2, yT - 0.02, 0.014, 2);
      T('tail', ...r(0.84, 0.97), yT - 0.4, yT - 0.32, 0.014, 2);
    }
  }
  T('dark', -0.72, 0.72, c + 0.03, c + 0.2, 0.01, 8); // diffuzor
  if (!low) for (const x of [-0.3, -0.1, 0.1, 0.3]) box('dark', 0.015, 0.12, 0.12, x * W * 0.9, c + 0.1, -h - 0.005);
  // egzoz quvurlari
  for (const s of [-1, 1])
    for (const k of Q.quad ? [0, 1] : [0]) {
      const x = s * W * (0.3 - k * 0.065);
      const g = new THREE.CylinderGeometry(0.042, 0.046, 0.14, low ? 8 : 18, 1, true);
      g.rotateX(Math.PI / 2);
      g.translate(x, c + 0.1, -h - 0.015);
      out.chrome.push(flat(g));
      const d = new THREE.CircleGeometry(0.04, low ? 8 : 16);
      d.rotateY(Math.PI);
      d.translate(x, c + 0.1, -h - 0.05);
      out.dark.push(flat(d));
    }
  // spoyler (rasmdagi sport kupe kabi)
  if (Q.wing) {
    const zw = -h + 0.2,
      yw = tailY + 0.2;
    const g = new THREE.BoxGeometry(W * 0.88, 0.028, 0.27, 8, 1, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (Math.abs(p.getX(i)) / (W * 0.44)) ** 3 * -0.02);
    g.computeVertexNormals();
    g.rotateX(0.12);
    g.translate(0, yw, zw);
    out.dark.push(flat(g));
    for (const s of [-1, 1]) {
      box('dark', 0.02, 0.21, 0.13, s * W * 0.3, tailY + 0.09, zw + 0.03);
      box('dark', 0.02, 0.1, 0.3, s * W * 0.44, yw + 0.01, zw);
    }
  } else if (S.doors === 4 && !S.panel && !S.bed && rearBase - roofEnd > -0.5) {
    box('paint', gw * 0.78, 0.03, 0.2, 0, roof - 0.005, roofEnd - 0.06, 0.012, 0.12); // tom spoyleri (SUV, hetchbek)
  }

  // raqamlar
  const row = Math.max(0, Object.keys(LOOK).indexOf(kind));
  const plate = (s, y) => {
    const g = new THREE.PlaneGeometry(0.52, 0.125);
    const uv = g.attributes.uv,
      n = PLATES.length;
    for (let i = 0; i < 4; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / n);
    if (s < 0) g.rotateY(Math.PI);
    const p = face(s, 0, y, faceTop(s, 0));
    g.translate(0, y, p[2] + s * 0.03);
    out.plate.push(flat(g));
    box('dark', 0.55, 0.15, 0.03, 0, y, p[2] + s * 0.012, 0.01);
  };
  plate(1, c + 0.25);
  plate(-1, Math.min(yT - 0.24, c + 0.42));

  // ───────── yon tomon ─────────
  const yb = c + 0.1;
  const col = (z) => {
    const l = [];
    for (let k = 0; k <= (low ? 3 : 8); k++) l.push([z, lerp(Math.max(yb, botY(z) + 0.02), topY(z) - CR - 0.005, k / (low ? 3 : 8))]);
    return l;
  };
  const doorZ = S.doors === 4 ? [wsBase - 0.02, wsTop + (roofEnd - wsTop) * 0.46, Math.max(rearBase + 0.25, axR + 0.18)] : [wsBase - 0.02, Math.max(rearBase + 0.35, axR + ra + 0.06)];
  for (const z of doorZ) line('dark', col(z), 0.011, 0.002);
  line('dark', Array.from({ length: low ? 4 : 12 }, (_, i) => [lerp(doorZ[0], doorZ[doorZ.length - 1], i / (low ? 3 : 11)), yb]), 0.011, 0.002);
  for (let k = 0; k < doorZ.length - 1; k++)
    for (const s of [-1, 1]) {
      const z = doorZ[k + 1] + 0.2,
        y = belt - 0.13;
      box('chrome', 0.02, 0.022, 0.17, s * (sideX(z, y) + 0.012), y, z, 0.008);
    }
  for (const s of [-1, 1]) {
    // ko'zgu: yumaloq qobiq, oyoqchasi, oynasi
    const mx = gw / 2 + 0.13;
    box('paint', 0.21, 0.13, 0.1, s * mx, belt + 0.12, wsBase - 0.2, 0.045);
    box('dark', 0.1, 0.03, 0.05, s * (gw / 2 + 0.03), belt + 0.055, wsBase - 0.19);
    box('chrome', 0.17, 0.095, 0.006, s * mx, belt + 0.12, wsBase - 0.253);
    // qora ostona
    box('dark', 0.05, 0.085, axF - axR - ra * 2 - 0.04, s * (W / 2 - 0.045), c + 0.025, (axF + axR) / 2);
  }
  // g'ildirak qanoti ichi va (SUV, pikap) qora plastik hoshiya
  for (const ax of [axF, axR])
    for (const s of [-1, 1]) {
      const A = low ? 6 : 14,
        rows = [];
      for (let k = 0; k <= A; k++) {
        const a = (k / A) * Math.PI,
          y = Math.max(c - 0.02, wr + ra * Math.sin(a)),
          z = ax + ra * Math.cos(a);
        const x = sideX(z, y + 0.005);
        rows.push([[s * (x - 0.002), y, z], [s * (x - 0.34), y, z]]);
      }
      out.dark.push(grid(rows, s > 0));
      const back = new THREE.CircleGeometry(ra, low ? 8 : 16);
      back.rotateY((s * Math.PI) / 2);
      back.translate(s * (W / 2 - 0.33), wr + 0.02, ax);
      out.dark.push(flat(back));
      if (Q.clad) {
        const B = [];
        for (let k = 0; k <= A; k++) {
          const a = (k / A) * Math.PI;
          B.push([0, 0.075].map((e) => {
            const y = Math.max(c, wr + (ra + e) * Math.sin(a)),
              z = ax + (ra + e) * Math.cos(a);
            return [s * (sideX(z, y) + 0.008), y, z];
          }));
        }
        out.dark.push(grid(B, s > 0));
      }
    }
  box('dark', W - 0.34, 0.04, L - 0.5, 0, c + 0.015, 0); // tagi

  const merge = (l) => {
    if (!l.length) return null;
    for (const g of l) {
      for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    return mergeGeometries(l, false);
  };
  return Object.fromEntries(Object.entries(out).map(([k, l]) => [k, merge(l)]));
}

/** Sport disk: konus shaklidagi 5 juft parrak, chuqur gardish, tormoz diski. Birlik radius, kenglik 1 (x o'qi) */
export function wheelRim() {
  const rim = [];
  for (const s of [-1, 1]) {
    // gardish (ichkariga botgan)
    const prof = [[0.72, 0.5], [0.745, 0.47], [0.7, 0.4], [0.645, 0.12]].map(([r, x]) => new THREE.Vector2(r, x * s));
    const g = new THREE.LatheGeometry(s > 0 ? [...prof].reverse() : prof, 32);
    g.rotateZ(-Math.PI / 2);
    rim.push(flat(g));
    const cap = new THREE.CylinderGeometry(0.1, 0.13, 0.1, 18);
    cap.rotateZ(Math.PI / 2);
    cap.translate(s * 0.3, 0, 0);
    rim.push(flat(cap));
    for (let k = 0; k < 5; k++)
      for (const e of [-1, 1]) {
        const a = (k / 5) * Math.PI * 2 + e * 0.13;
        const sp = new THREE.BoxGeometry(0.12, 0.6, 0.07, 1, 3, 1);
        const p = sp.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const t = p.getY(i) / 0.6 + 0.5;
          p.setX(i, p.getX(i) + s * (0.27 + 0.12 * t * t));
          p.setZ(i, p.getZ(i) * (1.15 - 0.35 * t) - e * 0.035 * (1 - t));
        }
        sp.translate(0, 0.4, 0);
        sp.computeVertexNormals();
        sp.rotateX(a);
        rim.push(flat(sp));
      }
  }
  // tormoz diski
  const disc = new THREE.CylinderGeometry(0.48, 0.48, 0.12, 28);
  disc.rotateZ(Math.PI / 2);
  rim.push(flat(disc));
  return mergeGeometries(rim, false);
}
