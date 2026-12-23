// Piyodalar: haqiqiy odam modellari (Microsoft Rocketbox, MIT) va motion-capture yurish animatsiyasi.
// Mantiq: trotuarda o'ng tomondan yuriladi, oldindagi sekin odamning orqasidan boriladi, qarshi kelgan
// yoki to'xtab turgan odamni (va o'yinchini) aylanib o'tiladi, ba'zan chetga chiqib to'xtab telefon ko'riladi.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF, sleep, HUMANS, HUMAN_ANIMS, PEOPLE_BYTES } from './assets.js';
import { PARK, sidewalkLoops, EDGE, EDGE_X, SHORE_Z, TOWER, FAR_SHORE } from './layout.js';
import { rng } from './textures.js';
import { rigAvatar } from './avatarPose.js';
import { Umbrellas, dress } from './outfit.js';
import { makeFootballer } from './football/kit.js';
import { advance, pose } from './football/pose.js';

// Har bir yurish klipi bir siklda qancha masofa bosadi (m/s) — oyoq yerda sirpanmasligi uchun
// animatsiya tezligi = odam tezligi / shu qiymat.
const CLIP_SPEED = { m_walk_neutral_01: 1.012, f_walk_neutral_01: 1.214 };
const CLIPS = {
  m: { walk: 'm_walk_neutral_01', idle: ['m_idle_neutral_01', 'm_idle_look_around_01', 'm_cell_phone_talk_01'] },
  f: { walk: 'f_walk_neutral_01', idle: ['f_idle_neutral_01', 'f_cell_phone_textmessage', 'f_idle_neutral_01'] },
};
const BODY_R = 0.28; // odam "yelkasi" radiusi
const _v = new THREE.Vector3(),
  _h = new THREE.Vector3(),
  _q = new THREE.Quaternion();
const AX = new THREE.Vector3(0, 0, 1); // suyaklar shu o'q atrofida bukiladi
// yuguruvchilar kiyimi
const RUNKIT = [
  { c1: 0x1f6fd0, c2: 0xffffff, shorts: 0x15161a, socks: 0xf2f2ee, num: 0x1f6fd0, pattern: 'plain', boots: 0xff5a1f },
  { c1: 0xf2f2ee, c2: 0xff2f8f, shorts: 0x23262d, socks: 0x23262d, num: 0xf2f2ee, pattern: 'sleeves', boots: 0xf2f2ee },
  { c1: 0x2f9e6a, c2: 0x15161a, shorts: 0x15161a, socks: 0xf2f2ee, num: 0x2f9e6a, pattern: 'band', boots: 0x2f9e6a },
  { c1: 0x23262d, c2: 0xe8e337, shorts: 0x3b4252, socks: 0x23262d, num: 0x23262d, pattern: 'plain', boots: 0xe8e337 },
];

/** Yo'lning o'ng tomonga perpendikulyari (asosiy yo'nalishga nisbatan) */
function rightOf(a, b) {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const l = Math.hypot(dx, dz) || 1;
  return { x: -dz / l, z: dx / l };
}

/** Yopiq siniq chiziq bo'laklari */
function segsOf(pts) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length];
    const len = a.distanceTo(b);
    const r = rightOf(a, b);
    segs.push({ a, b, s: total, len, rx: r.x, rz: r.z });
    total += len;
  }
  return { segs, total };
}

/** Marshrutni yon tomonga `lat` metrga surish (burchaklarda to'g'ri kesishma, orqaga burilishda — ikki nuqta) */
function offsetPath(P, lat) {
  const n = P.length;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = P[(i - 1 + n) % n],
      b = P[i],
      c = P[(i + 1) % n];
    const n1 = rightOf(a, b),
      n2 = rightOf(b, c);
    const d = 1 + n1.x * n2.x + n1.z * n2.z;
    if (d < 0.3) {
      pts.push(new THREE.Vector3(b.x + n1.x * lat, b.y, b.z + n1.z * lat));
      pts.push(new THREE.Vector3(b.x + n2.x * lat, b.y, b.z + n2.z * lat));
    } else pts.push(new THREE.Vector3(b.x + ((n1.x + n2.x) / d) * lat, b.y, b.z + ((n1.z + n2.z) / d) * lat));
  }
  return segsOf(pts);
}

// lanes[0] — asosiy yo'nalishda yuruvchilar (o'ng tomonda), lanes[1] — teskari yo'nalishdagilar;
// band — yo'lakning bo'sh qismi (daraxt/chiroq ustunlariga urilmaslik uchun)
function routes() {
  // trotuar (4 m): markazdan ichkariga (+) 2 m — uchastka to'sig'igacha bo'sh; tashqarida (−1.1 m) daraxt, chiroq va svetoforlar
  // qishloqda: 2.2 m plitka yo'lak (0.1 m baland), daraxtlar uning o'rtasida — tashqi yo'lak daraxt bilan yo'l orasidan
  const list = sidewalkLoops().map((pts) =>
    pts[0][1] > FAR_SHORE
      ? { pts, y: 0.1, lanes: [[0.55, 1.1], [-0.62, -0.45]], band: [-0.66, 1.4] }
      : { pts, y: 0.15, lanes: [[0.85, 1.55], [-0.45, 0.25]], band: [-0.55, 1.75] }
  );
  // bog' o'rtasidagi Markaz Tower: tosh maydoni (±19 m, 0.2 m baland) ustida aylanib yuriladi
  const p = PARK;
  const q = 17.4;
  list.push({ pts: [[p.x - q, p.z - q], [p.x + q, p.z - q], [p.x + q, p.z + q], [p.x - q, p.z + q]], y: 0.2, lanes: [[0.25, 0.75], [-0.75, -0.25]], band: [-1.0, 1.0] });
  // bog' chetidan maydongacha xoch shaklidagi plitka yo'laklar (3.2 m)
  for (const s of [-1, 1]) {
    list.push({ pts: [[p.x + s * 26, p.z, 0.07], [p.x + s * 19.2, p.z, 0.07], [p.x + s * q, p.z, 0.2]], lanes: [[0.25, 0.6], [-0.6, -0.25]], band: [-1.2, 1.2], line: true });
    list.push({ pts: [[p.x, p.z + s * 26, 0.07], [p.x, p.z + s * 19.2, 0.07], [p.x, p.z + s * q, 0.2]], lanes: [[0.25, 0.6], [-0.6, -0.25]], band: [-1.2, 1.2], line: true });
  }
  // sohil bo'yi
  const z1 = EDGE + 6,
    z2 = SHORE_Z - 6;
  // tashqi tomonda (suv yonida) palmalar turadi — u tomondagi yo'lak tor
  const shore = { y: 0.15, lanes: [[0.45, 1.15], [-0.4, -0.1]], band: [-0.45, 1.35] };
  const W = EDGE_X - 20;
  list.push({ ...shore, pts: [[-W, z1], [TOWER.x - TOWER.w / 2 - 9, z1], [TOWER.x - TOWER.w / 2 - 9, z2], [-W, z2]] });
  list.push({ ...shore, pts: [[TOWER.x + TOWER.w / 2 + 9, z1], [W, z1], [W, z2], [TOWER.x + TOWER.w / 2 + 9, z2]] });
  // suv bo'yidagi promenad: palmalar va skameykalar orasidan
  list.push({ pts: [[-W + 10, z2 + 2], [W - 10, z2 + 2]], y: 0.15, lanes: [[0.15, 0.3], [-0.3, -0.15]], band: [-0.35, 0.35], line: true });
  return list.map((rt) => {
    let pts = rt.pts.map(([x, z, y]) => new THREE.Vector3(x, y ?? rt.y, z));
    if (rt.line) pts = [...pts, ...[...pts].reverse().slice(1, -1)];
    return { pts, lanes: rt.lanes, band: rt.band, base: segsOf(pts) };
  });
}

const genderOf = (i) => (/female/.test(HUMANS[i]) ? 'f' : 'm');
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const smooth01 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export class People {
  constructor(count = 60) {
    this.count = count;
    this.group = new THREE.Group();
    this.group.name = 'people';
    this.list = [];
    this.routes = routes();
    this.types = [];
    this.net = { files: new Map(), at: 0 }; // fayl → kelgan bayt; oxirgi bayt vaqti
    this.umbrellas = new Umbrellas(44);
    this.group.add(this.umbrellas.group);
    this.rain = 0; // 0...1 (world.js) - yomg'irda soyabon ochiladi
    this.fine = true; // yaqindan mato relyefi (kuchsiz qurilmada o'chiq)
    this.avatars = []; // yaratilgan barcha odam modellari (piyodalar, do'stlar, ishchilar, o'yinchi) — soyalar uchun
  }

  /** Modellarni yuklash: internet uzilsa — ulanguncha qayta-qayta urinadi */
  async load() {
    const N = this.net;
    N.at = performance.now();
    const get = (u) =>
      loadGLTF(u, {
        first: true,
        onBytes: (n) => {
          N.files.set(u, n);
          N.at = performance.now();
        },
      }).catch(() => null);
    for (;;) {
      const [anims, ...loaded] = await Promise.all([HUMAN_ANIMS, ...HUMANS].map(get));
      const has = (g) => loaded.some((m, i) => m && genderOf(i) === g);
      if (anims && has('f') && has('m')) return this._build(anims, loaded);
      await sleep(8000);
    }
  }

  /** Yuklanish holati: { k: 0…1, mb, all, quiet — oxirgi bayt kelganiga necha soniya bo'ldi } (futbol yuklash oynasi) */
  get loading() {
    let b = 0;
    for (const n of this.net.files.values()) b += n;
    b = Math.min(b, PEOPLE_BYTES);
    return { k: b / PEOPLE_BYTES, mb: b / 1048576, all: PEOPLE_BYTES / 1048576, quiet: (performance.now() - this.net.at) / 1000 };
  }

  _build(anims, loaded) {
    const clips = new Map(anims.animations.map((c) => [c.name, c]));
    const types = loaded.map((g, i) => g && { ...this._makeType(g.scene, genderOf(i), clips), id: i });
    // Yuklanmay qolgan model o'rnini o'sha jinsdagi boshqasi egallaydi: tartib raqamlari siljimaydi (kiyim, ovoz, futbolchilar)
    this.types = types.map((t, i) => t || types.find((o) => o?.gender === genderOf(i)));
    this._spawn(this.count);
    this.ready = true;
  }

  /** Bitta odam turi: modelga mos qilingan kliplar (suyak nomlari va tos balandligi bo'yicha) */
  _makeType(scene, gender, clips) {
    const names = new Set();
    let rest = null;
    scene.traverse((o) => {
      names.add(o.name);
      if (o.name === 'Bip01') rest = o.position.clone();
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.material.map) o.material.map.anisotropy = 4;
      }
    });
    const fit = (name) => {
      const src = clips.get(name);
      if (!src) return null;
      const c = src.clone();
      c.tracks = c.tracks.filter((t) => names.has(t.name.slice(0, t.name.lastIndexOf('.'))));
      const root = c.tracks.find((t) => t.name === 'Bip01.position');
      if (root && rest) for (let i = 0; i < root.values.length; i += 3) {
        root.values[i] += rest.x;
        root.values[i + 1] += rest.y;
        root.values[i + 2] += rest.z;
      }
      return c;
    };
    const set = CLIPS[gender];
    const walk = fit(set.walk);
    const idles = set.idle.map(fit).filter(Boolean);
    // yurish klipida barmoqlar harakatlanmaydi — ular T-pozadagidek tik qolmasin, turish klipidagi bo'sh holatini olamiz
    if (walk && idles[0]) {
      const have = new Set(walk.tracks.map((t) => t.name));
      for (const t of idles[0].tracks) {
        if (have.has(t.name) || !t.name.endsWith('.quaternion')) continue;
        walk.tracks.push(new THREE.QuaternionKeyframeTrack(t.name, [0], Array.from(t.values.slice(0, 4))));
      }
    }
    return { scene, gender, walk, clipSpeed: CLIP_SPEED[set.walk] || 1.1, idles };
  }

  /** Yangi odam (do'stlar avatari uchun ham) — { obj, mixer, walk, idle, clipSpeed } */
  makeAvatar(i = 0, idleIndex = 0) {
    const T = this.types[i % this.types.length];
    if (!T) return null;
    const obj = SkeletonUtils.clone(T.scene);
    const mixer = new THREE.AnimationMixer(obj);
    const walk = mixer.clipAction(T.walk);
    const idle = T.idles.length ? mixer.clipAction(T.idles[idleIndex % T.idles.length]) : null;
    walk.play();
    if (idle) {
      idle.play();
      idle.setEffectiveWeight(0);
    }
    // oyoq suyaklari — oyoq ostidagi kontakt soya uchun (contactShadows.js)
    const av = { obj, mixer, walk, idle, clipSpeed: T.clipSpeed, type: T, footL: obj.getObjectByName('Bip01_L_Foot'), footR: obj.getObjectByName('Bip01_R_Foot') };
    this.avatars.push(av);
    return av;
  }

  /** Endi kerak bo'lmagan odam modeli (ko'rinishi almashgan do'st yoki o'yinchi) */
  dropAvatar(av) {
    const i = this.avatars.indexOf(av);
    if (i >= 0) this.avatars.splice(i, 1);
    av?.obj.parent?.remove(av.obj);
  }

  _spawn(count) {
    const r = rng(1234);
    let pair = null; // oldingi odam: unga hamroh (do'sti yoki bolasi) qo'shiladi
    for (let i = 0; i < count; i++) {
      const mate = pair;
      pair = null;
      const jog = !mate && i % 13 === 7;
      const kid = !!mate && r() < 0.5;
      const n = this.types.length;
      const ti = kid ? [5, 7, 0, 6][i % 4] % n : (i * 7 + Math.floor(i / n)) % n;
      let av = jog ? makeFootballer(this, RUNKIT[i % RUNKIT.length], 25, { head: i, tone: i % 3, hair: i }) : null;
      const isJog = !!av;
      av ||= dress(this, this.makeAvatar(ti, Math.floor(r() * 3)), i * 31 + 7, { fine: this.fine, plain: kid });
      const route = mate ? mate.route : this.routes[i % this.routes.length];
      const dir = mate ? mate.dir : r() < 0.5 ? 1 : -1;
      const lr = route.lanes[dir > 0 ? 0 : 1];
      const together = !mate && !isJog && lr[1] - lr[0] > 0.6 && r() < 0.34;
      const lane = mate ? lr[1] : together ? lr[0] : lr[0] + r() * (lr[1] - lr[0]);
      const path = offsetPath(route.pts, lane);
      if (kid) {
        // bola: bo'yi past, boshi tanasiga nisbatan kattaroq
        const k = 0.6 + r() * 0.16;
        av.obj.scale.setScalar(k);
        av.obj.getObjectByName('Bip01_Head')?.scale.setScalar(1.28 - (k - 0.6) * 0.9);
      }
      const base = isJog ? 2.5 + r() * 0.7 : av.clipSpeed * (0.96 + r() * 0.24); // odatiy yurish tezligi (m/s) — klipning tabiiy qadamiga yaqin
      const standing = !mate && !isJog && r() < 0.16;
      av.walk.time = r() * av.walk.getClip().duration;
      if (av.idle) av.idle.time = r() * av.idle.getClip().duration;
      const p = {
        ...av,
        route,
        path,
        dir,
        lane,
        base,
        s: r() * path.total,
        speed: standing ? 0 : base,
        mode: standing ? 'stop' : 'walk',
        timer: standing ? 8 + r() * 30 : 10 + r() * 40,
        shift: 0,
        shiftT: 0,
        dodge: 0,
        pos: new THREE.Vector3(),
        heading: 0,
        faceYaw: null,
        acc: 0,
        shadow: true,
        rand: r,
        first: true,
        jog: isJog,
        ph: r() * 6,
        mate,
        // qadam uzunligi bo'yga bog'liq
        clipSpeed: av.clipSpeed * av.obj.scale.y,
        umb: !kid && !isJog && !av.busyR && r() < 0.8,
      };
      if (together && !standing) pair = p;
      if (standing) this._beginStop(p, true);
      this.group.add(av.obj);
      this.list.push(p);
    }
  }

  /** Odam yo'lak chetiga chiqib to'xtaydi (telefon, atrofga qarash) */
  _beginStop(p, now = false) {
    const b = p.route.band;
    // o'z tomonidagi chetga: ichki yo'lakdagilar — to'siq tomonga, tashqi yo'lakdagilar — daraxtlar oldiga
    const edge = p.dir > 0 ? b[1] - 0.2 : b[0] + 0.12;
    p.shiftT = edge - p.lane;
    p.stopIn = now ? 0 : 1.4; // avval yurib turib chetga o'tadi, keyin to'xtaydi
    p.mode = now ? 'stop' : 'pull';
    p.timer = now ? p.timer : 6 + p.rand() * 14;
    const side = p.rand() < 0.5 ? 1 : -1;
    p.faceOffset = p.rand() < 0.35 ? 0 : side * (Math.PI / 2) * (0.6 + p.rand() * 0.5);
    if (now) p.shift = p.shiftT;
  }

  /** Teskari yo'nalishga burilish: o'sha tomondagi yo'lakka o'tadi, marshrutdagi joyi saqlanadi */
  _turnAround(p) {
    const u = (((p.s % p.path.total) + p.path.total) % p.path.total) / p.path.total;
    p.dir = -p.dir;
    const lr = p.route.lanes[p.dir > 0 ? 0 : 1];
    const old = p.lane;
    p.lane = lr[0] + p.rand() * (lr[1] - lr[0]);
    p.path = offsetPath(p.route.pts, p.lane);
    p.s = u * p.path.total;
    // joyida sakrab ketmasin: yangi yo'lakka sekin o'tadi
    p.shift += old - p.lane;
    p.shiftT = 0;
    p.dodge = 0;
  }

  /** O'yinchi (x0,z0) dan (x,z) ga o'tsa, biror odamga urilib qoladimi (uzoqlashishga har doim ruxsat) */
  hit(x, z, x0, z0, r = 0.55) {
    if (!this.ready) return false;
    for (const p of this.list) {
      if (!p.obj.visible) continue;
      const d = (p.pos.x - x) ** 2 + (p.pos.z - z) ** 2;
      if (d < r * r && d < (p.pos.x - x0) ** 2 + (p.pos.z - z0) ** 2) return true;
    }
    return false;
  }

  /** Marshrutdagi nuqta va o'sha joydagi yo'nalish */
  _sample(path, s, out) {
    const t0 = ((s % path.total) + path.total) % path.total;
    let seg = path.segs[0];
    for (const sg of path.segs) if (sg.s <= t0) seg = sg;
    const t = seg.len ? (t0 - seg.s) / seg.len : 0;
    out.lerpVectors(seg.a, seg.b, t);
    return seg;
  }

  update(dt, camPos, player = null) {
    if (!this.ready) return;
    dt = Math.min(dt, 0.1);
    const L = this.list,
      U = this.umbrellas,
      wet = this.rain > 0.25;
    U.begin();
    for (const p of L) {
      if (p.mate) this._follow(p);
      // ─── tezlik: oldindagi odam / o'yinchi ───
      let want = p.mode === 'walk' || p.mode === 'pull' ? p.base * (wet && !p.jog ? 1.12 : 1) : 0;
      let dodgeT = 0,
        blocked = false;
      const hx = Math.sin(p.heading),
        hz = Math.cos(p.heading);
      const near = !camPos || camPos.distanceToSquared(p.pos) < 300 * 300;
      // yo'lakda o'ngga/chapga yana qancha joy bor (yurish yo'nalishiga nisbatan)
      const b0 = p.route.band;
      const cur = THREE.MathUtils.clamp(p.lane + p.shift + p.dodge * p.dir, b0[0], b0[1]);
      const roomR = p.dir > 0 ? b0[1] - cur : cur - b0[0],
        roomL = p.dir > 0 ? cur - b0[0] : b0[1] - cur;
      // to'siqni (oldinda, o'ngda `side` metrda) qaysi tomondan aylanib o'tish: kamroq burilish talab qiladigan va sig'adigan tomondan
      const pass = (side, clear) => {
        const mR = side + clear,
          mL = side - clear;
        const okR = mR <= roomR,
          okL = -mL <= roomL;
        if (okR && (!okL || Math.abs(mR) <= Math.abs(mL))) return p.dodge + mR;
        if (okL) return p.dodge + mL;
        return null; // joy yo'q — to'xtab kutadi
      };
      if (near && !p.first) {
        for (const q of L) {
          if (q === p || q === p.mate || q.mate === p) continue;
          const dx = q.pos.x - p.pos.x,
            dz = q.pos.z - p.pos.z;
          if (dx * dx + dz * dz > 7) continue;
          const along = dx * hx + dz * hz,
            side = dx * -hz + dz * hx; // o'ng tomon (+)
          if (along <= 0 || Math.abs(side) > BODY_R * 2 + 0.05) continue;
          const sameWay = q.speed > 0.2 && Math.sin(q.heading) * hx + Math.cos(q.heading) * hz > 0.5;
          if (sameWay) want = Math.min(want, Math.max(0, q.speed + (along - 1.0) * 0.9)); // orqasidan boradi
          else {
            const t = pass(side, BODY_R * 2 + 0.08); // qarshi kelgan / turgan odamni aylanib o'tadi
            if (t !== null) dodgeT = t;
            if (along < 0.9 && (t === null || Math.abs(side) < BODY_R * 2)) {
              want = Math.min(want, t === null ? 0 : 0.35);
              if (t === null) blocked = true;
            }
          }
        }
        if (player) {
          const dx = player.x - p.pos.x,
            dz = player.z - p.pos.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < 9) {
            const along = dx * hx + dz * hz,
              side = dx * -hz + dz * hx;
            if (along > 0 && along < 2.6 && Math.abs(side) < 0.8) {
              const t = pass(side, 0.72);
              if (t !== null) dodgeT = t;
              if (along < 0.9 && (t === null || Math.abs(side) < 0.55)) {
                want = 0; // juda yaqin — to'xtab yo'l beradi
                blocked = true;
              }
            }
            p.lookAt = player;
          } else p.lookAt = null;
        } else p.lookAt = null;
      }
      // uzoq vaqt yo'l to'silib tursa — orqaga burilib ketadi
      p.blockT = blocked && p.mode === 'walk' ? (p.blockT || 0) + dt : 0;
      if (p.blockT > 3.5) {
        p.blockT = 0;
        this._turnAround(p);
      }
      if (!p.mate) {
        const dv = want - p.speed;
        p.speed += THREE.MathUtils.clamp(dv, -2.8 * dt, 1.3 * dt);
        if (p.speed < 0.01) p.speed = 0;
        p.s += p.speed * p.dir * dt;
      }
      p.dodge += (dodgeT - p.dodge) * Math.min(1, dt * (dodgeT ? 3.2 : 1.2));
      p.shift += (p.shiftT - p.shift) * Math.min(1, dt * 1.6);

      // ─── to'xtash / qayta yurish ───
      p.timer -= dt;
      if (p.mate || p.jog) p.timer = 9;
      if (p.mode === 'walk' && p.timer <= 0) {
        if (p.rand() < 0.3) this._beginStop(p);
        else p.timer = 12 + p.rand() * 40;
      } else if (p.mode === 'pull') {
        p.stopIn -= dt;
        if (p.stopIn <= 0) p.mode = 'stop';
      } else if (p.mode === 'stop' && p.timer <= 0) {
        p.mode = 'walk';
        p.shiftT = 0;
        p.timer = 15 + p.rand() * 45;
      }

      // ─── joylashuv: o'z yo'lagi + chetga chiqish/aylanib o'tish (yo'lakning bo'sh qismidan chiqmaydi) ───
      const seg = this._sample(p.path, p.s, _v);
      const b = p.route.band;
      const extra = THREE.MathUtils.clamp(p.lane + p.shift + p.dodge * p.dir, b[0], b[1]) - p.lane;
      _v.x += seg.rx * extra;
      _v.z += seg.rz * extra;
      if (near) this.steer?.(_v); // avtobus bekati soyaboni, metro zinasi — aylanib o'tiladi
      if (p.first) {
        p.pos.copy(_v);
        p.heading = Math.atan2((seg.b.x - seg.a.x) * p.dir, (seg.b.z - seg.a.z) * p.dir);
        p.first = false;
      } else {
        const k = 1 - Math.exp(-dt * 12); // burchaklarda silliq burilish
        const px = p.pos.x,
          pz = p.pos.z;
        p.pos.lerp(_v, k);
        const mx = p.pos.x - px,
          mz = p.pos.z - pz;
        if (mx * mx + mz * mz > 1e-7 && p.speed > 0.15) {
          const target = Math.atan2(mx, mz);
          p.heading += angDiff(target, p.heading) * Math.min(1, dt * 7);
        }
      }
      p.obj.position.copy(p.pos);
      // tanasi: yurganda — yurish yo'nalishiga; turganda — tanlagan tomoniga yoki yaqinlashgan o'yinchiga
      let yaw = p.heading;
      if (p.speed < 0.15) {
        if (p.lookAt) yaw = Math.atan2(p.lookAt.x - p.pos.x, p.lookAt.z - p.pos.z);
        else if (p.mode === 'stop') yaw = p.heading + p.faceOffset;
      }
      p.obj.rotation.y += angDiff(yaw, p.obj.rotation.y) * Math.min(1, dt * (p.speed < 0.15 ? 2.5 : 8));

      // ─── animatsiya: yurish ↔ turish silliq aralashadi, qadam tezligi harakatga mos ───
      const dist = (camPos ? camPos.distanceTo(p.pos) : 0) * (this.lowPower ? 1.7 : 1); // tez rejimda — yaqinroqdagilar
      p.obj.visible = dist < 190 && (dist < 24 || !this.view || this.view.sees(p.pos.x, p.pos.y + 1, p.pos.z, 2.5 + dist * 0.05)); // uzoqda odam bir necha piksel — chizmaymiz (katta shaharda tezlik uchun)
      if (!p.obj.visible) continue;
      if (p.jog) {
        // yuguruvchi: suyaklar kod bilan harakatlanadi (futbolchilar kabi)
        p.ph = advance(p.ph, p.speed, dt);
        const s = (p._s ||= { act: null, at: 0 });
        Object.assign(s, { x: p.pos.x, y: p.pos.y, z: p.pos.z, ry: p.obj.rotation.y, sp: p.speed, ph: p.ph });
        if (dist < 90) pose(p, s, dt);
        continue;
      }
      const w = smooth01((p.speed - 0.05) / 0.45);
      p.walk.setEffectiveWeight(p.idle ? w : 1);
      p.walk.timeScale = Math.max(p.speed, 0.35) / p.clipSpeed;
      if (p.idle) p.idle.setEffectiveWeight(1 - w);
      const shadow = dist < 70;
      if (shadow !== p.shadow) {
        p.shadow = shadow;
        p.obj.traverse((o) => o.isMesh && (o.castShadow = shadow));
      }
      p.acc += dt;
      if (dist < 80 || p.acc > 0.1) {
        p.mixer.update(p.acc);
        p.acc = 0;
      }
      if (wet && p.umb && dist < 110) this._umbrella(p);
    }
    U.end();
  }

  /** Hamroh (do'sti yoki bolasi): sherigi yonida, u bilan bir qadamda */
  _follow(p) {
    const m = p.mate;
    if (p.dir !== m.dir) {
      p.dir = m.dir;
      const lr = p.route.lanes[p.dir > 0 ? 0 : 1];
      p.lane = lr[1];
      p.path = offsetPath(p.route.pts, p.lane);
    }
    p.s = (m.s / m.path.total) * p.path.total;
    p.speed = m.speed;
    p.mode = m.mode;
    p.shiftT = m.shiftT;
    p.faceOffset = -(m.faceOffset || 0);
  }

  /** Soyabon tutgan qo'l: bilak ko'krak oldida bukilgan, tutqich kaftda */
  _umbrella(p) {
    const R = rigAvatar(p),
      a = R.arm[1],
      f = R.fore[1];
    if (!a || !f) return;
    if (!p.armQ) {
      // bo'sh turgan qo'lning holati (yurishda qo'l silkinib soyabonni chayqatmasin)
      const w0 = p.walk.getEffectiveWeight(),
        w1 = p.idle?.getEffectiveWeight() || 0;
      p.walk.setEffectiveWeight(p.idle ? 0 : 1);
      p.idle?.setEffectiveWeight(1);
      p.mixer.update(0);
      p.armQ = [a.quaternion.clone(), f.quaternion.clone()];
      p.walk.setEffectiveWeight(w0);
      p.idle?.setEffectiveWeight(w1);
      p.mixer.update(0);
    }
    a.quaternion.copy(p.armQ[0]).multiply(_q.setFromAxisAngle(AX, -0.55));
    f.quaternion.copy(p.armQ[1]).multiply(_q.setFromAxisAngle(AX, -1.75));
    p.obj.updateMatrixWorld(true);
    (p.handR ||= p.obj.getObjectByName('Bip01_R_Hand')).getWorldPosition(_h);
    this.umbrellas.add(_h.x, _h.y + 0.03, _h.z, p.obj.rotation.y, -0.2);
  }
}
