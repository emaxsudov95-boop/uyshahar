// SENSEY ARENA (shahardagi stadion): kirish eshigi, bayram konserti (sahna, raqs, salyut) va bayram kunlari tungi salyut.
// Futbol o'yini alohida: three/football/ (11 × 11, to'liq o'lchamli stadion).
import * as THREE from 'three';
import { STADIUM } from './layout.js';
import { makePlayerAvatar } from './carDoor.js';
import { poseAvatar } from './avatarPose.js';
import { FestMusic, Fireworks, animateStage, buildStage, currentFestival } from './festival.js';

const S = STADIUM;
const G0 = 0.14; // maysa sathi
const GATE = { x: S.x, z: S.z + S.b + 1.2 }; // kirish peshtoqi (janubda)
const clamp = THREE.MathUtils.clamp;

export class Arena {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = 'arena';
    this.group.visible = false;
    this.mode = null; // null | 'fest'
    this.dancers = [];
    this._makeCrowd();
    // bayram: salyut stadion ustida (bayram kunlari tunda — shahardan ham ko'rinadi)
    this.fest = currentFestival();
    this.fw = new Fireworks();
    world.scene.add(this.fw.points);
    this.fw.onBurst = (x, y, z) => this._boom(x, y, z);
    this.fwT = 0;
  }

  get street() {
    return this.world.street;
  }
  get inside() {
    return !!this.mode;
  }

  /** Tribunadagi muxlislar: bitta InstancedMesh (yengil) — gol bo'lganda sakraydi */
  _makeCrowd() {
    const geo = new THREE.CapsuleGeometry(0.2, 0.55, 3, 6);
    geo.translate(0, 0.48, 0);
    const N = 760;
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.85 }), N);
    const col = new THREE.Color();
    const shirts = [0x2f7dd8, 0x2f7dd8, 0x2f7dd8, 0xe03b30, 0xe03b30, 0xf2f2ee, 0x222a33, 0xf2c230, 0x3fa34d];
    this.fans = [];
    const a0 = S.a - 12,
      b0 = S.b - 12;
    let i = 0;
    for (let k = 1; k < 12 && i < N; k++) {
      const a = a0 + k + 0.55,
        b = b0 + k + 0.55;
      const per = Math.floor(((a + b) * Math.PI) / 1.25);
      for (let j = 0; j < per && i < N; j++) {
        if (Math.random() < 0.28) continue; // bo'sh o'rinlar
        const p = ((j + Math.random() * 0.3) / per) * Math.PI * 2;
        // janubdagi kirish va tunnel ustida o'rin yo'q
        if (Math.abs(p - Math.PI / 2) < 0.09 && k < 5) continue;
        const f = { x: S.x + Math.cos(p) * a, y: 1.4 + (k - 1) * 0.72, z: S.z + Math.sin(p) * b, ry: Math.atan2(-Math.cos(p), -Math.sin(p)), ph: Math.random() * 6 };
        this.fans.push(f);
        m.setColorAt(i, col.setHex(shirts[(Math.random() * shirts.length) | 0]).multiplyScalar(0.75 + Math.random() * 0.35));
        i++;
      }
    }
    m.count = this.fans.length;
    m.frustumCulled = false;
    this.crowd = m;
    this._crowdPose(0);
    this.group.add(m);
  }

  _crowdPose(jump) {
    const M = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      s = new THREE.Vector3(1, 1, 1),
      p = new THREE.Vector3(),
      up = new THREE.Vector3(0, 1, 0);
    const t = performance.now() / 1000;
    this.fans.forEach((f, i) => {
      const y = jump > 0 ? Math.max(0, Math.sin(t * 9 + f.ph)) * 0.35 * jump : 0;
      M.compose(p.set(f.x, f.y + y, f.z), q.setFromAxisAngle(up, f.ry), s);
      this.crowd.setMatrixAt(i, M);
    });
    this.crowd.instanceMatrix.needsUpdate = true;
  }

  // ─────────── kirish / chiqish ───────────
  nearGate(pos) {
    return !this.mode && Math.abs(pos.x - GATE.x) < 14 && pos.z > GATE.z && pos.z < GATE.z + 5;
  }

  prompt(pos) {
    return this.nearGate(pos) ? `E — SENSEY ARENA: futbol ⚽ yoki ${this.fest.emoji} ${this.fest.title} konserti` : null;
  }

  /** Piyoda E bosdi */
  interact(pos) {
    if (!this.nearGate(pos)) return false;
    this.world.releaseInput?.();
    this.world.hooks.onArena?.();
    return true;
  }

  /** Bayram konsertiga kirish */
  enter() {
    const st = this.street;
    if (!st.active || this.mode) return;
    if (st.driving) st.exitCar();
    if (st.resting) st._standUp();
    this.mode = 'fest';
    this.group.visible = true;
    this._sound(true);
    this._enterFest();
  }
  // ─────────── bayram konserti ───────────
  _enterFest() {
    const st = this.street;
    const F = this.fest;
    if (!this.stage) {
      this.stage = buildStage(F, { x: S.x, z: S.z - 10 });
      this.group.add(this.stage);
    }
    this.stage.visible = true;
    // sahna oldida raqsga tushayotgan odamlar
    const ppl = this.world.people;
    this.dancers = [];
    if (ppl?.ready)
      for (let i = 0; i < 16; i++) {
        const av = makePlayerAvatar(ppl, 101 + i * 7, 1, i * 23 + 5);
        if (!av) continue;
        ppl.group.add(av.obj);
        av.obj.visible = true;
        const row = Math.floor(i / 6);
        this.dancers.push({ av, x: S.x - 13 + (i % 6) * 5.2 + (row % 2) * 2.6 + (Math.random() - 0.5) * 1.5, z: S.z + 3 + row * 3.4 + (Math.random() - 0.5), ph: Math.random() * 6, style: i % 3 });
      }
    st.arena = this;
    st.prompt = 'E — stadiondan chiqish · sichqoncha — atrofga va osmonga qarash';
    this.camYaw = 0;
    this.camPitch = 0.12;
    this.world.traffic.pedestrian = null;
    if (st.audio?.enabled !== false) {
      this.music ||= new FestMusic(this.world.audioCtx());
      this.music.start();
    }
    this.world.hooks.onToast?.(`${F.emoji} ${F.title}! Konsert boshlandi — osmonga qarang, salyut! 🎆`);
    this.world.hooks.onSubtitle?.({ name: 'Boshlovchi', text: F.line });
    clearTimeout(this._cc);
    this._cc = setTimeout(() => this.world.hooks.onSubtitle?.(null), 5000);
    st.emit();
  }

  _clearDancers() {
    for (const d of this.dancers) this.world.people.dropAvatar(d.av);
    this.dancers = [];
  }

  _updateFest(dt) {
    const t = performance.now() / 1000;
    this.music?.update();
    const beat = this.music?.on ? this.music.beat : 0.5 + 0.5 * Math.sin(t * 8);
    animateStage(this.stage, t, beat);
    for (const d of this.dancers) {
      const av = d.av;
      const k = Math.sin(t * 7.8 + d.ph);
      av.sitW = 0;
      av.obj.position.set(d.x, G0 + Math.max(0, k) * (d.style === 0 ? 0.22 : 0.08), d.z);
      av.obj.rotation.set(0, Math.PI + Math.sin(t * 1.3 + d.ph) * 0.5, 0);
      poseAvatar(av, dt, 0, { lean: Math.sin(t * 3.9 + d.ph) * 0.18, reach: { i: Math.sin(t * 1.95 + d.ph) > 0 ? 0 : 1, k: 0.55 + 0.45 * Math.abs(k) } });
    }
    this._crowdPose(0.35 + beat * 0.65);
    // salyut: tribunalar tepasidan, tez-tez
    this.fwT -= dt;
    if (this.fwT <= 0) {
      this.fwT = 0.35 + Math.random() * 0.6;
      const a = Math.random() * Math.PI * 2;
      this.fw.launch(S.x + Math.cos(a) * (S.a - 4), S.z + Math.sin(a) * (S.b - 4), 14, this.fest.colors[(Math.random() * this.fest.colors.length) | 0], 45 + Math.random() * 50);
    }
  }

  /** Stadiondan tashqarida: bayram kunlari tunda shahar ustida salyut */
  _nightShow(dt) {
    const F = this.fest;
    const cam = this.world.camera.position;
    const night = this.world.engine.nightFactor || 0;
    if (!F.big || night < 0.55 || !this.street.active || Math.hypot(cam.x - S.x, cam.z - S.z) > 1100) return;
    this.fwT -= dt;
    if (this.fwT <= 0) {
      this.fwT = 1.1 + Math.random() * 2.2;
      this.fw.launch(S.x + (Math.random() - 0.5) * S.a, S.z + (Math.random() - 0.5) * S.b, 12, F.colors[(Math.random() * F.colors.length) | 0], 80 + Math.random() * 50);
    }
  }

  /** Salyut portlashi ovozi: uzoqlikka qarab sekinroq va kechroq */
  _boom(x, y, z) {
    if (this.street.audio && !this.street.audio.enabled) return;
    const cam = this.world.camera.position;
    const d = Math.hypot(x - cam.x, y - cam.y, z - cam.z);
    if (d > 900) return;
    try {
      const ac = this.world.audioCtx();
      const t = ac.currentTime + d / 340;
      const n = ac.sampleRate * 0.9;
      this._boomBuf ||= (() => {
        const b = ac.createBuffer(1, n, ac.sampleRate);
        const ch = b.getChannelData(0);
        for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
        return b;
      })();
      const s = ac.createBufferSource();
      s.buffer = this._boomBuf;
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900 - Math.min(700, d);
      const g = ac.createGain();
      g.gain.value = 0.5 * Math.max(0.05, 1 - d / 900);
      s.connect(f).connect(g).connect(ac.destination);
      s.start(t);
    } catch {
      /* ovozsiz */
    }
  }

  leave() {
    const st = this.street;
    if (!this.mode) return;
    this.music?.stop();
    this._clearDancers();
    if (this.stage) this.stage.visible = false;
    this._crowdPose(0);
    this.mode = null;
    st.arena = null;
    this.group.visible = false;
    this._sound(false);
    st.pos.set(GATE.x, 0.12, GATE.z + 3);
    st.yaw = 0;
    st.pitch = 0;
    st.vy = 0;
    st.prompt = null;
    st._place();
    this.world.hooks.onSubtitle?.(null);
    st.emit();
  }

  reset() {
    if (this.mode) this.leave();
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    if (this.fw.parts.length || this.mode) this.fw.update(dt);
    if (!this.mode) return this._nightShow(dt);
    if (!this.street.active) return this.reset();
    this._updateFest(dt);
  }

  /** Tomoshabin tribunadan sahnaga qaraydi; boshini chap-o'ngga va osmonga burishi mumkin */
  watch(dt) {
    const cam = this.world.camera;
    cam.position.set(S.x, 1.4 + 5 * 0.72 + 1.15, S.z + S.b - 12 + 6.5);
    const x = S.x,
      y = 6,
      z = S.z - 8,
      d = Math.hypot(x - cam.position.x, z - cam.position.z),
      a = this.camYaw || 0;
    cam.lookAt(x + Math.sin(a) * d, y + Math.tan(this.camPitch || 0) * d, z + (1 - Math.cos(a)) * d);
    if ((this._lookT = (this._lookT || 0) - dt) <= 0) this.camYaw = a * Math.exp(-1.5 * dt);
    this.street.pos.set(cam.position.x, cam.position.y - 1.6, cam.position.z);
    this.world.engine.focusShadows(new THREE.Vector3(S.x, 0, S.z), 60);
  }
  look(dyaw, dpitch = 0) {
    this.camYaw = clamp((this.camYaw || 0) + dyaw * 3, -1.4, 1.4);
    this.camPitch = clamp((this.camPitch || 0) + dpitch * 2, -0.25, 0.95);
    this._lookT = 1.5;
  }

  /** HUD uchun */
  label() {
    return this.mode ? `${this.fest.emoji} ${this.fest.title} · Sensey Arena` : null;
  }

  // ─────────── tribuna shovqini (WebAudio, fayl yuklanmaydi) ───────────
  _sound(on) {
    try {
      if (on && this.street.audio && !this.street.audio.enabled) on = false;
      const ac = this.world.audioCtx();
      if (on && !this.snd) {
        const n = ac.sampleRate * 2;
        const buf = ac.createBuffer(1, n, ac.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        const src = ac.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const f = ac.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 650;
        f.Q.value = 0.6;
        const g = ac.createGain();
        g.gain.value = 0.04;
        src.connect(f).connect(g).connect(ac.destination);
        src.start();
        this.snd = { src, g, f };
      } else if (!on && this.snd) {
        const s = this.snd;
        this.snd = null;
        s.g.gain.setTargetAtTime(0, ac.currentTime, 0.2);
        setTimeout(() => s.src.stop(), 900);
      }
    } catch {
      this.snd = null;
    }
  }
}
