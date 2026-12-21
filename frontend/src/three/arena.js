// SENSEY ARENA ichkarisi: kirish eshigi, futbol o'yini (5 ga 5, AI futbolchilar), to'p fizikasi, tribunadagi muxlislar.
// Ikki xil kirish: 🎟 tomoshabin — tribunada o'tirib o'yinni tomosha qilasiz (kamera to'pni kuzatadi);
// ⚽ o'yinchi — ko'klar jamoasida maydonga tushasiz: yugurib to'pni olib yurasiz, E bilan tepasiz.
// O'yin faqat o'yinchi stadion ichida bo'lganda hisoblanadi (tashqarida hech narsa yangilanmaydi).
import * as THREE from 'three';
import { STADIUM } from './layout.js';
import { makePlayerAvatar } from './carDoor.js';
import { poseAvatar } from './avatarPose.js';
import { FestMusic, Fireworks, animateStage, buildStage, currentFestival } from './festival.js';

const S = STADIUM;
const HW = S.pw / 2 - 4, // darvoza chizig'i (markazdan)
  HD = S.pd / 2 - 4; // yon chiziq
const GOAL = 3.6; // darvoza kengligining yarmi
const BAR = 2.44;
const G0 = 0.14; // maysa sathi
const R = 0.11; // to'p radiusi
const MATCH = 300; // o'yin davomiyligi (s)
const GATE = { x: S.x, z: S.z + S.b + 1.2 }; // kirish peshtoqi (janubda)
const TUNNEL = { x: S.x, z: S.z + HD + 3 }; // maydondan chiqish joyi
const TEAM = [
  { name: "Ko'klar", color: 0x2f7dd8, dir: 1 },
  { name: 'Qizillar', color: 0xe03b30, dir: -1 },
];
// tarkib: darvozabon, 2 himoyachi, 2 hujumchi (x — o'z darvozasidan masofa ulushi, z — yon)
const FORM = [
  { gk: true, x: -0.95, z: 0 },
  { x: -0.55, z: -10 },
  { x: -0.55, z: 10 },
  { x: -0.12, z: -8 },
  { x: -0.12, z: 8 },
];
const clamp = THREE.MathUtils.clamp;
const _stageFocus = new THREE.Vector3();
const angTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class Arena {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = 'arena';
    this.group.visible = false;
    this.mode = null; // null | 'watch' | 'play'
    this.score = [0, 0];
    this.clock = 0;
    this.players = [];
    this.dancers = [];
    this._makeBall();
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

  // ─────────── sahna ───────────
  _makeBall() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#f7f7f4';
    g.fillRect(0, 0, 128, 64);
    g.fillStyle = '#1b1b1b';
    for (let i = 0; i < 9; i++) {
      const x = (i * 37) % 128,
        y = ((i * 23) % 52) + 6;
      g.beginPath();
      for (let k = 0; k < 5; k++) g.lineTo(x + Math.cos((k / 5) * Math.PI * 2) * 7, y + Math.sin((k / 5) * Math.PI * 2) * 7);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 }));
    this.ball.castShadow = true;
    this.group.add(this.ball);
    this.bp = new THREE.Vector3(S.x, G0 + R, S.z);
    this.bv = new THREE.Vector3();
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
    if (this.nearGate(pos)) return `E — SENSEY ARENA: futbol ⚽ yoki ${this.fest.emoji} ${this.fest.title} konserti`;
    if (this.mode === 'play') {
      if (Math.hypot(pos.x - TUNNEL.x, pos.z - TUNNEL.z) < 4) return 'E — stadiondan chiqish';
      if (this._ballNear(pos, 1.9)) return "E — to'pni tepish ⚽";
    }
    return null;
  }

  /** Piyoda E bosdi */
  interact(pos) {
    if (this.nearGate(pos)) {
      this.world.releaseInput?.();
      this.world.hooks.onArena?.();
      return true;
    }
    if (this.mode === 'play') {
      if (this._ballNear(pos, 1.9)) return this.kick(), true;
      if (Math.hypot(pos.x - TUNNEL.x, pos.z - TUNNEL.z) < 4) return this.leave(), true;
    }
    return false;
  }

  /** mode: 'watch' (tribunada), 'play' (maydonda, ko'klar jamoasida) yoki 'fest' (bayram konserti) */
  enter(mode) {
    const st = this.street;
    if (!st.active || this.mode) return;
    if (st.driving) st.exitCar();
    if (st.resting) st._standUp();
    this.mode = mode;
    this.group.visible = true;
    this.score = [0, 0];
    this.clock = 0;
    this.over = 0;
    this._sound(true);
    this.ball.visible = mode !== 'fest';
    if (mode === 'fest') return this._enterFest();
    this._spawnTeams();
    this._kickoff(Math.random() < 0.5 ? 0 : 1);
    if (mode === 'watch') {
      st.arena = this;
      st.prompt = "E — stadiondan chiqish · sichqoncha — atrofga qarash";
      this.camYaw = 0;
      this.world.traffic.pedestrian = null;
      this.world.hooks.onToast?.("🎟 Tribunadasiz! Ko'klar va Qizillar o'ynayapti — o'yin 5 daqiqa. Chiqish — E");
    } else {
      st.pos.set(S.x - 3, G0, S.z + 6);
      st.yaw = -Math.PI / 2; // +x — raqib darvozasi tomonga
      st.pitch = -0.12;
      st.vy = 0;
      this.world.hooks.onToast?.("⚽ Siz ko'klar jamoasidasiz (o'ngdagi darvozaga hujum)! To'p yoniga yugurib boring, E — tepish. Chiqish — janubdagi tunnel");
    }
    st.emit();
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
        const av = makePlayerAvatar(ppl, 101 + i * 7, 1);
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
    if (this.mode === 'fest') {
      this.music?.stop();
      this._clearDancers();
      if (this.stage) this.stage.visible = false;
      this._crowdPose(0);
    }
    this.mode = null;
    st.arena = null;
    this.group.visible = false;
    this._clearTeams();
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

  /** O'yin davomida piyoda uchun to'siq: faqat maydon chegarasi (tribunalar devori) */
  solid(x, z, r) {
    return Math.abs(x - S.x) > S.pw / 2 - r || Math.abs(z - S.z) > S.pd / 2 + 2 - r;
  }

  // ─────────── jamoalar ───────────
  _spawnTeams() {
    const ppl = this.world.people;
    this._clearTeams();
    for (let t = 0; t < 2; t++)
      FORM.forEach((f, i) => {
        if (this.mode === 'play' && t === 0 && i === 4) return; // o'yinchi — ko'klarning 5-a'zosi
        const av = ppl?.ready ? makePlayerAvatar(ppl, (t * 5 + i) * 3 + 1, 1) : null;
        if (av) {
          ppl.group.add(av.obj);
          av.obj.visible = true;
        }
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 24), new THREE.MeshBasicMaterial({ color: TEAM[t].color, transparent: true, opacity: 0.85, depthWrite: false }));
        ring.rotation.x = -Math.PI / 2;
        this.group.add(ring);
        const p = { t, i, gk: !!f.gk, f, av, ring, pos: new THREE.Vector3(), ry: 0, speed: 0, cool: 0 };
        this.players.push(p);
      });
  }

  _clearTeams() {
    for (const p of this.players) {
      if (p.av) this.world.people.dropAvatar(p.av);
      this.group.remove(p.ring);
      p.ring.geometry.dispose();
    }
    this.players = [];
  }

  _home(p) {
    const d = TEAM[p.t].dir;
    const shift = p.gk ? 0 : clamp(this.bp.x - S.x, -HW, HW) * 0.4; // jamoa to'p tomonga suriladi
    return { x: S.x + d * p.f.x * HW + shift, z: S.z + p.f.z + (p.gk ? 0 : (this.bp.z - S.z) * 0.25) };
  }

  _kickoff(team) {
    this.bp.set(S.x, G0 + R, S.z);
    this.bv.set(0, 0, 0);
    this.pause = 2.2;
    this.kickTeam = team;
    for (const p of this.players) {
      const h = this._home(p);
      const d = TEAM[p.t].dir;
      p.pos.set(h.x - d * (p.gk ? 0 : 4), G0, h.z);
      p.ry = d > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
  }

  // ─────────── to'p ───────────
  _ballNear(pos, r) {
    return Math.hypot(pos.x - this.bp.x, pos.z - this.bp.z) < r && this.bp.y < 1.4;
  }

  /** O'yinchining zarbasi: kamera qaragan tomonga (biroz tepaga) */
  kick() {
    const st = this.street;
    const fx = -Math.sin(st.yaw),
      fz = -Math.cos(st.yaw);
    const up = clamp(0.25 - st.pitch * 0.9, 0.08, 0.75);
    const power = st._running ? 21 : 16;
    this.bv.set(fx * power, up * power * 0.75, fz * power);
    this.last = 0;
    this._thump(1);
  }

  _aiKick(p, target, power, lift) {
    const dx = target.x - this.bp.x,
      dz = target.z - this.bp.z;
    const l = Math.hypot(dx, dz) || 1;
    this.bv.set((dx / l) * power, lift, (dz / l) * power);
    p.cool = 0.7;
    this.last = p.t;
    this._thump(power / 18);
  }

  _ballStep(dt) {
    const b = this.bp,
      v = this.bv;
    v.y -= 9.8 * dt;
    b.addScaledVector(v, dt);
    if (b.y < G0 + R) {
      b.y = G0 + R;
      if (v.y < -1.2) v.y = -v.y * 0.5;
      else v.y = 0;
      const f = Math.exp(-0.75 * dt);
      v.x *= f;
      v.z *= f;
    } else {
      v.multiplyScalar(Math.exp(-0.05 * dt));
    }
    // gol?
    const inGoal = Math.abs(b.z - S.z) < GOAL - R && b.y < BAR;
    for (const s of [-1, 1]) {
      const gx = S.x + s * HW;
      if ((b.x - gx) * s > 0) {
        if (inGoal && (b.x - gx) * s < 2) {
          if ((b.x - gx) * s > 0.4) {
            // to'r: to'p to'xtaydi
            v.multiplyScalar(0.2);
            if (!this.goalT) this._goal(s > 0 ? 0 : 1);
          }
        } else if (!this.goalT) {
          // darvoza yonidan chiqdi — darvozabon to'pi
          b.x = gx - s * 1.5;
          b.z = clamp(b.z, S.z - 8, S.z + 8);
          v.set(-s * 0.5, 0, 0);
          this.pause = 1.2;
        }
      }
    }
    // yon chiziqdan chiqsa — qaytadi (bortlar)
    if (Math.abs(b.z - S.z) > HD + 1) {
      b.z = S.z + Math.sign(b.z - S.z) * (HD + 1);
      v.z *= -0.45;
    }
    this.ball.position.copy(b);
    const sp = Math.hypot(v.x, v.z);
    if (sp > 0.05) this.ball.rotateOnWorldAxis(new THREE.Vector3(v.z, 0, -v.x).normalize(), (sp * dt) / R);
  }

  _goal(team) {
    this.score[team]++;
    this.goalT = 3.2;
    this.cheer = 4;
    const T = TEAM[team];
    const mine = this.mode === 'play' && team === 0 && this.last === 0;
    this.world.hooks.onToast?.(`⚽ GOOOL! ${T.name} — ${this.score[0]} : ${this.score[1]}${mine ? ' (sizning zarbangiz! 🔥)' : ''}`);
    this.world.hooks.onSubtitle?.({ name: 'Sharhlovchi', text: team === 0 ? "Gol! Ko'klar to'pni darvozaga kiritdi — stadion gumburlayapti!" : "Gol! Qizillar hisobni o'zgartirdi — ajoyib zarba!" });
    clearTimeout(this._cc);
    this._cc = setTimeout(() => this.world.hooks.onSubtitle?.(null), 3500);
    this.kickTeam = team ? 0 : 1;
  }

  // ─────────── kadr ───────────
  update(dt) {
    dt = Math.min(dt, 0.05);
    if (this.fw.parts.length || this.mode === 'fest') this.fw.update(dt);
    if (!this.mode) return this._nightShow(dt);
    const st = this.street;
    if (!st.active) return this.reset();
    if (this.mode === 'fest') return this._updateFest(dt);
    this.clock += dt;
    if (this.goalT > 0 && (this.goalT -= dt) <= 0) {
      this.goalT = 0;
      this._kickoff(this.kickTeam);
    }
    if (this.clock > MATCH && !this.over) {
      this.over = 6;
      const [a, b] = this.score;
      this.world.hooks.onToast?.(a === b ? `🏁 O'yin tugadi: durang ${a} : ${b}` : `🏁 O'yin tugadi! ${a > b ? "Ko'klar" : 'Qizillar'} g'alaba qozondi — ${a} : ${b}`);
      this.cheer = 5;
    }
    if (this.over > 0 && (this.over -= dt) <= 0) {
      this.score = [0, 0];
      this.clock = 0;
      this._kickoff(0);
      this.world.hooks.onToast?.("⚽ Yangi o'yin boshlandi!");
    }
    if (this.pause > 0) this.pause -= dt;
    else if (!this.over) this._ai(dt);
    // o'yinchi to'pni oyog'i bilan olib yuradi
    if (this.mode === 'play' && !this.goalT) {
      const d = Math.hypot(st.pos.x - this.bp.x, st.pos.z - this.bp.z);
      if (d < 0.75 && this.bp.y < 0.6 && st._moving) {
        const fx = -Math.sin(st.yaw),
          fz = -Math.cos(st.yaw);
        const v = Math.abs(st._vel || 3) + 0.8;
        this.bv.x = fx * v;
        this.bv.z = fz * v;
        this.bp.x = st.pos.x + fx * 0.8;
        this.bp.z = st.pos.z + fz * 0.8;
        this.last = 0;
      }
    }
    this._ballStep(dt);
    // muxlislar
    if (this.cheer > 0) {
      this.cheer -= dt;
      this._crowdPose(Math.min(1, this.cheer));
    } else if (this._wasCheer) this._crowdPose(0);
    this._wasCheer = this.cheer > 0;
    this._soundUpdate();
    if (Math.floor(this.clock) !== this._sec) {
      this._sec = Math.floor(this.clock);
      st.emit();
    }
  }

  _ai(dt) {
    const b = this.bp;
    const st = this.street;
    // har jamoada to'pga eng yaqin (darvozabon emas) — to'pga yuguradi
    const chaser = [null, null];
    for (const p of this.players) {
      if (p.gk) continue;
      const d = Math.hypot(p.pos.x - b.x, p.pos.z - b.z);
      if (!chaser[p.t] || d < chaser[p.t].d) chaser[p.t] = { p, d };
    }
    // o'yinchi to'pga yaqin bo'lsa — ko'klardan hech kim unga xalaqit bermaydi
    if (this.mode === 'play' && chaser[0] && Math.hypot(st.pos.x - b.x, st.pos.z - b.z) < chaser[0].d) chaser[0] = null;
    for (const p of this.players) {
      p.cool -= dt;
      const d = TEAM[p.t].dir;
      const goal = { x: S.x + d * (HW + 1), z: S.z + (Math.random() - 0.5) * 5 };
      let tx, tz, run;
      if (p.gk) {
        tx = S.x - d * (HW - 0.8);
        tz = S.z + clamp(b.z - S.z, -GOAL + 0.4, GOAL - 0.4);
        run = 4;
        if (Math.hypot(b.x - p.pos.x, b.z - p.pos.z) < 1.4 && b.y < 2.2 && p.cool <= 0) this._aiKick(p, { x: S.x, z: S.z + (Math.random() - 0.5) * 30 }, 17, 6);
      } else if (chaser[p.t]?.p === p) {
        // to'pning orqasiga (darvozaga nisbatan) borib tepadi
        const gx = goal.x - b.x,
          gz = goal.z - b.z;
        const gl = Math.hypot(gx, gz) || 1;
        tx = b.x - (gx / gl) * 0.55;
        tz = b.z - (gz / gl) * 0.55;
        run = 5.6;
        const near = Math.hypot(b.x - p.pos.x, b.z - p.pos.z);
        if (near < 0.95 && b.y < 0.8 && p.cool <= 0) {
          const far = gl > 26;
          if (far) {
            // uzoqda: oldinga olib yuradi yoki sherigiga uzatadi
            const mate = this.players.filter((q) => q.t === p.t && q !== p && !q.gk && (q.pos.x - p.pos.x) * d > 4)[0];
            if (mate && Math.random() < 0.35) this._aiKick(p, mate.pos, 13, 1.5);
            else this._aiKick(p, { x: b.x + d * 8, z: b.z + (S.z - b.z) * 0.2 + (Math.random() - 0.5) * 6 }, 6.5, 0.4);
          } else this._aiKick(p, goal, 15 + Math.random() * 7, 1 + Math.random() * 3.2);
        }
      } else {
        const h = this._home(p);
        tx = h.x;
        tz = h.z;
        run = 3.2;
      }
      const dx = tx - p.pos.x,
        dz = tz - p.pos.z;
      const l = Math.hypot(dx, dz);
      const want = l > 0.25 ? Math.min(run, l * 2.2) : 0;
      p.speed += (want - p.speed) * Math.min(1, dt * 4);
      if (l > 0.05) {
        p.ry = angTo(p.ry, Math.atan2(dx, dz), Math.min(1, dt * 8));
        p.pos.x += Math.sin(p.ry) * p.speed * dt;
        p.pos.z += Math.cos(p.ry) * p.speed * dt;
      } else p.ry = angTo(p.ry, Math.atan2(b.x - p.pos.x, b.z - p.pos.z), Math.min(1, dt * 4));
      this._draw(p, dt);
    }
  }

  _draw(p, dt) {
    p.ring.position.set(p.pos.x, G0 + 0.02, p.pos.z);
    const av = p.av;
    if (!av) return;
    av.sitW = 0;
    av.obj.position.set(p.pos.x, G0, p.pos.z);
    av.obj.rotation.set(0, p.ry, 0);
    poseAvatar(av, dt, p.speed);
  }

  /** Tomoshabin: tribunadan to'pni kuzatadi */
  watch(dt) {
    const cam = this.world.camera;
    const b = S.b - 12 + 6.5;
    const fest = this.mode === 'fest';
    const focus = fest ? _stageFocus.set(S.x, 6, S.z - 8) : this.bp;
    const base = new THREE.Vector3(fest ? S.x : S.x + clamp((this.bp.x - S.x) * 0.25, -12, 12), 1.4 + 5 * 0.72 + 1.15, S.z + b);
    if (!this._cam) this._cam = base.clone();
    this._cam.lerp(base, Math.min(1, dt * 1.5));
    cam.position.copy(this._cam);
    this._look ||= focus.clone();
    this._look.lerp(focus, Math.min(1, dt * 3));
    // tomoshabin boshini burishi: chap-o'ngga va (bayramda) osmonga
    const d = Math.hypot(this._look.x - cam.position.x, this._look.z - cam.position.z);
    cam.lookAt(this._look.x + Math.sin(this.camYaw || 0) * d, this._look.y + Math.tan(this.camPitch || 0) * d, this._look.z + (1 - Math.cos(this.camYaw || 0)) * d);
    if ((this._lookT = (this._lookT || 0) - dt) <= 0) {
      this.camYaw = (this.camYaw || 0) * Math.exp(-1.5 * dt);
      if (!fest) this.camPitch = (this.camPitch || 0) * Math.exp(-1.5 * dt);
    }
    this.street.pos.set(cam.position.x, cam.position.y - 1.6, cam.position.z);
    this.world.engine.focusShadows(new THREE.Vector3(S.x, 0, S.z), 60);
  }

  look(dyaw, dpitch = 0) {
    this.camYaw = clamp((this.camYaw || 0) + dyaw * 3, -1.4, 1.4);
    this.camPitch = clamp((this.camPitch || 0) + dpitch * 2, -0.25, 0.95);
    this._lookT = 1.5;
  }

  /** HUD uchun: hisob va vaqt */
  label() {
    if (!this.mode) return null;
    if (this.mode === 'fest') return `${this.fest.emoji} ${this.fest.title} · Sensey Arena`;
    const left = Math.max(0, MATCH - this.clock);
    const m = Math.floor(left / 60),
      s = Math.floor(left % 60);
    return `⚽ Ko'klar ${this.score[0]} : ${this.score[1]} Qizillar · ${m}:${String(s).padStart(2, '0')}`;
  }

  // ─────────── ovoz: tribuna shovqini va zarba (WebAudio, fayl yuklanmaydi) ───────────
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

  _soundUpdate() {
    if (!this.snd) return;
    const ac = this.world.audioCtx();
    const near = Math.max(0, 1 - Math.abs(this.bp.x - S.x - TEAM[0].dir * HW) / HW) * 0.03 + Math.max(0, 1 - Math.abs(this.bp.x - S.x + HW) / HW) * 0.03;
    const g = 0.035 + near + (this.cheer > 0 ? 0.18 * Math.min(1, this.cheer) : 0);
    this.snd.g.gain.setTargetAtTime(g, ac.currentTime, 0.25);
    this.snd.f.frequency.setTargetAtTime(this.cheer > 0 ? 900 : 650, ac.currentTime, 0.3);
  }

  _thump(k = 1) {
    if (this.street.audio && !this.street.audio.enabled) return;
    try {
      const ac = this.world.audioCtx();
      const o = ac.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(140, ac.currentTime);
      o.frequency.exponentialRampToValueAtTime(55, ac.currentTime + 0.12);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.25 * Math.min(1.2, k), ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.16);
      o.connect(g).connect(ac.destination);
      o.start();
      o.stop(ac.currentTime + 0.2);
    } catch {
      /* ovozsiz */
    }
  }
}
