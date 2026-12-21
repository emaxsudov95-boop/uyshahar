// Bayramlar: sanaga qarab Sensey Arena'da konsert (sahna, raqs, chiroqlar, musiqa) va osmonda salyut.
// Yangi yil, Navro'z, Mustaqillik kuni; boshqa kunlarda — "Sensey City Fest".
// Salyut bayram kunlari tunda shahar ustida ham ko'rinadi (stadion tepasida).
import * as THREE from 'three';

/** Hozirgi bayram (sana bo'yicha) */
export function currentFestival(d = new Date()) {
  const m = d.getMonth() + 1,
    day = d.getDate();
  const y = m === 12 ? d.getFullYear() + 1 : d.getFullYear();
  if ((m === 12 && day >= 15) || (m === 1 && day <= 14))
    return { id: 'newyear', title: `YANGI YIL ${y}`, emoji: '🎄', big: true, colors: [0xff3b3b, 0xffd23f, 0x3bd16f, 0x4fb3ff, 0xffffff], line: "Yangi yil muborak! Sensey City'da archa, konsert va salyut!" };
  if (m === 3 && day >= 10 && day <= 31)
    return { id: 'navruz', title: "NAVRO'Z BAYRAMI", emoji: '🌷', big: true, colors: [0x3bd16f, 0xffd23f, 0xff7aa8, 0xffffff], line: "Navro'z muborak! Sumalak, konsert va salyut!" };
  if ((m === 8 && day >= 25) || (m === 9 && day <= 5))
    return { id: 'independence', title: 'MUSTAQILLIK KUNI', emoji: '🇺🇿', big: true, colors: [0x1fa0e0, 0xffffff, 0x2bb24c, 0xe03b30], line: 'Mustaqillik kuni muborak! Bayram konserti va salyut!' };
  return { id: 'fest', title: 'SENSEY CITY FEST', emoji: '🎉', big: false, colors: [0xff4fa0, 0x4fb3ff, 0xffd23f, 0x9b6bff], line: 'Sensey City Fest: jonli musiqa va salyut!' };
}

// ─────────── salyut: bitta Points (yengil — telefonda ham) ───────────
const MAXP = 2400;
export class Fireworks {
  constructor() {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAXP * 3);
    this.col = new Float32Array(MAXP * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    // dumaloq yumshoq nuqta
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const grd = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = grd;
    x.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    this.points = new THREE.Points(
      g,
      new THREE.PointsMaterial({ size: 2.6, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false })
    );
    this.points.frustumCulled = false;
    this.points.name = 'fireworks';
    this.parts = []; // { x,y,z, vx,vy,vz, life, max, r,g,b, rocket?, color }
    this.t = 0;
    this.flash = null;
  }

  /** Raketa: pastdan otiladi, tepada portlaydi */
  launch(x, z, y0, color, h = 70 + Math.random() * 40) {
    if (this.parts.length > MAXP - 200) return;
    const vy = Math.sqrt(2 * 9.8 * h) * 0.92;
    this.parts.push({ x, y: y0, z, vx: (Math.random() - 0.5) * 3, vy, vz: (Math.random() - 0.5) * 3, life: 0, max: vy / 9.8, rocket: true, color, r: 1, g: 0.85, b: 0.6 });
    this.onLaunch?.(x, y0, z);
  }

  _burst(p) {
    const c = new THREE.Color(p.color);
    const n = 90 + ((Math.random() * 60) | 0);
    const sp = 16 + Math.random() * 10;
    const ring = Math.random() < 0.3;
    for (let i = 0; i < n && this.parts.length < MAXP; i++) {
      // sfera bo'ylab tekis tarqalish (yoki halqa)
      const u = ring ? 0 : Math.random() * 2 - 1,
        a = Math.random() * Math.PI * 2;
      const q = Math.sqrt(1 - u * u);
      const s = sp * (ring ? 1 : 0.75 + Math.random() * 0.25);
      this.parts.push({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * q * s, vy: u * s + (ring ? 0 : 2), vz: Math.sin(a) * q * s, life: 0, max: 1.6 + Math.random() * 0.9, r: c.r, g: c.g, b: c.b });
    }
    this.onBurst?.(p.x, p.y, p.z, p.color);
  }

  update(dt) {
    const P = this.parts;
    let w = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      p.life += dt;
      if (p.rocket) {
        p.vy -= 9.8 * dt;
        if (p.life >= p.max) {
          this._burst(p);
          continue;
        }
      } else {
        p.vy -= 4.5 * dt;
        const drag = Math.exp(-1.6 * dt);
        p.vx *= drag;
        p.vy *= drag;
        p.vz *= drag;
        if (p.life >= p.max) continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      P[w++] = p;
    }
    P.length = w;
    const pos = this.pos,
      col = this.col;
    for (let i = 0; i < w; i++) {
      const p = P[i];
      const k = p.rocket ? 1 : Math.pow(1 - p.life / p.max, 1.3) * (0.75 + 0.25 * Math.sin(p.life * 40 + i)); // so'nib, miltillab
      pos[i * 3] = p.x;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z;
      col[i * 3] = p.r * k;
      col[i * 3 + 1] = p.g * k;
      col[i * 3 + 2] = p.b * k;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, w);
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
    this.points.visible = w > 0;
  }
}

// ─────────── sahna ───────────
function signTex(text, sub, colors) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 384;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 1024, 384);
  const css = (h) => '#' + h.toString(16).padStart(6, '0');
  grd.addColorStop(0, '#0b1020');
  grd.addColorStop(1, '#1b0f2e');
  g.fillStyle = grd;
  g.fillRect(0, 0, 1024, 384);
  // nuqtali LED fon
  for (let y = 8; y < 384; y += 16)
    for (let x = 8; x < 1024; x += 16) {
      g.fillStyle = css(colors[((x * 7 + y * 3) >> 4) % colors.length]) + '33';
      g.fillRect(x - 2, y - 2, 4, 4);
    }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = css(colors[0]);
  g.shadowBlur = 30;
  g.fillStyle = '#ffffff';
  g.font = '900 112px Manrope, "Segoe UI", Arial, sans-serif';
  g.fillText(text, 512, 160, 960);
  g.shadowBlur = 0;
  g.fillStyle = css(colors[1]);
  g.font = '700 46px Manrope, "Segoe UI", Arial, sans-serif';
  g.fillText(sub, 512, 285, 940);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Sahna: platforma, LED ekran, ferma (truss), rangli projektorlar va (Yangi yilda) archa */
export function buildStage(fest, { x, z, ry = 0 }) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  root.rotation.y = ry;
  const dark = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.6, metalness: 0.3 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.35, metalness: 0.9 });
  const add = (geo, mat, px, py, pz) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    return m;
  };
  add(new THREE.BoxGeometry(26, 1.4, 12), dark, 0, 0.7, 0); // platforma
  add(new THREE.BoxGeometry(8, 0.7, 3), dark, 0, 0.35, 7.4); // oldingi zina
  const screen = add(new THREE.PlaneGeometry(20, 7.5), new THREE.MeshBasicMaterial({ map: signTex(`${fest.title}`, fest.line.split('!')[0] + '!', fest.colors), toneMapped: false }), 0, 6.4, -5.2);
  screen.castShadow = false;
  add(new THREE.BoxGeometry(20.6, 8.1, 0.4), dark, 0, 6.4, -5.5);
  // ferma: ikki ustun va tepada to'sin
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.6, 12, 0.6), metal, s * 12.5, 6.7, -4);
  add(new THREE.BoxGeometry(25.6, 0.6, 0.6), metal, 0, 12.6, -4);
  add(new THREE.BoxGeometry(25.6, 0.6, 0.6), metal, 0, 12.6, 4);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.6, 0.6, 8.6), metal, s * 12.5, 12.6, 0);
  // projektor nurlari (konuslar, additive) — kadrda aylanib turadi
  const beams = [];
  for (let i = 0; i < 6; i++) {
    const color = fest.colors[i % fest.colors.length];
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(4.2, 26, 20, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false })
    );
    cone.geometry.translate(0, -13, 0);
    const pivot = new THREE.Group();
    pivot.position.set(-10 + i * 4, 12.3, 4);
    pivot.add(cone);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.7, 12), dark);
    pivot.add(head);
    root.add(pivot);
    beams.push({ pivot, ph: i * 1.1 });
  }
  // Yangi yil: sahnaning ikki yonida archa (chiroqlar bilan)
  const lights = [];
  if (fest.id === 'newyear') {
    const green = new THREE.MeshStandardMaterial({ color: 0x1f6b3a, roughness: 0.8 });
    for (const s of [-1, 1]) {
      const tx = s * 19;
      for (let k = 0; k < 4; k++) add(new THREE.ConeGeometry(3.6 - k * 0.75, 3.4, 18), green, tx, 1.8 + k * 2.1, -1);
      add(new THREE.CylinderGeometry(0.35, 0.45, 1.4, 10), new THREE.MeshStandardMaterial({ color: 0x5a3a22 }), tx, 0.7, -1);
      const star = add(new THREE.OctahedronGeometry(0.7), new THREE.MeshBasicMaterial({ color: 0xffd23f, toneMapped: false }), tx, 10.4, -1);
      lights.push({ m: star, ph: 0 });
      for (let i = 0; i < 40; i++) {
        const hh = Math.random() * 8.2,
          rr = (3.4 * (1 - hh / 9)) * 0.95,
          a = Math.random() * Math.PI * 2;
        const b = add(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: fest.colors[i % fest.colors.length], toneMapped: false }), tx + Math.cos(a) * rr, 1.4 + hh, -1 + Math.sin(a) * rr);
        b.castShadow = false;
        lights.push({ m: b, ph: Math.random() * 6 });
      }
    }
  }
  root.userData.beams = beams;
  root.userData.lights = lights;
  return root;
}

export function animateStage(stage, t, beat) {
  for (const b of stage.userData.beams) {
    b.pivot.rotation.z = Math.sin(t * 0.9 + b.ph) * 0.55;
    b.pivot.rotation.x = 0.35 + Math.sin(t * 0.7 + b.ph * 2) * 0.3;
    b.pivot.children[0].material.opacity = 0.1 + beat * 0.14;
  }
  for (const l of stage.userData.lights) l.m.visible = Math.sin(t * 4 + l.ph) > -0.4;
}

// ─────────── musiqa: oddiy sintezator (WebAudio) — fayl yuklanmaydi ───────────
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16]; // pentatonika
export class FestMusic {
  constructor(ac) {
    this.ac = ac;
    this.out = ac.createGain();
    this.out.gain.value = 0;
    this.out.connect(ac.destination);
    this.step = 0;
    this.next = 0;
    this.bpm = 118;
    this.root = 45; // A2
    this.prog = [0, 5, 3, 4]; // akkordlar ketma-ketligi (pog'ona)
    this.on = false;
    this.beat = 0;
  }
  start() {
    this.on = true;
    this.next = this.ac.currentTime + 0.1;
    this.out.gain.setTargetAtTime(0.5, this.ac.currentTime, 0.4);
  }
  stop() {
    this.on = false;
    this.out.gain.setTargetAtTime(0, this.ac.currentTime, 0.3);
  }
  _f(n) {
    return 440 * Math.pow(2, (n - 69) / 12);
  }
  _note(type, freq, t, dur, vol, glide = 0) {
    const o = this.ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
    const g = this.ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  _hat(t) {
    const n = this.ac.sampleRate * 0.05;
    this._noise ||= (() => {
      const b = this.ac.createBuffer(1, n, this.ac.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      return b;
    })();
    const s = this.ac.createBufferSource();
    s.buffer = this._noise;
    const f = this.ac.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = this.ac.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    s.connect(f).connect(g).connect(this.out);
    s.start(t);
  }
  /** Har kadr chaqiriladi: oldinda 0.2 s gacha notalarni rejalashtiradi */
  update() {
    if (!this.on) return;
    const ac = this.ac;
    const sixteenth = 60 / this.bpm / 4;
    while (this.next < ac.currentTime + 0.2) {
      const t = this.next,
        st = this.step;
      const bar = Math.floor(st / 16) % this.prog.length;
      const deg = this.prog[bar];
      const base = this.root + SCALE[deg % SCALE.length];
      if (st % 4 === 0) {
        this._note('sine', 120, t, 0.28, 0.9, 42); // kik (zarb)
        (this.kicks ||= []).push(t);
      }
      if (st % 8 === 4) this._note('triangle', 210, t, 0.12, 0.35, 120); // qarsak o'rniga
      if (st % 2 === 1) this._hat(t);
      if (st % 4 === 2 || st % 16 === 0) this._note('sawtooth', this._f(base), t, sixteenth * 1.8, 0.12); // bas
      if (st % 16 === 0) for (const k of [12, 16, 19]) this._note('triangle', this._f(base + k), t, sixteenth * 14, 0.05); // akkord
      if (Math.random() < 0.42 && st % 2 === 0) this._note('square', this._f(base + 24 + SCALE[(Math.random() * SCALE.length) | 0]), t, sixteenth * 1.6, 0.035); // kuy
      this.next += sixteenth;
      this.step++;
    }
    // ritm: kik paytida 1 ga sakraydi va so'nadi (chiroqlar va muxlislar uchun)
    const K = this.kicks || [];
    while (K.length > 1 && K[1] <= ac.currentTime) K.shift();
    this.beat = K.length && K[0] <= ac.currentTime ? Math.exp(-(ac.currentTime - K[0]) * 7) : 0;
  }
}
