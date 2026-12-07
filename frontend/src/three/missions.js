// Ko'chadagi topshiriqlar: poyga (aylana trassada vaqtga) va ishlar (taksi, kuryer) — pul topish uchun.
import * as THREE from 'three';
import { RACE, groundY, raceCheckpoints, sidewalkLoops } from './layout.js';

/** Ko'rsatkich strelkasi burchagi (ekranda, soat mili bo'yicha): maqsad qaysi tomonda */
function arrowAngle(street, tx, tz) {
  const c = street.driving;
  const px = c ? c.x : street.pos.x,
    pz = c ? c.z : street.pos.z;
  const h = c ? c.ry : Math.atan2(-Math.sin(street.yaw), -Math.cos(street.yaw));
  const dx = tx - px,
    dz = tz - pz;
  const fwd = dx * Math.sin(h) + dz * Math.cos(h);
  const right = -dx * Math.cos(h) + dz * Math.sin(h);
  return Math.atan2(right, fwd);
}

function playerXZ(street) {
  const c = street.driving;
  return c ? { x: c.x, z: c.z } : { x: street.pos.x, z: street.pos.z };
}

// ─────────────────────────── Poyga ───────────────────────────
export class Race {
  constructor(street) {
    this.street = street;
    this.mode = 'idle'; // idle | countdown | run | done
    this.cps = raceCheckpoints();
    this.idx = 0;
    this.time = 0;
    this.t = 0;
    this.last = null;
  }

  _ensureRings() {
    if (this.group) return;
    const g = new THREE.Group();
    g.name = 'race-rings';
    const geo = new THREE.TorusGeometry(7.6, 0.32, 10, 48);
    this.rings = this.cps.map((p, i) => {
      const prev = this.cps[(i - 1 + this.cps.length) % this.cps.length];
      const next = this.cps[(i + 1) % this.cps.length];
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x7fc8ff, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false }));
      m.position.set(p.x, 4.2, p.z);
      m.rotation.y = Math.atan2(next.x - prev.x, next.z - prev.z);
      g.add(m);
      return m;
    });
    g.visible = false;
    this.group = g;
    this.street.world.scene.add(g);
  }

  _paint() {
    this.rings.forEach((m, i) => {
      m.visible = i >= this.idx;
      const on = i === this.idx;
      m.material.color.setHex(i === this.cps.length - 1 ? 0xffffff : on ? 0xffc857 : 0x7fc8ff);
      m.material.opacity = on ? 0.95 : 0.25;
      m.scale.setScalar(on ? 1.06 : 1);
    });
  }

  nearStart() {
    const p = playerXZ(this.street);
    return Math.hypot(p.x - (RACE.cx - 12), p.z - (RACE.cz + RACE.r)) < 40;
  }

  /** Startga olib borish va 3-2-1 sanash */
  start() {
    const s = this.street;
    if (!s.active) return;
    if (!s.world.traffic.ready) return s.world.hooks.onToast?.('Mashina modeli hali yuklanmoqda…');
    s.jobs.cancel(true);
    this._ensureRings();
    s.placeCar(RACE.cx - 12, RACE.cz + RACE.r, Math.PI / 2);
    this.mode = 'countdown';
    this.t = 3.2;
    this.idx = 0;
    this.time = 0;
    this.group.visible = true;
    this._paint();
    s.emit();
  }

  toggle() {
    if (this.mode === 'countdown' || this.mode === 'run') return this.cancel();
    this.start();
  }

  cancel(silent = false) {
    if (this.mode === 'idle') return;
    const was = this.mode;
    this.mode = 'idle';
    if (this.group) this.group.visible = false;
    if (!silent && (was === 'run' || was === 'countdown')) this.street.world.hooks.onToast?.('Poyga bekor qilindi');
    this.street.emit?.();
  }

  locked() {
    return this.mode === 'countdown';
  }

  prompt() {
    if (this.mode === 'idle' && this.street.driving && this.nearStart()) return 'R — poygani boshlash (1 aylana)';
    return null;
  }

  update(dt) {
    if (this.mode === 'countdown') {
      this.t -= dt;
      if (this.t <= 0) {
        this.mode = 'run';
        this.time = 0;
      }
    } else if (this.mode === 'run') {
      this.time += dt;
      const c = this.street.driving;
      if (!c) return this.cancel();
      const cp = this.cps[this.idx];
      if (Math.hypot(c.x - cp.x, c.z - cp.z) < 13) {
        this.idx++;
        if (this.idx >= this.cps.length) return this._finish();
        this._paint();
      }
      // trassadan juda uzoqlashsa — bekor
      if (Math.hypot(c.x - RACE.cx, c.z - RACE.cz) > 420 || this.time > 600) this.cancel();
    } else if (this.mode === 'done') {
      this.t -= dt;
      if (this.t <= 0) {
        this.mode = 'idle';
        this.street.emit();
      }
    }
  }

  _finish() {
    const time = Math.round(this.time * 100) / 100;
    this.last = time;
    this.mode = 'done';
    this.t = 7;
    this.group.visible = false;
    this.street.world.hooks.onRaceFinish?.(time);
    this.street.emit();
  }

  state() {
    if (this.mode === 'idle') return null;
    return { mode: this.mode, time: this.time, cp: this.idx, total: this.cps.length, countdown: Math.ceil(this.t - 0.2), last: this.last };
  }
}

// ─────────────────────────── Ishlar: taksi va kuryer ───────────────────────────
export class Jobs {
  constructor(street) {
    this.street = street;
    this.job = null; // { kind, stage: 'pickup'|'drop', target, from, to }
    this.spots = [];
    for (const loop of sidewalkLoops())
      for (let i = 0; i < 4; i++) {
        const a = loop[i],
          b = loop[(i + 1) % 4];
        for (const k of [0.25, 0.5, 0.75]) this.spots.push({ x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k });
      }
  }

  _ensureMarker() {
    if (this.marker) return;
    const g = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.4, 70, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false })
    );
    beam.position.y = 35;
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.4, 40), new THREE.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    g.add(beam, ring);
    g.visible = false;
    this.marker = g;
    this.beam = beam;
    this.street.world.scene.add(g);
  }

  _pick(from, min, max) {
    const ok = this.spots.filter((s) => {
      const d = Math.hypot(s.x - from.x, s.z - from.z);
      return d > min && d < max;
    });
    const list = ok.length ? ok : this.spots;
    return list[Math.floor(Math.random() * list.length)];
  }

  _houseDoor(from) {
    const doors = (this.street.boxes || []).filter((b) => b.door && b.entry?.property && b.entry.kind === 'house');
    const ok = doors.filter((b) => {
      const d = Math.hypot(b.door.x - from.x, b.door.z - from.z);
      return d > 120 && d < 650;
    });
    const list = ok.length ? ok : doors;
    const b = list[Math.floor(Math.random() * list.length)];
    return b ? { x: b.door.x, z: b.door.z, name: b.entry.property.title } : null;
  }

  start(kind) {
    const s = this.street;
    if (!s.active) return;
    s.race.cancel(true);
    this._ensureMarker();
    const me = playerXZ(s);
    if (kind === 'taxi') {
      if (!s.driving) s.summonCar(false); // ish uchun — darhol (animatsiyasiz)
      if (!s.driving) return;
      const from = this._pick(me, 50, 260);
      const to = this._pick(from, 160, 900);
      this.job = { kind, stage: 'pickup', target: from, from, to };
    } else {
      const from = this._pick(me, 25, 160);
      const to = this._houseDoor(from) || this._pick(from, 150, 600);
      this.job = { kind, stage: 'pickup', target: from, from, to };
    }
    this._moveMarker();
    s.emit();
  }

  toggle(kind) {
    if (this.job?.kind === kind) return this.cancel();
    this.start(kind);
  }

  cancel(silent = false) {
    if (!this.job) return;
    this.job = null;
    if (this.marker) this.marker.visible = false;
    if (!silent) this.street.world.hooks.onToast?.('Ish bekor qilindi');
    this.street.emit?.();
  }

  _moveMarker() {
    const t = this.job.target;
    this.marker.position.set(t.x, groundY(t.x, t.z), t.z);
    this.marker.visible = true;
  }

  prompt() {
    return null;
  }

  update(dt) {
    const j = this.job;
    if (!j) return;
    const s = this.street;
    this.beam.material.opacity = 0.24 + Math.sin(performance.now() / 300) * 0.08;
    const me = playerXZ(s);
    const d = Math.hypot(me.x - j.target.x, me.z - j.target.z);
    const car = s.driving;
    if (j.kind === 'taxi' && !car) return; // taksi faqat mashinada
    const arrived = car ? d < 8 && Math.abs(car.speed) < 4.5 : d < 3;
    if (!arrived) return;
    if (j.stage === 'pickup') {
      j.stage = 'drop';
      j.target = j.to;
      this._moveMarker();
      s.world.hooks.onToast?.(j.kind === 'taxi' ? "Yo'lovchi o'tirdi — manzilga olib boring" : 'Posilka olindi — uyga yetkazing');
      s.emit();
    } else {
      const dist = Math.round(Math.hypot(j.to.x - j.from.x, j.to.z - j.from.z));
      const kind = j.kind;
      this.job = null;
      this.marker.visible = false;
      s.world.hooks.onJobDone?.(kind, dist);
      s.emit();
    }
    void dt;
  }

  state() {
    const j = this.job;
    if (!j) return null;
    const me = playerXZ(this.street);
    const dist = Math.round(Math.hypot(me.x - j.target.x, me.z - j.target.z));
    const text =
      j.kind === 'taxi'
        ? j.stage === 'pickup'
          ? this.street.driving
            ? "🚕 Yo'lovchini oling"
            : '🚕 Mashinaga o\'tiring'
          : "🚕 Yo'lovchini manzilga olib boring"
        : j.stage === 'pickup'
          ? '📦 Posilkani oling'
          : `📦 Yetkazing${j.to.name ? `: ${j.to.name}` : ''}`;
    return { kind: j.kind, stage: j.stage, text, dist, angle: arrowAngle(this.street, j.target.x, j.target.z) };
  }
}
