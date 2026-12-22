// 3D dunyo boshqaruvchisi: shahar, uylar, minora, odamlar, mashinalar, kamera va interyer turi.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Engine } from './engine.js';
import { buildCity, buildTower, updateCity } from './city.js';
import { parkingCars } from './parking.js';
import { buildCountryside } from './countryside.js';
import { buildBuilding, buildLot } from './plot.js';
import { Builder } from './builder.js';
import { buildInterior, setRoomLight } from './interior.js';
import { makePlan, floorY, BASE_Y, FLOOR_H } from './plan.js';
import { PLOTS, TOWER, SKYSCRAPERS, towerOf, towerFloorY, PLOT_W, PLOT_D } from './layout.js';
import { towerName } from '../utils.js';
import { Trees } from './trees.js';
import { Traffic } from './traffic.js';
import { People } from './people.js';
import { Restaurant } from './restaurant.js';
import { TrafficLaw } from './fines.js';
import { CarWash } from './carwash.js';
import { Mall } from './mall.js';
import { Oshxona } from './oshxona.js';
import { GasStation } from './gasStation.js';
import { Life } from './life.js';
import { IS_MOBILE, IS_TOUCH } from '../device.js';
import { GamepadInput } from './gamepad.js';
import { Market } from './market.js';
import { Beach } from './beach.js';
import { Boats } from './boat.js';
import { Cab } from './cab.js';
import { Arena } from './arena.js';
import { BeachGames } from './beachGames.js';
import { Village } from './village.js';
import { Football } from './football/game.js';
import { CLOTHES } from '../../../backend/game/rules.js';
import { progress } from './assets.js';
import { Walker } from './walker.js';
import { FurnitureEditor } from './editor.js';
import { StreetMode } from './street.js';
import { Friends } from './friends.js';
import { ContactShadows } from './contactShadows.js';
import { NightLights } from './nightLights.js';
import { Speech } from './speech.js';
import { Crowd } from './cabin.js';
import { BusLine } from './bus.js';
import { Metro } from './metro.js';
import { DetailLod, View, innerFar } from './view.js';
import { StaticBatch, LOD } from './batch.js';

const FOG_UNDER = new THREE.Color(0x15171b);
// sifat bo'yicha: daraxtlarning to'liq modeli va ko'rinish masofasi, mashinalar, mayda detallar (m)
const DETAIL = {
  high: { treeNear: 120, trees: 1000, cars: 750, carNear: 80, lod: 1.3 },
  medium: { treeNear: 80, trees: 700, cars: 560, carNear: 60, lod: 1 },
  low: { treeNear: 42, trees: 420, cars: 340, carNear: 45, lod: 0.62 },
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const STATUS_COLOR = { available: '#7fc8a0', reserved: '#e6c27a', sold: '#e08a7a' };

export function shortPrice(p) {
  if (p.dealType === 'own') return 'Shaxsiy uy';
  const v = p.price;
  const s = v >= 1e6 ? `$${(v / 1e6).toFixed(v % 1e6 ? 2 : 0)}M` : v >= 1000 && p.dealType === 'sale' ? `$${Math.round(v / 1000)}K` : `$${v.toLocaleString('en-US')}`;
  return p.dealType === 'rent' ? `${s}/oy` : s;
}

const ROOM_LIGHT = 0xffe0c0; // xona chirog'i rangi (ko'cha chirog'i — nightLights.js)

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
    this.editor = new FurnitureEditor(this);
    this.street = new StreetMode(this);
    this.friends = new Friends(this);
    this.speech = new Speech(this); // odamlarning gapi, lab va bosh harakati, subtitr
    this.pad = new GamepadInput(this); // joystik (Xbox/PlayStation/USB)
    this.engine.add({ update: (dt, t) => this._update(dt, t) });

    progress.listeners.add((p) => this.hooks.onProgress?.(p));
    this.traffic.low = this.engine.quality === 'low'; // telefon/kuchsiz kompyuter: sodda g'ildirak va bo'yoq
    this.traffic.load().then(() => this._syncParked());
    this.people.load();
  }

  // ─────────────────────────── Sahna ───────────────────────────
  _buildStatic() {
    this.trees = new Trees();
    this.city = buildCity(this.trees);
    this.scene.add(this.city);
    // qishloq orti: tepaliklar, offroad yo'l, botqoqlar, fermalar va hayvonlar
    this.country = buildCountryside(this.trees);
    this.scene.add(this.country.group);
    this.animals = this.country.animals;
    this.village = new Village(this, this.trees); // qishloq bozori, charxpalak, maktab, mini futbol, otda sayr
    // sohil bo'yidagi SENSEY RESTAURANT (oshxona, bar, terassa)
    this.restaurant = new Restaurant(this.trees);
    this.scene.add(this.restaurant.group);
    // yo'l harakati nazorati: tezlik radarlari va svetofor kameralari
    this.law = new TrafficLaw();
    this.scene.add(this.law.group);
    // sohil bo'yidagi avtomoyka va avtoservis
    this.carwash = new CarWash();
    this.scene.add(this.carwash.group);
    // CITY MALL: supermarket va kiyim do'koni (ichkariga kirib xarid qilinadi)
    this.mall = new Mall();
    this.scene.add(this.mall.group);
    this.market = new Market(this); // Sensey Market: aravacha bilan xarid, javondagi mahsulotlar va kassa
    // SENSEY OSHXONA: milliy taomlar oshxonasi — o'yinchi shu yerda oshpaz va ofitsiant bo'lib ishlaydi
    this.oshxona = new Oshxona(this);
    this.gas = new GasStation(this); // SENSEY OIL — benzin quyish shoxobchasi
    this.life = new Life(this); // hayot simulyatori: to'qlik va energiya
    this.scene.add(this.oshxona.group);
    this.beach = new Beach();
    this.scene.add(this.beach.group);
    this.boats = new Boats(this); // ko'ldagi qayiqlar (SENSEY BOATS) va suvdagi dachalar
    this.scene.add(this.boats.group, this.boats.dyn);
    this.cab = new Cab(this); // Sensey Go: telefondan chaqiriladigan taksi
    this.arena = new Arena(this); // SENSEY ARENA ichkarisi: futbol o'yini, muxlislar
    this.scene.add(this.arena.group);
    this.beachGames = new BeachGames(this); // plyajda voleybol, tir, slalom, suzish
    this.football = new Football(this); // 11 x 11 futbol o'yini (stadion birinchi o'yinda quriladi)
    this.tower = buildTower();
    this.scene.add(this.tower.group);
    // biznes markazi va shahar markazidagi osmono'par binolar (har qavati — alohida kvartira)
    this.business = new Map();
    for (const spec of SKYSCRAPERS) {
      const t = buildTower(spec, towerName(spec.slot).toUpperCase());
      this.scene.add(t.group);
      this.business.set(spec.slot, t);
    }
    this.view = new View();
    this.lod = new DetailLod();
    this.traffic = new Traffic();
    this.scene.add(this.traffic.group);
    // do'konlar va plyaj oldidagi turargohlarda turgan mashinalar
    for (const { key, list } of [...parkingCars(), ...this.gas.parked]) if (list.length) this.traffic.setParked(key, list);
    this.people = new People(IS_MOBILE ? 70 : 110);
    this.people.fine = this.engine.quality !== 'low';
    this.scene.add(this.people.group);
    this.contact = new ContactShadows(); // odamlar oyog'i ostidagi yumshoq soya
    this.scene.add(this.contact.mesh);
    this.crowd = new Crowd(this, this.engine.lowPower ? 5 : 11); // avtobus va metro yo'lovchilari
    this.bus = new BusLine(this); // shahar avtobuslari va bekatlar
    this.scene.add(this.bus.group, this.crowd.group);
    this.people.actors = this.crowd.group; // o'yinchining o'z tanasi ham shu yerda
    this.metro = new Metro(this); // metro: 5 bekat, tunnel, poyezdlar
    this.scene.add(this.metro.group);
    this.people.steer = (p) => {
      this.bus.steer(p);
      this.metro.steer(p);
    };
    // qo'zg'almas hamma narsa (yo'llar, binolar, do'konlar) — materiallar bo'yicha paketlarda (batch.js)
    this.batch = new StaticBatch(this.scene);
    for (const s of [this.mall, this.restaurant, this.oshxona]) innerFar(s, 110);
    for (const g of [this.city, this.restaurant.group, this.law.group, this.carwash.group, this.mall.group, this.oshxona.group, this.gas.group, this.beach.group, this.boats.group, this.beachGames.group, this.village.group]) this.batch.take(g);
    for (const g of [this.country.group, this.bus.group, this.metro.group, this.tower.group]) this.batch.take(g, { deep: true });
    for (const b of this.business.values()) this.batch.take(b.group, { deep: true });
    this.batch.build();
    this.nightLights = new NightLights(); // ko'cha chiroqlari va faralarning yerga tushgan nuri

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
    c.maxDistance = 720;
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
      const l = new THREE.PointLight(ROOM_LIGHT, 0, 8, 2);
      this.scene.add(l);
      this.tourLights.push(l);
    }
    this.law.light = this.tourLights[2]; // radar chaqnog'i
    // xona ichidagi yumshoq "qaytgan" yorug'lik (global illumination o'rnini bosadi)
    this.tourAmbient = new THREE.AmbientLight(0xfff0e2, 0);
    this.scene.add(this.tourAmbient);
  }

  // ─────────────────────────── Ma'lumotlar ───────────────────────────
  setProperties(list, overrides) {
    this.properties = list;
    if (!overrides) {
      // quruvchidagi saqlanmagan uy ro'yxat yangilanganda ham ko'rinib tursin (uchastka bo'sh bo'lsa)
      overrides = new Map();
      if (this.previewId && this.previewDraft && !list.some((p) => p.plot === this.previewId && p.kind !== 'apartment' && p.kind !== 'building'))
        overrides.set(this.previewId, this.previewDraft);
    }
    const byPlot = new Map(list.filter((p) => p.kind !== 'apartment' && p.kind !== 'building' && p.plot).map((p) => [p.plot, p]));
    const fresh = [];
    for (const plot of PLOTS) {
      // overrides — uy quruvchi rejimida vaqtinchalik (saqlanmagan) uy
      const prop = overrides.get(plot.id) || byPlot.get(plot.id) || null;
      const old = this.plotEntries.get(plot.id);
      const sig = prop ? JSON.stringify([prop._id, prop.style, prop.floors, prop.bedrooms, prop.area, prop.garage, prop.pool, prop.kind]) : 'empty';
      if (old && old.sig === sig) {
        old.property = prop;
        if (prop?._id) this.entries.set(prop._id, old);
        continue;
      }
      if (old) this._disposeEntry(old);
      const e = buildBuilding(plot, prop);
      Object.assign(e, { sig, plot, key: 'plot' + plot.id, property: prop, kind: 'house' });
      this.scene.add(e.root);
      this.plotEntries.set(plot.id, e);
      if (prop?._id) this.entries.set(prop._id, e);
      fresh.push(e);
    }
    // eskirgan yozuvlarni tozalash
    for (const [id, e] of this.entries) {
      const stale = e.kind === 'house' ? e.property?._id !== id : !list.find((p) => p._id === id);
      if (!stale) continue;
      if (e.kind !== 'house' && e.proxy) this.scene.remove(e.proxy);
      this.entries.delete(id);
    }
    // minoralar kvartiralari (har bir qavat — alohida kvartira): Sensey Tower, biznes markaz, Markaz Tower
    for (const p of list.filter((x) => x.kind === 'apartment')) {
      const spec = towerOf(p.slot);
      const y = towerFloorY(p.towerFloor || 10, spec);
      let e = this.entries.get(p._id);
      if (!e || e.spec !== spec) {
        if (e) this.scene.remove(e.proxy);
        const proxy = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.4, spec.floorH, spec.d + 0.4), new THREE.MeshBasicMaterial({ visible: false }));
        this.scene.add(proxy);
        e = { kind: 'apartment', proxy, key: 'apt' + p._id, spec, tower: p.slot ? this.business.get(p.slot) : this.tower };
        this.entries.set(p._id, e);
      }
      e.property = p;
      e.proxy.position.set(spec.x, y + spec.floorH / 2, spec.z);
      e.proxy.userData.entry = e;
    }
    // biznes binolari (butun bino — bitta mulk; eski versiyada sotib olinganlari)
    for (const p of list.filter((x) => x.kind === 'building')) {
      const spec = SKYSCRAPERS.find((b) => b.slot === p.slot);
      if (!spec) continue;
      let e = this.entries.get(p._id);
      if (!e) {
        const h = spec.baseH + spec.floors * spec.floorH;
        const proxy = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 2, h, spec.d + 2), new THREE.MeshBasicMaterial({ visible: false }));
        proxy.position.set(spec.x, h / 2, spec.z);
        this.scene.add(proxy);
        e = { kind: 'building', proxy, key: 'bld' + p._id, spec, tower: this.business.get(spec.slot) };
        this.entries.set(p._id, e);
      }
      e.property = p;
      e.proxy.userData.entry = e;
    }
    for (const e of this.plotEntries.values()) if (e.proxy) e.proxy.userData.entry = e;
    // bitta-ikkita uy o'zgarsa — oddiy mesh'ligicha turadi, ko'p bo'lsa — paketlanadi
    if (fresh.length > 5) for (const e of fresh) this.batch.take(e.root, { key: e.key, deep: true });
    if (fresh.length || !this.lotMesh) this._rebuildLots();
    this._syncParked();
    this._buildPins();
  }

  /** Barcha hovlilarni bitta mesh'ga va hovli daraxtlarini umumiy instanced daraxtlarga qayta yig'ish */
  _rebuildLots() {
    const b = new Builder();
    for (const e of this.plotEntries.values()) {
      this.trees.clearSet('plot' + e.plot.id);
      buildLot(b, this.trees, e.plot, e.property, e.plan);
    }
    if (this.lotMesh) {
      this.scene.remove(this.lotMesh);
      this.lotMesh.traverse((o) => o.geometry?.dispose());
      this.batch.drop('lots');
    }
    this.lotMesh = b.build({ name: 'lots', chunk: 160 });
    this.scene.add(this.lotMesh);
    this.batch.take(this.lotMesh, { key: 'lots' }).build();
    if (this.treesGroup) this.scene.remove(this.treesGroup);
    this.treesGroup = this.trees.build();
    this.scene.add(this.treesGroup);
  }

  /** Uy quruvchi: tanlangan uchastkada saqlanmagan uyni ko'rsatish (null — oldingi holatga qaytarish) */
  previewPlot(plotId, draft) {
    this.previewId = draft ? plotId : null;
    this.previewDraft = draft ? { ...draft, _id: draft._id || 'draft', plot: plotId } : null;
    this.setProperties(this.properties);
  }

  _disposeEntry(e) {
    this.scene.remove(e.root);
    e.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    this.batch.drop(e.key);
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
      if (!p || e.kind !== 'house' || id === 'draft') continue;
      const el = document.createElement('div');
      el.className = 'pin';
      const owners = (p.holders || []).map((h) => h.name.split(' ')[0]);
      const forSale = p.dealType !== 'own' && p.status === 'available';
      const color = forSale ? STATUS_COLOR.available : p.dealType === 'own' || owners.length ? '#9fb7e0' : STATUS_COLOR[p.status] || '#ccc';
      const label = owners.length && !forSale ? `Egasi: ${owners.slice(0, 2).join(', ')}${owners.length > 2 ? ` +${owners.length - 2}` : ''}` : shortPrice(p);
      el.innerHTML = `<div class="pin-inner"><span class="pin-dot" style="background:${color}"></span>${esc(label)}</div>`;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.hooks.onSelect?.(p);
      });
      el.addEventListener('mouseenter', () => this.hooks.onHover?.(p));
      el.addEventListener('mouseleave', () => this.hooks.onHover?.(null));
      this.pinLayer.appendChild(el);
      e.root.updateMatrixWorld(true);
      this.pins.push({ id, el, world: e.root.localToWorld(e.pinLocal.clone()), entry: e });
    }
    // biznes binolari — tepasida nomi, narxi yoki egasi
    for (const [id, e] of this.entries) {
      if (e.kind !== 'building') continue;
      const p = e.property;
      const owners = (p.holders || []).map((h) => h.name.split(' ')[0]);
      const forSale = p.dealType === 'sale' && p.status === 'available';
      const color = forSale ? '#7fc8a0' : owners.length ? '#9fb7e0' : STATUS_COLOR[p.status] || '#ccc';
      const tail = forSale ? shortPrice(p) : owners.length ? `Egasi: ${owners.slice(0, 2).join(', ')}${owners.length > 2 ? ` +${owners.length - 2}` : ''}` : 'Band';
      const el = document.createElement('div');
      el.className = 'pin';
      el.innerHTML = `<div class="pin-inner"><span class="pin-dot" style="background:${color}"></span>${esc(p.title)} <span style="opacity:.75;font-weight:600">· ${esc(tail)}</span></div>`;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.hooks.onSelect?.(p);
      });
      this.pinLayer.appendChild(el);
      const s = e.spec;
      this.pins.push({ id, el, world: new THREE.Vector3(s.x, s.baseH + s.floors * s.floorH + 10, s.z), entry: e });
    }
    // har bir minora — barcha kvartiralari uchun bitta belgi (bosilsa qavatlar ro'yxati ochiladi)
    const bySlot = new Map();
    for (const p of this.properties) if (p.kind === 'apartment') bySlot.set(p.slot || 0, [...(bySlot.get(p.slot || 0) || []), p]);
    for (const [slot, apts] of bySlot) {
      const spec = towerOf(slot);
      const free = apts.filter((p) => p.status === 'available' && p.dealType !== 'own').length;
      const el = document.createElement('div');
      el.className = 'pin';
      el.innerHTML = `<div class="pin-inner"><span class="pin-dot" style="background:#e3c99a"></span>${esc(towerName(slot))} <span style="opacity:.7;font-weight:600">· ${apts.length} kvartira, ${free} bo'sh</span></div>`;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.hooks.onSelectTower?.(slot);
      });
      this.pinLayer.appendChild(el);
      const top = spec.baseH + spec.floors * spec.floorH + (spec.spire ? 34 : 10);
      this.pins.push({ id: 'tower:' + slot, el, world: new THREE.Vector3(spec.x, top, spec.z), entry: null, tower: true, slot });
    }
    this._applyFilter();
  }

  /** Minorani ko'rsatish (kvartira tanlash uchun); slot — qaysi bino (0 — Sensey Tower) */
  focusTower(slot = 0) {
    const s = towerOf(slot);
    this.selected = 'tower:' + slot;
    this.ring.visible = false;
    this.band.visible = false;
    this.controls.autoRotate = false;
    this._markPins();
    const h = s.baseH + s.floors * s.floorH;
    const k = h / 108; // Sensey Tower balandligiga nisbatan
    const side = s.rot ? -1 : 1; // eshik tomonidan ko'rsatamiz
    return this.flyTo(new THREE.Vector3(s.x - 105 * k * side, h * 0.5, s.z - 175 * k * side), new THREE.Vector3(s.x, h * 0.45, s.z), 2.4);
  }

  setFilter(ids) {
    this.filterIds = ids ? new Set(ids) : null;
    this._applyFilter();
  }

  _applyFilter() {
    for (const pin of this.pins || []) {
      const show = pin.tower
        ? !this.filterIds || this.properties.some((p) => p.kind === 'apartment' && (p.slot || 0) === pin.slot && this.filterIds.has(p._id))
        : !this.filterIds || this.filterIds.has(pin.id);
      pin.el.classList.toggle('dim', !show);
    }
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
    this.camera.position.set(-640, 430, 760);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
    return this.flyTo(new THREE.Vector3(-330, 210, 400), new THREE.Vector3(0, 0, -20), 5).then(() => {
      if (!this.selected && !this.tour) this.controls.autoRotate = true;
    });
  }

  home() {
    this.selected = null;
    this.ring.visible = false;
    this.band.visible = false;
    this._markPins();
    return this.flyTo(new THREE.Vector3(-230, 150, 290), new THREE.Vector3(0, 0, -10), 2.4);
  }

  /** Bo'sh uchastkani ko'rsatish (uy qurish uchun) */
  focusPlot(plot) {
    this.selected = null;
    this._markPins();
    this.controls.autoRotate = false;
    this.band.visible = false;
    this.ring.visible = true;
    this.ring.position.set(plot.x, 0, plot.z);
    this.ring.rotation.y = plot.rot;
    const fwd = new THREE.Vector3(Math.sin(plot.rot), 0, Math.cos(plot.rot));
    const right = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const c = new THREE.Vector3(plot.x, 2, plot.z);
    return this.flyTo(c.clone().addScaledVector(fwd, 30).addScaledVector(right, -16).add(new THREE.Vector3(0, 22, 0)), c, 2.2);
  }

  entryCenter(e) {
    if (e.kind === 'apartment') return new THREE.Vector3(e.spec.x, e.proxy.position.y, e.spec.z);
    if (e.kind === 'building') return new THREE.Vector3(e.spec.x, e.spec.baseH + e.spec.floors * e.spec.floorH * 0.5, e.spec.z);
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
      this.band.scale.set((e.spec.w + 0.6) / (TOWER.w + 0.6), 1, (e.spec.d + 0.6) / (TOWER.d + 0.6));
      const c = this.entryCenter(e);
      return this.flyTo(new THREE.Vector3(c.x - 48, c.y + 18, c.z - 70), new THREE.Vector3(c.x, c.y, c.z), 2.4);
    }
    if (e.kind === 'building') {
      this.ring.visible = false;
      this.band.visible = false;
      const c = this.entryCenter(e);
      const h = e.spec.floors * e.spec.floorH;
      return this.flyTo(new THREE.Vector3(c.x - h * 0.75, c.y + h * 0.15, c.z - h * 1.1), c, 2.4);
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
  async enterTour(id, opt = {}) {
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
      this.batch.setVisible(e.key, false);
      this.traffic.showGarage(e.key, true);
    } else if (e.kind === 'building') {
      // butun bino: eng tepa qavatdagi penthausga kiramiz
      const s = e.spec;
      root.position.set(s.x, s.baseH + (s.floors - 1) * s.floorH - BASE_Y + 0.05, s.z);
      this.scene.add(root);
      e.tower.cutFrom(s.floors);
    } else {
      root.position.set(e.spec.x, towerFloorY(p.towerFloor, e.spec) - BASE_Y + 0.05, e.spec.z);
      this.scene.add(root);
      e.tower.cutFrom(p.towerFloor);
    }
    root.updateMatrixWorld(true);
    const center = root.localToWorld(new THREE.Vector3(0, floorY(0), 0));
    const rootQuatInv = root.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.tour = {
      id, entry: e, interior, root, plan, mode: 'dollhouse', floor: 0, room: null, center,
      yaw: 0, pitch: 0, fov: 60, walker: new Walker(plan), walk: { x: 0, z: 0, y: floorY(0) }, bob: 0, rootQuatInv,
    };
    if (interior.lift) this.tour.liftState = { open: 0, target: 0, idle: 0 }; // lift eshigi holati
    this.hooks.onTourEnter?.(this.tour);
    this.pinLayer.style.display = 'none';
    this.engine.setInteriorMode(true);
    this.engine.focusShadows(center, Math.max(plan.W, plan.D) * 0.9 + 6);
    this._applyTourVisibility();
    if (opt.lift) return; // lift bilan kelganda — to'g'ridan-to'g'ri zalga (enterByLift)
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
            lightOn: !t.interior.rooms.find((r) => r.id === t.room)?.lightOff,
            allOff: t.interior.rooms.every((r) => r.lightOff),
            lift: !!t.plan.lift || t.plan.floors > 1,
            liftNear: !!t.liftState?.near && !t.liftState.isOpen,
            liftInside: !!t.liftState?.inside,
            kitchenNear: !!t.kitchenNear && t.mode === 'room',
            // hayot simulyatori: o'z uyingizning yotoqxonasida — uxlash mumkin
            bedroom: t.mode === 'room' && ['bedroom', 'master'].includes(t.interior.rooms.find((r) => r.id === t.room)?.type),
            mine: !!this.hooks.canCook?.(t.entry.property),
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
    this.setGameMode(false);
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

  /** Yuruvchining joyiga kamerani qo'yish (+ yurganda bosh tebranishi) va xonani aniqlash */
  _placeWalker() {
    const t = this.tour;
    const w = t.walk;
    const bob = t.jumpY ? 0 : Math.sin(t.bob) * 0.025;
    this.camera.position.copy(t.root.localToWorld(new THREE.Vector3(w.x, w.y + 1.6 + bob + (t.jumpY || 0), w.z)));
    const room = t.walker.roomAt(w.x, w.z, w.y);
    if (room && room.id !== t.room) {
      t.room = room.id;
      t.floor = t.walker.floorOf(w.y);
      this._emitTour();
    }
  }

  _setLook(pos, look) {
    const t = this.tour;
    this.camera.position.copy(pos);
    const lp = t.root.worldToLocal(pos.clone());
    const room = t.interior.rooms.find((r) => r.id === t.room);
    t.walk = { x: lp.x, z: lp.z, y: room ? room.fy : floorY(t.floor) };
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

  /** Svet tugmasi: xona ichida — shu xona, 3D rejada — hamma xonalar */
  toggleLight(roomId) {
    const t = this.tour;
    if (!t) return;
    const rooms = t.interior.rooms;
    const id = roomId ?? (t.mode === 'room' ? t.room : null);
    const room = rooms.find((r) => r.id === id);
    if (room) setRoomLight(room, room.lightOff);
    else {
      const on = rooms.every((r) => r.lightOff);
      rooms.forEach((r) => setRoomLight(r, on));
    }
    this._sound('switch');
    this._emitTour();
  }

  /** Umumiy WebAudio konteksti (mashina ovozlari, svet tugmasi, lift) */
  audioCtx() {
    const ac = (this._ac ||= new (window.AudioContext || window.webkitAudioContext)());
    if (ac.state === 'suspended' && !document.hidden) ac.resume().catch(() => {});
    return ac;
  }

  /** Kichik ovozlar (svet tugmasi, lift qo'ng'irog'i) — WebAudio, fayl yuklanmaydi */
  _sound(kind) {
    try {
      const ac = this.audioCtx();
      const now = ac.currentTime;
      const g = ac.createGain();
      g.connect(ac.destination);
      const o = ac.createOscillator();
      o.connect(g);
      if (kind === 'switch') {
        o.type = 'square';
        o.frequency.setValueAtTime(1800, now);
        g.gain.setValueAtTime(0.05, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
        o.start(now);
        o.stop(now + 0.05);
      } else {
        // lift "ding"
        o.type = 'sine';
        o.frequency.setValueAtTime(1320, now);
        o.frequency.setValueAtTime(990, now + 0.18);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
        o.start(now);
        o.stop(now + 0.95);
      }
    } catch {
      /* ovoz bo'lmasa ham ishlayveradi */
    }
  }

  /** Uy ichida lift: boshqa qavatga (zal/ikkinchi qavat zaliga) chiqish yoki tushish */
  async liftToFloor(floor) {
    const t = this.tour;
    if (!t || t.plan.floors < 2) return;
    const f = THREE.MathUtils.clamp(floor ?? (t.floor ? 0 : 1), 0, t.plan.floors - 1);
    const rooms = t.interior.rooms.filter((r) => r.floor === f && r.type !== 'garage');
    const target = rooms.find((r) => r.type === 'hall' || r.type === 'landing') || rooms[0];
    if (!target) return;
    if (t.mode === 'dollhouse') return this.setFloor(f);
    t.mode = 'room';
    t.room = target.id;
    t.floor = f;
    await this._fade(true);
    await new Promise((r) => setTimeout(r, 650));
    this._applyTourVisibility();
    this._setLook(t.root.localToWorld(target.view.pos.clone()), t.root.localToWorld(target.view.look.clone()));
    this._sound('ding');
    this._emitTour();
    await this._fade(false);
  }

  /** Kvartiradan boshqa qavatdagi kvartiraga lift bilan o'tish: yangi qavatda kabina ichida paydo bo'lamiz (eshik yopiq) */
  async enterByLift(id) {
    if (this.tour) await this.exitTour({ lift: true });
    await this.enterTour(id, { lift: true });
    const t = this.tour;
    if (!t) return;
    const hall = t.interior.rooms.find((r) => r.type === 'hall') || t.interior.rooms[0];
    t.mode = 'room';
    t.room = hall.id;
    t.floor = hall.floor;
    this.tweens = []; // tugallanmagan kamera uchishlari kabinadan tortib ketmasin
    this.controls.enabled = false;
    this._applyTourVisibility();
    const lift = t.plan.lift;
    let pos, look;
    if (lift) {
      // kabina ichida, eshikka qarab turamiz
      const zc = t.walker.lift.z0 + lift.cd * 0.62;
      pos = new THREE.Vector3(lift.x, hall.fy + 1.6, zc);
      look = new THREE.Vector3(lift.x, hall.fy + 1.45, t.plan.zF - 3);
      t.liftState.arrived = true;
    } else {
      pos = hall.view.pos.clone();
      look = hall.view.look.clone();
    }
    this._setLook(t.root.localToWorld(pos), t.root.localToWorld(look));
    this._emitTour();
    await this._fade(false);
  }

  /** Lift eshigini ochish (yetib kelganda yoki chaqirilganda) */
  liftOpenDoors() {
    const s = this.tour?.liftState;
    if (!s) return;
    if (s.target !== 1) this._sound('ding');
    s.target = 1;
    s.idle = 0;
  }

  /** E tugmasi / «Liftni chaqirish»: eshik oldida yoki kabina ichida — eshik ochiladi */
  liftCall() {
    const t = this.tour;
    const s = t?.liftState;
    if (!s) return false;
    if (!t.walker.nearLift(t.walk) && !t.walker.inLift(t.walk)) return false;
    this.liftOpenDoors();
    return true;
  }

  // ─────────── uy oshxonasi: muzlatkich va plita ───────────
  /** Oshxona qatori (lokal: x — qator bo'ylab, +z — xona ichiga) → uy (reja) koordinatasi */
  _kitchenToPlan(k) {
    return this.tour.root.matrixWorld.clone().invert().multiply(k.frame.matrixWorld);
  }

  /** O'yinchi oshxona peshtaxtasi oldida turibdimi (o'sha qavatda, 1.4 m ichida) */
  _nearKitchen() {
    const t = this.tour;
    const k = t?.interior.kitchen;
    if (!k || t.mode !== 'room' || t.walker.floorOf(t.walk.y) !== k.floor) return false;
    const p = new THREE.Vector3(t.walk.x, t.walk.y, t.walk.z).applyMatrix4(this._kitchenToPlan(k).invert());
    return p.x > k.x0 - 0.4 && p.x < k.x1 + 0.4 && p.z > k.d - 0.1 && p.z < k.d + 1.4;
  }

  /** E tugmasi: o'z uyingizda — muzlatkich ochiladi va oshxona oynasi chiqadi */
  openKitchen() {
    const t = this.tour;
    if (!t?.kitchenNear) return false;
    if (!this.hooks.canCook?.(t.entry.property)) {
      this.hooks.onToast?.("Muzlatkich faqat o'z uyingizda ochiladi 🙂");
      return true;
    }
    const d = t.interior.kitchen.door;
    if (d) Object.assign(d.userData, { target: 1, at: performance.now() });
    this.releaseInput();
    this.hooks.onKitchen?.();
    return true;
  }

  /** Taom pishirildi: plitada qozon, olov va bug' (r.time soniya), so'ng «tayyor» */
  cookAnim(r) {
    const k = this.tour?.interior.kitchen;
    if (this.cooking) this.cooking.g.parent?.remove(this.cooking.g);
    this.cooking = null;
    if (!k?.stove) return this.hooks.onToast?.(`${r.emoji} ${r.name} tayyor — muzlatkichda turibdi!`);
    const g = new THREE.Group();
    const potM = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.35, metalness: 0.7, envMapIntensity: 0.4, side: THREE.DoubleSide });
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.135, 0.17, 28, 1, true), potM);
    pot.position.y = 0.09;
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.135, 28), potM);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = 0.006;
    const food = new THREE.Mesh(new THREE.CircleGeometry(0.145, 28), new THREE.MeshStandardMaterial({ color: 0xc98a3a, roughness: 0.7 }));
    food.rotation.x = -Math.PI / 2;
    food.position.y = 0.13;
    const lid = new THREE.Group();
    const lidM = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.012, 28), potM);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.5 }));
    knob.position.y = 0.022;
    lid.add(lidM, knob);
    lid.position.y = 0.181;
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.03), potM);
      h.position.set(s * 0.175, 0.15, 0);
      g.add(h);
    }
    const flame = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 28), new THREE.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: 0.9 }));
    flame.rotation.x = Math.PI / 2;
    flame.position.y = 0.004;
    g.add(pot, bottom, food, lid, flame);
    g.traverse((o) => o.isMesh && o !== flame && (o.castShadow = true));
    // bug' zarrachalari
    const N = 26;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const cg = c.getContext('2d');
    const grd = cg.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    cg.fillStyle = grd;
    cg.fillRect(0, 0, 64, 64);
    const steam = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.22, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    steam.frustumCulled = false;
    g.add(steam);
    const parts = Array.from({ length: N }, (_, i) => ({ life: (i / N) * 2, max: 2, x: 0, y: 0, z: 0 }));
    g.position.set(k.stove.x + 0.15, k.stove.y, k.stove.z + 0.12); // old o'ng konforka
    k.frame.add(g);
    this.cooking = { g, lid, flame, steam, parts, pos, col, t: 0, dur: Math.max(2.5, r.time || 4), r, tour: this.tour, done: false };
  }

  _updateCooking(dt) {
    const ck = this.cooking;
    if (!ck) return;
    if (ck.tour !== this.tour) return void (this.cooking = null); // uydan chiqib ketildi
    ck.t += dt;
    const boiling = !ck.done;
    // qopqoq qaynaganda titraydi, olov lipillaydi
    ck.lid.position.y = 0.181 + (boiling ? Math.max(0, Math.sin(ck.t * 38)) * 0.006 * Math.min(1, ck.t) : 0);
    ck.lid.rotation.z = boiling ? Math.sin(ck.t * 23) * 0.03 : 0;
    ck.flame.visible = boiling;
    ck.flame.scale.setScalar(1 + Math.sin(ck.t * 30) * 0.05);
    ck.parts.forEach((p, i) => {
      p.life += dt;
      if (p.life >= p.max) {
        p.life = 0;
        p.max = 1.4 + Math.random() * 0.9;
        const a = Math.random() * Math.PI * 2;
        p.x = Math.cos(a) * 0.12;
        p.z = Math.sin(a) * 0.12;
        p.y = 0.2;
      }
      p.y += dt * (0.28 + p.life * 0.1);
      p.x *= 1 + dt * 0.3;
      p.z *= 1 + dt * 0.3;
      const a = boiling || ck.t - ck.dur < 2 ? Math.sin((Math.PI * p.life) / p.max) * (boiling ? 0.2 : 0.1) : 0;
      ck.pos.set([p.x, p.y, p.z], i * 3);
      ck.col.set([a, a, a], i * 3);
    });
    ck.steam.geometry.attributes.position.needsUpdate = true;
    ck.steam.geometry.attributes.color.needsUpdate = true;
    if (!ck.done && ck.t >= ck.dur) {
      ck.done = true;
      this._sound('ding');
      this.hooks.onToast?.(`${ck.r.emoji} ${ck.r.name} tayyor! Muzlatkichda turibdi — E bosib yeyishingiz mumkin`);
    }
    if (ck.done && ck.t > ck.dur + 6) {
      ck.g.parent?.remove(ck.g);
      this.cooking = null;
    }
  }

  /** Har kadr: muzlatkich eshigi, pishirish animatsiyasi, «E — muzlatkich» ko'rsatkichi */
  _updateKitchen(dt) {
    const t = this.tour;
    const k = t.interior.kitchen;
    if (!k) return;
    const d = k.door;
    if (d) {
      const u = d.userData;
      // oyna yopilgach eshik ham yopiladi
      if (u.target && +document.body.dataset.modals === 0 && performance.now() - (u.at || 0) > 700) u.target = 0;
      if (u.open !== u.target) {
        u.open += Math.sign(u.target - u.open) * Math.min(Math.abs(u.target - u.open), dt * 2.4);
        d.rotation.y = ease(u.open) * 1.85;
      }
    }
    this._updateCooking(dt);
    const near = this._nearKitchen();
    if (near !== !!t.kitchenNear) {
      t.kitchenNear = near;
      this._emitTour();
    }
  }

  /** Eshikni yopish (qavat tanlanganda) — yopilib bo'lguncha kutadi */
  liftClose() {
    const s = this.tour?.liftState;
    if (!s || s.open <= 0) return Promise.resolve();
    s.target = 0;
    return new Promise((r) => setTimeout(r, 1150));
  }

  /** Har kadrda: eshik animatsiyasi, o'tish ruxsati, avtomatik yopilish, UI holati */
  _updateLift(dt) {
    const t = this.tour;
    const L = t.interior.lift;
    const s = t.liftState;
    const w = t.walk;
    const inside = t.walker.inLift(w);
    const near = t.walker.nearLift(w);
    const inDoor = Math.abs(w.z - t.plan.zF) < 0.45 && Math.abs(w.x - t.plan.lift.x) < 0.75;
    if (inDoor && s.open > 0.02) s.target = 1; // odam eshik oralig'ida — eshik yopilmaydi
    if (s.target === 1 && !inside && !near && !inDoor) {
      s.idle += dt;
      if (s.idle > 3) s.target = 0; // hech kim kirmasa — yopiladi
    } else s.idle = 0;
    s.open = s.target > s.open ? Math.min(s.target, s.open + dt / 1.1) : Math.max(s.target, s.open - dt / 1.1);
    const e = ease(s.open);
    L.doors.forEach((d, i) => (d.position.x = L.closedX[i] + (i ? 1 : -1) * 0.6 * e));
    t.walker.liftOpen = s.open > 0.8;
    if (!inside && s.arrived && !inDoor) s.arrived = false; // kabinadan chiqdi
    const isOpen = s.open > 0.5;
    if (inside !== s.inside || near !== s.near || isOpen !== s.isOpen) {
      const entered = inside && !s.inside && !s.arrived;
      s.inside = inside;
      s.near = near;
      s.isOpen = isOpen;
      if (entered) this.setGameMode(false); // tugmalarni bosish uchun sichqoncha bo'shatiladi
      this._emitTour();
    }
  }
  async exitTour(opt = {}) {
    const t = this.tour;
    if (!t) return;
    this.setGameMode(false);
    this.hooks.onTourExit?.(t);
    this.editor.detach();
    await this._fade(true);
    const e = t.entry;
    t.root.parent.remove(t.root);
    t.root.traverse((o) => o.geometry?.dispose());
    if (e.kind === 'house') {
      e.building.visible = true;
      this.batch.setVisible(e.key, true);
      const open = e.garageDoors?.[0]?.userData.target > 0.5;
      if (!open) this.traffic.showGarage(e.key, false);
    } else e.tower.cutFrom(0);
    for (const l of this.tourLights) l.intensity = 0;
    this.tour = null;
    this.engine.setInteriorMode(false);
    this.engine.focusShadows(this.controls.target, 120);
    this.pinLayer.style.display = '';
    this.controls.enabled = true;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 720;
    this.controls.maxPolarAngle = 1.38;
    this.camera.fov = 42;
    this.camera.updateProjectionMatrix();
    if (opt.lift) return; // lift: darhol boshqa qavatdagi kvartiraga kiramiz (ekran qorong'i qoladi)
    this._emitTour();
    // kamera nuqtasini darhol uyga yaqin qo'yamiz, keyin chiroyli ko'rinishga uchamiz
    const c = this.entryCenter(e);
    const back = this.camera.position.clone().sub(c).setY(0).normalize();
    this.camera.position.copy(c).addScaledVector(back, 22).add(new THREE.Vector3(0, 14, 0));
    this.controls.target.copy(c);
    this.controls.update();
    this.focus(t.id);
    // ko'chadan kirilgan bo'lsa — yana ko'chaga, eshik oldiga qaytamiz
    if (this.streetReturn) {
      this.tweens = [];
      this.street.enter(this.streetReturn);
      this.streetReturn = null;
    }
    await this._fade(false);
  }

  // ─────────────────────────── Kiritish (sichqoncha, klaviatura) ───────────────────────────
  _setupInput() {
    const el = this.canvas;
    let down = null;
    this.keys = new Set();
    this.locked = false;
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === el;
      this._lockChanged = performance.now();
      this.hooks.onLockChange?.(this.locked);
    });
    el.addEventListener('pointerdown', (e) => {
      if (this.locked) {
        if (e.button === 0) this.street.game?.action(); // tirda otish, voleybolda urish
        return;
      }
      down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: 0, id: e.pointerId };
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      if (e.button === 0 && this.editor?.pointerDown(e)) {
        down.editor = true;
        this.controls.enabled = false;
        return;
      }
      if (this.tour?.mode === 'room' || this.street.active) el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      // O'yin rejimi (sichqoncha qulflangan): sudramasdan qarash
      if (this.locked && this.street.active) {
        this.street.look(-e.movementX * 0.0022, -e.movementY * 0.0022);
        return;
      }
      if (this.locked && this.tour?.mode === 'room') {
        this._look(-e.movementX * 0.0022, -e.movementY * 0.0022);
        return;
      }
      if (this.street.active) {
        if (down && e.pointerId === down.id) {
          const dx = e.clientX - down.lx,
            dy = e.clientY - down.ly;
          down.moved += Math.abs(dx) + Math.abs(dy);
          down.lx = e.clientX;
          down.ly = e.clientY;
          this.street.look(-dx * 0.0032, -dy * 0.0032);
        }
        return;
      }
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      if (down?.editor) {
        this.editor.pointerMove();
        return;
      }
      if (down) {
        const dx = e.clientX - down.lx,
          dy = e.clientY - down.ly;
        down.moved += Math.abs(dx) + Math.abs(dy);
        down.lx = e.clientX;
        down.ly = e.clientY;
        // xona ichida: sichqonchani qaysi tomonga sursangiz, ko'rinish o'sha tomonga buriladi
        if (this.tour?.mode === 'room' && !this.tweens.some((t) => t.custom)) {
          const k = 0.0032 * (this.tour.fov / 60);
          this._look(-dx * k, -dy * k);
        }
      } else {
        this.editor?.pointerMove();
        this._hover();
      }
    });
    el.addEventListener('pointerup', (e) => {
      if (down && e.pointerId !== down.id) return; // ikkinchi barmoq (sensorli ekran)
      if (down?.editor) {
        this.editor.pointerUp();
        if (!this.tour || this.tour.mode === 'dollhouse') this.controls.enabled = true;
      } else if (down && down.moved < 6) this._click(e);
      down = null;
    });
    el.addEventListener('pointercancel', (e) => {
      if (!down || e.pointerId !== down.id) return;
      if (down.editor) {
        this.editor.pointerUp();
        if (!this.tour || this.tour.mode === 'dollhouse') this.controls.enabled = true;
      }
      down = null;
    });
    el.addEventListener('dblclick', () => {
      if (IS_TOUCH && !matchMedia('(pointer: fine)').matches) return; // telefonda sichqoncha qulfi (o'yin rejimi) yo'q
      if ((this.tour?.mode === 'room' && !this.editor?.active) || (this.street.active && !this.street.driving)) this.setGameMode(true);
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
      if (+document.body.dataset.modals > 0) return; // oyna (do'kon, avtomoyka…) ochiq — o'yin tugmalari ishlamaydi
      if (this.football.active) return this.football.key(e, true);
      const k = e.key.toLowerCase();
      // klaviatura tartibidan qat'i nazar (kirill/lotin) — jismoniy tugma bo'yicha
      const code = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd' }[e.code] || k;
      this.keys.add(code);
      if (e.shiftKey) this.keys.add('shift');
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(code)) e.preventDefault();
      if (this.editor?.keyDown(e)) return;
      // Space — sakrash (barcha rejimlarda)
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.jump();
        return;
      }
      if (this.tour && !e.repeat && e.code === 'KeyL') this.toggleLight();
      if (this.tour && !e.repeat && e.code === 'KeyE') this.liftCall() || this.openKitchen();
      if (this.street.active && !e.repeat) {
        if (e.code === 'KeyE') this.street.interact();
        if (e.code === 'KeyC') this.street.summonCar();
        if (e.code === 'KeyH') this.street.horn(true);
        if (e.code === 'KeyQ') this.market.removeLast(); // aravachadagi oxirgi mahsulotni javonga qaytarish
        if (e.code === 'KeyR' && (this.street.race.mode !== 'idle' || this.street.race.nearStart())) this.street.race.toggle();
      }
      if (e.key === 'Escape') {
        // Esc bilan o'yin rejimidan chiqish brauzerning o'zida bo'ladi — ikkinchi amalni bajarmaymiz
        if (performance.now() - (this._lockChanged || 0) < 250) return;
        if (this.street.active) return this.street.exit();
        if (this.tour) this.tour.mode === 'room' ? this.dollhouse() : this.hooks.onExitRequest?.();
      }
    });
    addEventListener('keyup', (e) => {
      if (this.football.active) return this.football.key(e, false);
      const code = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd' }[e.code] || e.key.toLowerCase();
      this.keys.delete(code);
      if (!e.shiftKey) this.keys.delete('shift');
      if (e.code === 'KeyH') this.street.horn(false);
    });
    addEventListener('blur', () => {
      this.keys.clear();
      this.football.keys.clear();
      this.street.horn(false);
    });
  }

  _look(dyaw, dpitch) {
    const t = this.tour;
    if (!t) return;
    t.yaw += dyaw;
    t.pitch = THREE.MathUtils.clamp(t.pitch + dpitch, -1.3, 1.3);
    this._applyLook();
  }

  /** Oyna ochilishidan oldin: sichqoncha qulfi yechiladi, bosilgan tugmalar unutiladi (mashina o'zi yurib ketmasin) */
  releaseInput() {
    this.keys.clear();
    this.street.horn(false);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** City Mall'da sotib olingan kiyim kiyildi: o'yinchi modeli (eshik animatsiyasi, do'stlar ko'radigan ko'rinish) almashadi */
  setOutfit(id) {
    const look = CLOTHES[id]?.avatar;
    this.street.setLook(Number.isInteger(look) ? look : -1);
  }

  /** O'yin rejimi: sichqoncha qulflanadi, sudramasdan aylantiriladi, WASD bilan yuriladi */
  setGameMode(on) {
    if (on && (this.tour?.mode === 'room' || this.street.active)) this.canvas.requestPointerLock?.();
    else if (!on && document.pointerLockElement) document.exitPointerLock();
  }

  /** Sakrash: uy ichida va ko'chada — odam sakraydi, mashinada — mashina, shahar/3D rejada — kamera */
  jump() {
    if (this.street.active) return this.street.jump();
    const t = this.tour;
    if (t?.mode === 'room') {
      if (!t.jumpY) t.vy = 4.3;
      return;
    }
    if (this.hopT === undefined || this.hopT >= 1) {
      this.hopT = 0;
      this.hopPrev = 0;
    }
  }

  /** Transport e'loni: pastdagi subtitrda (odam gapirayotgan bo'lsa — o'rniga chiqadi) */
  announce(name, text, sec = 4.5) {
    if (!this.street.active) return;
    this.speech.stop();
    this.speech.cool = Math.max(this.speech.cool, sec + 1);
    this.hooks.onSubtitle?.({ name, text });
    this._annT = sec;
  }

  /** Ko'chaga chiqish (shaharda piyoda yurish) */
  enterStreet(at) {
    if (this.tour) return;
    this.street.enter(at);
  }

  _raycast(objects) {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObjects(objects, false)[0] || null;
  }

  _hover() {
    if (this.street.active) return;
    if (this.tour) {
      if (this.tour.mode === 'dollhouse') {
        const hit = this._raycast(this._visibleProxies());
        this.canvas.style.cursor = hit ? 'pointer' : '';
      } else this.canvas.style.cursor = 'grab';
      return;
    }
    const hit = this._raycast(this._cityProxies());
    const p = hit?.object.userData.entry?.property || null;
    this.canvas.style.cursor = p || hit?.object.userData.entry?.empty ? 'pointer' : '';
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
    // tir va voleybol: ekranga teginish - otish / urish
    if (this.street.game) return this.street.game.tap((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    if (this.street.active) return;
    this.pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    const t = this.tour;
    if (t) {
      const hit = this._raycast(this._visibleProxies());
      if (!hit) return;
      const room = hit.object.userData.room;
      if (this.editor?.active) return;
      if (t.mode === 'dollhouse') return this.goRoom(room.id);
      // xona ichida: bosilgan nuqtaga yurish (devor to'sib qo'ysa — devorgacha)
      const local = t.root.worldToLocal(hit.point.clone());
      if (t.walker.floorOf(t.walk.y) !== t.walker.floorOf(room.fy + 0.01)) return;
      const end = t.walker.reach(t.walk, { x: local.x, z: local.z });
      const from = { ...t.walk };
      const dist = Math.hypot(end.x - from.x, end.z - from.z);
      if (dist < 0.2) return;
      this.tweens.push({
        custom: true,
        t: 0,
        dur: Math.min(2.2, 0.35 + dist / 2.2),
        step: (k) => {
          const e = ease(k);
          t.walk.x = from.x + (end.x - from.x) * e;
          t.walk.z = from.z + (end.z - from.z) * e;
          t.walk.y = t.walker.heightAt(t.walk.x, t.walk.z, t.walk.y);
          this._placeWalker();
        },
        resolve: () => {},
      });
      return;
    }
    const hit = this._raycast(this._cityProxies());
    const en = hit?.object.userData.entry;
    if (en?.empty) return this.hooks.onSelectPlot?.(en.plot);
    if (en?.property && en.property._id !== 'draft') this.hooks.onSelect?.(en.property);
  }

  _cityProxies() {
    const list = [];
    for (const e of this.entries.values()) if (e.proxy && e.property) list.push(e.proxy);
    for (const e of this.plotEntries.values()) if (e.empty && e.proxy) list.push(e.proxy);
    return list;
  }

  // ─────────────────────────── Kadr yangilanishi ───────────────────────────
  _update(dt, time) {
    this.pad.update(dt); // joystik tugmalari va stiklari (boshqaruvdan oldin)
    if (this.football.active) return this.football.frame(dt); // futbol: shahar bu paytda hisoblanmaydi ham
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
    if (this.street.active) {
      this.street.update(dt);
    } else if (!t || t.mode === 'dollhouse') this.controls.update();

    // shahar/3D rejada "sakrash" — kamera yengil sakraydi
    if (this.hopT !== undefined && this.hopT < 1 && !this.street.active && t?.mode !== 'room') {
      this.hopT = Math.min(1, this.hopT + dt / 0.75);
      const off = Math.sin(Math.PI * this.hopT) * (t ? 1.6 : 4);
      const d = off - this.hopPrev;
      this.hopPrev = off;
      this.camera.position.y += d;
      this.controls.target.y += d;
    }

    // uy ichida sakrash
    if (t?.mode === 'room' && (t.vy || t.jumpY)) {
      t.vy -= 14 * dt;
      t.jumpY = Math.min(0.95, Math.max(0, (t.jumpY || 0) + t.vy * dt));
      if (t.jumpY === 0 && t.vy < 0) t.vy = 0;
      if (t.jumpY >= 0.95 && t.vy > 0) t.vy = 0; // shiftga urilmasin
      this._placeWalker();
    }

    // Klaviatura: W A S D / strelkalar (Shift — tezroq)
    const kf = (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) - (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0);
    const ks = (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) - (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0);
    const run = this.keys.has('shift') ? 1.9 : 1;
    if (t?.mode === 'room' && (kf || ks) && !this.tweens.some((tw) => tw.custom)) {
      // xona ichida odamdek yurish: harakat kamera qaragan tomonga nisbatan, devorlar to'sadi
      const fw = new THREE.Vector3(-Math.sin(t.yaw), 0, -Math.cos(t.yaw));
      const rt = new THREE.Vector3(-fw.z, 0, fw.x);
      const mv = fw.multiplyScalar(kf).add(rt.multiplyScalar(ks)).normalize().multiplyScalar(dt * 1.7 * run);
      mv.applyQuaternion(t.rootQuatInv); // dunyo yo'nalishini uy koordinatalariga o'tkazamiz
      t.walker.move(t.walk, mv.x, mv.z);
      t.bob += dt * 9 * run;
      this._placeWalker();
    } else if ((!t || t.mode === 'dollhouse') && (kf || ks) && !this.street.active) {
      // shahar va 3D reja: kamerani yer bo'ylab surish
      const fw = this.controls.target.clone().sub(this.camera.position).setY(0).normalize();
      const rt = new THREE.Vector3(-fw.z, 0, fw.x);
      const dist = this.camera.position.distanceTo(this.controls.target);
      const sp = (t ? 6 : Math.max(12, dist * 0.7)) * run * dt;
      const mv = fw.multiplyScalar(kf * sp).add(rt.multiplyScalar(ks * sp));
      this.camera.position.add(mv);
      this.controls.target.add(mv);
      this.controls.autoRotate = false;
      this.tweens = this.tweens.filter((tw) => !tw.camera);
    }

    // soyalar kamerasi kuzatsin
    if (!t && !this.street.active) {
      const d = this.camera.position.distanceTo(this.controls.target);
      this.engine.focusShadows(this.controls.target, THREE.MathUtils.clamp(d * 0.9, 40, 170));
      // balanddan qaraganda chuqurlik aniqligi yetsin (yo'l va maysa bir-biriga aralashib miltillamasin)
      const near = THREE.MathUtils.clamp(this.camera.position.y * 0.035, 0.5, 6);
      if (Math.abs(near - this.camera.near) > 0.08 * near) {
        this.camera.near = near;
        this.camera.updateProjectionMatrix();
      }
    }

    // tuman: yerda turganda ufq mayin yo'qolib boradi; tepadan qaraganda shahar tiniq ko'rinsin
    this.scene.fog.density = (0.00085 - 0.00047 * THREE.MathUtils.smoothstep(this.camera.position.y, 25, 160)) * this.engine.fogK;

    // interyer chiroqlari — kameraga eng yaqin xonalar
    if (t) {
      const camLocal = t.root.worldToLocal(this.camera.position.clone());
      const spots = t.interior.lightSpots
        .filter((s) => !s.room.lightOff && (t.mode === 'room' || s.room.floor === t.floor))
        .map((s) => ({ s, d: s.pos.distanceTo(camLocal) }))
        .sort((a, b) => a.d - b.d);
      const night = this.engine.nightFactor;
      this.tourLights.forEach((l, i) => {
        const sp = spots[i];
        if (!sp) return (l.intensity = 0);
        l.distance = 8;
        l.color.setHex(ROOM_LIGHT);
        l.position.copy(t.root.localToWorld(sp.s.pos.clone()));
        l.intensity = (t.mode === 'room' ? 2.2 : 0.8) * (0.4 + night * 1.3);
      });
      // xonada svet o'chiq bo'lsa — kunduzi derazadan yorug', kechasi qorong'i
      const dark = t.mode === 'room' ? t.interior.rooms.find((r) => r.id === t.room)?.lightOff : t.interior.rooms.every((r) => r.lightOff);
      this.tourAmbient.intensity = (t.mode === 'room' ? 0.75 : 0.35) * (dark ? 0.55 * (1 - night * 0.85) : 1 + night * 0.4);
    } else {
      // ko'chada: Sensey Oshxona ichiga kirsa — zal va oshxona chiroqlari (shu uchta chiroq qayta ishlatiladi)
      // City Mall ichida — ship chiroqlari va yumshoq umumiy yorug'lik (do'kon qorong'i ko'rinmasin)
      const nf = this.engine.nightFactor || 0;
      const sp = this.street.active && !this.street.driving ? this.street.pos : null;
      this.engine.setIndoor(!!sp && !!(this.oshxona.inside(sp.x, sp.z) || this.mall.inside(sp.x, sp.z) || this.restaurant.inside(sp.x, sp.z)), dt);
      const lit = this.street.ride ? this.street.ride.V.lights(nf) : this.metro.under ? this.metro.lights(this.street.pos) : this.street.active && !this.street.driving ? this.oshxona.lights(this.street.pos, nf) || this.market.lights(this.street.pos, nf) || this.restaurant.lights(this.street.pos, nf) : null;
      if (lit) {
        this.tourLights.forEach((l, i) => {
          l.color.setHex(ROOM_LIGHT);
          l.position.copy(lit.spots[i]);
          l.intensity = lit.power;
          l.distance = lit.dist || 8;
        });
        this.tourAmbient.intensity = lit.ambient;
      } else {
        this.tourAmbient.intensity = 0;
        // kechasi ko'chada — eng yaqin ko'cha chiroqlari odamlar, mashinalar va devorlarni yoritadi
        if (this.street.active && nf > 0.15 && !this.metro.under) this.nightLights.apply(this.tourLights, this.street.driving || this.street.pos, nf);
        else for (const l of this.tourLights) l.intensity = 0;
      }
    }

    // lift eshiklari va kabina
    if (t?.liftState) this._updateLift(dt);
    // oshxona: muzlatkich eshigi va ovqat pishirish
    if (t) this._updateKitchen(dt);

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

    const cam = this.camera.position;
    // metro: poyezdlar jadvali va o'yinchining chuqurligi. Pastda (osmon ko'rinmaydigan joyda) shahar chizilmaydi
    // va hisoblanmaydi — hamma kuch metroga qoladi
    this.metro.update(dt);
    const deep = this.metro.deep;
    this.engine.setUnder(this.metro.k, deep, (this._keep ||= new Set([this.metro.group, this.crowd.group, this.contact.mesh, this.friends.group])), dt);
    if (this.metro.k || this._fogK) {
      const k = (this._fogK = this.metro.k);
      this.scene.fog.color.setHex(this.engine._curTime.fog).lerp(FOG_UNDER, k);
      this.scene.fog.density += (0.0075 - this.scene.fog.density) * k;
    }
    if (!deep) this._updateSurface(dt, time, cam);
    if (!this._warmed && this.lotMesh && this.traffic.ready && this.beach.spawned) {
      this._warmed = true;
      this._warm();
    }
    this.street.updateRide(dt);
    if (!deep) this.bus.late(dt, cam);
    this.metro.late(dt, cam);
    this.crowd.update(dt, cam);
    this.engine.snapBusy = this.street.active || !!this.tour; // kartochka suratlari ko'rinmaydi — siyrakroq olinadi
    this.friends.update(dt);
    this.speech.update(dt);
    if (this._annT > 0 && (this._annT -= dt) <= 0 && !this.speech.cur) this.hooks.onSubtitle?.(null);
    this.contact.update(deep ? this.crowd.avatars(this) : this.people.avatars, cam);
    if (!deep) this.nightLights.update(this.engine.nightFactor || 0, cam, this.traffic, this.engine.lowPower);
    this._updatePins();
    // ob-havo: yomg'ir va qor faqat ochiq havoda; ho'l yo'ldagi aks — o'yinchi turgan yer sathida
    const E = this.engine,
      S = this.street;
    E.mirrorY = S.active ? (S.driving ? S.driving.y : S.pos.y) : 0.02;
    E.precip.update(dt, !!t || deep || this.metro.k > 0.05 || (E.indoor || 0) > 0.4, !!S.ride || !!S.cab, S.active ? S.audio?.ac : null, S.active && !!S.audio?.enabled);
  }

  /** O'yin davomida tutilib qolmasin: metro bekatlari, shader va rasmlar o'yinchi menyuda yoki joyida turganida tayyorlanadi */
  async _warm() {
    const st = this.street,
      E = this.engine;
    let was = 0;
    const calm = () =>
      new Promise((ok) => {
        const tick = () => {
          const now = st.pos.x + st.pos.z + st.yaw;
          const still = !document.hidden && (!st.active || (!st.driving && !st.ride && now === was));
          was = now;
          E.warming = still;
          if (still) ok();
          else setTimeout(tick, 300);
        };
        setTimeout(tick, st.active ? 120 : 16);
      });
    const shaders = async () => {
      await E.precompile(calm);
      E.warming = false;
    };
    for (const s of this.metro.stations) {
      await calm();
      this.metro._make(s);
    }
    await calm();
    E._hallEnv(); // metro zalining aksi
    await shaders();
    E.rewarm = shaders; // sifat almashtirilsa
  }

  /** Mayda detallar ro'yxati (yangi qurilgan guruhlar ham qo'shiladi) va masofaga qarab yashirish */
  _lod(cam, k) {
    const key = this.scene.children.length + (this.lotMesh?.id || 0) * 1000;
    if (key !== this._lodKey) {
      this._lodKey = key;
      this.lod.prune(this.scene);
      for (const o of this.scene.children) if (!o.isLight && o !== this.crowd.group && o !== this.people.group && o !== this.traffic.group) this.lod.add(o);
      this.lod.update(cam, k, true);
    } else this.lod.update(cam, k);
  }

  /** Yer ustidagi hayot: daraxtlar, transport, odamlar, do'konlar, plyaj (metroda to'xtab turadi) */
  _updateSurface(dt, time, cam) {
    // faqat ekranga tushadigan daraxt, mashina va detallar chiziladi; uzoqdagisi — yengil modelda
    const q = DETAIL[this.engine.quality],
      dk = this.engine.detail,
      walk = this.street.active;
    this.view.update(this.camera);
    this.traffic.view = this.view;
    this.traffic.cullR = (walk ? q.cars : 1500) * dk;
    this.traffic.nearR = (walk ? q.carNear : 260) * dk;
    const T = (this._treeArg ||= {});
    T.near = q.treeNear * dk;
    T.r = walk ? q.trees * dk : Infinity;
    T.street = walk;
    this.trees.update(dt, time, this.view, T);
    this._lod(cam, (LOD.k = q.lod * (walk ? 1 : 1.5) * dk));
    for (const e of this.plotEntries.values()) e.trees?.update?.(dt, time);
    updateCity(time); // svetoforlar
    // jamoat transporti: bekatlar → harakat → salondagi o'yinchi va yo'lovchilar (shu tartibda — kamera orqada qolmaydi)
    this.bus.update(dt, cam);
    this.traffic.update(dt, cam);
    this.bus.sync(dt);
    this.people.lowPower = this.engine.lowPower;
    this.people.rain = Math.max(this.engine._curTime?.rain || 0, (this.engine._curTime?.flakes || 0) * 0.6);
    this.people.view = this.restaurant.view = this.mall.view = this.oshxona.view = this.beach.view = this.view;
    this.view.k = dk;
    this.people.update(dt, cam, this.traffic.pedestrian); // piyoda o'yinchini odamlar aylanib o'tadi
    // hayvonlar: ko'chadagi o'yinchidan (piyoda yoki mashinada) qochadi
    const st = this.street;
    const me = st.active ? (st.driving ? { x: st.driving.x, z: st.driving.z, car: true, speed: st.driving.speed } : { x: st.pos.x, z: st.pos.z, car: false, speed: 0 }) : null;
    this.country.update(dt, time, cam, me, this.engine.nightFactor || 0);
    // SENSEY RESTAURANT: oshpazlar, ofitsiant, barmen (odam modellari yuklangach paydo bo'ladi)
    if (!this.restaurant.spawned && this.people.ready) this.restaurant.spawn(this.people);
    this.restaurant.update(dt, cam, me && !me.car ? me : null, this.engine.nightFactor || 0);
    // CITY MALL: kassirlar va xaridorlar
    if (!this.mall.spawned && this.people.ready) this.mall.spawn(this.people);
    this.mall.update(dt, cam, me && !me.car ? me : null, this.engine.nightFactor || 0);
    this.market.update(dt, cam); // aravacha, uchayotgan mahsulotlar, kassa lentasi
    // SENSEY OSHXONA: mijozlar, o'choqlar va o'yinchining smenasi
    if (!this.oshxona.spawned && this.people.ready) this.oshxona.spawn(this.people);
    this.oshxona.update(dt, this.camera, me && !me.car ? me : null, this.engine.nightFactor || 0);
    this.gas.update(this.engine.nightFactor || 0, dt, cam);
    // ko'chada (kamera past) kunduzi ochiq osmon va suv bloom'da oqarib ketmasin; kechasi neon yozuvlar porlaydi
    if (!this.engine.interiorMode && this.engine.bloom) {
      const d = 1 - (this.engine.nightFactor || 0) ** 2; // oqshomda quyoshga qarasa ham tuman bosmasin
      this.engine.bloom.threshold = 1.6 + 2.4 * d;
      this.engine.bloom.strength = 0.32 - 0.27 * d;
    }
    // SOHIL PLYAJI: quyoshda yotganlar, cho'milayotganlar, voleybolchilar
    if (!this.beach.spawned && this.people.ready) this.beach.spawn(this.people);
    this.beach.update(dt, cam, me && !me.car ? me : null, this.engine.nightFactor || 0);
    this.boats.update(dt, cam);
    this.cab.update(dt);
    this.arena.update(dt);
    this.beachGames.tick(dt);
    this.village.tick(dt, cam);
    // radarlar va svetoforlar: qoidabuzarlikda — jarima (serverda yechiladi)
    this.law.update(dt, st.active && !st.race.locked() ? st.driving : null, {
      onFine: (kind, info) => this.hooks.onFine?.(kind, info),
      onFlash: () => st.audio?.shutter(),
      // radar yaqinlashdi — haydovchiga cheklovni aytamiz (ovoz + xabar; ekranda belgi street.emit → radar)
      onWarn: (limit, dist) => {
        st.audio?.chime();
        this.hooks.onToast?.(`📸 Oldinda radar — ${dist} m. Tezlik cheklovi ${limit} km/soat`);
      },
      onBeep: () => st.audio?.radarBeep(),
    });
    this.carwash.update(dt, time);
  }

  /** Metroga kirildi yoki chiqildi: yo'lovchilar (umumiy odamlar) boshqa joyga o'tadi */
  onDeep(deep) {
    this.crowd.clear();
    if (deep) this.bus.hide();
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
      if (e.kind === 'building') {
        const h = e.spec.floors * e.spec.floorH;
        cam.fov = 40;
        cam.position.set(c.x - h * 0.7, c.y * 0.35, c.z - h * 1.05);
        cam.lookAt(c.x, c.y, c.z);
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

  setWeather(name) {
    this.engine.setWeather(name);
  }

  setQuality(q) {
    this.engine.setQuality(q);
  }
}

export { FLOOR_H };
