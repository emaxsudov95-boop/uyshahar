// Ko'chada yurish va mashina haydash: shaharda birinchi shaxs ko'rinishida piyoda yurish,
// sakrash, uylarga kirish, turgan mashinaga o'tirib haydash yoki mashina chaqirish.
// Ko'prik orqali narigi viloyatdagi qishloqqa o'tish, poyga va ishlar (missions.js).
import * as THREE from 'three';
import { BEACH, BRIDGE, BUSINESS_AREA, CARWASH, FAR_SHORE, FIELDS_X, LAKE_Y, OFFROAD, PARK, PASTURES, PIER, RACE, SHORE_Z, SKYSCRAPERS, SWIM, TOWER, VILLAGE_PUBLIC, WORLD, bridgeX, groundY, inHole, mahallaAt, shoreY, streetAt, surfaceY, swampDepth } from './layout.js';
import { CARWASH_BOXES } from './carwash.js';
import { towerName } from '../utils.js';
import { SKYLINE_BOXES } from './city.js';
import { COUNTRY_BOXES } from './countryside.js';
import { RESTAURANT_BOXES } from './restaurant.js';
import { Race, Jobs } from './missions.js';
import { SPECS } from './carModels.js';
import { CarAudio, engineState, redline } from './carAudio.js';
import { FUEL_TANK } from '../../../backend/game/rules.js';
import { CarDoorAnim, makePlayerAvatar } from './carDoor.js';
import { CarCrash } from './carCrash.js';
import { TALK } from './speech.js';
import { PlayerBody } from './playerBody.js';
import { dachaFloor } from './boat.js';
import { TaxiPassenger } from './passenger.js';

// mashinasi tortib olingan haydovchining gaplari
const JACKED = ["Ey! Mashinam! To'xta, o'g'ri!", 'Voy, yordam beringlar! Mashinamni olib ketishdi!', "Hoy, nima qilyapsan?! Militsiya chaqiraman!", "Mashinamni qaytar! Hali kredit to'lab bo'lmaganman!"];

// o'yinchi modeli do'stlarda qanday ko'rinsa (friends.js), o'zida ham shunday bo'lsin
const hashId = (id) => [...String(id ?? '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

const EYE = 1.7;
const SWIM_DEPTH = 1.25; // shundan chuqurda oyoq yerga tegmaydi — suziladi
const FLOAT = 1.45; // suzayotganda oyoq suv sathidan shuncha pastda (ko'z suvdan ~25 sm yuqorida)
const GRAVITY = 20;
const JUMP_V = 6.8;
const CAR_R = 1.7;
const COLORS = [0x8a1c1c, 0x2b3f5c, 0xf2f2f0, 0x14161a, 0x3c4a3a, 0xc9b79c];

// ─── haydash simulyatori: benzin sarfi (litr) ───
// to'la bak (60 L) shaharda ~11 km / 7–8 daqiqa haydashga yetadi; kuchli dvigatellar ko'proq yoqadi
const BURN = { sport: 1.5, coupe: 1.3, suv: 1.25, pickup: 1.25, van: 1.2, bus: 1.6 };
const redIdle = (c) => c.red * 0.13; // salt holatdagi aylanish (taxometrda)
const savedFuel = () => {
  const v = Number(localStorage.getItem('uys-fuel'));
  return Number.isFinite(v) && localStorage.getItem('uys-fuel') !== null ? Math.max(0, Math.min(FUEL_TANK, v)) : FUEL_TANK;
};
const saveFuel = (v) => {
  try {
    localStorage.setItem('uys-fuel', String(Math.round((v ?? FUEL_TANK) * 10) / 10));
  } catch {
    /* xotira to'la */
  }
};

export class StreetMode {
  constructor(world) {
    this.world = world;
    this.active = false;
    this.driving = null;
    this.pos = new THREE.Vector3();
    this.vy = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.bob = 0;
    this.chaseYaw = 0;
    this.prompt = null;
    this._uiT = 0;
    this._netT = 0;
    this.carColor = COLORS[Math.floor(Math.random() * COLORS.length)];
    this.race = new Race(this);
    this.jobs = new Jobs(this);
    // City Mall'da kiyilgan kiyim (odam modeli raqami); -1 — o'z ko'rinishi.
    // ("look" nomi emas: u sichqoncha bilan qarash metodi look() ni to'sib qo'yadi)
    this.skin = -1;
  }

  /** Kiyim almashdi: keyingi safar o'yinchi modeli yangi ko'rinishda yaratiladi */
  setLook(look) {
    this.skin = look;
    if (this.anim) return void (this._lookDirty = true); // eshik animatsiyasi tugagach almashtiriladi
    this._lookDirty = false;
    if (this.avatar) {
      this.world.people.dropAvatar(this.avatar);
      this.avatar = null;
    }
    this.body?.dispose();
    this.body = null;
  }

  /** O'yinchi qaysi odam modelida ko'rinadi (kiyim do'konida tanlangan yoki o'ziniki) */
  _seed() {
    return this.skin >= 0 ? this.skin : hashId(this.world.hooks.playerId?.());
  }

  /** O'z tanasi va soyasi: piyoda yurganda ko'rinadi, mashinada/animatsiyada/dam olishda — yashirin */
  _updateBody(dt) {
    if (!this.active || this.driving || this.anim || this.resting || this.ride || this.swimming || this.boat || this.cab || this.arena || this.game) return this.body?.hide();
    if (!this.body) {
      if (!this.world.people?.ready) return;
      this.body = new PlayerBody(this.world.people, this._seed());
    }
    this.body.update(dt, this.pos, this.yaw, this._vel || 0);
  }

  // ─────────── to'siqlar: uylar, minoralar, fontan, ko'l ───────────
  buildObstacles() {
    const boxes = [];
    const v = new THREE.Vector3();
    for (const e of this.world.plotEntries.values()) {
      if (!e.plan || !e.placement) continue;
      const p = e.plan;
      const { hx, hz } = e.placement;
      const x1 = hx + p.xL - 0.35,
        x2 = hx + (p.garage ? p.garage.x2 : p.xR) + 0.35;
      const z1 = hz + p.zB - 0.35,
        z2 = hz + p.zF + 0.35;
      e.root.updateMatrixWorld(true);
      const xs = [],
        zs = [];
      for (const [lx, lz] of [
        [x1, z1],
        [x2, z1],
        [x1, z2],
        [x2, z2],
      ]) {
        e.root.localToWorld(v.set(lx, 0, lz));
        xs.push(v.x);
        zs.push(v.z);
      }
      const door = e.root.localToWorld(new THREE.Vector3(hx + p.frontDoor.x, 0, hz + p.zF + 1.0));
      boxes.push({ x1: Math.min(...xs), x2: Math.max(...xs), z1: Math.min(...zs), z2: Math.max(...zs), entry: e, door });
    }
    // minoralar (eshigi shimol tomonda): Sensey Tower, biznes markaz, Markaz Tower
    for (const s of [TOWER, ...SKYSCRAPERS]) {
      const hw = s.w / 2 + 1.6,
        hd = s.d / 2 + 1.6;
      const slot = s.slot || 0;
      const whole = slot && [...this.world.entries.values()].find((e) => e.kind === 'building' && e.spec.slot === slot);
      const hasUnits = this.world.properties.some((p) => p.kind === 'apartment' && (p.slot || 0) === slot);
      const entry = whole || (hasUnits ? { towerSlot: slot, property: { title: `${towerName(slot)} (qavatlar)` } } : null);
      boxes.push({ x1: s.x - hw, x2: s.x + hw, z1: s.z - hd, z2: s.z + hd, entry, door: entry ? new THREE.Vector3(s.x, 0, s.z + (s.rot ? 1 : -1) * (hd + 1.2)) : null });
    }
    for (const b of SKYLINE_BOXES) boxes.push(b);
    for (const b of COUNTRY_BOXES) boxes.push(b); // ferma devorlari, omborlar
    for (const b of RESTAURANT_BOXES) boxes.push(b); // restoran devorlari, stollar, bar
    for (const b of CARWASH_BOXES) boxes.push(b); // avtomoyka tunneli devorlari
    for (const b of this.world.mall?.boxes || []) boxes.push(b); // City Mall devorlari, javonlar
    for (const b of this.world.oshxona?.boxes || []) boxes.push(b); // Sensey Oshxona: devorlar, peshtaxta, o'choqlar, stollar
    for (const b of this.world.gas?.boxes || []) boxes.push(b); // SENSEY OIL: kolonkalar orolchasi, narx ustuni, do'kon
    for (const b of this.world.beach?.boxes || []) boxes.push(b); // plyaj: shezlonglar, bar, minora, pirs panjarasi
    for (const b of this.world.boats?.boxes || []) boxes.push(b); // SENSEY BOATS kioski, dachalar: uycha, shezlonglar
    for (const b of this.world.bus?.boxes || []) boxes.push(b); // avtobus bekatlari
    for (const b of this.world.metro?.boxes || []) boxes.push(b); // metro kirishlarining panjarasi
    this.boxes = boxes;
  }

  /** Plyajda piyoda suvga kirib borish mumkin bo'lgan joy (suzish hududi — qalqovuchlargacha — yoki pirs ustida) */
  _onShore(x, z, r) {
    if (x < BEACH.x1 + r || x > BEACH.x2 - r) return false;
    return z > FAR_SHORE - SWIM + r || (Math.abs(x - PIER.x) < PIER.w / 2 - r && z > PIER.z1 + r);
  }

  _onPier(x, z, r = 0) {
    return Math.abs(x - PIER.x) < PIER.w / 2 + r && z > PIER.z1 - r && z < FAR_SHORE + 2.5;
  }

  /** Plyaj oldidagi ko'lda suv chuqurligi (0 — quruqlik yoki pirs) */
  waterDepth(x, z) {
    if (this.world.metro?.under) return 0;
    if (x < BEACH.x1 || x > BEACH.x2 || z >= FAR_SHORE || z < FAR_SHORE - SWIM - 2 || this._onPier(x, z)) return 0;
    return Math.max(0, LAKE_Y - shoreY(z));
  }

  /** Pirs uchidagi narvon yonidami (suvdan chiqish uchun) */
  _nearLadder() {
    return this.swimming && Math.hypot(this.pos.x - (PIER.x + 1.2), this.pos.z - (PIER.z1 - 0.4)) < 1.8;
  }

  /** Suvga sho'ng'ish / suzish shalopi — WebAudio shovqini, fayl yuklanmaydi */
  _splash(k = 1) {
    if (this.audio && !this.audio.enabled) return;
    try {
      const ac = this.world.audioCtx();
      const n = Math.floor(ac.sampleRate * 0.5);
      const buf = ac.createBuffer(1, n, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6);
      const src = ac.createBufferSource();
      src.buffer = buf;
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900 + 1400 * Math.min(1, k);
      const g = ac.createGain();
      g.gain.value = 0.12 + 0.3 * Math.min(1, k);
      src.connect(f).connect(g).connect(ac.destination);
      src.start();
    } catch {
      /* ovozsiz ham ishlayveradi */
    }
  }

  /** Ko'prik ustidami (to'siqlar orasida) */
  onBridge(x, z, r = 0) {
    const B = BRIDGE;
    return Math.abs(x - bridgeX(z)) < B.w / 2 - 0.7 - r && z > B.z1 - 2 && z < B.z2 + 2;
  }

  blocked(x, z, r) {
    if (this.world.metro?.under) return this.world.metro.solid(x, z, r); // yer ostida — faqat metro devorlari
    if (r > 1 && inHole(x, z, r - 0.4)) return true; // mashina metro zinasiga tushib ketmasin
    for (const b of this.boxes) if (x > b.x1 - r && x < b.x2 + r && z > b.z1 - r && z < b.z2 + r) return true;
    // ko'l: faqat ko'prik orqali o'tiladi (plyajda piyoda sayoz suvga va pirsga kirsa bo'ladi)
    if (z > SHORE_Z - 2.4 - r && z < FAR_SHORE + 2 + r && !this.onBridge(x, z, r) && !(r < 0.6 && (this._onShore(x, z, r) || this.world.boats?.onDeck(x, z, r)))) return true;
    return x < WORLD.x1 || x > WORLD.x2 || z < WORLD.z1 || z > WORLD.z2;
  }

  /** Piyoda oyog'i ostidagi sath: ko'chada — trotuar, yo'lak, maydon; metroda — yer osti poli va zinalar */
  floor(x, z) {
    const m = this.world.metro?.floorAt(x, z);
    if (m != null) return m;
    const d = dachaFloor(x, z); // ko'ldagi dacha terassasi
    if (d != null) return d;
    const g = surfaceY(x, z);
    // chuqur suvda odam suv ustida qalqib turadi: ko'zi suvdan biroz yuqorida
    return this.waterDepth(x, z) > SWIM_DEPTH ? Math.max(g, LAKE_Y - FLOAT) : g;
  }

  _freeSpot(x, z, r) {
    if (!this.blocked(x, z, r)) return { x, z };
    for (let rad = 1; rad < 40; rad += 1)
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const nx = x + Math.cos(a) * rad,
          nz = z + Math.sin(a) * rad;
        if (!this.blocked(nx, nz, r)) return { x: nx, z: nz };
      }
    return { x: PARK.x, z: PARK.z + 24 };
  }

  // ─────────── kirish / chiqish ───────────
  enter(at) {
    const w = this.world;
    this.buildObstacles();
    this.crash ||= new CarCrash(this);
    let start = at;
    if (!start) {
      const sel = w.entries.get(w.selected);
      const box = sel && this.boxes.find((b) => b.entry === sel && b.door);
      start = box ? box.door.clone() : new THREE.Vector3(PARK.x, 0, PARK.z + 24);
    }
    const spot = this._freeSpot(start.x, start.z, 0.4);
    this.pos.set(spot.x, this.floor(spot.x, spot.z), spot.z);
    this.vy = 0;
    this.swimming = false;
    const dir = w.controls.target.clone().sub(w.camera.position).setY(0);
    this.yaw = dir.lengthSq() > 0.01 ? Math.atan2(-dir.x, -dir.z) : 0;
    this.pitch = 0;
    this.active = true;
    w.tweens = [];
    w.controls.autoRotate = false;
    w.controls.enabled = false;
    w.camera.fov = 70;
    w.camera.near = 0.1;
    w.camera.far = Math.max(w.camera.far, 2600);
    w.camera.updateProjectionMatrix();
    w.pinLayer.style.display = 'none';
    w.ring.visible = false;
    w.band.visible = false;
    // mashina va shahar ovozlari (birinchi marta — foydalanuvchi bosganda yaratiladi)
    try {
      this.audio ||= new CarAudio(w);
      this.audio.setActive(true);
    } catch {
      this.audio = null;
    }
    this._place();
    this.emit();
  }

  exit() {
    const w = this.world;
    this.race.cancel(true);
    this.jobs.cancel(true);
    for (const p of this.jobs.leaving) p.dispose();
    this.jobs.leaving = [];
    this._abortAnim();
    if (this.resting) this._standUp();
    if (this.ride) this.ride.drop();
    if (this.driving) this.exitCar();
    this.world.boats?.reset(); // qayiq ham qaytariladi
    this.world.cab?.reset(); // Sensey Go taksi
    this.world.arena?.reset(); // stadion
    this.world.beachGames?.reset(); // plyaj o'yinlari
    this.world.village?.reset(); // ot, arg'imchoq
    this.audio?.setActive(false);
    this.active = false;
    this._updateBody(0);
    w.setGameMode(false);
    w.traffic.pedestrian = null;
    w.camera.fov = 42;
    w.camera.near = 0.5;
    w.camera.updateProjectionMatrix();
    // kamerani o'yinchi turgan joy ustiga qaytaramiz
    const back = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    w.controls.target.copy(this.pos);
    w.camera.position.copy(this.pos).addScaledVector(back, 30).add(new THREE.Vector3(0, 24, 0));
    w.controls.enabled = true;
    w.controls.update();
    w.pinLayer.style.display = '';
    this.prompt = null;
    this.world.hooks.onPresence?.({ x: this.pos.x, y: this.pos.y, z: this.pos.z, ry: 0, mode: 'away' });
    this.emit();
  }

  emit() {
    const c = this.driving;
    this.world.hooks.onStreet?.(
      this.active
        ? {
            active: true,
            driving: !!c,
            ride: this.ride ? this.ride.V.type : null, // avtobus yoki metro ichida
            boat: this.world.boats?.state() || null, // qayiqda: nomi va tezligi
            cab: this.world.cab?.info() || null, // Sensey Go taksi: kelmoqda / kutmoqda / yo'lda
            arena: this.world.arena?.mode || null, // stadionda: 'watch' | 'play'
            under: !!this.world.metro?.under,
            speed: c ? Math.round(Math.abs(c.speed) * 3.6) : 0,
            car: c
              ? {
                  name: c.stats.name,
                  kind: c.kind,
                  top: c.stats.top,
                  dmg: Math.round(c.dmg || 0),
                  dirt: Math.round((c.dirt || 0) * 100),
                  // haydash simulyatori: dvigatel aylanishi, uzatma, benzin
                  rpm: Math.round(c.rpm || 0),
                  red: c.red || 6500,
                  gear: c.gearLabel || 'N',
                  fuel: Math.round(((c.fuel ?? FUEL_TANK) / FUEL_TANK) * 100),
                  liters: Math.round(c.fuel ?? FUEL_TANK),
                  stalled: !!c.stalled,
                  fueling: !!c.fueling,
                }
              : null,
            life: this.world.life?.state() || null,
            radar: c ? this.world.law?.ahead || null : null, // oldindagi radar: { dist, limit }
            pad: !!this.world.pad?.connected, // joystik ulangan — ekranda joystik tugmalari ko'rsatiladi
            market: this.world.market?.state() || null, // Sensey Market: aravachadagi mahsulotlar, kassa cheki
            modal: +document.body.dataset.modals > 0,
            prompt: this.prompt,
            race: this.race.state(),
            job: this.jobs.state(),
            shift: this.world.oshxona?.state() || null,
            area: this.areaName(),
            sound: this.audio ? this.audio.enabled : true,
          }
        : null
    );
  }

  areaName() {
    const { x, z } = this.pos;
    if (this.ride) return this.ride.V.area();
    if (this.boat) return `Ko'l · ${this.world.boats.state()?.name || 'qayiq'} 🚤`;
    if (this.cab) return `Sensey Go taksi → ${this.cab.dest?.name || ''}`;
    if (this.world.arena?.mode) return this.world.arena.label();
    if (dachaFloor(x, z) != null) return this.resting ? 'Suvdagi dacha · dam olish 🌅' : 'Suvdagi dacha';
    const sub = this.world.metro?.areaName(this.pos);
    if (sub) return sub;
    if (this.world.restaurant?.inside(x, z)) return 'SENSEY RESTAURANT';
    if (this.world.oshxona?.inside(x, z)) return this.world.oshxona.shift ? 'SENSEY OSHXONA · smenada 👨‍🍳' : 'SENSEY OSHXONA';
    if (this.world.mall?.inside(x, z)) return this.world.mall.zoneName(x, z);
    if (Math.abs(x - CARWASH.x) < CARWASH.len / 2 + 6 && Math.abs(z - CARWASH.z) < CARWASH.w / 2 + 3) return 'SENSEY CAR WASH';
    if (this.world.beach?.inside(x, z)) return this.resting ? 'Sohil plyaji · dam olish 🌴' : this.world.beach.zoneName(x, z);
    if (z > SHORE_Z && z < FAR_SHORE) return "Ko'prik";
    if (z >= FAR_SHORE) {
      if (swampDepth(x, z) > 0) return 'Botqoq';
      if (x > OFFROAD.x1 && x < OFFROAD.x2 && z > OFFROAD.z1) return 'Offroad tepaliklar';
      const p = PASTURES.find((q) => x > q.x1 && x < q.x2 && z > q.z1 && z < q.z2);
      if (p) return { cows: 'Ferma · sigirlar', horses: 'Otxona', sheep: "Qo'ylar yaylovi", goats: 'Echkilar yaylovi' }[p.id];
      if (x < FIELDS_X + 55 && x > FIELDS_X - 240) return 'Dalalar';
      const pub = VILLAGE_PUBLIC.find((q) => Math.abs(x - q.x) < 28 && Math.abs(z - q.z) < 28);
      if (pub) return { bazaar: 'Qishloq bozori', square: 'Charxpalak maydoni', school: 'Qishloq maktabi', pitch: 'Mini futbol maydoni' }[pub.type];
      return x < BRIDGE.x + 135 ? "Bog'li qishloq" : "Narigi qirg'oq";
    }
    if (z < RACE.cz + RACE.r + 15) return 'Poyga trassasi';
    if (x > BUSINESS_AREA.x1 - 4) return 'Biznes markaz';
    // shahar ichida: mahalla va ko'cha nomi
    const m = mahallaAt(x, z);
    const st = streetAt(x, z);
    if (m) return st ? `${m.name} mahallasi · ${st}` : `${m.name} mahallasi`;
    if (z > SHORE_Z - 45) return st ? `Sohil bo'yi · ${st}` : "Sohil bo'yi";
    if (z < 0 && Math.abs(x) < 60) return 'Shimoliy maydon · Elyor Tower';
    return st || 'Sensey City';
  }

  // ─────────── boshqaruv ───────────
  look(dyaw, dpitch) {
    if (this.boat) return this.world.boats.look(dyaw, dpitch);
    if (this.cab) return this.cab.look(dyaw);
    if (this.arena) return this.arena.look(dyaw, dpitch); // tribunada
    if (this.game) return this.game.look(dyaw, dpitch); // voleybol, tir
    if (this.driving) {
      this.chaseYaw = THREE.MathUtils.clamp(this.chaseYaw + dyaw, -2.6, 2.6);
      return;
    }
    this.yaw += dyaw;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dpitch, -1.35, 1.35);
  }

  jump() {
    if (this.anim || this.boat) return;
    if (this.cab) return this.cab.skip(); // taksida: safarni o'tkazib yuborish
    if (this.arena) return; // tribunada sakralmaydi
    if (this.game) return this.game.action(); // to'pni urish / otish
    if (this.ride) return void (this.ride.seat && this.ride.interact());
    if (this.resting) return this._standUp();
    if (this.driving) {
      if (this.driving.y <= groundY(this.driving.x, this.driving.z) + 0.035) this.driving.vy = 5.5;
      return;
    }
    if (this.swimming) return; // suvda sakrab bo'lmaydi
    if (this.pos.y <= this.floor(this.pos.x, this.pos.z) + 0.03) this.vy = JUMP_V;
  }

  /** Suvdan pirs narvoni orqali chiqish */
  _climbLadder() {
    this.swimming = false;
    this.pos.set(PIER.x + 0.6, PIER.y, PIER.z1 + 1.3);
    this.vy = 0;
    this.yaw = Math.PI; // qirg'oqqa qarab
    this._splash(0.35);
    this.prompt = null;
    this._place();
    this.emit();
  }

  interact() {
    if (this.anim) return; // eshik animatsiyasi davomida — kutamiz
    if (this.ride) return this.ride.interact(); // avtobus, metro: o'tirish, turish, tushish
    if (this.boat) return this.world.boats.leave(); // qayiqdan tushish (qirg'oq, pirs yoki dacha yonida)
    if (this.cab) return this.cab.stopHere(); // taksini to'xtatib tushish
    if (this.arena) return this.arena.leave(); // tribunadan chiqish
    if (this.game) return this.game.leave(); // plyaj o'yinidan chiqish
    if (this.world.arena?.interact(this.pos)) return; // stadion eshigi
    if (!this.driving && !this.resting && (this.world.beachGames?.interact(this.pos) || this.world.village?.interact(this.pos))) return; // plyaj o'yinlari, ot, arg'imchoq, bozor
    if (this.world.cab?.interact(this.pos)) return; // kelgan taksiga o'tirish
    if (this.resting) return this._standUp();
    if (this.driving) {
      const c = this.driving;
      if (c.washing || c.fueling || c.boarding) return; // yuvish, benzin quyish yoki yo'lovchi o'tirayotgan payt mashinadan tushilmaydi
      // AZS: soyabon ostida to'xtagan bo'lsa — benzin quyish oynasi
      if (this.world.gas?.inZone(c.x, c.z) && Math.abs(c.speed) < 2) {
        c.speed = 0;
        this.world.releaseInput?.();
        this.world.hooks.onFuel?.(c, this.world.gas.inZone(c.x, c.z));
        return;
      }
      // avtomoyka tunnelida: xizmat tanlash oynasi
      if (this.world.carwash?.inBay(c) && Math.abs(c.speed) < 2.5) {
        c.speed = 0;
        this.world.releaseInput?.();
        this.world.hooks.onService?.(c);
        return;
      }
      // GTA'dagidek: avval mashina to'xtaydi, keyin eshikni ochib tushiladi
      if (this._canAnimate(c.kind)) c.exitReq = true;
      else this.exitCar();
      return;
    }
    if (this._nearLadder()) return this._climbLadder();
    if (!this.swimming && this.world.boats?.interact(this.pos)) return; // qayiqqa chiqish yoki SENSEY BOATS kioski
    // ish: baliq ovida qarmoq tashlash/tortish; Sensey Oshxonada — buyurtma, pishirish, taom berish
    if (this.jobs.interact()) return;
    if (this.world.oshxona?.interact(this.pos)) return;
    if (this.world.metro?.interact() || this.world.bus?.interact()) return; // yo'l haqi, vagon yoki avtobusga chiqish
    if (this._nearCar) {
      const { key, car } = this._nearCar;
      if (this._canAnimate(car.kind)) return this._startEnter(key, car);
      const taken = this.world.traffic.takeParked(this._nearCar.key, this._nearCar.index);
      if (taken) return this.enterCar({ ...taken });
    }
    if (this._jack && this.world.traffic.moving.includes(this._jack)) return this._carjack(this._jack);
    if (this._nearDoor) return this.enterHouse(this._nearDoor.entry);
    // yonidagi odam bilan gaplashish (boshqa amal taklif qilinmayotgan bo'lsa)
    if (this.prompt === TALK && this.world.speech.interact()) return;
    // Sohil plyaji: bo'sh shezlongga yotib dam olish
    const bed = this.world.beach?.nearBed(this.pos) || this.world.boats?.nearBed(this.pos);
    if (bed) return this._lieDown(bed);
    // Sensey Market (supermarket): aravacha, javondan mahsulot olish, kassa
    if (this.world.market?.interact()) return;
    // City Mall: kiyim do'koni ichida — xarid oynasi
    const shop = this.world.mall?.section(this.pos);
    if (shop === 'clothes') {
      this.world.releaseInput?.();
      this.world.hooks.onShop?.(shop);
      return;
    }
    this.world.restaurant?.interact(
      this.pos,
      (m) => this.world.hooks.onToast?.(m),
      () => this.world.life?.eat(40, 5)
    );
  }

  /** Shezlongga yotish: kamera yotgan odam ko'zi balandligiga tushadi, ko'lga qaraydi */
  _lieDown(bed) {
    bed.taken = 'player';
    this.resting = { bed, eye: bed.eye || this.world.beach.bedEye(bed) };
    this.pos.set(bed.x, bed.eye ? bed.eye.y - 1 : 0, bed.z);
    this.vy = 0;
    this.yaw = 0; // −z — ko'l tomonga
    this.pitch = -0.1;
    this.world.traffic.pedestrian = this.pos;
    this.prompt = "E — o'rnidan turish";
    this.world.hooks.onToast?.("🌴 Shezlongda dam olyapsiz: quyosh, shabada va to'lqinlar. Turish uchun E yoki W");
    this._place();
    this.emit();
  }

  _standUp() {
    const r = this.resting;
    if (!r) return;
    this.resting = null;
    if (r.bed.taken === 'player') r.bed.taken = null;
    // shezlong oyoq tomonida (suvga yaqin) turamiz
    const spot = this._freeSpot(r.bed.x, r.bed.z - 1.45, 0.4);
    this.pos.set(spot.x, this.floor(spot.x, spot.z), spot.z);
    this.prompt = null;
    this._place();
    this.emit();
  }

  /** O'yinchi modeli tayyormi (odam modellari yuklangan bo'lsa) va bu mashinada eshik animatsiyasi bormi */
  _canAnimate(kind) {
    if (kind === 'bus') return false;
    if (!this.avatar && this.world.people?.ready)
      this.avatar = makePlayerAvatar(this.world.people, this._seed());
    return !!this.avatar;
  }

  /** GTA'dagidek: yo'ldagi mashina to'xtaydi, haydovchi eshikdan tushirib yuboriladi va qochadi, o'yinchi rulga o'tiradi */
  _carjack(mv) {
    const car = this.world.traffic.stealMoving(mv);
    if (!car) return;
    this.enterCar(car);
    const c = this.driving;
    // haydovchi eshigi — mashinaning chap tomonida; u yo'ldan chetga, trotuar tomonga qochadi
    const lx = Math.cos(c.ry),
      lz = -Math.sin(c.ry);
    const spot = { x: c.x + lx * 5, z: c.z + lz * 5, nx: -lx, nz: -lz, far: Math.random() < 0.5 ? 1 : -1 };
    const p = new TaxiPassenger(this, spot);
    p.bye = JACKED;
    p.pace = 3.4; // yugurib qochadi
    if (p.av) {
      c.boarding = true; // haydovchi tushguncha mashina joyidan qo'zg'almaydi
      p.leave(c, spot, 1);
      this._jacked = { p, t: 0 };
      this.jobs.leaving.push(p);
    } else p.dispose();
    this.world.hooks.onToast?.("😈 Mashinani tortib oldingiz! Haydovchi qochib ketdi — 50 soniyadan keyin u yangi mashinada qaytadi");
  }

  _startEnter(key, car) {
    this.anim = new CarDoorAnim(this, 'enter', car, { from: this.pos.clone(), yaw: Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw)) });
    this.anim.key = key;
    this.anim.ref = car;
    this.prompt = null;
    this.world.traffic.pedestrian = null;
    this.world.setGameMode(false);
    this.emit();
  }

  _startExit() {
    const c = this.driving;
    c.exitReq = false;
    c.speed = 0;
    c.throttle = 0;
    this.race.cancel();
    this.audio?.horn(false);
    this.audio?.stopEngine(0.9); // o't o'chadi
    this.anim = new CarDoorAnim(this, 'exit', c);
    this.prompt = null;
    this.emit();
  }

  /** O'tirish animatsiyasi tugaganda: turgan mashinani ro'yxatdan olib, haydashni boshlaymiz */
  _takeAnimCar(a) {
    const list = this.world.traffic.parked.get(a.key) || [];
    const idx = list.indexOf(a.ref);
    const car = idx >= 0 ? this.world.traffic.takeParked(a.key, idx) : a.ref;
    this.enterCar({ ...car });
  }

  /** Animatsiya o'rtasida boshqa ish boshlansa (chiqish, poyga) — holatini darhol yakunlaymiz */
  _abortAnim() {
    const a = this.anim;
    if (!a) return;
    this.anim = null;
    a.dispose();
    if (this._lookDirty) this.setLook(this.skin);
    if (a.mode === 'enter') this._takeAnimCar(a);
  }

  _finishAnim() {
    const a = this.anim;
    this.anim = null;
    a.dispose();
    if (this._lookDirty) this.setLook(this.skin);
    if (a.mode === 'enter') return this._takeAnimCar(a);
    // tushish: o'yinchi odam turgan joydan, u qaragan tomonga qarab davom etadi
    const s = a.standing();
    const spot = this._freeSpot(s.x, s.z, 0.4);
    this.exitCar({ x: spot.x, z: spot.z, yaw: Math.atan2(-Math.sin(s.ry), -Math.cos(s.ry)) });
  }

  summonCar(animate = true) {
    if (this.driving || this.anim || this.game) return; // otda, voleybolda mashina chaqirilmaydi
    if (this.ride) return this.world.hooks.onToast?.(this.ride.V.type === 'bus' ? '🚌 Avval avtobusdan tushing' : '🚇 Avval metrodan chiqing');
    if (this.world.metro?.under) return this.world.hooks.onToast?.("🚇 Metroda mashina chaqirib bo'lmaydi — avval ko'chaga chiqing");
    if (this.swimming) return this.world.hooks.onToast?.('🏊 Avval suvdan chiqing — qirg\'oqqa suzing');
    if (this.cab) return this.world.hooks.onToast?.('🚕 Siz taksidasiz — E bilan tushing');
    if (this.world.arena?.mode) return this.world.hooks.onToast?.('🏟 Stadion ichiga mashina kirmaydi');
    if (this.boat) return this.world.hooks.onToast?.("🚤 Avval qayiqdan tushing — qirg'oq yoki pirs yoniga boring (E)");
    if (dachaFloor(this.pos.x, this.pos.z) != null) return this.world.hooks.onToast?.("🏝 Dachaga mashina kelolmaydi — qayiqda qirg'oqqa boring");
    if (this.resting) this._standUp();
    if (!this.world.traffic.ready) return this.world.hooks.onToast?.('Mashina modeli hali yuklanmoqda…');
    const rx = Math.cos(this.yaw),
      rz = -Math.sin(this.yaw); // o'ng tomon
    const spot = this._freeSpot(this.pos.x + rx * 3.2, this.pos.z + rz * 3.2, CAR_R);
    // mashina o'yinchi qaragan tomonga qarab turadi
    const ry = Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw));
    const kind = this.world.traffic.hasSport ? 'sport' : 'sedan';
    const car = { x: spot.x, z: spot.z, y: groundY(spot.x, spot.z) + 0.03, ry, color: this.carColor, kind, own: true };
    // o'z mashinangiz chaqirilsa — o'sha mashina keladi (ezilgan/loyli bo'lsa ham, avtomoykada tuzatiladi)
    const prev = this.world.traffic.parked.get('player')?.[0];
    const mine = prev?.own ? prev : this.ownCar;
    if (mine) Object.assign(car, { body: mine.body, dmg: mine.dmg, dirt: mine.dirt });
    // benzin: o'z mashinangizdagi qoldiq (brauzerda saqlanadi); bak bo'sh bo'lsa — yetkazib beruvchi 15% quyib keladi
    car.fuel = Math.max(FUEL_TANK * 0.15, mine?.fuel ?? savedFuel());
    this.ownCar = null;
    this.world.traffic.keepBody = null;
    if (animate && this._canAnimate(kind)) {
      // mashina yonida paydo bo'ladi — odam borib eshikni ochib o'tiradi
      this.world.traffic.setParked('player', [car]);
      return this._startEnter('player', this.world.traffic.parked.get('player')[0]);
    }
    this.enterCar(car);
  }

  /** Avtomoykada xizmat to'landi: yuvish/ta'mirlash animatsiyasi boshlanadi */
  serviceDone(kind) {
    const c = this.driving;
    if (!c || !this.world.carwash) return;
    this.world.carwash.start(kind, c, {
      audio: this.audio,
      onDone: (k) => {
        this.world.hooks.onToast?.(k === 'repair' ? "🔧 Mashina ta'mirlandi — yangidek!" : k === 'full' ? "✨ Ta'mirlandi va yuvildi — yarqiraydi!" : '🧽 Mashinangiz toza va yarqiraydi!');
        this.emit();
      },
    });
    this.emit();
  }

  /** AZS: to'langan benzin bakka asta-sekin quyiladi (~14 L/s), shu payt mashina joyidan qo'zg'almaydi */
  refuel(liters) {
    const c = this.driving;
    if (!c || !(liters > 0)) return;
    c.speed = 0;
    c.fueling = { left: Math.min(liters, FUEL_TANK - c.fuel) };
    this.emit();
  }

  /** Mashinani to'g'ridan-to'g'ri biror joyga qo'yish (poyga starti) */
  placeCar(x, z, ry) {
    this._abortAnim();
    if (this.driving) this.driving.exitReq = false;
    if (!this.driving) this.enterCar({ x, z, ry, color: this.carColor, fuel: FUEL_TANK });
    const c = this.driving;
    Object.assign(c, { x, z, ry, speed: 0, vy: 0, y: groundY(x, z) + 0.03 });
    this.chaseYaw = 0;
    this.world.camera.position.set(x - Math.sin(ry) * 7.5, c.y + 3, z - Math.cos(ry) * 7.5);
  }

  /** H — signal (faqat mashinada) */
  horn(on) {
    if (on && !this.driving) return;
    this.audio?.horn(on, this.driving?.soundKind);
  }

  /** Ovozni yoqish/o'chirish */
  toggleSound() {
    const on = this.audio ? this.audio.toggle() : false;
    this.emit();
    return on;
  }

  enterCar(car) {
    if (this.resting) this._standUp(); // poyga yoki ish boshlansa — shezlongdan turadi
    if (this.ride) this.ride.drop();
    // har bir mashina turining o'z maksimal tezligi va tezlanishi bor (Ferrari — 300, avtobus — 120 km/soat)
    let kind = car.kind || 'sport';
    if (kind === 'sport' && !this.world.traffic.hasSport) kind = 'sedan';
    const stats = SPECS[kind] || SPECS.sedan;
    // kind — aniq tur saqlanadi (ilgari chaqirilgan Ferrari tushgandan keyin tasodifiy mashinaga aylanib qolardi)
    this.driving = { x: car.x, z: car.z, y: groundY(car.x, car.z) + 0.03, ry: car.ry, pitch: car.pitch || 0, roll: car.roll || 0, speed: 0, color: car.color, kind, spin: 0, vy: 0, stats, soundKind: kind, throttle: 0, hit: 0 };
    // shikast, loy, ezilgan kuzov va benzin mashina bilan birga qoladi (tushib, qayta o'tirganda ham)
    for (const key of ['body', 'dmg', 'dirt', 'own', 'fuel']) if (car[key] !== undefined) this.driving[key] = car[key];
    // ko'chadagi begona mashina: bakida tasodifiy miqdorda benzin
    if (this.driving.fuel === undefined) this.driving.fuel = FUEL_TANK * (0.3 + Math.random() * 0.6);
    this.driving.red = redline(kind);
    this.driving.rpm = 0;
    this.driving.stalled = this.driving.fuel <= 0;
    if (this.driving.body && this.driving.body.kind !== kind) this.driving.body = undefined;
    // boshqa mashinaga o'tirilsa — o'z mashinangiz holati eslab qolinadi (keyin chaqirganda o'sha keladi)
    const prev = this.world.traffic.parked.get('player')?.[0];
    if (!car.own && prev?.own) {
      this.ownCar = { body: prev.body, dmg: prev.dmg, dirt: prev.dirt, fuel: prev.fuel };
      this.world.traffic.keepBody = prev.body;
    }
    if (!this.driving.stalled) this.audio?.startEngine(kind); // o't oldirish (bak bo'sh bo'lsa — o't olmaydi)
    else this.world.hooks.onToast?.("⛽ Bu mashinaning baki bo'sh — o't olmaydi");
    this.world.traffic.setPlayer(this.driving);
    this.world.traffic.pedestrian = null;
    this.chaseYaw = 0;
    this.world.setGameMode(false);
    this.prompt = 'E — mashinadan tushish';
    this.emit();
  }

  exitCar(at = null) {
    const c = this.driving;
    if (!c) return;
    this.race.cancel();
    // haydovchi tomoni (chap) — animatsiyasiz tushganda ham shu tomondan chiqiladi
    const rx = Math.cos(c.ry),
      rz = -Math.sin(c.ry);
    c.boarding = false;
    const spot = at || this._freeSpot(c.x + rx * 2.2, c.z + rz * 2.2, 0.4);
    this.pos.set(spot.x, this.floor(spot.x, spot.z), spot.z);
    this.yaw = at ? at.yaw : Math.atan2(-Math.sin(c.ry), -Math.cos(c.ry));
    this.pitch = -0.05;
    this.audio?.stopEngine();
    this.audio?.horn(false);
    this.world.traffic.setPlayer(null);
    this.world.traffic.setParked('player', [
      { x: c.x, y: groundY(c.x, c.z) + 0.03, z: c.z, ry: c.ry, pitch: c.pitch || 0, roll: c.roll || 0, color: c.color, kind: c.kind, body: c.body, dmg: c.dmg, dirt: c.dirt, own: c.own, fuel: c.fuel },
    ]);
    if (c.own) saveFuel(c.fuel);
    this.driving = null;
    this.prompt = null;
    this.emit();
  }

  enterHouse(entry) {
    const w = this.world;
    if (entry?.towerSlot !== undefined) {
      // minora eshigi: ko'chadan chiqib, shu binoning qavatlar ro'yxatini ochamiz
      this.exit();
      w.hooks.onSelectTower?.(entry.towerSlot);
      return;
    }
    const id = entry?.property?._id;
    if (!id || id === 'draft') return;
    w.streetReturn = this.pos.clone();
    this.exit();
    w.enterTour(id).then(() => {
      const hall = w.tour?.interior.rooms.find((r) => r.type === 'hall');
      if (hall) w.goRoom(hall.id);
    });
  }

  // ─────────── kadr yangilanishi ───────────
  update(dt) {
    if (!this.active) return;
    if (this.anim) {
      // eshik ochib o'tirish / tushish animatsiyasi — boshqaruv vaqtincha o'chiq
      if (this.anim.update(Math.min(dt, 0.05))) this._finishAnim();
      this.jobs.updatePeople(dt);
      this._updateBody(dt);
      this.audio?.update(dt, this);
      this._uiT += dt;
      if (this._uiT > 0.15) {
        this._uiT = 0;
        this.emit();
      }
      return;
    }
    if (this.boat) this.world.boats.drive(dt, this._input()); // qayiqda: suvda suzish, kamera orqada
    else if (this.cab) this.cab.ride(dt); // taksida yo'lovchi
    else if (this.arena) this.arena.watch(dt); // stadion tribunasida tomoshabin
    else if (this.game) this.game.update(dt, this._input()); // plyajda voleybol yoki tir
    else if (this.driving) this._updateCar(dt);
    else if (!this.ride) this._updateWalk(dt);
    // tortib olingan mashina: haydovchi tushib bo'lgach (yoki 7 soniyadan keyin) — yo'lga chiqish mumkin
    if (this._jacked && (!this._jacked.p.busy || (this._jacked.t += dt) > 7 || !this.driving)) {
      if (this.driving) this.driving.boarding = false;
      this._jacked = null;
    } // avtobus va metroda — updateRide (transport siljigandan keyin)
    this._updateBody(dt);
    this.crash.update(dt, this.driving);
    this.race.update(dt);
    this.jobs.update(dt);
    this.jobs.updatePeople(dt);
    this.audio?.update(dt, this);
    // hayot simulyatori: to'qlik va energiya o'yin davomida kamayadi
    this.world.life?.update(dt, {
      running: !this.driving && !this.boat && this._running,
      moving: !this.driving && !this.boat && this._moving,
      driving: !!this.driving || !!this.boat,
      resting: !!this.resting || !!this.ride?.seat,
      working: !!this.world.oshxona?.shift || !!this.jobs.job,
    });
    this._uiT += dt;
    if (this._uiT > 0.15) {
      this._uiT = 0;
      this.emit();
    }
    // do'stlarga joylashuvimizni yuboramiz (sekundiga 6 marta)
    this._netT += dt;
    if (this._netT > 0.16) {
      this._netT = 0;
      const c = this.driving;
      this.world.hooks.onPresence?.(
        c
          ? { x: c.x, y: c.y, z: c.z, ry: c.ry, mode: 'car', color: c.color }
          : { x: this.pos.x, y: this.pos.y, z: this.pos.z, ry: Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw)), mode: 'walk', look: this.skin }
      );
    }
  }

  /** Transport ichidagi o'yinchi: traffic/metro o'z joyini yangilagach chaqiriladi (world.js) — kamera salondan orqada qolmaydi */
  updateRide(dt) {
    if (!this.active || !this.ride || this.anim) return;
    this.world.traffic.pedestrian = null;
    this.ride.update(dt, this._input());
  }

  /** Yurish tugmalari yoki telefon stigi: { f, s, mag } */
  _input() {
    const k = this.world.keys;
    let f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    let s = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    // telefon joystigi: qancha uzoq surilsa, shuncha tez yuriladi
    let mag = 1;
    const st = this.world.stick;
    if (st && !f && !s && (st.x || st.y)) {
      f = -st.y;
      s = st.x;
      mag = Math.min(1, Math.hypot(st.x, st.y));
    }
    return { f, s, mag, run: k.has('shift') };
  }

  _updateWalk(dt) {
    const k = this.world.keys;
    let { f, s, mag } = this._input();
    // kassada: kassir skanerlayotganda o'yinchi joyida turadi
    const mk = this.world.market;
    if (mk?.busy) f = s = 0;
    if (this.world.bus?.paying || this.world.metro?.paying) f = s = 0; // yo'l haqi to'lanmoqda
    // shezlongda yotibdi: yurish tugmasi bosilsa — turadi, aks holda atrofga qarab dam oladi
    this._moving = this._running = false;
    this._vel = 0;
    if (this.resting) {
      if (f || s) this._standUp();
      else return this._place();
    }
    const ground0 = this.floor(this.pos.x, this.pos.z);
    const onGround = this.pos.y <= ground0 + 0.02;
    // plyajda: chuqur suvda suziladi (oyoq tubga tegmaydi), sayozda — suv ichida sekin yuriladi
    const depth = this.waterDepth(this.pos.x, this.pos.z);
    const swim = depth > SWIM_DEPTH && this.pos.y < LAKE_Y - 0.6;
    if (swim !== !!this.swimming) {
      this.swimming = swim;
      if (swim) {
        this._splash(Math.min(1, Math.max(0.3, -(this._fallV || 0) / 8)));
        if (!this._swimTold) {
          this._swimTold = true;
          this.world.hooks.onToast?.("🏊 Suzyapsiz! W — oldinga, Shift — tezroq. Pirs uchidagi narvondan E bilan chiqasiz");
        }
      }
    }
    this._fallV = this.vy;
    if (f || s) {
      // botqoqda va plyajning sayoz suvida sekinroq yuriladi; suzish — yurishdan sekin, Shift bilan tezroq
      let wade = 1 - 0.55 * Math.min(1, swampDepth(this.pos.x, this.pos.z) / 0.4);
      if (swim) wade = 0.62;
      else if (depth > 0.25) wade *= 1 - 0.45 * Math.min(1, (depth - 0.25) / 0.9);
      // hayot simulyatori: charchaganda yugurib bo'lmaydi, butunlay holdan toyganda sekin yuriladi
      const life = this.world.life;
      const run = k.has('shift') && (!life || life.canRun());
      this._moving = true;
      this._running = run;
      const cart = mk?.cart ? (run ? 0.6 : 0.85) : 1; // aravacha bilan sekinroq
      const speed = (run ? 5.2 : 2.3) * wade * mag * cart * (life ? life.walkFactor() : 1) * dt;
      this._vel = (speed / Math.max(dt, 1e-3)) * (f < 0 ? -1 : 1); // oyoq harakati uchun (orqaga — manfiy)
      const fx = -Math.sin(this.yaw),
        fz = -Math.cos(this.yaw);
      const rx = -fz,
        rz = fx;
      let mx = fx * f + rx * s,
        mz = fz * f + rz * s;
      const len = Math.hypot(mx, mz);
      mx = (mx / len) * speed;
      mz = (mz / len) * speed;
      const ppl = this.world.people; // odamlar va hayvonlar orasidan "o'tib ketmaymiz"
      const an = this.world.animals;
      const rest = this.world.restaurant;
      const mall = this.world.mall;
      const beach = this.world.beach;
      const osh = this.world.oshxona;
      const inBus = this.world.bus?.blocks(this.pos.x, this.pos.z); // ustiga kelib qolgan bo'lsa — chiqib ketsin
      const free = (x, z) =>
        !this.blocked(x, z, 0.35) &&
        !ppl.hit(x, z, this.pos.x, this.pos.z) &&
        !an?.hit(x, z, this.pos.x, this.pos.z) &&
        !rest?.hit(x, z, this.pos.x, this.pos.z) &&
        !mall?.hit(x, z, this.pos.x, this.pos.z) &&
        !beach?.hit(x, z, this.pos.x, this.pos.z) &&
        !osh?.hit(x, z, this.pos.x, this.pos.z) &&
        !this.world.crowd.hit(x, z, this.pos.x, this.pos.z, this.pos.y) &&
        (inBus || !this.world.bus?.blocks(x, z)) &&
        !(swim && this._onPier(x, z, 0.3)) && // suvdan pirsga faqat narvon bilan chiqiladi
        !this.world.market?.blocks(x, z); // aravacha javonga tiralmasin, to'lanmagan xarid bilan chiqilmasin
      if (free(this.pos.x + mx, this.pos.z)) this.pos.x += mx;
      if (free(this.pos.x, this.pos.z + mz)) this.pos.z += mz;
      if (onGround) this.bob += dt * (swim ? 3.2 : this._running ? 14 : 9) * Math.max(0.5, mag);
      // suzayotganda vaqti-vaqti bilan qo'l bilan suvni urish shovqini
      if (swim && (this._strokeT = (this._strokeT || 0) - dt) <= 0) {
        this._strokeT = this._running ? 0.55 : 0.9;
        this._splash(0.12);
      }
    }
    // sakrash va tortishish kuchi (ko'prik qiyaligida yer sathi balandroq)
    const ground = this.floor(this.pos.x, this.pos.z);
    if (onGround && this.vy <= 0 && Math.abs(ground - ground0) < 0.4) {
      // bordyur va zinaga silliq chiqiladi (kamera sakramasin)
      const dy = ground - this.pos.y;
      this.pos.y = Math.abs(dy) < 0.004 ? ground : this.pos.y + dy * Math.min(1, dt * 16);
      this.vy = 0;
    } else {
      this.vy -= GRAVITY * dt;
      this.pos.y = Math.max(ground, this.pos.y + this.vy * dt);
      if (this.pos.y === ground) this.vy = Math.max(0, this.vy);
    }
    this.world.traffic.pedestrian = this.pos;

    // yaqin atrofda nima bor: mashina yoki uy eshigi
    this._nearCar = this.world.traffic.nearestParked(this.pos.x, this.pos.z, 3.6);
    // yonidan o'tayotgan begona mashina (GTA: tortib olish)
    this._jack = !this._nearCar && !swim && !this.world.metro?.under && this.race.mode === 'idle' ? this.world.traffic.nearestMoving(this.pos.x, this.pos.z) : null;
    this._nearDoor = null;
    if (!this._nearCar)
      for (const b of this.boxes)
        if (b.door && b.entry?.property && Math.hypot(b.door.x - this.pos.x, b.door.z - this.pos.z) < 3.4) {
          this._nearDoor = b;
          break;
        }
    const sub = this.world.metro?.prompt(this.pos) || null;
    const bus = sub ? null : this.world.bus?.prompt(this.pos) || null; // ochiq eshik oldida — chiqish, bekatda — vaqt
    const go = sub || (this.world.bus?._target ? bus : null);
    const prompt =
      (this._nearLadder() ? 'E — narvondan pirsga chiqish' : null) ||
      this.world.cab?.prompt(this.pos) ||
      this.world.arena?.prompt(this.pos) ||
      this.world.beachGames?.prompt(this.pos) ||
      this.world.village?.prompt(this.pos) ||
      this.jobs.prompt() ||
      this.world.oshxona?.prompt(this.pos) ||
      go ||
      (this._nearCar
        ? "E — mashinaga o'tirish"
        : this._jack
          ? 'E — haydovchini tushirib, mashinani tortib olish 😈'
          : this._nearDoor
          ? `E — ichkariga kirish: ${this._nearDoor.entry.property.title}`
          : this.world.market?.prompt() || (!this.swimming && this.world.boats?.prompt(this.pos)) || this.world.beach?.prompt(this.pos) || this.world.mall?.prompt(this.pos) || this.world.restaurant?.prompt(this.pos) || this.world.speech?.prompt() || bus);
    if (prompt !== this.prompt) {
      this.prompt = prompt;
      this.emit();
    }
    this._place();
  }

  _place() {
    const cam = this.world.camera;
    if (this.resting) {
      // shezlongda yotgan odam ko'zidan (biroz nafas olgandek chayqaladi)
      cam.position.copy(this.resting.eye);
      cam.position.y += Math.sin(performance.now() / 1400) * 0.006;
      cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      this.world.engine.focusShadows(this.pos, 45);
      return;
    }
    const ground = this.floor(this.pos.x, this.pos.z);
    // suvda: to'lqinda yengil chayqalish va qo'l urganda bosh ko'tarilib-tushishi
    const bob = this.swimming
      ? Math.sin(performance.now() / 620) * 0.045 + Math.sin(this.bob) * 0.05
      : this.pos.y > ground + 0.06
        ? 0
        : Math.sin(this.bob) * 0.035;
    cam.position.set(this.pos.x, this.pos.y + EYE + bob, this.pos.z);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    // soya xaritasi kamera qaragan tomonga suriladi: oldinda tiniqroq va uzoqroqqacha
    this._shF ||= new THREE.Vector3();
    this.world.engine.focusShadows(this._shF.set(this.pos.x - Math.sin(this.yaw) * 20, this.pos.y, this.pos.z - Math.cos(this.yaw) * 20), 34);
  }

  /** Haydash simulyatori: benzin sarfi, dvigatel o'chishi, AZSda quyish, uzatma va aylanishlar (spidometr uchun) */
  _fuel(c, dt, throttle, nitro) {
    if (c.fueling) {
      const add = Math.min(c.fueling.left, 14 * dt);
      c.fuel = Math.min(FUEL_TANK, c.fuel + add);
      c.fueling.left -= add;
      if (c.fueling.left <= 0.01) {
        c.fueling = null;
        c.lowWarn = false;
        if (c.own) saveFuel(c.fuel);
        if (c.stalled) {
          c.stalled = false;
          this.audio?.startEngine(c.kind);
        }
        this.world.hooks.onToast?.(`⛽ Benzin quyildi — bakda ${Math.round(c.fuel)} L. Oq yo'l!`);
        this.emit();
      }
    } else if (!c.stalled) {
      const v = Math.abs(c.speed);
      const burn = (0.0035 * v + 0.01 + (throttle > 0 ? 0.02 * throttle * (1 + v / 30) : 0)) * (BURN[c.kind] || 1) * (nitro ? 1.6 : 1);
      c.fuel = Math.max(0, c.fuel - burn * dt);
      if (c.fuel < FUEL_TANK * 0.12 && !c.lowWarn) {
        c.lowWarn = true;
        this.world.hooks.onToast?.("⛽ Benzin kam qoldi! Sohil bo'yidagi SENSEY OIL shoxobchasiga boring (avtomoykaning yonida)");
      }
      if (c.fuel <= 0) {
        c.stalled = true;
        this.audio?.stopEngine(1.2);
        this.world.hooks.onToast?.("⛽ Benzin tugadi — dvigatel o'chdi! Tushib (E), C bilan o'z mashinangizni chaqiring yoki AZSga yetib boring");
        this.emit();
      }
    }
    // uzatma va aylanishlar: avtomat qutisi (D1…D7), orqaga — R, turganda — N
    const es = engineState(c.kind, c.speed);
    let target = es.rpm;
    if (Math.abs(c.speed) < 0.3) target = throttle > 0 ? c.red * 0.45 : redIdle(c);
    if (c.stalled || c.fueling) target = 0;
    c.rpm = (c.rpm || 0) + (target - (c.rpm || 0)) * Math.min(1, dt * (target < c.rpm ? 6 : 9));
    c.gearLabel = c.stalled || c.fueling ? 'P' : es.gear < 0 ? 'R' : Math.abs(c.speed) < 0.3 && throttle <= 0 ? 'N' : `D${es.gear}`;
  }

  _updateCar(dt) {
    const c = this.driving;
    const k = this.world.keys;
    const locked = this.race.locked() || c.exitReq || c.washing || !!c.fueling || c.boarding; // tushish, yuvish, benzin, yo'lovchi — boshqaruv yo'q
    let throttle = locked ? 0 : (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    let steer = c.exitReq || c.washing || c.fueling || c.boarding ? 0 : (k.has('a') || k.has('arrowleft') ? 1 : 0) - (k.has('d') || k.has('arrowright') ? 1 : 0);
    // joystik tetiklari: RT — gaz, LT — tormoz/orqaga (bosish kuchiga qarab)
    const pd = this.world.pedals;
    if (pd && !throttle && !locked && (pd.gas > 0.05 || pd.brake > 0.05)) throttle = pd.gas - pd.brake;
    // telefon / joystik stigi: yuqoriga — gaz, pastga — tormoz, chap/o'ng — rul (silliq, analog)
    const st = this.world.stick;
    if (st) {
      if (!throttle && !locked && st.y) throttle = -st.y;
      if (!steer && !(c.exitReq || c.washing || c.fueling || c.boarding) && st.x) steer = -st.x;
    }
    // benzin tugagan — dvigatel o'chgan: gaz ishlamaydi (tormoz va rul ishlaydi, mashina inersiya bilan yuradi)
    if (c.stalled) throttle = Math.min(0, throttle);
    const S = c.stats;
    // ezilgan mashina sekinroq yuradi (dvigatel/radiator shikastlangan)
    const top = (S.top / 3.6) * (1 - (c.dmg || 0) * 0.0055); // m/s
    const nitro = k.has('shift') && !c.stalled ? 1.45 : 1; // Shift — tezroq tezlanish
    c.throttle = throttle;
    c.nitro = nitro > 1;
    if (throttle > 0) {
      if (c.speed < 0) c.speed += 22 * throttle * dt;
      else {
        // tezlik oshgan sari havo qarshiligi: maksimumga yaqinlashganda sekinroq tezlanadi
        const r = c.speed / top;
        c.speed += S.acc * nitro * throttle * Math.max(0.12, 1 - r * r) * dt;
      }
    } else if (throttle < 0) c.speed -= (c.speed > 0 ? 26 : 6) * -throttle * dt;
    else if (c.exitReq || c.boarding) c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), (9 + Math.abs(c.speed) * 0.9) * dt);
    else if (locked) c.speed *= Math.max(0, 1 - 6 * dt);
    else c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), (1.2 + Math.abs(c.speed) * 0.12) * dt); // gaz qo'yib yuborilsa — sekin to'xtaydi
    // botqoq: suv va loy g'ildiraklarni ushlab qoladi — tezlik keskin kamayadi
    const wet = Math.min(1, swampDepth(c.x, c.z) / 0.45);
    if (wet > 0) c.speed *= Math.max(0, 1 - wet * 1.1 * dt);
    // tepalikka chiqishda sekinlashadi, tushishda tezlashadi
    if (c.y <= groundY(c.x, c.z) + 0.08) c.speed += Math.sin(c.pitch || 0) * 8.5 * dt;
    c.speed = THREE.MathUtils.clamp(c.speed, -8, top * (1 - wet * 0.72));
    if (Math.abs(c.speed) < 0.05 && !throttle) c.speed = 0;
    this._fuel(c, dt, throttle, nitro > 1);
    // katta tezlikda rul yumshoqroq (aks holda 300 km/soatda boshqarib bo'lmaydi)
    c.ry += (steer * 1.9 * THREE.MathUtils.clamp(c.speed / 7, -1, 1) * dt) / (1 + Math.abs(c.speed) / 45);
    const fx = Math.sin(c.ry),
      fz = Math.cos(c.ry);
    const nx = c.x + fx * c.speed * dt,
      nz = c.z + fz * c.speed * dt;
    const g0 = groundY(c.x, c.z) + 0.03;
    const onGround = c.y <= g0 + 0.02;
    // to'siq ichida qolib ketgan bo'lsa (masalan, tor joyda paydo bo'lsa) — chiqib ketishiga ruxsat
    const stuck = this.blocked(c.x, c.z, CAR_R);
    const sgn = Math.sign(c.speed) || 1;
    if (stuck || !this.blocked(nx, nz, CAR_R)) {
      c.x = nx;
      c.z = nz;
    } else if (!this.blocked(nx, c.z, CAR_R)) {
      // devor/panjara bo'ylab sirpanish — urilish burchagiga qarab tezlik kamayadi
      c.x = nx;
      this.crash.wall(c, 0, -Math.sign(fz) * sgn, Math.abs(c.speed * fz));
      c.speed *= 1 - (1 - Math.abs(fx)) * Math.min(1, 6 * dt);
    } else if (!this.blocked(c.x, nz, CAR_R)) {
      c.z = nz;
      this.crash.wall(c, -Math.sign(fx) * sgn, 0, Math.abs(c.speed * fx));
      c.speed *= 1 - (1 - Math.abs(fz)) * Math.min(1, 6 * dt);
    } else {
      this.crash.wall(c, -fx * sgn, -fz * sgn, Math.abs(c.speed));
      c.speed *= -0.25;
    }
    // boshqa mashinalarga kirib ketmaydi: urilib qaytadi, kuzov eziladi
    this.crash.collide(c);
    // zarbadan aylanib ketish (sekin so'nadi)
    if (c.yawV) {
      c.ry += c.yawV * dt;
      c.yawV *= Math.exp(-2.6 * dt);
      if (Math.abs(c.yawV) < 0.01) c.yawV = 0;
    }
    // hayvonga urilsa — sekinlashadi (hayvon chetga qochadi)
    const bump = this.world.animals?.bump(c.x, c.z, CAR_R - 0.2, c.speed) || 0;
    if (bump > 0.5) {
      c.hit = Math.max(c.hit || 0, bump);
      c.speed *= 0.55;
    }
    const g = groundY(c.x, c.z) + 0.03;
    const idt = 1 / Math.max(dt, 1e-3);
    if (onGround && c.vy <= 0 && Math.abs(g - g0) < 0.6) {
      // yer bo'ylab; tepalik cho'qqisidan tez o'tilsa (yer pastga "qochsa") — mashina havoga ko'tariladi
      const gv = (g - c.y) * idt;
      if ((c.gv || 0) > 2.2 && ((c.gv || 0) - gv) * idt > 26) {
        c.vy = c.gv;
        c.y += c.vy * dt;
        c.gv = 0;
      } else {
        c.y = g;
        c.vy = 0;
        c.gv = gv;
      }
    } else {
      c.vy -= 18 * dt;
      c.y = Math.max(g, c.y + c.vy * dt);
      c.gv = 0;
      if (c.y <= g) {
        if (c.vy < -4) c.hit = Math.max(c.hit || 0, -c.vy * 0.7); // yerga urilib tushdi
        c.vy = Math.max(0, c.vy);
      }
    }
    // kuzov qiyaligi: tepalik va ko'prik qiyaligiga moslashadi, havoda — burni asta pastga
    {
      const rx = Math.cos(c.ry),
        rz = -Math.sin(c.ry);
      const air = c.y > g + 0.06;
      const hF = groundY(c.x + fx * 1.35, c.z + fz * 1.35),
        hB = groundY(c.x - fx * 1.35, c.z - fz * 1.35);
      const hL = groundY(c.x + rx * 0.8, c.z + rz * 0.8),
        hR = groundY(c.x - rx * 0.8, c.z - rz * 0.8);
      const tp = air ? Math.min(0.45, (c.pitch || 0) + 0.5 * dt) : -Math.atan2(hF - hB, 2.7);
      const tr = air ? (c.roll || 0) * 0.98 : Math.atan2(hL - hR, 1.6);
      const kk = Math.min(1, dt * (air ? 3 : 12));
      c.pitch = (c.pitch || 0) + (tp - (c.pitch || 0)) * kk;
      c.roll = (c.roll || 0) + (tr - (c.roll || 0)) * kk;
    }
    c.spin -= (c.speed * dt) / 0.34;
    c.wet = wet;
    // kuzatuvchi kamera (mashina orqasida; tepalikda yer ostiga tushib qolmaydi)
    this.chaseYaw *= 1 - Math.min(1, dt * 0.8);
    const a = c.ry + this.chaseYaw;
    const desired = new THREE.Vector3(c.x - Math.sin(a) * 7.5, c.y + 3.0, c.z - Math.cos(a) * 7.5);
    desired.y = Math.max(desired.y, groundY(desired.x, desired.z) + 1.4);
    const cam = this.world.camera;
    cam.position.lerp(desired, 1 - Math.exp(-dt * 6));
    cam.lookAt(c.x + Math.sin(c.ry) * 2, c.y + 1.1, c.z + Math.cos(c.ry) * 2);
    // urilganda kamera silkinadi
    const sh = this.crash.shake;
    if (sh > 0) cam.rotation.set(cam.rotation.x + (Math.random() - 0.5) * sh * 0.12, cam.rotation.y + (Math.random() - 0.5) * sh * 0.12, cam.rotation.z + (Math.random() - 0.5) * sh * 0.08, cam.rotation.order);
    this.pos.set(c.x, c.y - 0.03, c.z);
    this.world.engine.focusShadows(this.pos, 60);
    // mashina deyarli to'xtadi va yerda turibdi — eshikni ochib tushamiz
    if (c.exitReq && Math.abs(c.speed) < 0.7 && c.y <= g + 0.05) return this._startExit();
    const wash = this.world.carwash;
    const prompt = c.exitReq
      ? "To'xtayapti…"
      : c.boarding
        ? this._jacked
          ? '😈 Haydovchi tushyapti…'
          : "🚕 Yo'lovchini kuting…"
      : c.fueling
        ? this.world.gas?.inZone(c.x, c.z) === 'ev'
          ? '⚡ Quvvatlanmoqda…'
          : '⛽ Benzin quyilmoqda…'
        : this.world.gas?.inZone(c.x, c.z) && Math.abs(c.speed) < 6
          ? this.world.gas.inZone(c.x, c.z) === 'ev'
            ? 'E — ⚡ elektr quvvatlash (SENSEY OIL)'
            : 'E — ⛽ benzin quyish (SENSEY OIL)'
          : c.washing
        ? wash.job?.wash
          ? '🧽 Yuvilmoqda… (konveyer)'
          : "🔧 Ta'mirlanmoqda…"
        : this.jobs.prompt() || this.race.prompt() || (wash?.inBay(c) ? "E — Avtomoyka: yuvish va ta'mirlash" : 'E — mashinadan tushish');
    if (prompt !== this.prompt) {
      this.prompt = prompt;
      this.emit();
    }
  }
}
