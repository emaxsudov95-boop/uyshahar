// O'yin xaritasi: ko'chada yurganda burchakda turadigan mini-xarita (yo'nalish bo'yicha aylanadi) va
// M tugmasi / bosish bilan ochiladigan katta xarita. Unda: yo'llar, ko'prik, ko'l, uylar, minoralar, poyga trassasi,
// qishloq, yo'ldagi mashinalar (taksilar sariq), do'stlar (ismi bilan), o'zingiz va o'z mashinangiz.
// Taksi/kuryer ishida — Yandex navigatoridagidek yo'llar bo'ylab marshrut chizig'i, A (olish) va B (yetkazish) nuqtalari.
import {
  BRIDGE, BUSINESS_AREA, CENTER_TOWER, ELYOR_TOWER, FAR_SHORE, PARK, RACE, RACE_ROAD_X, ROADS_X, ROADS_Z, ROAD_W,
  SHORE_Z, TOWER, RESTAURANT, MALL, CARWASH, OSHXONA, AZS_LIST, BEACH, PIER, VILLAGE_ALL, VILLAGE_PUBLIC, VILLAGE_ROADS_X, VILLAGE_ROADS_Z, bridgeX, WORLD, EDGE_X, EDGE_N, EDGE_S, MAHALLAS, FIELDS_X,
  OFFROAD, PASTURES, SWAMPS, SWAMP_LEVEL, TRAIL_SPUR, terrainH, trailPoints,
  BUS_STOPS, LINK_Z, METRO_LINE, STADIUM, STATIONS, WEST_BLOCKS, WEST_EDGE, WEST_X,
} from '../three/layout.js';
import { h } from '../utils.js';

const WB = WORLD; // xarita chegarasi (dunyo koordinatalari)
// katta xaritaning boshlang'ich ko'rinishi (hamma muhim joylar)
const VB = { x1: FIELDS_X - 365, x2: BUSINESS_AREA.x2 + 40, z1: RACE.cz - RACE.r - 30, z2: OFFROAD.z2 + 25 };
const PASTURE_NAMES = { cows: '🐄 Ferma', horses: '🐎 Otxona', sheep: "🐑 Qo'ylar", goats: '🐐 Echkilar' };
const VILLAGE_C = { x: (VILLAGE_ROADS_X[0] + VILLAGE_ROADS_X[VILLAGE_ROADS_X.length - 1]) / 2, z: (VILLAGE_ROADS_Z[0] + VILLAGE_ROADS_Z[VILLAGE_ROADS_Z.length - 1]) / 2 };
/** Mahalla nomi xaritada qayerda yoziladi */
const mahallaLabel = (m) => (m.id === 'markaz' ? [0, 80] : [(m.x1 + m.x2) / 2, (m.z1 + m.z2) / 2]);
const RES = 1.25; // statik xaritada 1 metr = 1.25 px
const C = {
  land: '#1d2420',
  city: '#252b2e',
  green: '#2a4630',
  water: '#1b3a55',
  waterEdge: '#2c5878',
  road: '#5a626c',
  roadHi: '#7d8692',
  dirt: '#6b5a43',
  field: '#3a4a2c',
  house: '#4a525c',
  tower: '#8a96a6',
  plaza: '#30363c',
  route: '#5b6cff',
};

// ─────────── Yo'llar grafi va marshrut (Dijkstra) ───────────
function buildGraph() {
  const nodes = [];
  const adj = [];
  const edges = [];
  const keys = new Map();
  const node = (x, z) => {
    const k = `${Math.round(x)},${Math.round(z)}`;
    if (keys.has(k)) return keys.get(k);
    keys.set(k, nodes.length);
    nodes.push({ x, z });
    adj.push([]);
    return nodes.length - 1;
  };
  const line = (pts) => {
    for (let i = 1; i < pts.length; i++) {
      const a = node(...pts[i - 1]),
        b = node(...pts[i]);
      const d = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
      adj[a].push([b, d]);
      adj[b].push([a, d]);
      edges.push([a, b]);
    }
  };
  for (const x of ROADS_X) line(ROADS_Z.map((z) => [x, z]));
  for (const z of ROADS_Z) line(ROADS_X.map((x) => [x, z]));
  // yangi shahar va uni bog'laydigan yo'llar (Sohil ko'chasi ko'prik burilishidan o'tadi)
  for (const x of WEST_X) line(ROADS_Z.map((z) => [x, z]));
  for (const z of ROADS_Z) line(WEST_X.map((x) => [x, z]));
  LINK_Z.forEach((z, i) => line(i === LINK_Z.length - 1 ? [[BRIDGE.x, z], [WEST_X[0], z]] : [[ROADS_X[0], z], [WEST_X[0], z]]));
  // shahardan ko'prik orqali qishloqqa
  const B = BRIDGE;
  const zs = ROADS_Z[ROADS_Z.length - 1];
  const bp = [
    [ROADS_X[0], zs],
    [B.x, zs],
  ];
  for (let z = B.z1; z < B.z2; z += 8) bp.push([bridgeX(z), z]);
  bp.push([B.x, B.z2], [B.x, VILLAGE_ROADS_Z[0]]);
  line(bp);
  for (const x of VILLAGE_ROADS_X) line(VILLAGE_ROADS_Z.map((z) => [x, z]));
  for (const z of VILLAGE_ROADS_Z) line(VILLAGE_ROADS_X.map((x) => [x, z]));
  // poyga trassasiga yo'l
  line([
    [RACE_ROAD_X, ROADS_Z[0]],
    [RACE_ROAD_X, RACE.cz + RACE.r],
  ]);
  return { nodes, adj, edges };
}

function snap(G, x, z) {
  let best = null;
  for (const [a, b] of G.edges) {
    const A = G.nodes[a],
      Bn = G.nodes[b];
    const vx = Bn.x - A.x,
      vz = Bn.z - A.z;
    const L2 = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - A.x) * vx + (z - A.z) * vz) / L2));
    const px = A.x + vx * t,
      pz = A.z + vz * t;
    const d = Math.hypot(x - px, z - pz);
    if (!best || d < best.d) best = { a, b, t, x: px, z: pz, d };
  }
  return best;
}

/** Yo'llar bo'ylab marshrut: { pts: [{x,z}], dist } */
function route(G, from, to) {
  const direct = Math.hypot(to.x - from.x, to.z - from.z);
  if (direct < 35) return { pts: [from, to], dist: direct };
  const s = snap(G, from.x, from.z),
    e = snap(G, to.x, to.z);
  if (!s || !e) return { pts: [from, to], dist: direct };
  const N = G.nodes;
  const dd = (p, i) => Math.hypot(p.x - N[i].x, p.z - N[i].z);
  // bir xil qirrada bo'lsa — to'g'ridan-to'g'ri
  if ((s.a === e.a && s.b === e.b) || (s.a === e.b && s.b === e.a)) {
    const pts = [from, { x: s.x, z: s.z }, { x: e.x, z: e.z }, to];
    return { pts, dist: s.d + Math.hypot(e.x - s.x, e.z - s.z) + e.d };
  }
  const n = N.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  dist[s.a] = dd(s, s.a);
  dist[s.b] = dd(s, s.b);
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) break;
    done[u] = 1;
    for (const [v, w] of G.adj[u])
      if (dist[u] + w < dist[v]) {
        dist[v] = dist[u] + w;
        prev[v] = u;
      }
  }
  const ea = dist[e.a] + dd(e, e.a),
    eb = dist[e.b] + dd(e, e.b);
  let u = ea <= eb ? e.a : e.b;
  const total = Math.min(ea, eb);
  if (!isFinite(total)) return { pts: [from, to], dist: direct };
  const chain = [];
  while (u >= 0) {
    chain.push(N[u]);
    u = prev[u];
  }
  chain.reverse();
  return { pts: [from, { x: s.x, z: s.z }, ...chain, { x: e.x, z: e.z }, to], dist: total + s.d + e.d };
}

const fmtDist = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m / 10) * 10} m`);

export class Minimap {
  constructor(world) {
    this.world = world;
    this.active = false;
    this.big = false;
    this.radius = 110; // ko'rinadigan radius, metr
    this.G = buildGraph();
    this.route = null;
    this._routeT = 0;
    this._routeKey = '';
    this.el = h(`<div class="minimap-root" style="display:none">
      <div data-mini class="minimap pe" title="Xarita (M — katta xarita)">
        <canvas></canvas>
        <div data-chip class="minimap-chip" style="display:none"></div>
      </div>
      <div data-big class="bigmap pe" style="display:none">
        <div class="bigmap-card glass">
          <div class="flex items-center justify-between mb-2 gap-3">
            <div><div class="text-[11px] uppercase tracking-[0.25em] text-sand-300">Xarita</div><div class="font-serif text-[26px] leading-none">Sensey City va atrofi</div></div>
            <div class="flex items-center gap-3">
              <div class="text-[11px] text-mute hidden md:flex items-center gap-3">
                <span><i class="lg-dot" style="background:#fff;border-color:#5b6cff"></i>Siz</span>
                <span><i class="lg-dot" style="background:#ef6b5b"></i>Do'stlar</span>
                <span><i class="lg-dot" style="background:#f2c14e"></i>Taksi</span>
                <span><i class="lg-dot" style="background:#c9ced6"></i>Mashinalar</span>
                <span><i class="lg-dot" style="background:#ff5a5f"></i>A — olish</span>
                <span><i class="lg-dot" style="background:#5b6cff"></i>B — manzil</span>
              </div>
              <button data-close class="w-9 h-9 rounded-full btn-ghost flex items-center justify-center text-lg">✕</button>
            </div>
          </div>
          <canvas></canvas>
          <div class="text-[11px] text-mute mt-2">M — xaritani yopish · sichqoncha g'ildiragi — kattalashtirish</div>
        </div>
      </div>
    </div>`);
    this.mini = this.el.querySelector('[data-mini]');
    this.miniCanvas = this.mini.querySelector('canvas');
    this.chip = this.el.querySelector('[data-chip]');
    this.bigEl = this.el.querySelector('[data-big]');
    this.bigCanvas = this.bigEl.querySelector('canvas');
    this.bigZoom = 1;
    this.mini.onclick = () => this.toggleBig(true);
    this.el.querySelector('[data-close]').onclick = () => this.toggleBig(false);
    this.bigEl.addEventListener('click', (e) => {
      if (e.target === this.bigEl) this.toggleBig(false);
    });
    this.bigCanvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.bigZoom = Math.max(1, Math.min(5, this.bigZoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2)));
      },
      { passive: false }
    );
    addEventListener('keydown', (e) => {
      if (!this.active || e.repeat || e.code !== 'KeyM') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      this.toggleBig();
    });
    this._loop = this._loop.bind(this);
  }

  setActive(on) {
    if (on === this.active) return;
    this.active = on;
    this.el.style.display = on ? '' : 'none';
    if (!on) {
      this.toggleBig(false);
      return;
    }
    this._ensureStatic();
    this._last = 0;
    requestAnimationFrame(this._loop);
  }

  toggleBig(on = !this.big) {
    this.big = on && this.active;
    this.bigEl.style.display = this.big ? '' : 'none';
    if (this.big) {
      this.bigZoom = 1;
      this.world.setGameMode?.(false);
      this.draw();
    }
  }

  _loop(t) {
    if (!this.active) return;
    if (t - this._last > 45) {
      this._last = t;
      this.draw();
    }
    requestAnimationFrame(this._loop);
  }

  // ─────────── statik xarita (bir marta chiziladi) ───────────
  _ensureStatic() {
    const boxes = this.world.street.boxes || [];
    if (this.static && this._boxN === boxes.length) return;
    this._boxN = boxes.length;
    const cv = this.static || document.createElement('canvas');
    cv.width = Math.round((WB.x2 - WB.x1) * RES);
    cv.height = Math.round((WB.z2 - WB.z1) * RES);
    const g = cv.getContext('2d');
    g.setTransform(RES, 0, 0, RES, -WB.x1 * RES, -WB.z1 * RES); // endi dunyo koordinatalarida chizamiz
    g.fillStyle = C.land;
    g.fillRect(WB.x1, WB.z1, WB.x2 - WB.x1, WB.z2 - WB.z1);
    // shahar maydoni, biznes markaz
    g.fillStyle = C.city;
    g.fillRect(-EDGE_X - 5, EDGE_N - 5, EDGE_X * 2 + 10, EDGE_S - EDGE_N + 10);
    g.fillRect(WEST_EDGE.x1 - 5, EDGE_N - 5, WEST_EDGE.x2 - WEST_EDGE.x1 + 10, EDGE_S - EDGE_N + 10);
    // mahallalar — har biri o'z rangida (och)
    g.globalAlpha = 0.13;
    for (const m of MAHALLAS) {
      g.fillStyle = m.color;
      g.fillRect(m.x1, m.z1, m.x2 - m.x1, m.z2 - m.z1);
    }
    g.globalAlpha = 1;
    g.fillStyle = C.plaza;
    const A = BUSINESS_AREA;
    g.fillRect(A.x1, A.z1, A.x2 - A.x1, A.z2 - A.z1);
    // bog'
    g.fillStyle = C.green;
    g.fillRect(PARK.x - PARK.size / 2, PARK.z - PARK.size / 2, PARK.size, PARK.size);
    for (const b of WEST_BLOCKS) {
      g.fillStyle = b.type === 'park' ? C.green : b.type === 'square' || b.type === 'plaza' ? '#3a4148' : '#28332b';
      g.fillRect(b.x - 27, b.z - 27, 54, 54);
    }
    // stadion
    {
      const S = STADIUM;
      g.fillStyle = C.plaza;
      g.fillRect(S.plaza.x1, S.plaza.z1, S.plaza.x2 - S.plaza.x1, S.plaza.z2 - S.plaza.z1);
      g.fillStyle = '#4d7fb0';
      g.beginPath();
      g.ellipse(S.x, S.z, S.a, S.b, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#3f8a45';
      g.fillRect(S.x - S.pw / 2, S.z - S.pd / 2, S.pw, S.pd);
    }
    // qishloq dalalari
    g.fillStyle = C.field;
    for (let i = 0; i < 6; i++) g.fillRect(FIELDS_X - 40 - (i % 3) * 95, FAR_SHORE + 13 + Math.floor(i / 3) * 210, 82, 200);
    for (const bl of VILLAGE_ALL) {
      g.fillStyle = '#26301f';
      g.fillRect(bl.x - 29, bl.z - 29, 58, 58);
    }
    // tepaliklar (offroad hudud) — balandlik bo'yicha soyalangan
    {
      const O = OFFROAD;
      for (let x = O.x1; x < O.x2; x += 6)
        for (let z = O.z1; z < O.z2; z += 6) {
          const hh = terrainH(x + 3, z + 3);
          if (hh < SWAMP_LEVEL) g.fillStyle = '#2f3d2c';
          else {
            const k = Math.min(1, hh / 10);
            g.fillStyle = `rgb(${Math.round(36 + k * 40)},${Math.round(52 + k * 34)},${Math.round(36 + k * 14)})`;
          }
          g.fillRect(x, z, 6.4, 6.4);
        }
      // botqoqlar
      g.fillStyle = '#3c5a4a';
      for (const s of SWAMPS) {
        g.beginPath();
        g.arc(s.x, s.z, s.r * 1.15, 0, Math.PI * 2);
        g.fill();
      }
    }
    // yaylovlar (fermalar)
    for (const p of PASTURES) {
      g.fillStyle = '#34482a';
      g.fillRect(p.x1, p.z1, p.x2 - p.x1, p.z2 - p.z1);
      g.strokeStyle = '#8c6d4b';
      g.lineWidth = 1.5;
      g.strokeRect(p.x1, p.z1, p.x2 - p.x1, p.z2 - p.z1);
    }
    // ko'l
    g.fillStyle = C.water;
    g.fillRect(WB.x1, SHORE_Z, WB.x2 - WB.x1, FAR_SHORE - SHORE_Z);
    g.fillStyle = C.waterEdge;
    g.fillRect(WB.x1, SHORE_Z, WB.x2 - WB.x1, 3);
    g.fillRect(WB.x1, FAR_SHORE - 3, WB.x2 - WB.x1, 3);
    // sohil plyaji (qum) va pirs
    g.fillStyle = '#d9c391';
    g.fillRect(BEACH.x1, FAR_SHORE - 4, BEACH.x2 - BEACH.x1, BEACH.z2 - FAR_SHORE + 4);
    g.fillStyle = '#9a7650';
    g.fillRect(PIER.x - PIER.w / 2 - 0.5, PIER.z1, PIER.w + 1, PIER.z2 - PIER.z1);
    // yo'llar
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const stroke = (pts, w, col) => {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
      g.stroke();
    };
    const roads = [];
    for (const x of ROADS_X) roads.push([[x, ROADS_Z[0]], [x, ROADS_Z[ROADS_Z.length - 1]]]);
    for (const z of ROADS_Z) roads.push([[ROADS_X[0], z], [ROADS_X[ROADS_X.length - 1], z]]);
    for (const x of WEST_X) roads.push([[x, ROADS_Z[0]], [x, ROADS_Z[ROADS_Z.length - 1]]]);
    for (const z of ROADS_Z) roads.push([[WEST_X[WEST_X.length - 1], z], [LINK_Z.includes(z) ? ROADS_X[0] : WEST_X[0], z]]);
    const B = BRIDGE;
    const bridge = [[ROADS_X[0], ROADS_Z[ROADS_Z.length - 1]], [B.x, ROADS_Z[ROADS_Z.length - 1]]];
    for (let z = B.z1; z <= B.z2; z += 3) bridge.push([bridgeX(z), z]);
    bridge.push([B.x, VILLAGE_ROADS_Z[0]]);
    roads.push(bridge);
    roads.push([[RACE_ROAD_X, ROADS_Z[0]], [RACE_ROAD_X, RACE.cz + RACE.r]]);
    for (const r of roads) stroke(r, ROAD_W + 2, '#3d444c');
    for (const r of roads) stroke(r, ROAD_W, C.road);
    // ko'prik — ochroq, chetlari bilan
    stroke(bridge.slice(2, -1), B.w + 2, '#2a2f35');
    stroke(bridge.slice(2, -1), B.w - 2, C.roadHi);
    // qishloq tuproq yo'llari
    for (const x of VILLAGE_ROADS_X) stroke(VILLAGE_ROADS_Z.map((z) => [x, z]), 8, C.dirt);
    for (const z of VILLAGE_ROADS_Z) stroke(VILLAGE_ROADS_X.map((x) => [x, z]), 8, C.dirt);
    // offroad yo'l (halqa) va unga kirish
    const trail = trailPoints(6);
    g.setLineDash([]);
    stroke([...trail, trail[0]], 7, '#8a6a42');
    stroke(TRAIL_SPUR, 7, '#8a6a42');
    // poyga trassasi
    const { cx, cz, half, r } = RACE;
    g.beginPath();
    g.moveTo(cx - half, cz - r);
    g.lineTo(cx + half, cz - r);
    g.arc(cx + half, cz, r, -Math.PI / 2, Math.PI / 2);
    g.lineTo(cx - half, cz + r);
    g.arc(cx - half, cz, r, Math.PI / 2, (Math.PI * 3) / 2);
    g.closePath();
    g.strokeStyle = '#b8434a';
    g.lineWidth = RACE.w + 3;
    g.stroke();
    g.strokeStyle = C.road;
    g.lineWidth = RACE.w;
    g.stroke();
    // binolar
    const towers = [TOWER, CENTER_TOWER, ELYOR_TOWER];
    // SENSEY RESTAURANT — bitta bino (ichidagi stol va devor to'siqlari chizilmaydi)
    g.fillStyle = C.tower;
    g.fillRect(RESTAURANT.x - RESTAURANT.w / 2, RESTAURANT.z - RESTAURANT.d / 2, RESTAURANT.w, RESTAURANT.d);
    g.fillStyle = '#b08a5a';
    g.fillRect(RESTAURANT.x - RESTAURANT.w / 2, RESTAURANT.z + RESTAURANT.d / 2, RESTAURANT.w, RESTAURANT.terrace);
    // CITY MALL va avtomoyka — butun bino bitta to'rtburchak
    g.fillStyle = C.tower;
    g.fillRect(MALL.x - MALL.w / 2, MALL.z - MALL.d / 2, MALL.w, MALL.d);
    g.fillStyle = '#5b8fb8';
    g.fillRect(CARWASH.x - CARWASH.len / 2, CARWASH.z - CARWASH.w / 2, CARWASH.len, CARWASH.w);
    // SENSEY OSHXONA — ko'k gumbazli bino
    g.fillStyle = '#3d7fb8';
    g.fillRect(OSHXONA.x - OSHXONA.w / 2, OSHXONA.z - OSHXONA.d / 2, OSHXONA.w, OSHXONA.d);
    // SENSEY OIL (AZS) — qizil soyabon va orqadagi do'kon
    for (const a of AZS_LIST) {
      const side = Math.abs(Math.sin(a.rot)) > 0.5,
        w = side ? a.d : a.w,
        d = side ? a.w : a.d;
      g.fillStyle = '#d23a2e';
      g.fillRect(a.x - w / 2, a.z - d / 2, w, d);
    }
    for (const b of boxes) {
      if (b.rest || b.mall || b.wash || b.beach || b.osh || b.gas || b.metro || b.stadium) continue;
      const big = b.entry?.towerSlot !== undefined || b.entry?.kind === 'building' || towers.some((t) => Math.abs(t.x - (b.x1 + b.x2) / 2) < 2 && Math.abs(t.z - (b.z1 + b.z2) / 2) < 2);
      g.fillStyle = big ? C.tower : C.house;
      g.fillRect(b.x1 + 0.6, b.z1 + 0.6, b.x2 - b.x1 - 1.2, b.z2 - b.z1 - 1.2);
    }
    for (const t of towers) {
      g.fillStyle = '#d9c38c';
      g.beginPath();
      g.arc(t.x, t.z, 4, 0, Math.PI * 2);
      g.fill();
    }
    // metro chizig'i (yer ostida — uzuq chiziq)
    g.setLineDash([9, 7]);
    stroke(METRO_LINE, 4, 'rgba(255,90,95,0.75)');
    g.setLineDash([]);
    this.static = cv;
  }

  // ─────────── har kadr ───────────
  _player() {
    const s = this.world.street;
    const c = s.driving;
    if (c) return { x: c.x, z: c.z, h: c.ry, speed: Math.abs(c.speed) };
    return { x: s.pos.x, z: s.pos.z, h: Math.atan2(-Math.sin(s.yaw), -Math.cos(s.yaw)), speed: 0 };
  }

  _updateRoute(me) {
    const job = this.world.street.jobs.job;
    if (!job || !job.target || job.noRoute) {
      this.route = null;
      return;
    }
    const now = performance.now();
    const key = `${job.stage}${job.target.x},${job.target.z}`;
    if (key === this._routeKey && now - this._routeT < 400) return;
    this._routeKey = key;
    this._routeT = now;
    this.route = { ...route(this.G, { x: me.x, z: me.z }, job.target), stage: job.stage, target: job.target };
  }

  draw() {
    if (!this.active) return;
    this._ensureStatic();
    const me = this._player();
    this._updateRoute(me);
    // mini-xarita: tezlik oshganda uzoqroq ko'rinadi
    const want = 95 + me.speed * 3.2;
    this.radius += (want - this.radius) * 0.08;
    this._render(this.miniCanvas, false, me);
    if (this.big) this._render(this.bigCanvas, true, me);
    // marshrut ma'lumoti (Yandex'dagidek: qolgan masofa va taxminiy vaqt)
    const r = this.route;
    if (r) {
      const v = Math.max(me.speed, this.world.street.driving ? 12 : 1.6);
      const min = Math.max(1, Math.round(r.dist / v / 60));
      this.chip.style.display = '';
      this.chip.innerHTML = `<b>${fmtDist(r.dist)}</b> · ~${min} daq · ${r.stage === 'pickup' ? 'A' : 'B'}`;
    } else this.chip.style.display = 'none';
  }

  _render(cv, big, me) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = cv.clientWidth,
      H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const cx = W / 2,
      cy = H / 2;
    // ko'rinish: kichik xarita — o'yinchi markazda, oldinga qarab aylanadi; katta xarita — shimol tepada
    let k, th, ox, oz;
    if (big) {
      k = Math.min(W / (VB.x2 - VB.x1), H / (VB.z2 - VB.z1)) * this.bigZoom;
      th = 0;
      const fx = (VB.x1 + VB.x2) / 2,
        fz = (VB.z1 + VB.z2) / 2;
      const t = Math.min(1, (this.bigZoom - 1) / 1.5);
      ox = fx + (me.x - fx) * t;
      oz = fz + (me.z - fz) * t;
    } else {
      k = Math.min(W, H) / 2 / this.radius;
      th = Math.PI + me.h;
      ox = me.x;
      oz = me.z;
    }
    const cs = Math.cos(th),
      sn = Math.sin(th);
    const S = (x, z) => {
      const dx = x - ox,
        dz = z - oz;
      return [cx + (dx * cs - dz * sn) * k, cy + (dx * sn + dz * cs) * k];
    };
    const R = Math.min(W, H) / 2;
    g.save();
    if (!big) {
      g.beginPath();
      g.arc(cx, cy, R, 0, Math.PI * 2);
      g.clip();
    }
    g.fillStyle = C.land;
    g.fillRect(0, 0, W, H);
    // statik xarita
    g.save();
    g.translate(cx, cy);
    g.rotate(th);
    g.scale(k, k);
    g.translate(-ox, -oz);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.static, WB.x1, WB.z1, WB.x2 - WB.x1, WB.z2 - WB.z1);
    g.restore();

    // chetga "yopishtirish": ko'rinmaydigan nuqta xarita chetida ko'rsatiladi (faqat kichik xaritada)
    const clampRim = (p, pad) => {
      if (big) return { p, out: false };
      const dx = p[0] - cx,
        dy = p[1] - cy;
      const d = Math.hypot(dx, dy);
      const m = R - pad;
      if (d <= m) return { p, out: false };
      return { p: [cx + (dx / d) * m, cy + (dy / d) * m], out: true };
    };

    // marshrut chizig'i
    const r = this.route;
    if (r) {
      g.lineCap = 'round';
      g.lineJoin = 'round';
      const path = () => {
        g.beginPath();
        r.pts.forEach((p, i) => {
          const [x, y] = S(p.x, p.z);
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        });
      };
      path();
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = big ? 5 : 7;
      g.stroke();
      path();
      g.strokeStyle = C.route;
      g.lineWidth = big ? 3 : 4.5;
      g.stroke();
      // keyingi bosqich (A dan B ga) — xira chiziq
      const job = this.world.street.jobs.job;
      if (job && job.stage === 'pickup' && job.from && job.to) {
        const [ax, ay] = S(job.from.x, job.from.z),
          [bx, by] = S(job.to.x, job.to.z);
        g.setLineDash([4, 5]);
        g.strokeStyle = 'rgba(91,108,255,0.55)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(ax, ay);
        g.lineTo(bx, by);
        g.stroke();
        g.setLineDash([]);
      }
    }

    // metro bekatlari (qizil M) va avtobus bekatlari (ko'k nuqta)
    const badge = (x, z, t, col, rr) => {
      const [px, py] = S(x, z);
      if (px < -10 || py < -10 || px > W + 10 || py > H + 10) return;
      g.fillStyle = col;
      g.strokeStyle = '#fff';
      g.lineWidth = 1.2;
      g.beginPath();
      g.roundRect(px - rr, py - rr, rr * 2, rr * 2, rr * 0.5);
      g.fill();
      g.stroke();
      g.fillStyle = '#fff';
      g.font = `800 ${Math.round(rr * 1.45)}px ui-sans-serif, system-ui`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(t, px, py + 0.5);
    };
    if (!big || this.bigZoom > 1.6) for (const b of BUS_STOPS) badge(b.shelter.x, b.shelter.z, 'A', '#2f7fd6', big ? 5 : 5.5);
    for (const s of STATIONS) badge(s.door.x, s.door.z, 'M', '#e0353b', big ? 7 : 7.5);

    // yo'ldagi mashinalar
    const tr = this.world.traffic;
    for (const c of tr.moving || []) {
      if (c.x === undefined) continue;
      const [x, y] = S(c.x, c.z);
      if (x < -5 || y < -5 || x > W + 5 || y > H + 5) continue;
      const taxi = c.kind === 'taxi';
      g.fillStyle = taxi ? '#f2c14e' : c.kind === 'bus' ? '#6fb0ff' : 'rgba(201,206,214,0.85)';
      const s = big ? (taxi ? 2.6 : 2) : taxi ? 3.2 : 2.5;
      g.beginPath();
      g.arc(x, y, s, 0, Math.PI * 2);
      g.fill();
    }
    // o'z mashinangiz (piyoda bo'lsangiz — qoldirgan joyingiz)
    const mine = tr.parked?.get('player')?.[0];
    if (mine && !this.world.street.driving) {
      const { p, out } = clampRim(S(mine.x, mine.z), 9);
      g.fillStyle = '#3b82f6';
      g.strokeStyle = '#fff';
      g.lineWidth = 1.5;
      g.beginPath();
      g.roundRect(p[0] - 6, p[1] - 4.5, 12, 9, 3);
      g.fill();
      g.stroke();
      if (out || big) this._label(g, p[0], p[1] - 9, 'Mashinam', '#cfe0ff');
    }
    // poyga: keyingi nazorat nuqtasi
    const race = this.world.street.race;
    if (race.mode === 'run' || race.mode === 'countdown') {
      const cp = race.cps[race.idx];
      if (cp) {
        const { p } = clampRim(S(cp.x, cp.z), 8);
        g.fillStyle = '#ffc857';
        g.strokeStyle = '#1a1a1a';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(p[0], p[1], 5.5, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    }
    // A / B nuqtalari
    const job = this.world.street.jobs.job;
    if (job) {
      const pin = (pt, letter, col, active) => {
        const { p } = clampRim(S(pt.x, pt.z), 12);
        const rr = active ? 9 : 7;
        g.fillStyle = col;
        g.strokeStyle = '#fff';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(p[0], p[1], rr, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = '#fff';
        g.font = `700 ${active ? 11 : 9}px ui-sans-serif, system-ui`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(letter, p[0], p[1] + 0.5);
      };
      // teriladigan narsalar (axlat, qovunlar) — kichik nuqtalar
      for (const it of job.items || []) {
        if (it.taken) continue;
        const [x, y] = S(it.x, it.z);
        if (x < -5 || y < -5 || x > W + 5 || y > H + 5) continue;
        g.fillStyle = job.kind === 'melon' ? '#9fd27a' : '#ffc857';
        g.strokeStyle = '#1a1a1a';
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(x, y, big ? 3 : 4, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
      if (job.stage === 'pickup' && job.from) pin(job.from, 'A', '#ff5a5f', true);
      if (job.to) pin(job.to, job.pin || 'B', C.route, job.stage !== 'pickup');
    }
    // do'stlar
    for (const f of this.world.friends?.map.values() || []) {
      if (f.mode === 'away') continue;
      const { p, out } = clampRim(S(f.pos.x, f.pos.z), 8);
      g.fillStyle = f.css || '#ef6b5b';
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(p[0], p[1], f.mode === 'car' ? 6 : 5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      if (big || !out) this._label(g, p[0], p[1] - 10, `${f.mode === 'car' ? '🚗 ' : ''}${f.name || "Do'st"}`, '#fff');
    }
    // joy nomlari (doim to'g'ri turadi)
    const labels = big
      ? [
          [TOWER.x, TOWER.z + 16, 'Sensey Tower'],
          [RESTAURANT.x, RESTAURANT.z, '🍽 SENSEY RESTAURANT'],
          [MALL.x, MALL.z, '🛍 CITY MALL'],
          [CARWASH.x, CARWASH.z - 9, '🧽 Avtomoyka'],
          [OSHXONA.x, OSHXONA.z, '🥘 SENSEY OSHXONA'],
          ...AZS_LIST.map((a) => [a.x, a.z + 10, '⛽ SENSEY OIL']),
          [(BEACH.x1 + BEACH.x2) / 2, FAR_SHORE + 18, '🏖 Sohil plyaji'],
          [CENTER_TOWER.x, CENTER_TOWER.z - 14, 'Markaz Tower'],
          [ELYOR_TOWER.x, ELYOR_TOWER.z + 14, 'Elyor Tower'],
          [RACE.cx, RACE.cz, '🏁 Poyga trassasi'],
          [(BUSINESS_AREA.x1 + BUSINESS_AREA.x2) / 2, BUSINESS_AREA.z2 + 14, 'Biznes markaz'],
          [STADIUM.x, STADIUM.z, '⚽ SENSEY ARENA'],
          [BRIDGE.x + 60, (SHORE_Z + FAR_SHORE) / 2, "Ko'prik"],
          [VILLAGE_C.x, VILLAGE_C.z, "Bog'li qishloq"],
          ...VILLAGE_PUBLIC.map((q) => [q.x, q.z, { bazaar: '🧺 Qishloq bozori', square: '🎡 Charxpalak', school: '🏫 Maktab', pitch: '⚽ Mini futbol' }[q.type]]),
          [BRIDGE.x + 9, VILLAGE_ROADS_Z[2] + 5, '🐎 Otda sayr'],
          [250, (SHORE_Z + FAR_SHORE) / 2, "Ko'l"],
          [(OFFROAD.x1 + OFFROAD.x2) / 2, OFFROAD.z1 + 40, '⛰ Offroad tepaliklar'],
          [SWAMPS[2].x, SWAMPS[2].z, 'Botqoq'],
          [FIELDS_X - 95, FAR_SHORE + 230, 'Dalalar'],
          ...PASTURES.map((p) => [(p.x1 + p.x2) / 2, (p.z1 + p.z2) / 2, PASTURE_NAMES[p.id]]),
        ]
      : [
          [TOWER.x, TOWER.z, 'Sensey'],
          [RESTAURANT.x, RESTAURANT.z, '🍽 Restoran'],
          [MALL.x, MALL.z, '🛍 Mall'],
          [CARWASH.x, CARWASH.z, '🧽 Moyka'],
          [OSHXONA.x, OSHXONA.z, '🥘 Oshxona'],
          ...AZS_LIST.map((a) => [a.x, a.z + 8, '⛽']),
          [(BEACH.x1 + BEACH.x2) / 2, FAR_SHORE + 18, '🏖 Plyaj'],
          [CENTER_TOWER.x, CENTER_TOWER.z, 'Markaz'],
          [ELYOR_TOWER.x, ELYOR_TOWER.z, 'Elyor Tower'],
          [RACE.cx, RACE.cz, 'Poyga'],
          [STADIUM.x, STADIUM.z, '⚽ Arena'],
          [BRIDGE.x + 40, (SHORE_Z + FAR_SHORE) / 2, "Ko'prik"],
          [VILLAGE_C.x, VILLAGE_C.z, 'Qishloq'],
          [(OFFROAD.x1 + OFFROAD.x2) / 2, OFFROAD.z1 + 40, 'Offroad'],
          ...SWAMPS.map((s) => [s.x, s.z, 'Botqoq']),
          ...PASTURES.map((p) => [(p.x1 + p.x2) / 2, (p.z1 + p.z2) / 2, PASTURE_NAMES[p.id]]),
        ];
    // mahalla nomlari (o'z rangida)
    for (const m of MAHALLAS) {
      const [x, z] = mahallaLabel(m);
      labels.push([x, z, big ? `${m.name} mahallasi` : m.name, m.color]);
    }
    for (const [x, z, t, col] of labels) {
      const [sx, sy] = S(x, z);
      if (sx < 10 || sy < 10 || sx > W - 10 || sy > H - 10) continue;
      if (!big && Math.hypot(sx - cx, sy - cy) > R - 14) continue;
      this._label(g, sx, sy, t, col || '#e9e2d0', big ? 12 : 10);
    }
    // o'yinchi strelkasi
    const [px, py] = S(me.x, me.z);
    g.save();
    g.translate(px, py);
    g.rotate(big ? -me.h + Math.PI : 0); // katta xaritada strelka yo'nalish bo'yicha buriladi
    g.fillStyle = 'rgba(91,108,255,0.25)';
    g.beginPath();
    g.arc(0, 0, 13, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.strokeStyle = C.route;
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(0, -9);
    g.lineTo(7, 7);
    g.lineTo(0, 3.5);
    g.lineTo(-7, 7);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
    g.restore();
    // kichik xarita: chekka halqa va "Sh" (shimol) belgisi
    if (!big) {
      g.strokeStyle = 'rgba(255,255,255,0.22)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(cx, cy, R - 1, 0, Math.PI * 2);
      g.stroke();
      const nx = cx + sn * (R - 11),
        ny = cy - cs * (R - 11);
      g.fillStyle = '#0d0f12';
      g.beginPath();
      g.arc(nx, ny, 8, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ff6b5b';
      g.font = '700 9px ui-sans-serif, system-ui';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('N', nx, ny + 0.5);
    }
  }

  _label(g, x, y, text, col, size = 10) {
    g.font = `600 ${size}px ui-sans-serif, system-ui`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(8,10,12,0.85)';
    g.strokeText(text, x, y);
    g.fillStyle = col;
    g.fillText(text, x, y);
  }
}
