// Futbol o'yinining ko'rinishi va boshqaruvi: stadion, 22 futbolchi va hakam, to'p, translyatsiya kamerasi, gol lahzasi,
// sekin takror, tugmalar (klaviatura, joystik, telefon). O'yin mantig'i — match.js, menyu va hisob taxtasi — ui/football.js.
// O'yin paytida shahar chizilmaydi ham, hisoblanmaydi ham (engine.focus, world._update).
import * as THREE from 'three';
import { TIMES } from '../engine.js';
import { FootballStadium } from './stadium.js';
import { PITCH } from './pitch.js';
import { makeFootballer, setKit, setLook } from './kit.js';
import { ACT, advance, pose } from './pose.js';
import { Match } from './match.js';
import { TEAMS, TONE, pickKits } from './teams.js';
import { FootballSound } from './sound.js';

const P = PITCH;
const { clamp, lerp, smoothstep: ss } = THREE.MathUtils;
const _v = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _q = new THREE.Quaternion();
const REFKIT = { c1: 0x15161a, c2: 0xe8e337, shorts: 0x15161a, socks: 0x15161a, num: 0x15161a, pattern: 'plain' };

/** Klassik to'p rasmi: 12 beshburchak va 20 oltiburchak (kesik ikosaedr) */
function ballTexture() {
  const W = 512,
    H = 256,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'),
    im = g.createImageData(W, H),
    d = im.data;
  const f = (1 + Math.sqrt(5)) / 2,
    pent = [],
    hex = [];
  for (const a of [-1, 1]) for (const b of [-f, f]) pent.push([0, a, b], [a, b, 0], [b, 0, a]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const e of [-1, 1]) hex.push([a, b, e]);
  for (const a of [-1 / f, 1 / f]) for (const b of [-f, f]) hex.push([0, a, b], [a, b, 0], [b, 0, a]);
  const nrm = (v) => {
    const l = Math.hypot(...v);
    return v.map((x) => x / l);
  };
  const Pn = pent.map(nrm),
    Hx = hex.map(nrm);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const th = ((y + 0.5) / H) * Math.PI,
        ph = ((x + 0.5) / W) * Math.PI * 2;
      const v = [-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)];
      let p1 = 9,
        h1 = 9,
        h2 = 9;
      for (const q of Pn) p1 = Math.min(p1, Math.acos(clamp(v[0] * q[0] + v[1] * q[1] + v[2] * q[2], -1, 1)));
      for (const q of Hx) {
        const a = Math.acos(clamp(v[0] * q[0] + v[1] * q[1] + v[2] * q[2], -1, 1));
        if (a < h1) {
          h2 = h1;
          h1 = a;
        } else if (a < h2) h2 = a;
      }
      const edge = p1 - h1 + 0.052; // <0 — beshburchak ichida
      let r = 246,
        gg = 247,
        b = 249;
      if (edge < 0) [r, gg, b] = edge > -0.05 ? [255, 47, 143] : [24, 26, 40];
      const seam = Math.min(Math.abs(edge), Math.abs(h2 - h1));
      const k = 0.62 + 0.38 * ss(seam, 0.004, 0.02);
      const i = (y * W + x) * 4;
      d[i] = r * k;
      d[i + 1] = gg * k;
      d[i + 2] = b * k;
      d[i + 3] = 255;
    }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Football {
  constructor(world) {
    this.world = world;
    this.active = false;
    this.paused = false;
    this.keys = new Set();
    this.touch = { x: 0, z: 0, sprint: false, shoot: false };
    this.padIn = { x: 0, z: 0, sprint: false, shoot: false };
    this.sound = new FootballSound(world);
    this.ui = null; // ui/football.js o'rnatadi: { event(e, d), frame(game) }
    this.camP = new THREE.Vector3();
    this.camT = new THREE.Vector3();
  }

  get engine() {
    return this.world.engine;
  }

  // ─────────── tayyorlash ───────────
  /** Stadion va futbolchilar bir marta quriladi, keyingi o'yinlarda faqat forma almashadi */
  async _build(step) {
    const w = this.world;
    if (this.built) return;
    await this._waitPeople(step);
    await step(0.45, 'Stadion qurilmoqda…');
    const st = new FootballStadium(this.engine);
    this.stadium = st;
    this.group = st.group;
    this.group.visible = false;
    await step(0.55, 'Muxlislar joylashmoqda…');
    st.makeCrowd(w.people);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 28, 20), new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.38 }));
    ball.castShadow = true;
    ball.scale.setScalar(1.3); // uzoq kameradan yaxshi ko'rinsin
    this.ball = ball;
    this.group.add(ball);
    this.avs = [];
    const low = this.engine.quality === 'low';
    for (let i = 0; i < 23; i++) {
      if (i % 6 === 0) await step(0.6 + (i / 23) * 0.18, 'Futbolchilar maydonga chiqmoqda…');
      const av = makeFootballer(w.people, REFKIT, 0, i === 22 ? { ref: true, noShadow: low } : { head: (i * 7 + 1) % 3, noShadow: low });
      this.group.add(av.obj);
      this.avs.push(av);
    }
    this.ref = { x: -4, z: -8, y: 0, ry: 0, sp: 0, ph: 0, vx: 0, vz: 0, act: null, at: 0, side: 1 };
    // tez rejimda soya o'rniga oyoq ostidagi yumshoq dog'
    if (low) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d'),
        r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      r.addColorStop(0, 'rgba(0,0,0,.6)');
      r.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
      this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }), 24);
      this.blobs.frustumCulled = false;
      this.blobs.renderOrder = 1;
      this.group.add(this.blobs);
    }
    this._markers();
    w.scene.add(this.group);
    this.built = true;
  }

  /** Odam modellari hali yo'lda bo'lsa — kutamiz va nima bo'layotganini aytamiz. step 3-qiymati: kutilyapti (UI "Ortga" tugmasini ko'rsatadi) */
  async _waitPeople(step) {
    const P = this.world.people,
      t0 = performance.now();
    while (!P.ready) {
      const L = P.loading,
        long = performance.now() - t0 > 4000,
        size = `${Math.floor(L.k * 100)}% (${L.mb.toFixed(1)} / ${L.all.toFixed(1)} MB)`;
      let s = 'Futbolchilar kelmoqda…';
      if (L.k >= 1) s = 'Futbolchilar tayyorlanmoqda…';
      else if (navigator.onLine === false || L.quiet > 10) s = `Internet uzildi — ulanishi bilan davom etadi · ${size}`;
      else if (long) s = `Internet sekin — futbolchilar yuklanmoqda: ${size}`;
      await step(0.05 + L.k * 0.4, s, long);
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  _markers() {
    const mk = (geo, color, o = 1) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      m.renderOrder = 2;
      m.visible = false;
      this.group.add(m);
      return m;
    };
    this.ring = mk(new THREE.RingGeometry(0.46, 0.6, 40).rotateX(-Math.PI / 2), 0xffe23d, 0.95);
    const tri = new THREE.ConeGeometry(0.2, 0.3, 4).rotateX(Math.PI);
    this.arrow = mk(tri, 0xffe23d);
    this.arrow.material.depthTest = false;
    this.tgt = mk(new THREE.RingGeometry(0.4, 0.5, 32).rotateX(-Math.PI / 2), 0xffffff, 0.6);
    const s = new THREE.Shape();
    s.moveTo(-0.16, 0);
    s.lineTo(-0.16, 3.4);
    s.lineTo(-0.5, 3.4);
    s.lineTo(0, 4.5);
    s.lineTo(0.5, 3.4);
    s.lineTo(0.16, 3.4);
    s.lineTo(0.16, 0);
    this.dirA = mk(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), 0xffe23d, 0.8); // +x ga qaragan
    this.aim = mk(new THREE.RingGeometry(0.24, 0.34, 32).rotateY(Math.PI / 2), 0xffe23d, 0.95);
  }

  /**
   * opts: { home, away — jamoa id, human: 0 | 1 | −1, diff, half (s), cup, time: 'day' | 'night', mode: 'match' | 'pens', title }
   * onEnd({ score, pens }) — o'yin tugagach (natija oynasini UI ko'rsatadi)
   */
  async start(opts, step = async () => {}) {
    const w = this.world,
      E = this.engine;
    this.opts = opts;
    await this._build(step);
    const A = TEAMS.get(opts.home),
      B = TEAMS.get(opts.away);
    this.teams = [A, B];
    const kits = pickKits(A, B);
    this.kits = kits;
    this.m = new Match({ teams: [A, B], human: opts.human, diff: opts.diff, half: opts.half, cup: opts.cup }, (e, d) => this._event(e, d));
    let seed = [...(A.id + B.id)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
    const R = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    this.m.players.forEach((p, i) => {
      const T = this.teams[p.t],
        tones = TONE[T.id] || [0, 0, 1];
      setKit(this.avs[i], p.gk ? kits[2 + p.t] : kits[p.t], p.n);
      setLook(this.avs[i], { tone: tones[Math.floor(R() * tones.length)], hair: Math.floor(R() * 4) });
      this.avs[i].obj.scale.setScalar(p.gk ? 1.06 : 0.97 + R() * 0.06);
    });
    this.stadium.setColors(kits[0].c1, kits[1].c1);
    this.hex = kits.slice(0, 2).map((k) => '#' + k.c1.toString(16).padStart(6, '0'));
    this.m.wet = (E._curTime?.wet || 0) > 0.4;
    this._screen();
    await step(0.8, 'Projektorlar yonmoqda…');
    // yorug'lik: kechqurun — projektorlar ostida, kunduzi — quyosh (ob-havo shahardagidek)
    this.back = { focus: E.shadowExtent };
    this._light(opts.time);
    this.group.visible = true;
    E.focus = new Set([this.group, E.sky, E.precip.rain, E.precip.snow]);
    if (!this.keep) this.keep = { fov: w.camera.fov, near: w.camera.near, far: w.camera.far, pos: w.camera.position.clone(), q: w.camera.quaternion.clone() };
    w.camera.near = 0.5;
    w.camera.far = 900;
    w.camera.clearViewOffset();
    this.mode = 'intro';
    this.shot = null;
    this.t = 0;
    this._cam(0, true);
    // shaderlar oldindan tayyorlanadi — o'yin boshida qotmasin
    await step(0.9, 'Hushtakka tayyor…');
    const old = E.renderer.getRenderTarget();
    E.renderer.setRenderTarget(E.quality === 'low' ? null : E.composer.renderTarget1);
    const job = E.renderer.compileAsync(this.group, w.camera, w.scene);
    E.renderer.setRenderTarget(old);
    await Promise.race([job.catch(() => {}), new Promise((r) => setTimeout(r, 6000))]);
    await step(1, '');
    this.keys.clear();
    this.active = true;
    this.paused = false;
    this.sound.start();
    if (opts.mode === 'pens') this.m.startPens();
    this.ui?.event('start', this);
  }

  _light(time) {
    const E = this.engine;
    this.night = time !== 'day';
    const C = E._curTime || TIMES.day,
      wx = { wet: C.wet || 0, snow: C.snow || 0, rain: C.rain || 0, flakes: C.flakes || 0, fogK: C.fogK || 1 };
    const over = Math.max(wx.rain, wx.flakes) > 0.2 || C.over > 0.5 && E.weather !== 'clear';
    E._goId = (E._goId || 0) + 1; // davom etayotgan almashinuv to'xtasin
    if (this.night) E._applyTime({ ...TIMES.night, ...wx, elevation: -3.5, exposure: 0.64, sun: 0xf6f8ff, sunI: 3.5, hemi: 1.3, env: 0.55, envD: 0.5, night: 1, over: 0.7, star: over ? 0 : 1 });
    else E._applyTime({ ...TIMES.day, ...wx, azimuth: 205, elevation: 48, over: over ? 0.92 : 0.05, overCol: 0xaab4bf, sunI: over ? 1.6 : 4.4, hemi: over ? 1.3 : 0.75, envD: over ? 0.7 : 0.42, clouds: 0.4 });
    // nur tepadan: projektorlar tom chetida, kunduzi quyosh tribuna ustida
    E.lightDir.set(this.night ? 0.42 : 0.5, 1, this.night ? 0.3 : 0.38).normalize();
    this.fogD = wx.fogK > 1.5 ? 0.0016 * wx.fogK : 0.0005;
  }

  stop() {
    if (!this.active && !this.group?.visible) return;
    const w = this.world,
      E = this.engine;
    this.active = false;
    this.paused = false;
    this.m = null;
    this.group.visible = false;
    E.focus = null;
    E.setTime(E.timeOfDay, true); // shahar vaqti va ob-havosi (o'yin davomida o'zgargan bo'lsa - yangisi)
    const k = this.keep;
    this.keep = null;
    if (k) {
      Object.assign(w.camera, { fov: k.fov, near: k.near, far: k.far });
      w.camera.position.copy(k.pos);
      w.camera.quaternion.copy(k.q);
    }
    w.camera.updateProjectionMatrix();
    E.focusShadows(w.street.pos, this.back?.focus || 60);
    this.sound.stop();
    this.keys.clear();
    this.world.keys.clear();
  }

  _event(e, d) {
    const S = this.sound;
    if (e === 'kick') S.play('kick', d);
    else if (e === 'shot') S.play('shot', d);
    else if (['touch', 'bounce', 'post', 'miss', 'save'].includes(e)) S.play(e, typeof d === 'number' ? d : 1);
    else if (e === 'net') {
      S.play('net');
      this.stadium.shakeNet(d.s, d.x, d.y, d.z, d.k);
    } else if (e === 'whistle') S.play('whistle', d === 'free' || d === 'penalty' ? 'foul' : d);
    else if (e === 'goal') {
      this.stadium.drawScreen(this._st(0), this._st(1), ...this.m.score, this.m.minute, 'GOL!');
      this.scrT = 6;
    } else if (e === 'replay') {
      this.clip = d;
      this.clipT = 0;
    } else if (e === 'set' && d.type === 'kickoff') S.play('whistle');
    this.ui?.event(e, d, this);
  }
  _st(i) {
    return { code: this.teams[i].code, color: this.hex[i] };
  }
  _screen() {
    this.scrMin = this.m.minute;
    this.stadium.drawScreen(this._st(0), this._st(1), ...this.m.score, this.m.minute);
  }

  // ─────────── tugmalar ───────────
  get mine() {
    const o = this.m?.b.owner;
    return this.m?.human >= 0 && ((o && o.t === this.m.human) || this.m.set?.team === this.m.human);
  }
  /** Amal: pass | shoot | lob | thru (hujumda), tackle | slide | swap | press (himoyada) — bitta tugma ikki vazifani bajaradi */
  act(k, down) {
    const m = this.m;
    if (!m || this.paused) return;
    if (down && (m.phase === 'replay' || this.mode === 'intro')) return this.skip();
    const I = m.inp;
    if (k === 'shoot') {
      this.touch.shoot = down;
      if (down) I.shootHit = I.slide = 1;
    } else if (!down) return void (k === 'lob' && (I.press = false));
    else if (k === 'pass') I.pass = I.tackle = 1;
    else if (k === 'lob') {
      I.lob = 1;
      if (!this.mine) I.press = true;
    } else if (k === 'thru') {
      if (this.mine) I.thru = 1;
      else I.swap = 1;
    }
  }
  /** Takror yoki kirish sahnasini o'tkazib yuborish */
  skip() {
    const m = this.m;
    if (m.phase === 'replay') this.clipT = 999;
    else if (m.phase === 'intro' && m.pt > 0.6) m.pt = 99;
  }
  static KEYS = { Space: 'shoot', KeyL: 'shoot', KeyE: 'pass', KeyK: 'pass', KeyF: 'lob', KeyJ: 'lob', KeyQ: 'thru', KeyI: 'thru' };
  /** world.js klaviatura hodisalarini shu yerga uzatadi */
  key(e, down) {
    if (e.code === 'Escape') {
      if (down && !e.repeat) this.ui?.event('pause');
      return;
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (down) this.keys.add(e.code);
    else this.keys.delete(e.code);
    const k = Football.KEYS[e.code];
    if (k) this.act(k, down);
  }
  /** Joystik (gamepad.js): hit(i) — shu kadrda bosildi */
  pad(lx, ly, down, hit, prev) {
    const I = this.padIn;
    I.x = lx;
    I.z = ly;
    I.sprint = down(7) || down(5);
    if (hit(9)) return this.ui?.event('pause');
    for (const [i, k] of [
      [0, 'pass'],
      [1, 'shoot'],
      [2, 'lob'],
      [3, 'thru'],
      [4, 'thru'],
    ]) {
      if (hit(i)) this.act(k, true);
      else if (prev(i) && !down(i)) this.act(k, false);
    }
  }
  _input() {
    const m = this.m,
      I = m.inp,
      K = this.keys,
      has = (...a) => a.some((k) => K.has(k));
    let x = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0) + this.touch.x + this.padIn.x,
      z = (has('KeyS', 'ArrowDown') ? 1 : 0) - (has('KeyW', 'ArrowUp') ? 1 : 0) + this.touch.z + this.padIn.z;
    const L = Math.hypot(x, z);
    if (L > 1) {
      x /= L;
      z /= L;
    }
    // penalti kamerasi zarba yo'nalishiga qaraydi: chap-o'ng — darvozaning chap-o'ngi
    const s = this.penSide;
    if (s) {
      I.z = x * s;
      I.x = 0;
    } else {
      I.x = x;
      I.z = z;
    }
    I.sprint = has('ShiftLeft', 'ShiftRight') || this.touch.sprint || this.padIn.sprint;
    I.shoot = this.touch.shoot;
  }

  // ─────────── kadr ───────────
  /** world._update shu yerni chaqiradi (shahar o'rniga) */
  frame(dt) {
    const m = this.m,
      E = this.engine;
    this.t += dt;
    if (!this.paused) {
      this.penSide = 0;
      const ps = m.set?.type === 'penalty' ? m.set : m.phase === 'pen' || m.phase === 'penwait' ? m.done : null;
      if (ps) this.penSide = m.pens ? 1 : m.dir[ps.team];
      if (m.human >= 0) this._input();
      if (m.phase === 'replay') this._replay(dt);
      else {
        m.update(dt);
        this._draw(dt);
      }
      this._cam(dt);
      const [a, b] = m.excite;
      this.stadium.update(dt, a, b, this.night);
      this.sound.update(dt, Math.max(a, b));
      if (this.scrT > 0 && (this.scrT -= dt) <= 0) this._screen();
      else if (!(this.scrT > 0) && this.scrMin !== m.minute) this._screen();
    }
    const w = this.world;
    for (const l of w.tourLights) l.intensity = 0;
    w.tourAmbient.intensity = 0;
    w.scene.fog.density = this.fogD;
    if (E.bloom) {
      E.bloom.threshold = this.night ? 2.2 : 3.6;
      E.bloom.strength = this.night ? 0.22 : 0.06;
    }
    E.mirrorY = 0;
    E.precip.update(dt, false, false, w.street.audio?.ac, false);
    this.ui?.frame(this, dt);
  }

  _draw(dt) {
    const m = this.m,
      b = m.b;
    const intro = m.phase === 'intro' && !m.pens;
    this.mode = intro ? 'intro' : 'play';
    for (let i = 0; i < 22; i++) {
      const p = m.players[i],
        av = this.avs[i];
      av.obj.visible = !p.off;
      if (p.off) continue;
      if (intro) {
        // saf tortish: ikki jamoa markazda, kameraga qarab
        const k = p.t ? 1 : -1;
        pose(av, (p._i ||= { x: k * (1.6 + p.i * 0.92), y: 0, z: 1.5, ry: 0, sp: 0, ph: 0, act: null, at: 0 }), dt);
        continue;
      }
      p.carry = b.owner === p && p.gk && p.hold > 0;
      const s = m.set;
      if (s?.type === 'throw' && s.taker === p && !p.pend) {
        p.act = 'throw';
        p.at = 0.27; // to'p boshi ustida
        pose(av, p, dt);
        p.act = null;
      } else pose(av, p, dt);
    }
    this._referee(dt);
    this._ballAt(b.x, b.y, b.z, dt);
    this._marks();
    this._blobs();
  }

  _ballAt(x, y, z, dt) {
    const o = this.ball.position;
    const dx = x - o.x,
      dz = z - o.z,
      L = Math.hypot(dx, dz);
    if (L > 1e-4 && L < 3) this.ball.quaternion.premultiply(_q.setFromAxisAngle(_v.set(dz / L, 0, -dx / L), L / 0.143));
    o.set(x, Math.max(y, 0.143), z);
  }

  /** Hakam to'pdan 9–12 metr narida yuradi */
  _referee(dt) {
    const r = this.ref,
      b = this.m.b,
      av = this.avs[22];
    const tx = clamp(b.x * 0.9 - Math.sign(b.x || 1) * 7, -44, 44),
      tz = clamp(b.z - (b.z > 0 ? 9 : -9), -28, 28);
    const dx = tx - r.x,
      dz = tz - r.z,
      L = Math.hypot(dx, dz),
      want = L > 2.5 ? Math.min(6.4, L * 0.8) : 0;
    r.sp += (want - r.sp) * Math.min(1, dt * 2.5);
    if (L > 0.1 && r.sp > 0.2) {
      r.x += (dx / L) * r.sp * dt;
      r.z += (dz / L) * r.sp * dt;
      r.ry += Math.atan2(Math.sin(Math.atan2(dx, dz) - r.ry), Math.cos(Math.atan2(dx, dz) - r.ry)) * Math.min(1, dt * 6);
    } else r.ry += Math.atan2(Math.sin(Math.atan2(b.x - r.x, b.z - r.z) - r.ry), Math.cos(Math.atan2(b.x - r.x, b.z - r.z) - r.ry)) * Math.min(1, dt * 4);
    r.ph = advance(r.ph, r.sp, dt);
    pose(av, r, dt);
  }

  _marks() {
    const m = this.m,
      p = m.me,
      show = p && !p.off && ['play', 'set', 'dead', 'penset'].includes(m.phase);
    this.ring.visible = this.arrow.visible = !!show;
    this.tgt.visible = this.dirA.visible = this.aim.visible = false;
    if (!show) return;
    this.ring.position.set(p.x, 0.03, p.z);
    this.arrow.position.set(p.x, 2.25 + Math.sin(this.t * 5) * 0.06, p.z);
    this.arrow.rotation.y = this.t * 2;
    const s = m.set;
    if (s && s.team === m.human && !s.taker.pend) {
      if (s.type === 'penalty') {
        const d = this.penSide || 1;
        this.aim.visible = true;
        this.aim.position.set(d * (P.L - 0.1), 0.35 + Math.pow(m.power, 1.35) * 2.05, (s.aim || 0) * 3.05);
      } else {
        this.dirA.visible = true;
        this.dirA.position.set(m.b.x, 0.04, m.b.z);
        this.dirA.rotation.y = -s.ang;
      }
    } else if (m.b.owner === p && m.phase === 'play') {
      const I = m.inp,
        mag = Math.hypot(I.x, I.z);
      const q = m._mateByAngle(p, mag > 0.2 ? I.x / mag : Math.sin(p.ry), mag > 0.2 ? I.z / mag : Math.cos(p.ry), 40);
      if (q) {
        this.tgt.visible = true;
        this.tgt.position.set(q.x, 0.03, q.z);
      }
    }
  }
  _blobs() {
    if (!this.blobs) return;
    const M = (this._M ||= new THREE.Matrix4());
    for (let i = 0; i < 23; i++) {
      const o = this.avs[i].obj;
      this.blobs.setMatrixAt(i, M.makeTranslation(o.position.x, o.visible ? 0.02 : -9, o.position.z));
    }
    const o = this.ball.position;
    this.blobs.setMatrixAt(23, M.makeScale(0.28, 0.28, 0.28).setPosition(o.x, 0.021, o.z));
    this.blobs.instanceMatrix.needsUpdate = true;
  }

  // ─────────── takror ───────────
  _replay(dt) {
    const C = this.clip,
      m = this.m;
    this.mode = 'replay';
    if (!C?.length) return m.resume();
    // zarbagacha 0.75×, darvoza oldida 0.4×
    const n = C.length;
    this.clipT += dt * 30 * (this.clipT > n * 0.52 ? 0.42 : 0.8);
    if (this.clipT >= n - 1) {
      this.mode = 'play';
      this.shot = null;
      this._snapCam = true;
      m.resume();
      this.ui?.event('replayEnd', null, this);
      return;
    }
    const i = Math.floor(this.clipT),
      k = this.clipT - i,
      A = C[i],
      B = C[Math.min(n - 1, i + 1)];
    const s = (this._rs ||= {});
    for (let j = 0; j < 22; j++) {
      const a = A.p[j],
        b = B.p[j],
        av = this.avs[j];
      av.obj.visible = !a[9];
      if (a[9]) continue;
      const jump = Math.hypot(b[0] - a[0], b[1] - a[1]) > 2;
      s.x = jump ? a[0] : lerp(a[0], b[0], k);
      s.z = jump ? a[1] : lerp(a[1], b[1], k);
      s.y = 0;
      s.ry = a[2] + Math.atan2(Math.sin(b[2] - a[2]), Math.cos(b[2] - a[2])) * k;
      s.sp = lerp(a[3], b[3], k);
      s.ph = a[4] + Math.atan2(Math.sin(b[4] - a[4]), Math.cos(b[4] - a[4])) * k;
      s.act = a[5];
      s.at = a[5] === b[5] ? lerp(a[6], b[6], k) : a[6];
      s.side = a[7];
      s.up = a[8];
      s.gk = m.players[j].gk;
      pose(av, s, dt * 0.5);
    }
    this.avs[22].obj.visible = false;
    this._ballAt(lerp(A.b[0], B.b[0], k), lerp(A.b[1], B.b[1], k), lerp(A.b[2], B.b[2], k), dt);
    this.ring.visible = this.arrow.visible = this.tgt.visible = this.dirA.visible = this.aim.visible = false;
    this._blobs();
    // to'r gol lahzasida yana tebranadi
    if (!this._netT && Math.abs(this.ball.position.x) > P.L + 0.9) {
      this._netT = true;
      this.stadium.shakeNet(Math.sign(this.ball.position.x), this.ball.position.x, this.ball.position.y, this.ball.position.z, 0.8);
    } else if (this.clipT < 5) this._netT = false;
  }

  // ─────────── kamera ───────────
  _cam(dt, snap = false) {
    const c = this.world.camera,
      m = this.m,
      b = this.ball.position;
    const asp = innerWidth / innerHeight;
    let fov = 27,
      kp = 3,
      kt = 4.5;
    const p = _v,
      t = _w;
    let cut = snap || this._snapCam;
    this._snapCam = false;
    const go = (id) => {
      if (this.shot !== id) {
        this.shot = id;
        cut = true;
      }
    };
    if (this.mode === 'replay') {
      const n = this.clip.length,
        s = Math.sign(this.clip[n - 1].b[0]) || 1;
      if (this.clipT < n * 0.52) {
        go('r1');
        // yon chiziqdan past kamera
        p.set(clamp(b.x - s * 5, -40, 40), 2.6, 27);
        t.set(b.x + s * 2, 1.1, b.z);
        fov = 24;
      } else {
        go('r2');
        p.set(s * (P.L + 6.6), 3.6, clamp(b.z * 0.4 + 5, -7, 7));
        t.set(lerp(b.x, s * P.L, 0.35), 1.1, b.z);
        fov = 38;
      }
      kp = 4;
      kt = 9;
    } else if (this.mode === 'intro') {
      const k = m.pt;
      if (k < 2.3) {
        // tribunalar ustidan pastga
        go('i1');
        const a = -0.9 + k * 0.32;
        p.set(Math.sin(a) * 58, 25 - k * 3, Math.cos(a) * 40);
        t.set(0, 3, 0);
        fov = 46;
      } else {
        go('i2');
        p.set(-12 + (k - 2.3) * 8.4, 1.7, 9.5);
        t.set(-11 + (k - 2.3) * 7.8, 1.15, 1.5);
        fov = 34;
      }
      cut ||= true;
    } else if (this.penSide) {
      go('pen');
      const s = this.penSide;
      p.set(s * (P.L - P.spot - 9.5), 3.3, s * -1.6);
      t.set(s * P.L, 1.1, 0);
      fov = 36;
    } else if (m.phase === 'goal' && m.pt > 1.1 && m.scorer) {
      go('joy');
      const q = m.scorer;
      p.set(q.x + 5.5 * m.dir[q.t], 1.5, q.z + 7);
      t.set(q.x, 1.35, q.z);
      fov = 30;
    } else {
      go('main');
      // translyatsiya kamerasi: to'pdan sal oldinga, hujum tomonga qaraydi
      const lead = m.b.owner ? m.b.owner.vx * 0.55 : clamp(m.b.vx * 0.18, -5, 5);
      const tx = clamp(b.x + lead, -41, 41);
      t.set(tx, 0, clamp(b.z * 0.72 - 1.5, -21, 17));
      p.set(tx * 0.86, 19.5, 46 + clamp(b.z, -20, 20) * 0.12);
      kp = 2.6;
      kt = 3.2;
      fov = 23;
      if (this.engine.quality === 'low' && innerHeight < 480) fov = 21; // kichik telefon ekrani — yaqinroq
    }
    if (cut) {
      this.camP.copy(p);
      this.camT.copy(t);
    } else {
      this.camP.lerp(p, 1 - Math.exp(-kp * dt));
      this.camT.lerp(t, 1 - Math.exp(-kt * dt));
    }
    // tik ekranda ham maydonning yetarli qismi sig'sin
    const hf = 2 * Math.atan(Math.tan((fov * Math.PI) / 360) * 1.5);
    const vf = asp < 1.5 ? (2 * Math.atan(Math.tan(hf / 2) / asp) * 180) / Math.PI : fov;
    c.position.copy(this.camP);
    c.lookAt(this.camT);
    if (Math.abs(c.fov - vf) > 0.01) {
      c.fov = Math.min(vf, 75);
      c.updateProjectionMatrix();
    }
    const near = this.shot === 'main';
    this.engine.focusShadows(near ? _v.set(this.camT.x, 0, this.camT.z - 3) : _v.set(this.camT.x, 0, this.camT.z), near ? 34 : 22);
  }
}
export { ACT };
