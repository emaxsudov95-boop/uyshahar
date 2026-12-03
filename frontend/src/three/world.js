// 3D dunyo boshqaruvchisi: shahar, uylar, minora, odamlar, mashinalar, kamera va interyer turi.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Engine } from './engine.js';
import { buildCity, buildTower } from './city.js';
import { buildPlot } from './plot.js';
import { buildInterior } from './interior.js';
import { makePlan, floorY, BASE_Y, FLOOR_H } from './plan.js';
import { PLOTS, TOWER, towerFloorY, PLOT_W, PLOT_D } from './layout.js';
import { Trees } from './trees.js';
import { Traffic } from './traffic.js';
import { People } from './people.js';
import { progress } from './assets.js';

const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const STATUS_COLOR = { available: '#7fc8a0', reserved: '#e6c27a', sold: '#e08a7a' };

export function shortPrice(p) {
  const v = p.price;
  const s = v >= 1e6 ? `$${(v / 1e6).toFixed(v % 1e6 ? 2 : 0)}M` : v >= 1000 && p.dealType === 'sale' ? `$${Math.round(v / 1000)}K` : `$${v.toLocaleString('en-US')}`;
  return p.dealType === 'rent' ? `${s}/oy` : s;
}

export class World {
  constructor(canvas, pinLayer, hooks = {}) {
    this.hooks = hooks;
    this.engine = new Engine(canvas);
    this.scene = this.engine.scene;
    this.camera = this.engine.camera;
    this.canvas = canvas;
    this.pinLayer = pinLayer;
    this.entries = new Map(); // property id -> entry
    this.plotEntries = new Map(); // plot id -> entry
    this.properties = [];
    this.selected = null;
    this.tour = null;
    this.tweens = [];
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this._setupControls();
    this._buildStatic();
    this._setupInput();
    this._setupTourLights();
    this.engine.add({ update: (dt, t) => this._update(dt, t) });

    progress.listeners.add((p) => this.hooks.onProgress?.(p));
    this.traffic.load().then(() => this._syncParked());
    this.people.load();
  }

  // ─────────────────────────── Sahna ───────────────────────────
  _buildStatic() {
    this.trees = new Trees();
    this.city = buildCity(this.trees);
    this.scene.add(this.city);
    this.scene.add(this.trees.build());
    this.tower = buildTower();
    this.scene.add(this.tower.group);
    this.traffic = new Traffic();
    this.scene.add(this.traffic.group);
    this.people = new People(36);
    this.scene.add(this.people.group);

    // tanlangan uy atrofidagi yorug' ramka
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xf1dfbf, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
    const ring = new THREE.Group();
    const t = 0.18;
    for (const [w, d, x, z] of [
      [PLOT_W, t, 0, -PLOT_D / 2],
      [PLOT_W, t, 0, PLOT_D / 2],
      [t, PLOT_D, -PLOT_W / 2, 0],
      [t, PLOT_D, PLOT_W / 2, 0],
    ]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ringMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.2, z);
      ring.add(m);
    }
    ring.visible = false;
    this.ring = ring;
    this.ringMat = ringMat;
    this.scene.add(ring);
    const band = new THREE.Mesh(new THREE.BoxGeometry(TOWER.w + 0.6, TOWER.floorH + 0.1, TOWER.d + 0.6), new THREE.MeshBasicMaterial({ color: 0xf1dfbf, transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false }));
    band.visible = false;
    this.band = band;
    this.scene.add(band);
  }

  _setupControls() {
    const c = new OrbitControls(this.camera, this.canvas);
    c.enableDamping = true;
    c.dampingFactor = 0.06;
    c.maxPolarAngle = 1.38;
    c.minDistance = 12;
    c.maxDistance = 520;
    c.target.set(0, 0, 20);
    c.zoomSpeed = 0.9;
    c.rotateSpeed = 0.6;
    c.panSpeed = 0.8;
    c.screenSpacePanning = false;
    c.autoRotateSpeed = 0.35;
    this.controls = c;
    c.addEventListener('start', () => {
      c.autoRotate = false;
      this.tweens = this.tweens.filter((tw) => !tw.camera);
    });
  }

  _setupTourLights() {
    this.tourLights = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffd2a1, 0, 8, 2);
      this.scene.add(l);
      this.tourLights.push(l);
    }
    // xona ichidagi yumshoq "qaytgan" yorug'lik (global illumination o'rnini bosadi)
    this.tourAmbient = new THREE.AmbientLight(0xffe6cc, 0);
    this.scene.add(this.tourAmbient);
  }

  // ─────────────────────────── Ma'lumotlar ───────────────────────────
  setProperties(list) {
    this.properties = list;
    const byPlot = new Map(list.filter((p) => p.kind !== 'apartment' && p.plot).map((p) => [p.plot, p]));
    for (const plot of PLOTS) {
      const prop = byPlot.get(plot.id) || null;
      const old = this.plotEntries.get(plot.id);
      const sig = prop ? JSON.stringify([prop._id, prop.style, prop.floors, prop.bedrooms, prop.area, prop.garage, prop.pool]) : 'empty';
      if (old && old.sig === sig) {
        if (prop) {
          old.property = prop;
          this.entries.set(prop._id, old);
        }
        continue;
      }
      if (old) this._disposeEntry(old);
      const e = buildPlot(plot, prop);
      e.sig = sig;
      e.plot = plot;
      e.key = 'plot' + plot.id;
      e.property = prop;
      e.kind = 'house';
      this.scene.add(e.root);
      this.plotEntries.set(plot.id, e);
      if (prop) this.entries.set(prop._id, e);
    }
    // eskirgan yozuvlarni tozalash
    for (const [id, e] of this.entries) {
      if (!list.find((p) => p._id === id)) this.entries.delete(id);
      else if (e.kind === 'house' && e.property?._id !== id) this.entries.delete(id);
    }
    // minora kvartiralari
    const aps = list.filter((p) => p.kind === 'apartment');
    aps.forEach((p, i) => {
      const y = towerFloorY(p.towerFloor || 10);
      let e = this.entries.get(p._id);
      if (!e) {
        const proxy = new THREE.Mesh(new THREE.BoxGeometry(TOWER.w + 0.4, TOWER.floorH, TOWER.d + 0.4), new THREE.MeshBasicMaterial({ visible: false }));
        this.scene.add(proxy);
        e = { kind: 'apartment', proxy, key: 'apt' + p._id };
        this.entries.set(p._id, e);
      }
      e.property = p;
      e.proxy.position.set(TOWER.x, y + TOWER.floorH / 2, TOWER.z);
      e.pinWorld = new THREE.Vector3(TOWER.x + (i % 3) * 7 - 7, y + TOWER.floorH * 0.6, TOWER.z - TOWER.d / 2 - 0.4);
      e.proxy.userData.entry = e;
    });
    for (const e of this.plotEntries.values()) if (e.proxy) e.proxy.userData.entry = e;
    this._syncParked();
    this._buildPins();
  }

  _disposeEntry(e) {
    this.scene.remove(e.root);
    e.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    this.traffic.removeParked(e.key);
  }

  _syncParked() {
    for (const e of this.plotEntries.values()) {
      if (!e.parked?.length) {
        this.traffic.removeParked(e.key);
        continue;
      }
      e.root.updateMatrixWorld(true);
      const list = e.parked.map((p) => {
        const v = e.root.localToWorld(new THREE.Vector3(p.x, 0.03, p.z));
        return { x: v.x, y: v.y, z: v.z, ry: p.ry + e.plot.rot, garage: p.garage };
      });
      this.traffic.setParked(e.key, list);
    }
  }

  _buildPins() {
    this.pinLayer.innerHTML = '';
    this.pins = [];
    for (const [id, e] of this.entries) {
      const p = e.property;
      if (!p) continue;
      const el = document.createElement('div');
      el.className = 'pin';
      el.innerHTML = `<div class="pin-inner"><span class="pin-dot" style="background:${STATUS_COLOR[p.status] || '#ccc'}"></span>${
        p.kind === 'apartment' ? `<span style="opacity:.7;font-weight:600">${p.towerFloor}-qavat ·</span>` : ''
      }${shortPrice(p)}</div>`;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.hooks.onSelect?.(p);
      });
      el.addEventListener('mouseenter', () => this.hooks.onHover?.(p));
      el.addEventListener('mouseleave', () => this.hooks.onHover?.(null));
      this.pinLayer.appendChild(el);
      let world = e.pinWorld;
      if (!world && e.pinLocal) {
        e.root.updateMatrixWorld(true);
        world = e.root.localToWorld(e.pinLocal.clone());
      }
      this.pins.push({ id, el, world, entry: e });
    }
    this._applyFilter();
  }

  setFilter(ids) {
    this.filterIds = ids ? new Set(ids) : null;
    this._applyFilter();
  }

  _applyFilter() {
    for (const pin of this.pins || []) pin.el.classList.toggle('dim', !!this.filterIds && !this.filterIds.has(pin.id));
  }

  // ─────────────────────────── Kamera ───────────────────────────
  flyTo(pos, target, dur = 2.2) {
    return new Promise((resolve) => {
      this.tweens = this.tweens.filter((t) => !t.camera);
      this.tweens.push({
        camera: true,
        t: 0,
        dur,
        p0: this.camera.position.clone(),
        t0: this.controls.target.clone(),
        p1: pos.clone(),
        t1: target.clone(),
        lift: Math.min(60, this.camera.position.distanceTo(pos) * 0.25),
        resolve,
      });
    });
  }

  intro() {
    this.camera.position.set(-330, 230, 420);
    this.controls.target.set(0, 0, 40);
    this.controls.update();
    return this.flyTo(new THREE.Vector3(-150, 95, 215), new THREE.Vector3(0, 0, 25), 5).then(() => {
      if (!this.selected && !this.tour) this.controls.autoRotate = true;
    });
  }

  home() {
    this.selected = null;
    this.ring.visible = false;
    this.band.visible = false;
    this._markPins();
    return this.flyTo(new THREE.Vector3(-150, 95, 215), new THREE.Vector3(0, 0, 25), 2.4);
  }

  entryCenter(e) {
    if (e.kind === 'apartment') return new THREE.Vector3(TOWER.x, e.proxy.position.y, TOWER.z);
    e.root.updateMatrixWorld(true);
    return e.root.localToWorld(new THREE.Vector3(e.placement.hx, 2.5, e.placement.hz));
  }

  focus(id) {
    const e = this.entries.get(id);
    if (!e) return;
    this.selected = id;
    this.controls.autoRotate = false;
    this._markPins();
    if (e.kind === 'apartment') {
      this.ring.visible = false;
      this.band.visible = true;
      this.band.position.copy(e.proxy.position);
      const c = this.entryCenter(e);
      return this.flyTo(new THREE.Vector3(c.x - 48, c.y + 18, c.z - 70), new THREE.Vector3(c.x, c.y, c.z), 2.4);
    }
    this.band.visible = false;
    this.ring.visible = true;
    this.ring.position.set(e.plot.x, 0, e.plot.z);
    this.ring.rotation.y = e.plot.rot;
    const c = this.entryCenter(e);
    const fwd = new THREE.Vector3(Math.sin(e.plot.rot), 0, Math.cos(e.plot.rot));
    const right = new THREE.Vector3(fwd.z, 0, -fwd.x);
    // kamera ko'cha ustida, uyning old tomonidan 3/4 burchakda turadi
    const pos = c.clone().addScaledVector(fwd, 21).addScaledVector(right, -12).add(new THREE.Vector3(0, 15, 0));
    return this.flyTo(pos, c.clone().addScaledVector(right, 1.5), 2.4);
  }

  _markPins() {
    for (const pin of this.pins || []) pin.el.classList.toggle('active', pin.id === this.selected);
  }

  // ─────────────────────────── Garaj ───────────────────────────
  toggleGarage(id) {
    const e = this.entries.get(id || this.selected);
    if (!e || e.kind !== 'house') return false;
    const doors = [...(e.garageDoors || []), ...(this.tour?.interior.garageDoors || [])];
    if (!doors.length) return false;
    const open = doors[0].userData.target < 0.5;
    for (const d of doors) d.userData.target = open ? 1 : 0;
    if (open) this.traffic.showGarage(e.key, true);
    else if (!this.tour) setTimeout(() => this.traffic.showGarage(e.key, false), 1800);
    return open;
  }

  _animateDoor(d, dt) {
    const u = d.userData;
    if (u.open === u.target) return;
    u.open += Math.sign(u.target - u.open) * dt * 0.45;
    u.open = THREE.MathUtils.clamp(u.open, 0, 1);
    if (Math.abs(u.open - u.target) < 0.002) u.open = u.target;
    if (!u.closed) u.closed = d.position.clone();
    const h = d.geometry.parameters.height;
    const k = ease(u.open);
    const up = Math.min(1, k * 1.7);
    const back = Math.max(0, (k - 0.35) / 0.65);
    d.position.y = u.closed.y + (2.75 - u.closed.y) * up;
    d.position.z = u.closed.z - (h / 2 + 0.15) * back;
    d.rotation.x = (-Math.PI / 2) * back;
  }

  // ─────────────────────────── Interyer turi ───────────────────────────
  async enterTour(id) {
    const e = this.entries.get(id);
    if (!e || this.tour) return;
    const p = e.property;
    this.controls.autoRotate = false;
    this.ring.visible = false;
    this.band.visible = false;
    const plan = e.plan || makePlan(p);
    const interior = buildInterior(plan, p);
    const root = new THREE.Group();
    root.add(interior.group);
    if (e.kind === 'house') {
      root.position.set(e.placement.hx, 0, e.placement.hz);
      e.root.add(root);
      e.building.visible = false;
      this.traffic.showGarage(e.key, true);
    } else {
      root.position.set(TOWER.x, towerFloorY(p.towerFloor) - BASE_Y + 0.05, TOWER.z);
      this.scene.add(root);
      this.tower.cutFrom(p.towerFloor);
    }
    root.updateMatrixWorld(true);
    const center = root.localToWorld(new THREE.Vector3(0, floorY(0), 0));
    this.tour = { id, entry: e, interior, root, plan, mode: 'dollhouse', floor: 0, room: null, center, yaw: 0, pitch: 0, fov: 60 };
    this.pinLayer.style.display = 'none';
    this.engine.setInteriorMode(true);
    this.engine.focusShadows(center, Math.max(plan.W, plan.D) * 0.9 + 6);
    this._applyTourVisibility();
    await this.dollhouse(true);
  }

  _emitTour() {
    const t = this.tour;
    this.hooks.onTour?.(
      t
        ? {
            id: t.id,
            property: t.entry.property,
            mode: t.mode,
            floor: t.floor,
            floors: t.plan.floors,
            room: t.room,
            rooms: t.interior.rooms,
            hasGarage: !!t.plan.garage,
          }
        : null
    );
  }

  _applyTourVisibility() {
    const t = this.tour;
    if (!t) return;
    const doll = t.mode === 'dollhouse';
    t.interior.floors.forEach((g, i) => (g.visible = !doll || i <= t.floor));
    t.interior.ceilings.forEach((g) => (g.visible = !doll));
  }

  dollhouse(first = false) {
    const t = this.tour;
    if (!t) return;
    t.mode = 'dollhouse';
    t.room = null;
    this._applyTourVisibility();
    this.camera.fov = 42;
    this.camera.updateProjectionMatrix();
    const c = t.center.clone();
    c.y += floorY(t.floor) - floorY(0) + 1;
    const size = Math.max(t.plan.W + (t.plan.garage ? 6 : 0), t.plan.D);
    // tashqaridan, yuqoridan, 3/4 burchakdan qarash (videodagidek)
    let dir = this.camera.position.clone().sub(c).setY(0).normalize();
    if (first) {
      const front = t.entry.kind === 'house' ? new THREE.Vector3(Math.sin(t.entry.plot.rot), 0, Math.cos(t.entry.plot.rot)) : new THREE.Vector3(0, 0, -1);
      dir = front.applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.6);
    }
    const dist = size * 1.55 + 4;
    const pos = c.clone().addScaledVector(dir, dist * 0.72).add(new THREE.Vector3(0, dist * 0.78, 0));
    this.controls.enabled = true;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 70;
    this.controls.maxPolarAngle = 1.3;
    this._emitTour();
    return this.flyTo(pos, c, first ? 2.6 : 1.6);
  }

  setFloor(f) {
    const t = this.tour;
    if (!t) return;
    t.floor = THREE.MathUtils.clamp(f, 0, t.plan.floors - 1);
    if (t.mode === 'dollhouse') {
      this._applyTourVisibility();
      const c = t.center.clone();
      c.y += floorY(t.floor) - floorY(0) + 1;
      const d = this.camera.position.clone().sub(this.controls.target);
      this.flyTo(c.clone().add(d), c, 1.0);
    }
    this._emitTour();
  }

  _fade(on) {
    const el = document.getElementById('fade');
    if (el) el.classList.toggle('on', on);
    return new Promise((r) => setTimeout(r, on ? 380 : 50));
  }

  async goRoom(roomId) {
    const t = this.tour;
    if (!t) return;
    const room = t.interior.rooms.find((r) => r.id === roomId);
    if (!room) return;
    const fromDoll = t.mode === 'dollhouse';
    t.mode = 'room';
    t.room = room.id;
    t.floor = room.floor;
    this.controls.enabled = false;
    this.tweens = this.tweens.filter((tw) => !tw.camera);
    const pos = t.root.localToWorld(room.view.pos.clone());
    const look = t.root.localToWorld(room.view.look.clone());
    this._emitTour();
    if (fromDoll) {
      // yuqoridan xona ichiga "uchib kirish"
      await this._flyLook(pos, look, 2.0, () => this._applyTourVisibility(), 0.82);
    } else {
      await this._fade(true);
      this._applyTourVisibility();
      this._setLook(pos, look);
      await this._fade(false);
    }
  }

  _setLook(pos, look) {
    const t = this.tour;
    this.camera.position.copy(pos);
    const d = look.clone().sub(pos).normalize();
    t.yaw = Math.atan2(-d.x, -d.z);
    t.pitch = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1));
    t.fov = 62;
    this._applyLook();
  }

  _applyLook() {
    const t = this.tour;
    this.camera.rotation.set(t.pitch, t.yaw, 0, 'YXZ');
    this.camera.fov = t.fov;
    this.camera.updateProjectionMatrix();
  }

  _flyLook(pos, look, dur, onSwitch, switchAt = 0.8) {
    return new Promise((resolve) => {
      const p0 = this.camera.position.clone();
      const q0 = this.camera.quaternion.clone();
      const tmp = new THREE.Object3D();
      tmp.position.copy(pos);
      tmp.lookAt(look);
      const q1 = tmp.quaternion.clone();
      const f0 = this.camera.fov;
      let switched = false;
      this.tweens.push({
        custom: true,
        t: 0,
        dur,
        step: (k) => {
          const e = ease(k);
          this.camera.position.lerpVectors(p0, pos, e);
          this.camera.quaternion.slerpQuaternions(q0, q1, Math.min(1, e * 1.15));
          this.camera.fov = f0 + (62 - f0) * e;
          this.camera.updateProjectionMatrix();
          if (!switched && k >= switchAt) {
            switched = true;
            onSwitch?.();
          }
        },
        resolve: () => {
          if (!switched) onSwitch?.();
          this._setLook(pos, look);
          resolve();
        },
      });
    });
  }

  nextRoom(dir = 1) {
    const t = this.tour;
    if (!t) return;
    const rooms = t.interior.rooms;
    const idx = rooms.findIndex((r) => r.id === t.room);
    const next = rooms[(idx + dir + rooms.length) % rooms.length] || rooms[0];
    this.goRoom(next.id);
  }

  async exitTour() {
    const t = this.tour;
    if (!t) return;
    await this._fade(true);
    const e = t.entry;
    t.root.parent.remove(t.root);
    t.root.traverse((o) => o.geometry?.dispose());
    if (e.kind === 'house') {
      e.building.visible = true;
      const open = e.garageDoors?.[0]?.userData.target > 0.5;
      if (!open) this.traffic.showGarage(e.key, false);
    } else this.tower.cutFrom(0);
    for (const l of this.tourLights) l.intensity = 0;
    this.tour = null;
    this.engine.setInteriorMode(false);
    this.engine.focusShadows(this.controls.target, 120);
    this.pinLayer.style.display = '';
    this.controls.enabled = true;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 520;
    this.controls.maxPolarAngle = 1.38;
    this.camera.fov = 42;
    this.camera.updateProjectionMatrix();
    this._emitTour();
    // kamera nuqtasini darhol uyga yaqin qo'yamiz, keyin chiroyli ko'rinishga uchamiz
    const c = this.entryCenter(e);
    const back = this.camera.position.clone().sub(c).setY(0).normalize();
    this.camera.position.copy(c).addScaledVector(back, 22).add(new THREE.Vector3(0, 14, 0));
    this.controls.target.copy(c);
    this.controls.update();
    this.focus(t.id);
    await this._fade(false);
  }

  // ─────────────────────────── Kiritish (sichqoncha, klaviatura) ───────────────────────────
  _setupInput() {
    const el = this.canvas;
    let down = null;
    this.keys = new Set();
    el.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: 0, id: e.pointerId };
      if (this.tour?.mode === 'room') el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      if (down) {
        const dx = e.clientX - down.lx,
          dy = e.clientY - down.ly;
        down.moved += Math.abs(dx) + Math.abs(dy);
        down.lx = e.clientX;
        down.ly = e.clientY;
        if (this.tour?.mode === 'room' && !this.tweens.some((t) => t.custom)) {
          const t = this.tour;
          t.yaw += dx * 0.0032 * (t.fov / 60);
          t.pitch = THREE.MathUtils.clamp(t.pitch + dy * 0.0032 * (t.fov / 60), -1.25, 1.25);
          this._applyLook();
        }
      } else this._hover();
    });
    el.addEventListener('pointerup', (e) => {
      if (down && down.moved < 6) this._click(e);
      down = null;
    });
    el.addEventListener(
      'wheel',
      (e) => {
        if (this.tour?.mode === 'room') {
          e.preventDefault();
          this.tour.fov = THREE.MathUtils.clamp(this.tour.fov + e.deltaY * 0.03, 32, 80);
          this._applyLook();
        }
      },
      { passive: false }
    );
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input,textarea,select')) return;
      this.keys.add(e.key.toLowerCase());
      if (this.tour && e.key === 'Escape') this.tour.mode === 'room' ? this.dollhouse() : this.hooks.onExitRequest?.();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
  }

  _raycast(objects) {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObjects(objects, false)[0] || null;
  }

  _hover() {
    if (this.tour) {
      if (this.tour.mode === 'dollhouse') {
        const hit = this._raycast(this._visibleProxies());
        this.canvas.style.cursor = hit ? 'pointer' : '';
      } else this.canvas.style.cursor = 'grab';
      return;
    }
    const proxies = [...this.entries.values()].filter((e) => e.proxy && e.property).map((e) => e.proxy);
    const hit = this._raycast(proxies);
    const p = hit?.object.userData.entry?.property || null;
    this.canvas.style.cursor = p ? 'pointer' : '';
    if (p?._id !== this._hoverId) {
      this._hoverId = p?._id;
      this.hooks.onHover?.(p);
      for (const pin of this.pins || []) pin.el.classList.toggle('hover', pin.id === this._hoverId);
    }
  }

  _visibleProxies() {
    const t = this.tour;
    return t.interior.proxies.filter((m) => {
      const r = m.userData.room;
      return t.mode === 'room' || r.floor === t.floor || (r.type === 'garage' && t.floor === 0);
    });
  }

  _click(e) {
    this.pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    const t = this.tour;
    if (t) {
      const hit = this._raycast(this._visibleProxies());
      if (!hit) return;
      const room = hit.object.userData.room;
      if (t.mode === 'dollhouse') return this.goRoom(room.id);
      // xona ichida: bosilgan nuqtaga yurish
      const local = t.root.worldToLocal(hit.point.clone());
      const target = t.root.localToWorld(new THREE.Vector3(local.x, room.fy + 1.55, local.z));
      if (room.floor !== t.floor && room.type !== 'garage') return;
      t.room = room.id;
      this._emitTour();
      const p0 = this.camera.position.clone();
      this.tweens.push({ custom: true, t: 0, dur: 0.9, step: (k) => this.camera.position.lerpVectors(p0, target, ease(k)), resolve: () => {} });
      return;
    }
    const proxies = [...this.entries.values()].filter((en) => en.proxy && en.property).map((en) => en.proxy);
    const hit = this._raycast(proxies);
    const p = hit?.object.userData.entry?.property;
    if (p) this.hooks.onSelect?.(p);
  }

  // ─────────────────────────── Kadr yangilanishi ───────────────────────────
  _update(dt, time) {
    // animatsiyalar (tween)
    for (const tw of [...this.tweens]) {
      tw.t += dt / tw.dur;
      const k = Math.min(1, tw.t);
      if (tw.camera) {
        const e = ease(k);
        this.camera.position.lerpVectors(tw.p0, tw.p1, e);
        this.camera.position.y += Math.sin(Math.PI * e) * tw.lift;
        this.controls.target.lerpVectors(tw.t0, tw.t1, e);
      } else if (tw.custom) tw.step(k);
      if (k >= 1) {
        this.tweens.splice(this.tweens.indexOf(tw), 1);
        tw.resolve?.();
      }
    }

    const t = this.tour;
    if (!t || t.mode === 'dollhouse') this.controls.update();

    // xona ichida klaviatura bilan yurish
    if (t?.mode === 'room' && this.keys.size && !this.tweens.some((tw) => tw.custom)) {
      const f = (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) - (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0);
      const s = (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) - (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0);
      if (f || s) {
        const fw = new THREE.Vector3(-Math.sin(t.yaw), 0, -Math.cos(t.yaw));
        const rt = new THREE.Vector3(-fw.z, 0, fw.x);
        const local = t.root.worldToLocal(this.camera.position.clone());
        const mv = fw.multiplyScalar(f).add(rt.multiplyScalar(s)).normalize().multiplyScalar(dt * 1.8);
        const lim = (v, a, b) => Math.max(a, Math.min(b, v));
        const nx = local.x + mv.x,
          nz = local.z + mv.z;
        const xMax = t.plan.garage && t.floor === 0 ? t.plan.garage.x2 : t.plan.xR;
        local.x = lim(nx, t.plan.xL + 0.4, xMax - 0.4);
        local.z = lim(nz, t.plan.zB + 0.4, t.plan.zF - 0.4);
        this.camera.position.copy(t.root.localToWorld(local));
      }
    }

    // soyalar kamerasi kuzatsin
    if (!t) {
      const d = this.camera.position.distanceTo(this.controls.target);
      this.engine.focusShadows(this.controls.target, THREE.MathUtils.clamp(d * 0.9, 40, 170));
    }

    // interyer chiroqlari — kameraga eng yaqin xonalar
    if (t) {
      const camLocal = t.root.worldToLocal(this.camera.position.clone());
      const spots = t.interior.lightSpots
        .filter((s) => t.mode === 'room' || s.room.floor === t.floor)
        .map((s) => ({ s, d: s.pos.distanceTo(camLocal) }))
        .sort((a, b) => a.d - b.d);
      const night = this.engine.nightFactor;
      this.tourLights.forEach((l, i) => {
        const sp = spots[i];
        if (!sp) return (l.intensity = 0);
        l.position.copy(t.root.localToWorld(sp.s.pos.clone()));
        l.intensity = (t.mode === 'room' ? 2.2 : 0.8) * (0.4 + night * 1.3);
      });
      this.tourAmbient.intensity = (t.mode === 'room' ? 0.75 : 0.35) * (1 + night * 0.4);
    } else if (this.tourAmbient.intensity) {
      this.tourAmbient.intensity = 0;
    }

    // garaj eshiklari
    for (const e of this.plotEntries.values()) for (const d of e.garageDoors || []) this._animateDoor(d, dt);
    if (t) for (const d of t.interior.garageDoors) this._animateDoor(d, dt);

    // tanlangan ramka "nafas olishi"
    this.ringMat.opacity = 0.55 + Math.sin(time * 2.5) * 0.3;

    // yon panellar egallagan joyni hisobga olib, sahna markazini siljitish
    const goal = this.tour ? 0 : this.viewShiftTarget || 0;
    this.viewShift = (this.viewShift || 0) + (goal - (this.viewShift || 0)) * Math.min(1, dt * 4);
    if (Math.abs(this.viewShift) > 0.5) {
      const w = innerWidth,
        h = innerHeight,
        s = Math.round(this.viewShift);
      // to'liq kadr kengligi w+|s|, ko'rinadigan qismi w — aspect ham shunga mos bo'lishi kerak
      this.camera.aspect = (w + Math.abs(s)) / h;
      if (s > 0) this.camera.setViewOffset(w + s, h, s, 0, w, h);
      else this.camera.setViewOffset(w - s, h, 0, 0, w, h);
    } else if (this.camera.view?.enabled) {
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.clearViewOffset();
    }

    this.trees.update(dt, time);
    for (const e of this.plotEntries.values()) e.trees?.update?.(dt, time);
    const cam = this.camera.position;
    this.traffic.update(dt, cam);
    this.people.update(dt, cam);
    this._updatePins();
  }

  _updatePins() {
    if (!this.pins || this.tour) return;
    const w = innerWidth,
      h = innerHeight;
    const v = new THREE.Vector3();
    const cam = this.camera.position;
    for (const pin of this.pins) {
      if (!pin.world) continue;
      v.copy(pin.world).project(this.camera);
      const dist = cam.distanceTo(pin.world);
      if (v.z > 1 || dist > 700 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) {
        pin.el.style.display = 'none';
        continue;
      }
      pin.el.style.display = '';
      const x = (v.x * 0.5 + 0.5) * w,
        y = (-v.y * 0.5 + 0.5) * h;
      const s = THREE.MathUtils.clamp(260 / dist, 0.7, 1.05);
      pin.el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%) scale(${s})`;
      pin.el.style.zIndex = String(10000 - Math.round(dist));
    }
  }

  /** Uyning chiroyli suratini olish (kartochka va tafsilot paneli uchun) */
  snapshot(id) {
    const e = this.entries.get(id);
    if (!e) return Promise.resolve(null);
    const c = this.entryCenter(e);
    return this.engine.snapshot((cam) => {
      if (e.kind === 'apartment') {
        cam.fov = 34;
        cam.position.set(c.x - 46, c.y + 10, c.z - 62);
        cam.lookAt(c.x, c.y - 4, c.z);
        return;
      }
      const fwd = new THREE.Vector3(Math.sin(e.plot.rot), 0, Math.cos(e.plot.rot));
      const right = new THREE.Vector3(fwd.z, 0, -fwd.x);
      const size = Math.max(e.plan.W + (e.plan.garage ? 5 : 0), 14);
      cam.fov = 36;
      cam.position.copy(c).addScaledVector(fwd, size * 1.55).addScaledVector(right, -size * 0.75).add(new THREE.Vector3(0, size * 0.42, 0));
      cam.lookAt(c.x + right.x * 1.5, c.y - 0.6, c.z + right.z * 1.5);
    });
  }

  /** Musbat — kontent chapga siljiydi (o'ng panel ochiq), manfiy — o'ngga (chap panel ochiq) */
  setViewShift(px) {
    this.viewShiftTarget = px;
  }

  setTime(name) {
    this.engine.setTime(name);
  }

  setQuality(q) {
    this.engine.setQuality(q);
  }
}

export { FLOOR_H };
