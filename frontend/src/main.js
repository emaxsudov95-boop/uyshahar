import './style.css';
import './hud.css';
import './football.css';
import { footballUI } from './ui/football.js';
import { beachDialog, beachHud, beachResult } from './ui/beachUI.js';
import { World } from './three/world.js';
import { progress } from './three/assets.js';
import { store } from './store.js';
import { Auth, Designs, Favorites, Game, Properties, Stats, TOKEN_KEY, errMsg } from './api.js';
import { detailPanel, header, intro, listPanel, thumbs, tourPanel } from './ui/panels.js';
import { builderPanel, editorPanel, streetPanel, towerPanel } from './ui/game.js';
import { friendsPanel, walletPanel } from './ui/economy.js';
import { openAuth, openCabinet, openHow, openInquiry } from './ui/forms.js';
import { confirmBox, loader, toast } from './ui/components.js';
import { h, isMine, money, towerName } from './utils.js';
import { PLOTS, plotById } from './three/layout.js';
import { Net } from './net.js';
import { Minimap } from './ui/minimap.js';
import { setupInstall } from './ui/install.js';
import { setupFx } from './ui/fx.js';
import { FISH, FOODS, MEALS, MISSIONS, OSH_MENU, fineAmount, holdLeft, jobReward } from '../../backend/game/rules.js';
import { arenaDialog, boatDialog, fineBanner, fuelDialog, kitchenDialog, mealDialog, screenFlash, serviceDialog, shopDialog } from './ui/cityLife.js';
import { touchControls } from './ui/touch.js';
import { marketHud, receiptDialog } from './ui/market.js';
import { coachPanel } from './ui/coach.js';
import { fpsMeter } from './ui/fps.js';
import { phoneUI as phoneUIFactory } from './ui/phone.js';
import demoBase from './demo.json';
import { extraApartments, extraHouses, extraTowerUnits, extraVillage } from '../../backend/seed/extra.js';

/** Kichik ekran (telefon): tik yoki yotqizilgan holatda */
const SMALL = () => innerWidth <= 640 || innerHeight <= 560;

setupInstall(); // kompyuter/telefonga ilova sifatida o'rnatish (PWA)
setupFx(); // har bir tugma bosilganda animatsiya

// Server ishlamaganda ko'rsatiladigan demo ma'lumotlar (backend'dagi boshlang'ich ma'lumotlar bilan bir xil)
const demo = [
  ...demoBase,
  ...extraHouses().map((p) => ({ _id: 'demo-h' + p.plot, views: 0, ...p })),
  ...extraApartments(demoBase.filter((p) => p.kind === 'apartment').map((p) => p.towerFloor)).map((p) => ({ _id: 'demo-a' + p.towerFloor, views: 0, ...p })),
  ...extraVillage(101, 156).map((p) => ({ _id: 'demo-v' + p.plot, views: 0, ...p })),
  ...extraTowerUnits().map((p) => ({ _id: `demo-t${p.slot}-${p.towerFloor}`, views: 0, ...p })),
];

const app = document.getElementById('app');
const boot = loader();
const pins = h('<div id="pins" class="absolute inset-0 overflow-hidden"></div>');
app.appendChild(pins);
document.body.appendChild(h('<div id="fade"></div>'));
document.body.appendChild(
  h(`<div id="lift-ov"><div class="lift-card"><div class="lift-label">🛗 Lift</div><div class="flex items-center justify-center gap-3"><span data-arrow class="lift-arrow">▲</span><span data-num class="lift-num">1</span></div><div data-sub class="lift-sub"></div></div></div>`)
);

let world;
let liftBusy = false;
let introUI;
let inCity = false;

// ─────────────────────────── Amallar ───────────────────────────
const actions = {
  async select(id) {
    let p = store.get().properties.find((x) => x._id === id);
    if (!p) return;
    if (store.get().tour) await world.exitTour();
    if (!inCity) actions.enterCity();
    if (world.street.active) actions.exitStreet();
    if (builderUI.open) actions.closeBuilder(false);
    towerUI.hide();
    hideSidePanels();
    store.set({ selectedId: id });
    detail.show(p);
    if (innerWidth < 1500 && list.open) list.collapse(true);
    list.render();
    list.scrollTo(id);
    actions.layout();
    world.focus(id);
    history.replaceState(null, '', `#/uy/${id}`);
    if (!store.get().offline) {
      Properties.get(id)
        .then((fresh) => {
          const props = store.get().properties.map((x) => (x._id === id ? { ...x, views: fresh.views } : x));
          store.set({ properties: props });
          if (store.get().selectedId === id) detail.refresh();
        })
        .catch(() => {});
    }
  },
  deselect() {
    store.set({ selectedId: null });
    detail.hide();
    list.render();
    actions.layout();
    world.home();
    history.replaceState(null, '', '#/');
  },
  layout() {
    if (!world) return;
    const right = detail.current ? 428 : towerUI?.open ? 428 : builderUI?.open || walletUI?.open || friendsUI?.open ? 420 : 0;
    const left = list.open ? 392 : 0;
    world.setViewShift(innerWidth > 900 ? right - left : 0);
  },
  hover(id) {
    for (const pin of world.pins || []) pin.el.classList.toggle('hover', pin.id === id);
  },
  async enterTour(id) {
    detail.hide();
    await world.enterTour(id);
    history.replaceState(null, '', `#/uy/${id}/tur`);
  },
  async exitTour() {
    const id = store.get().tour?.id;
    await world.exitTour();
    if (world.street.active) return; // ko'chadan kirilgan — ko'chaga qaytdik
    if (id) {
      const p = store.get().properties.find((x) => x._id === id);
      if (p) detail.show(p);
      actions.layout();
      history.replaceState(null, '', `#/uy/${id}`);
    }
  },
  toggleLight: () => world.toggleLight(),
  liftCall: () => world.liftCall(),
  openKitchen: () => world.openKitchen(),
  toggleSound: () => world.street.toggleSound(),
  phone: () => phoneUI?.toggle(), // 📱 telefon (P)
  liftCloseDoors: () => world.liftClose(),
  liftFloor: (f) => world.liftToFloor(f),
  /** Shu binodagi barcha kvartiralar (lift tugmalari uchun), yuqoridan pastga */
  liftUnits() {
    const p = store.get().tour?.property;
    if (!p || p.kind !== 'apartment') return [];
    return store
      .get()
      .properties.filter((x) => x.kind === 'apartment' && (x.slot || 0) === (p.slot || 0))
      .sort((a, b) => b.towerFloor - a.towerFloor);
  },
  /** Lift bilan boshqa qavatdagi kvartiraga o'tish */
  async liftTo(id) {
    const cur = store.get().tour;
    const p = store.get().properties.find((x) => x._id === id);
    if (!cur || !p || cur.id === id || liftBusy) return;
    liftBusy = true;
    await world.liftClose(); // kabina ichida bo'lsa — avval eshik yopiladi
    const from = cur.property.towerFloor || 1,
      to = p.towerFloor || 1;
    const ov = document.getElementById('lift-ov');
    ov.querySelector('[data-arrow]').textContent = to > from ? '▲' : '▼';
    ov.querySelector('[data-sub]').textContent = towerName(p.slot);
    const num = ov.querySelector('[data-num]');
    num.textContent = from;
    ov.classList.add('on');
    const dur = Math.min(3200, 1100 + Math.abs(to - from) * 45);
    const t0 = performance.now();
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      num.textContent = Math.round(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    try {
      await Promise.all([world.enterByLift(id), new Promise((r) => setTimeout(r, dur))]);
      history.replaceState(null, '', `#/uy/${id}/tur`);
    } finally {
      ov.classList.remove('on');
      liftBusy = false;
    }
    setTimeout(() => world.liftOpenDoors(), 450); // yetib keldik — eshik ochiladi
  },
  dollhouse: () => world.dollhouse(),
  goRoom: (rid) => world.goRoom(rid),
  nextRoom: (d) => world.nextRoom(d),
  setFloor: (f) => world.setFloor(f),
  toggleGarage: (id) => world.toggleGarage(id),
  async toggleFav(id) {
    if (!store.get().user) return openAuth('login', () => actions.toggleFav(id));
    try {
      const res = await Favorites.toggle(id);
      store.set({ favorites: new Set(res.favorites.map(String)) });
      toast(res.added ? "Sevimlilarga qo'shildi" : 'Sevimlilardan olib tashlandi');
      detail.refresh();
      list.render();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  },
  openAuth: (mode) => openAuth(mode, () => topbar.render()),
  openCabinet: (tab) => openCabinet(tab, { select: actions.select, reload }),
  openInquiry: (p) => openInquiry(p),
  setTime(name) {
    world.setTime(name);
    topbar.setTime(name);
    localStorage.setItem('uys-time', name);
    streetUI.setEnv(world.engine.weather, name);
  },
  /** Ob-havo: clear | cloudy | rain | snow */
  setWeather(name) {
    world.setWeather(name);
    topbar.setWeather(name);
    localStorage.setItem('uys-weather', name);
    streetUI.setEnv(name, world.engine.timeOfDay);
  },
  setQuality: (q) => world.setQuality(q),
  /** Hayot simulyatori: o'z uyidagi yotoqxonada uxlash — energiya tiklanadi, tong otadi */
  async sleep() {
    if (actions._sleeping) return;
    actions._sleeping = true;
    const ov = h(`<div class="sleep-ov"><div class="text-5xl">😴</div><div class="font-serif text-2xl mt-3">Zzz…</div><div class="text-xs text-mute mt-1">Uxlayapsiz</div></div>`);
    document.body.appendChild(ov);
    requestAnimationFrame(() => ov.classList.add('on'));
    await new Promise((r) => setTimeout(r, 2600));
    world.life.sleep();
    actions.setTime('day');
    ov.classList.remove('on');
    setTimeout(() => ov.remove(), 600);
    actions._sleeping = false;
    toast("☀️ Xayrli tong! Energiya to'ldi ⚡ — nonushta qilishni unutmang 🍳");
  },
  home() {
    if (store.get().tour) return actions.exitTour();
    actions.deselect();
  },
  nav(name) {
    if (name === 'how')
      return openHow(() => {
        coachUI?.restart(); // yo'riqnomani boshidan ko'rsatish va ko'chaga chiqish
        if (!world.street.active) actions.enterStreet();
      });
    actions.enterCity();
    topbar.setNav(name);
    if (name === 'list') list.collapse(false);
    if (name === 'city') {
      list.collapse(true);
      topbar.setNav('city');
    }
  },
  enterCity(showList = true) {
    if (!inCity) {
      inCity = true;
      introUI?.hide();
      list.el.style.display = '';
      world.controls.autoRotate = false;
    }
    if (showList) list.collapse(SMALL()); // telefonda ro'yxat shaharni to'sib qo'ymasin — tugma bilan ochiladi
  },

  // ── Minoralar (Sensey Tower, Markaz Tower, biznes markaz): qavatlar ro'yxati ──
  openTower(slot = 0) {
    if (store.get().tour) return;
    if (!inCity) actions.enterCity(false);
    if (world.street.active) actions.exitStreet();
    if (builderUI.open) actions.closeBuilder(false);
    detail.hide();
    hideSidePanels();
    store.set({ selectedId: null });
    if (innerWidth < 1500 && list.open) list.collapse(true);
    towerUI.show(slot);
    actions.layout();
    world.focusTower(slot);
    history.replaceState(null, '', slot ? `#/tower/${slot}` : '#/tower');
  },
  closeTower() {
    towerUI.hide();
    actions.layout();
    world.home();
    history.replaceState(null, '', '#/');
  },

  // ── Uy quruvchi ──
  openBuilder(plot, coop = false, startDraft = null) {
    if (store.get().tour) return;
    if (!inCity) actions.enterCity(false);
    if (world.street.active) actions.exitStreet();
    detail.hide();
    towerUI.hide();
    hideSidePanels();
    store.set({ selectedId: null });
    if (innerWidth < 1500 && list.open) list.collapse(true);
    const free = PLOTS.filter((pl) => world.plotEntries.get(pl.id)?.empty || pl.id === world.previewId).map((pl) => pl.id);
    if (!free.length) return toast("Hozir bo'sh uchastka yo'q — biror uyni sotib olib, buzib, o'rniga yangisini qurishingiz mumkin", 'warn');
    const id = typeof plot === 'number' ? plot : plot?.id;
    const room = !!store.get().game?.room;
    builderUI.show(free, id && free.includes(id) ? id : free[0], { coop: coop && room, draft: startDraft });
    actions.layout();
    if (!store.get().user) toast("Uyni qurish uchun tizimga kirishingiz kerak bo'ladi", 'warn');
  },
  builderSync(plotId, draft) {
    net.builder({ plot: plotId, ...draft });
  },
  previewBuild(plotId, draft) {
    if (!plotId) return;
    world.previewPlot(plotId, draft ? { ...draft, kind: 'house' } : null);
  },
  focusPlot: (id) => world.focusPlot(plotById(id)),
  async saveBuild(plotId, draft) {
    const u = store.get().user;
    if (!u) {
      openAuth('login', () => {
        topbar.render();
        actions.saveBuild(plotId, draft).catch((e) => toast(e.message, 'error'));
      });
      throw new Error('Avval tizimga kiring');
    }
    if (store.get().offline) throw new Error("Server bilan aloqa yo'q — saqlab bo'lmaydi");
    const agent = u.role === 'agent' || u.role === 'admin';
    const dealType = agent ? draft.dealType : 'own';
    if (dealType === 'own') {
      // o'yin: qurilish pullik (o'z pulim yoki do'stlar hamyoni)
      try {
        const res = await Game.build({ ...draft, plot: plotId, useRoom: draft.pay === 'room' });
        builderUI.hide();
        world.previewId = null;
        world.previewDraft = null;
        await refreshGame();
        await refreshProperties(res.property._id);
        topbar.flashWallet(false);
        toast(`🏗️ Uy qurildi! Qurilish: ${money(res.cost)}. 10 daqiqadan keyin +40% ga sotish mumkin`);
        actions.select(res.property._id);
        return;
      } catch (e) {
        throw new Error(errMsg(e));
      }
    }
    try {
      const saved = await Properties.create({
        title: draft.title || 'Mening uyim',
        description: `${u.name} tomonidan Sensey City quruvchisida qurilgan uy.`,
        kind: 'house',
        style: draft.style,
        floors: draft.floors,
        area: draft.area,
        bedrooms: draft.bedrooms,
        bathrooms: draft.bathrooms,
        garage: draft.garage,
        pool: draft.pool,
        plot: plotId,
        dealType,
        price: dealType === 'own' ? 0 : draft.price,
        district: dealType === 'own' ? 'Shaxsiy uylar' : 'Yangi qurilish',
        address: `${plotId}-uchastka`,
        yearBuilt: new Date().getFullYear(),
        features: draft.pool ? ['Basseyn', "O'zi qurgan"] : ["O'zi qurgan"],
      });
      builderUI.hide();
      world.previewId = null;
      world.previewDraft = null;
      await reload();
      toast('Uyingiz qurildi! Endi ichiga kirib, mebellarni joylashtiring.');
      actions.select(saved._id);
    } catch (e) {
      throw new Error(errMsg(e));
    }
  },
  closeBuilder(goHome = true) {
    builderUI.hide();
    if (world.previewId) world.previewPlot(world.previewId, null);
    world.previewId = null;
    world.ring.visible = false;
    actions.layout();
    if (goHome) world.home();
  },

  // ── Sensey Futbol (menyudan, telefondan yoki Sensey Arena eshigidan) ──
  openFootball() {
    if (store.get().tour) return;
    if (!inCity) actions.enterCity(false);
    detail.hide();
    football.open();
  },

  // ── Ko'chada yurish va mashina ──
  enterStreet() {
    if (store.get().tour) return;
    if (!inCity) actions.enterCity(false);
    if (builderUI.open) actions.closeBuilder(false);
    detail.hide();
    towerUI.hide();
    hideSidePanels();
    store.set({ selectedId: null });
    list.collapse(true);
    world.setViewShift(0);
    if (!world.street.active) world.enterStreet();
  },
  exitStreet() {
    world.street.exit();
    actions.layout();
  },
  streetCar: () => world.street.summonCar(),
  streetJob: (kind) => world.street.jobs.toggle(kind),
  streetRace: () => world.street.race.toggle(),
  /** Hamyondan: ishni boshlash (ko'chaga chiqib) */
  startJob(kind) {
    if (store.get().tour) return;
    actions.enterStreet();
    if (!world.street.active) return;
    if (kind === 'race') world.street.race.start();
    else world.street.jobs.start(kind);
  },

  // ── O'yin: hamyon, sotib olish/sotish ──
  api: Game,
  toast: (m, t) => toast(m, t),
  openWallet() {
    if (store.get().tour) return;
    if (!inCity) actions.enterCity(false);
    if (world.street.active) actions.exitStreet();
    if (builderUI.open) actions.closeBuilder(false);
    detail.hide();
    towerUI.hide();
    friendsUI.hide();
    store.set({ selectedId: null });
    if (innerWidth < 1500 && list.open) list.collapse(true);
    walletUI.show();
    actions.layout();
    refreshGame();
  },
  closeWallet() {
    walletUI.hide();
    actions.layout();
  },
  openFriends() {
    if (store.get().tour) return;
    if (!inCity) actions.enterCity(false);
    if (world.street.active) actions.exitStreet();
    if (builderUI.open) actions.closeBuilder(false);
    detail.hide();
    towerUI.hide();
    walletUI.hide();
    store.set({ selectedId: null });
    if (innerWidth < 1500 && list.open) list.collapse(true);
    friendsUI.show();
    actions.layout();
    refreshGame();
  },
  closeFriends() {
    friendsUI.hide();
    actions.layout();
  },
  async buy(p, useRoom = false) {
    const s = store.get();
    if (!s.user) return openAuth('register', () => topbar.render());
    if (s.offline || String(p._id).startsWith('demo')) return toast("Server bilan aloqa yo'q — sotib olib bo'lmaydi", 'warn');
    const ok = await confirmBox({
      title: `«${p.title}» ni sotib olasizmi?`,
      text: `Narxi: ${money(p.price)}\nTo'lov: ${useRoom ? `do'stlar hamyonidan (${money(s.game?.room?.fund)})` : `o'z pulingizdan (${money(s.game?.balance)})`}${useRoom ? "\nMulk xona a'zolariga hissasiga qarab bo'linadi." : ''}`,
      ok: `Sotib olish — ${money(p.price)}`,
    });
    if (!ok) return;
    try {
      const res = await Game.buy(p._id, useRoom);
      topbar.flashWallet(false);
      toast(`🔑 Tabriklaymiz! «${p.title}» endi ${useRoom ? 'sizlarniki' : 'sizniki'}`);
      await refreshGame();
      await refreshProperties(res.property?._id || p._id);
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  },
  async sell(p, mode, price) {
    try {
      if (mode === 'city') {
        const ok = await confirmBox({ title: 'Shaharga sotish', text: `«${p.title}» shaharga sotiladi. Pul egalariga ulushiga qarab tushadi.`, ok: 'Sotish' });
        if (!ok) return;
        const res = await Game.sell(p._id, 'city');
        topbar.flashWallet(true);
        toast(`💰 Sotildi: ${money(res.payout)} egalariga tushdi`);
      } else {
        if (!(price >= 1000)) return toast('Narxni kiriting', 'warn');
        await Game.sell(p._id, 'market', price);
        toast(`Bozorga qo'yildi: ${money(price)} — xaridor topilsa, pul avtomatik tushadi`);
      }
      await refreshGame();
      await refreshProperties(p._id);
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  },
  async unlist(p) {
    try {
      await Game.unlist(p._id);
      toast('Sotuvdan olindi');
      await refreshProperties(p._id);
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  },
  async demolish(p) {
    const ok = await confirmBox({
      title: 'Uyni buzasizmi?',
      text: `«${p.title}» butunlay buziladi, uchastka bo'shaydi va unga yangi uy qurishingiz mumkin. Pul qaytarilmaydi.`,
      ok: 'Buzish',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await Game.demolish(p._id);
      actions.deselect();
      await refreshProperties();
      await refreshGame();
      toast("Uy buzildi — endi o'rniga yangisini quring");
      actions.openBuilder(res.plot);
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  },

  // ── Do'stlar xonasi ──
  async createRoom(name) {
    const room = await Game.createRoom(name).catch((e) => {
      throw new Error(errMsg(e));
    });
    setRoom(room);
    toast(`Xona yaratildi! ID: ${room.code} — do'stlaringizga yuboring`);
  },
  async joinRoom(code) {
    // "ID: ab 12cd" kabi yozilsa ham — faqat harf va raqamlar
    const c = String(code || '')
      .toUpperCase()
      .replace(/^\s*ID\s*[:\-]?\s*/, '')
      .replace(/[^A-Z0-9]/g, '');
    if (c.length !== 6) throw new Error('Xona ID si 6 ta belgidan iborat (masalan: KX7M2P)');
    const cur = store.get().game?.room;
    if (cur && cur.code === c) throw new Error('Siz allaqachon shu xonadasiz');
    if (cur) {
      // boshqa xonaga o'tish: avval joriy xonadan chiqamiz (ishlatilmagan hissa qaytadi)
      const ok = await confirmBox({ title: `${c} xonasiga o'tasizmi?`, text: `«${cur.name}» xonasidan chiqasiz — umumiy hamyondagi ishlatilmagan hissangiz qaytariladi.`, ok: "O'tish" });
      if (!ok) return;
      await Game.leaveRoom().catch((e) => {
        throw new Error(errMsg(e));
      });
      net.leaveRoom();
      world.friends.clear();
    }
    const room = await Game.joinRoom(c).catch(async (e) => {
      if (cur) await refreshGame();
      throw new Error(errMsg(e));
    });
    setRoom(room);
    toast(`«${room.name}» xonasiga qo'shildingiz`);
  },
  async leaveRoom() {
    const ok = await confirmBox({ title: 'Xonadan chiqasizmi?', text: "Umumiy hamyondagi ishlatilmagan hissangiz sizga qaytariladi. Birga olingan mulklardagi ulushingiz saqlanib qoladi.", ok: 'Chiqish', danger: true });
    if (!ok) return;
    try {
      const res = await Game.leaveRoom();
      net.leaveRoom();
      world.friends.clear();
      friendsUI.clearChat();
      await refreshGame();
      toast(res.refund ? `Xonadan chiqdingiz — ${money(res.refund)} qaytarildi` : 'Xonadan chiqdingiz');
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  },
  async contribute(amount) {
    if (!(amount > 0)) throw new Error('Summani kiriting');
    const res = await Game.contribute(amount).catch((e) => {
      throw new Error(errMsg(e));
    });
    const g = store.get().game;
    store.set({ game: { ...g, balance: res.balance, room: res.room } });
    topbar.flashWallet(false);
  },
  chat: (text) => net.chat(text),

  // ── O'yin rejimi va mebel muharriri ──
  gameMode: () => world.setGameMode(true),
  editorToggle(on) {
    const want = on ?? !world.editor.active;
    if (want) world.editor.start();
    else world.editor.stop();
  },
  editorPick: (type) => world.editor.pick(type),
  editorRotate: () => world.editor.rotate(1),
  editorRemove: () => world.editor.remove(),
  editorClear: () => world.editor.clearAll(),
  editorHideDefault: (on) => world.editor.setHideDefault(on),
  async editorSave() {
    const t = store.get().tour;
    if (!t) return;
    if (!store.get().user) return openAuth('login', () => (topbar.render(), actions.editorSave()));
    if (store.get().offline || String(t.id).startsWith('demo')) return toast("Server bilan aloqa yo'q — dizaynni saqlab bo'lmaydi", 'warn');
    try {
      await Designs.save(t.id, world.editor.serialize());
      world.editor.dirty = false;
      world.editor.emit();
      toast('Dizayn saqlandi — keyingi safar ham shunday turadi');
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  },
};

// ─────────────────────────── UI ───────────────────────────
const topbar = header(actions);
const list = listPanel(actions);
const detail = detailPanel(actions);
const tour = tourPanel(actions);
const towerUI = towerPanel(actions);
const builderUI = builderPanel(actions);
const editorUI = editorPanel(actions);
const streetUI = streetPanel(actions);
const walletUI = walletPanel(actions);
const friendsUI = friendsPanel(actions);
const crosshair = h(`<div class="pointer-events-none" style="display:none"><div class="crosshair"></div>
  <div class="fixed left-1/2 -translate-x-1/2 top-6 glass rounded-full px-4 py-2 text-xs text-sand-100/80">🎮 O'yin rejimi · W A S D — yurish · Shift — yugurish · Space — sakrash · <b>Esc</b> — chiqish</div></div>`);
app.append(topbar.el, list.el, list.openBtn, detail.el, towerUI.el, builderUI.el, walletUI.el, friendsUI.el, tour.el, editorUI.el, streetUI.el, crosshair);
list.el.style.display = 'none';
walletUI.hide();
friendsUI.hide();

function hideSidePanels() {
  walletUI.hide();
  friendsUI.hide();
}

// ─────────────────────────── O'yin holati va real vaqt ───────────────────────────
const net = new Net({
  onRoom(room) {
    const g = store.get().game;
    if (g) store.set({ game: { ...g, room } });
  },
  onOnline(ids) {
    const g = store.get().game;
    if (g?.room) store.set({ game: { ...g, room: { ...g.room, online: ids } } });
  },
  onPresence(p) {
    if (p.id !== String(store.get().user?._id)) world.friends.upsert(p);
  },
  onPresenceLeave: (p) => world.friends.remove(p.id),
  onChat(m) {
    friendsUI.addChat(m);
    if (!friendsUI.open && !m.system) toast(`💬 ${m.name.split(' ')[0]}: ${m.text}`);
    else if (!friendsUI.open && m.system) toast(`👥 ${m.text}`);
  },
  onBuilder({ name, draft }) {
    if (!draft || typeof draft !== 'object') return;
    if (builderUI.open && builderUI.coop) return builderUI.applyRemote(Number(draft.plot), draft, name);
    const now = Date.now();
    if (now - (net._builderToast || 0) > 20000) {
      net._builderToast = now;
      toast(`🏗️ ${String(name).split(' ')[0]} uy qurmoqda — «Do'stlar» → «Birga uy qurish» bilan qo'shiling`);
    }
    net._lastDraft = draft;
  },
  onPropertyUpdate() {
    clearTimeout(net._propT);
    net._propT = setTimeout(() => {
      refreshProperties();
      if (store.get().user) refreshGame();
    }, 600);
  },
  onRecord: ({ name, time }) => toast(`🏁 Yangi poyga rekordi: ${String(name).split(' ')[0]} — ${Number(time).toFixed(2)} s`),
  // shahardagi savdolar (botlar uy oldi/sotuvga qo'ydi) — uy ichida bo'lmaganda qisqa xabar
  onActivity: ({ text }) => {
    if (text && !world?.tour) toast(String(text).slice(0, 140));
  },
});

function setRoom(room) {
  const g = store.get().game || { balance: 0, earned: 0, properties: [] };
  store.set({ game: { ...g, room } });
  friendsUI.clearChat();
  net.joinRoom();
}

/** Hamyon, mulklar va xonani serverdan yangilash */
async function refreshGame() {
  const s = store.get();
  if (!s.user || s.offline) return;
  try {
    const g = await Game.me();
    const prevRoom = s.game?.room?._id;
    store.set({ game: g });
    world?.setOutfit(g.outfit); // City Mall'da kiyilgan kiyim
    if (g.room && (!net.inRoom || prevRoom !== g.room._id)) net.joinRoom();
    if (!g.room && net.inRoom) {
      net.leaveRoom();
      world.friends.clear();
    }
  } catch {
    /* tarmoq xatosi — keyingi safar */
  }
}

/** Uylar ro'yxatini yangilash (faqat o'zgargan uyning suratini qayta oladi) */
async function refreshProperties(changedId) {
  if (store.get().offline) return;
  try {
    const props = await Properties.list();
    store.set({ properties: props });
    world.setProperties(props);
    detail.refresh();
    if (builderUI.open && props.some((p) => p.plot === builderUI.plotId)) {
      const coop = builderUI.coop;
      actions.closeBuilder(false);
      toast(coop ? "🏗️ Uy qurildi! Do'stlar bilan birga qurgan uyingiz shaharda" : 'Bu uchastkada boshqa uy qurildi');
    }
    const ids = changedId ? [changedId] : [];
    for (const id of ids) {
      const url = await world.snapshot(id);
      if (url) thumbs.set(id, url);
    }
    list.refreshThumbs();
    detail.refreshThumb();
  } catch {
    /* keyingi safar */
  }
}

// shaharga sotish taymerini ko'rsatish uchun tafsilot panelini vaqti-vaqti bilan yangilaymiz
setInterval(() => {
  const p = detail.current;
  if (p && isMine(p, store.get().user) && holdLeft(p) > 0 && !detail.el.contains(document.activeElement)) detail.refresh();
}, 20000);

const offlineChip = h(`<div class="offline-chip pe absolute left-1/2 -translate-x-1/2 top-[84px] z-20 glass rounded-full px-4 py-2 text-xs text-warn hidden items-center gap-2">
  <span class="w-1.5 h-1.5 rounded-full bg-warn"></span>Server bilan aloqa yo'q — demo ma'lumotlar ko'rsatilmoqda</div>`);
const modelChip = h(`<div class="absolute right-5 bottom-5 z-10 glass rounded-full px-4 py-2 text-[11px] text-sand-100/80 flex items-center gap-2 transition-opacity duration-700">
  <span class="w-3 h-3 rounded-full border-2 border-sand-300 border-t-transparent animate-spin"></span><span data-t>Odamlar va mashinalar yuklanmoqda…</span></div>`);
app.append(offlineChip, modelChip);

store.subscribe((s, patch) => {
  if ('filters' in patch || 'properties' in patch) {
    list.render();
    world?.setFilter(s.filters.deal === 'all' && s.filters.kind === 'all' && !s.filters.search && !s.filters.bedrooms ? null : filteredIds());
  }
  if ('user' in patch) {
    topbar.render();
    list.render();
    detail.refresh();
    onUserChanged();
  }
  if ('game' in patch) {
    topbar.render();
    if (walletUI.open) walletUI.render();
    if (friendsUI.open) friendsUI.render();
    builderUI.refresh();
    if (!detail.el.contains(document.activeElement)) detail.refresh();
    if (s.filters.kind === 'mine') list.render();
  }
  if ('offline' in patch) {
    offlineChip.style.display = s.offline ? 'flex' : 'none';
    if (!s.offline && !net.socket) net.connect();
  }
});

/** Kirish/chiqishda: real vaqt aloqasini yangi token bilan qayta ulash va hamyonni yuklash */
let lastUserId = null;
function onUserChanged() {
  const u = store.get().user;
  const id = u?._id || null;
  if (id === lastUserId) return;
  lastUserId = id;
  world?.life.load(id);
  world?.friends.clear();
  friendsUI.clearChat();
  net.inRoom = false;
  if (!store.get().offline) net.connect();
  if (u) refreshGame();
  else {
    store.set({ game: null });
    world?.setOutfit(''); // chiqib ketdi — o'z ko'rinishiga qaytadi
  }
}

function filteredIds() {
  return list.el.querySelectorAll('[data-id]').length ? [...list.el.querySelectorAll('[data-id]')].map((x) => x.dataset.id) : [];
}

// ─────────────────────────── Ishlar uchun to'lov ───────────────────────────
// Oshxonada har bir taom alohida to'lanadi — so'rovlar ketma-ket yuboriladi; server ishlar orasida qisqa
// tanaffus talab qiladi (429), shunda biroz kutib qayta urinamiz.
const JOB_ICON = { taxi: '🚕', courier: '📦', delivery: '🛵', clean: '🧹', melon: '🍉', fish: '🎣', oshxona: '👨‍🍳' };
function jobLabel(kind, info) {
  if (kind === 'fish') {
    const f = FISH[info.fish];
    return f ? `${f.emoji} ${f.name} tutdingiz!` : '🎣 Baliq tutdingiz!';
  }
  if (kind === 'oshxona') {
    const d = OSH_MENU[info.dish];
    return `${d?.emoji || '🍽'} ${info.table ? `${info.table}-stol · ` : ''}${d?.name || 'Taom'}${info.burnt ? ' (kuygan 😖)' : info.patience > 0.6 ? ' · zo\'r xizmat 😍' : ''}`;
  }
  if (kind === 'delivery') return info.late ? '🛵 Kechikib yetkazildi' : '🛵 Vaqtida yetkazildi!';
  if (kind === 'clean') return info.all ? "🧹 Ko'cha top-toza!" : `🧹 ${info.count} ta axlat terildi`;
  if (kind === 'melon') return `🍉 ${info.count} ta qovun bozorga topshirildi`;
  if (kind === 'mission') return `${MISSIONS[info.id]?.emoji || '🎯'} Missiya bajarildi: ${MISSIONS[info.id]?.name || ''}`;
  return `${JOB_ICON[kind] || '💼'} Ish bajarildi`;
}
const payQ = [];
let paying = false;
async function payJobs() {
  if (paying) return;
  paying = true;
  while (payQ.length) {
    const { kind, info } = payQ[0];
    let tries = 0;
    for (;;) {
      try {
        const res = await Game.work(kind, info);
        const g = store.get().game;
        if (g) store.set({ game: { ...g, balance: res.balance } });
        if (res.reward > 0) {
          topbar.flashWallet(true);
          toast(`${jobLabel(kind, info)} · +${money(res.reward)}${res.fed ? " · to'qlik bonusi 🍽" : ''}`);
        }
        break;
      } catch (e) {
        if (e?.response?.status === 429 && ++tries <= 6) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        toast(errMsg(e), 'error');
        break;
      }
    }
    payQ.shift();
  }
  paying = false;
}

// ─────────────────────────── 3D dunyo ───────────────────────────
let minimap = null; // o'yin xaritasi (ko'chada burchakda turadi)
let touchUI = null; // telefon/planshet uchun sensorli boshqaruv
let marketUI = null; // Sensey Market: aravacha ro'yxati va kassa cheki
let coachUI = null; // birinchi ko'chaga chiqishdagi 3 qadamli yo'riqnoma
let fpsUI = null; // Tab — FPS ko'rsatkichi
let phoneUI = null; // o'yinchining telefoni
let beachUI = null; // plyaj o'yinlari hisobi
let football = null; // Sensey Futbol menyusi va o'yin interfeysi
world = new World(document.getElementById('scene'), pins, {
  onSelect: (p) => actions.select(p._id),
  onHover: () => {},
  onTour: (t) => {
    store.set({ tour: t });
    tour.render(t);
    const hide = !!t;
    for (const el of [topbar.el, list.el, list.openBtn, offlineChip, towerUI.el, builderUI.el, walletUI.el, friendsUI.el]) el.style.visibility = hide ? 'hidden' : '';
  },
  onSelectTower: (slot) => actions.openTower(slot || 0),
  onSelectPlot: (plot) => actions.openBuilder(plot),
  onTourEnter: (t) => {
    world.editor.load(null);
    const offline = store.get().offline || String(t.id).startsWith('demo');
    if (store.get().user && !offline)
      Designs.get(t.id)
        .then((d) => world.tour?.id === t.id && world.editor.load(d))
        .catch(() => {});
  },
  onTourExit: () => {
    if (world.editor.dirty && world.editor.items.length) toast("Dizayn saqlanmadi — keyingi safar «Saqlash» tugmasini bosing", 'warn');
  },
  onEditor: (s) => editorUI.render(s),
  onStreet: (s) => {
    streetUI.render(s);
    touchUI?.render(s);
    marketUI?.render(s);
    coachUI?.render(s);
    phoneUI?.render(s);
    minimap?.setActive(!!s);
    for (const el of [topbar.el, list.el, list.openBtn, offlineChip, walletUI.el, friendsUI.el]) el.style.visibility = s ? 'hidden' : '';
  },
  onToast: (msg) => toast(msg, 'warn'),
  onSubtitle: (s) => streetUI.subtitle(s), // odamlarning gapi
  // joystik (gamepad) ulandi / uzildi
  onPad: (on, name) =>
    toast(on ? `🎮 Joystik ulandi: ${name}. Start — ko'chaga chiqish/qaytish` : '🎮 Joystik uzildi', on ? 'ok' : 'warn'),
  // Start tugmasi: shahar ko'rinishidan ko'chaga chiqish, ko'chadan qaytish
  onPadStart: () => (world.street.active ? actions.exitStreet() : actions.enterStreet()),
  onPresence: (p) => net.presence(p),
  playerId: () => store.get().user?._id || 'guest',
  canCook: (p) => isMine(p, store.get().user), // muzlatkich faqat o'z uyida
  async onRaceFinish(time, place = 1) {
    const s = store.get();
    const medal = ['🥇', '🥈', '🥉'][place - 1] || '🏁';
    if (!s.user || s.offline) return toast(`${medal} ${place}-o'rin · ${time.toFixed(2)} s — pul olish uchun tizimga kiring`, 'warn');
    try {
      const res = await Game.race(time, place);
      store.set({ game: { ...s.game, balance: res.balance } });
      topbar.flashWallet(true);
      toast(`${medal} ${place}-o'rin · ${time.toFixed(2)} s${res.record ? ' — YANGI TRASSA REKORDI!' : ''} · +${money(res.reward)}`);
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  },
  onJobDone(kind, info = {}) {
    if (typeof info === 'number') info = { distance: info };
    const s = store.get();
    if (!s.user || s.offline) {
      const est = jobReward(kind, info);
      return toast(`${jobLabel(kind, info)}${est > 0 ? ` · ~${money(est)}` : ''} — pul olish uchun tizimga kiring`, 'warn');
    }
    payQ.push({ kind, info });
    payJobs();
  },
  // ─── shahar hayoti: jarimalar, avtomoyka, City Mall, uy oshxonasi ───
  async onFine(kind, info = {}) {
    const s = store.get();
    const title =
      kind === 'speed' ? `📸 Radar: ${info.speed} km/soat` : kind === 'redlight' ? "🚦 Qizil chiroqdan o'tdingiz" : '💥 Mashinani urib ketdingiz';
    const sub = kind === 'speed' ? `Tezlik cheklovi ${info.limit} km/soat` : kind === 'redlight' ? "Svetofor kamerasi qayd etdi" : `Zarba tezligi ${info.speed} km/soat`;
    if (kind !== 'crash') screenFlash();
    if (!s.user || s.offline) return fineBanner(title, `${sub} · mehmon rejimi (yechilmadi)`, fineAmount(kind, info));
    try {
      const res = await Game.fine(kind, info.speed, info.limit);
      store.set({ game: { ...store.get().game, balance: res.balance } });
      topbar.flashWallet(false);
      fineBanner(title, sub, res.charged);
    } catch (e) {
      if (e?.response?.status !== 429) toast(errMsg(e), 'error');
    }
  },
  // Sensey Go taksi: o'tirganda yo'l haqi to'lanadi (mehmon — bepul). Natija: true yoki xato matni
  async onTaxiPay(meters) {
    const s = store.get();
    if (!s.user || s.offline) return true;
    try {
      const res = await Game.taxi(meters);
      store.set({ game: { ...store.get().game, balance: res.balance } });
      topbar.flashWallet(false);
      return true;
    } catch (e) {
      return errMsg(e);
    }
  },
  // SENSEY BOATS kioski: o'z qayig'i (bepul), ijara yoki sotib olish → qayiq pirs yonida suvga tushadi
  onArena() {
    arenaDialog(world.arena.fest, (mode) => (mode === 'fest' ? world.arena.enter() : mode === 'watch' ? football.watch() : football.open()));
  },
  onFootball: () => football.open(), // qishloqdagi mini futbol maydoni
  // plyaj o'yinlari: tanlash oynasi, hisob, natija va mukofot
  onBeachGames: (only) => beachDialog(only, (g, d) => world.beachGames.start(g, d)),
  onBeach: (s) => beachUI?.render(s),
  onBeachEnd(r) {
    const diff = localStorage.getItem('uys-beach-diff') || 'easy';
    world.releaseInput?.();
    beachResult(r, gameReward('beach', r), () => world.beachGames.start(r.game, diff));
  },
  onBoatShop() {
    const s = store.get();
    const guest = !s.user || s.offline;
    boatDialog({ owned: s.game?.boats || [], guest, balance: s.game?.balance }, async (id, mode) => {
      if (guest || mode === 'own') {
        world.boats.launch(id, false);
        return true;
      }
      try {
        const res = await Game.boat(id, mode);
        store.set({ game: { ...store.get().game, ...res } });
        topbar.flashWallet(false);
        if (mode === 'buy') toast(`🎉 Tabriklaymiz! Endi bu qayiq sizniki — SENSEY BOATS kioskida istalgan payt bepul minasiz`, 'success');
        world.boats.launch(id, mode === 'rent');
        return true;
      } catch (e) {
        return errMsg(e);
      }
    });
  },
  onService(car) {
    const s = store.get();
    const guest = !s.user || s.offline;
    serviceDialog({ dirt: car.dirt || 0, dmg: car.dmg || 0, guest, balance: s.game?.balance }, async (kind) => {
      if (guest) {
        world.street.serviceDone(kind);
        return true;
      }
      try {
        const res = await Game.service(kind, car.dmg || 0);
        store.set({ game: { ...store.get().game, balance: res.balance } });
        topbar.flashWallet(false);
        world.street.serviceDone(kind);
        return true;
      } catch (e) {
        return errMsg(e);
      }
    });
  },
  // Sensey Market kassasi: chek va to'lov (xarid uydagi muzlatkichga tushadi). Natija: true — to'landi
  onMarketPay({ items }) {
    const s = store.get();
    const guest = !s.user || s.offline;
    world.releaseInput?.();
    const list = items.map(({ id, qty }) => ({ id, qty, ...FOODS[id] }));
    const total = list.reduce((n, it) => n + it.price * it.qty, 0);
    return receiptDialog({ items: list, total, guest, balance: s.game?.balance ?? null }, async () => {
      try {
        const res = await Game.shop(items);
        store.set({ game: { ...store.get().game, ...res } });
        topbar.flashWallet(false);
        return true;
      } catch (e) {
        return errMsg(e);
      }
    });
  },
  onShop(section) {
    const s = store.get();
    const guest = !s.user || s.offline;
    shopDialog({ section, game: s.game, guest }, {
      async buy(items) {
        try {
          const res = await Game.shop(items);
          store.set({ game: { ...store.get().game, ...res } });
          topbar.flashWallet(false);
          toast(section === 'food' ? `🛒 Xarid muzlatkichingizga qo'shildi · −${money(res.total)}` : `🛍 Yangi kiyim shkafingizda · −${money(res.total)}`);
          return true;
        } catch (e) {
          return errMsg(e);
        }
      },
      async wear(id) {
        try {
          const res = await Game.wear(id);
          store.set({ game: { ...store.get().game, ...res } });
          world.setOutfit(res.outfit);
          toast(id ? '👕 Kiyim almashtirildi' : '👕 Asl kiyimingizga qaytdingiz');
          return true;
        } catch (e) {
          toast(errMsg(e), 'error');
          return false;
        }
      },
    });
  },
  onKitchen() {
    const s = store.get();
    const guest = !s.user || s.offline;
    kitchenDialog({ game: s.game, guest }, {
      async cook(id, r) {
        try {
          const res = await Game.cook(id);
          store.set({ game: { ...store.get().game, ...res } });
          world.cookAnim(r);
          return res;
        } catch (e) {
          return errMsg(e);
        }
      },
      async eat(id) {
        try {
          const res = await Game.eat(id);
          store.set({ game: { ...store.get().game, ...res } });
          world.life.eat(Math.min(70, (res.minutes || 8) * 3)); // uyda pishirilgan taom — to'qlik
          return res;
        } catch (e) {
          return errMsg(e);
        }
      },
    });
  },
  // ─── haydash simulyatori: AZS (Sensey Oil) ───
  onFuel(car, zone) {
    const s = store.get();
    const guest = !s.user || s.offline;
    fuelDialog({ liters: car.fuel ?? 0, guest, balance: s.game?.balance, ev: zone === 'ev' }, async (liters) => {
      if (guest) {
        world.street.refuel(liters);
        return true;
      }
      try {
        const res = await Game.fuel(liters);
        store.set({ game: { ...store.get().game, balance: res.balance } });
        topbar.flashWallet(false);
        world.street.refuel(liters);
        return true;
      } catch (e) {
        return errMsg(e);
      }
    });
  },
  // Avtobus yoki metro yo'l haqi. Natija: true — to'landi (mehmon rejimida bepul), false — to'lanmadi
  async onFare(kind) {
    const s = store.get();
    if (!s.user || s.offline) return true;
    try {
      const res = await Game.fare(kind);
      store.set({ game: { ...store.get().game, balance: res.balance } });
      topbar.flashWallet(false);
      return true;
    } catch (e) {
      toast(errMsg(e), 'error');
      return false;
    }
  },
  // ─── hayot simulyatori: Sensey Oshxonadan ovqat olib ketish ───
  onMeal() {
    const s = store.get();
    const guest = !s.user || s.offline;
    mealDialog({ guest, balance: s.game?.balance, life: world.life.state() }, async (id) => {
      const f = MEALS[id];
      const d = OSH_MENU[id];
      if (guest) {
        world.life.eat(f.food, f.energy || 0);
        toast(`${d.emoji} ${d.name} — yoqimli ishtaha!`);
        return true;
      }
      try {
        const res = await Game.meal(id);
        store.set({ game: { ...store.get().game, balance: res.balance, fedUntil: res.fedUntil } });
        topbar.flashWallet(false);
        world.life.eat(f.food, f.energy || 0);
        toast(`${d.emoji} ${d.name} — yoqimli ishtaha! · −${money(res.price)} · to'q yurish bonusi 🍽`);
        return true;
      } catch (e) {
        return errMsg(e);
      }
    });
  },
  onLockChange: (locked) => (crosshair.style.display = locked ? '' : 'none'),
  onExitRequest: () => actions.exitTour(),
  onProgress: (p) => updateModelChip(p),
});
window.uyshahar = world; // konsoldan sinash uchun
minimap = new Minimap(world);
app.append(minimap.el);
world.life.load(store.get().user?._id || null);
touchUI = touchControls(world);
if (touchUI.el) app.append(touchUI.el);
marketUI = marketHud({ removeLast: () => world.market.removeLast() });
app.append(marketUI.el);
coachUI = coachPanel(world);
app.append(coachUI.el);
fpsUI = fpsMeter(world.engine); // Tab — FPS
document.body.append(fpsUI.el);
// telefon (P yoki 📱): Sensey Go taksi, hamyon, qayiqlar, sozlamalar
phoneUI = phoneUIFactory(world, {
  fps: fpsUI,
  toast,
  toggleSound: () => world.street.toggleSound(),
  openFootball: () => actions.openFootball(),
  openJobs: () => streetUI.el.querySelector('[data-jobs]')?.click(),
});
document.body.append(phoneUI.el);
beachUI = beachHud(); // plyaj o'yinlari hisobi
document.body.append(beachUI.el);
football = footballUI(world, { toast, reward: (info) => gameReward('football', info) });

/** Futbol va plyaj o'yinlari mukofoti: serverdan olinadi (mehmonga - faqat eslatma). Natija: { sum } yoki { text } */
async function gameReward(job, info) {
    const s = store.get();
    if (!s.user || s.offline) return { text: `Mukofot (~${money(jobReward(job, info))}) olish uchun tizimga kiring` };
    try {
      const res = await Game.work(job, info);
      if (s.game) store.set({ game: { ...store.get().game, balance: res.balance } });
      topbar.flashWallet(true);
      return { sum: res.reward };
    } catch (e) {
      return { text: e?.response?.status === 429 ? '' : errMsg(e) };
    }
}

function updateModelChip(p = progress) {
  if (p.total && p.loaded >= p.total) {
    modelChip.style.opacity = '0';
    setTimeout(() => (modelChip.style.display = 'none'), 800);
    setTimeout(snapAll, 1500);
  } else if (p.total) modelChip.querySelector('[data-t]').textContent = `Odamlar va mashinalar yuklanmoqda… ${p.loaded}/${p.total}`;
}

// Bir vaqtda faqat bitta suratga olish aylanmasi: bir necha joydan chaqirilsa — tugagach yana bir marta
// (avval 3–4 aylanma parallel ketib, har kadrda qo'shimcha render bo'lardi — telefonda qotishga sabab)
let snapping = false;
let snapAgain = false;
async function snapAll() {
  if (snapping) {
    snapAgain = true;
    return;
  }
  snapping = true;
  try {
    // biznes minoralaridagi kvartiralar uchun har bir binodan 3 ta surat (pastki/o'rta/yuqori qavatlar) — 200+ surat olmaslik uchun
    const shared = new Map();
    for (const p of store.get().properties) {
      if (p.kind === 'apartment' && p.slot) {
        const key = `${p.slot}:${Math.min(2, Math.floor((p.towerFloor / (p.levels || 30)) * 3))}`;
        if (!shared.has(key)) shared.set(key, await world.snapshot(p._id));
        if (shared.get(key)) thumbs.set(p._id, shared.get(key));
        continue;
      }
      const url = await world.snapshot(p._id);
      if (url) thumbs.set(p._id, url);
    }
    list.refreshThumbs();
    detail.refreshThumb();
  } finally {
    snapping = false;
  }
  if (snapAgain) {
    snapAgain = false;
    setTimeout(snapAll, 300);
  }
}

async function reload() {
  try {
    const props = await Properties.list();
    store.set({ properties: props, offline: false });
  } catch {
    store.set({ properties: store.get().properties.length ? store.get().properties : demo, offline: true });
  }
  world.setProperties(store.get().properties);
  setTimeout(snapAll, 400);
}

async function start() {
  boot.set(0.3);
  // Bepul serverlar uxlab qolsa ~1 daqiqada uyg'onadi: 5 soniyadan ko'p kutmaymiz,
  // demo bilan boshlaymiz va server javob berishi bilan haqiqiy ma'lumotlarga o'tamiz
  const apiCall = loadFromApi();
  let props = await Promise.race([apiCall, new Promise((r) => setTimeout(() => r(undefined), 5000))]);
  if (props) store.set({ offline: false });
  else {
    props = demo;
    store.set({ offline: true });
    apiCall.then((real) => real && switchToLive(real));
  }
  store.set({ properties: props });
  boot.set(0.7);
  world.setProperties(props);
  const savedTime = localStorage.getItem('uys-time') || 'golden';
  world.engine.setTime(savedTime, true);
  topbar.setTime(world.engine.timeOfDay);
  world.engine.setWeather(localStorage.getItem('uys-weather') || 'clear', true);
  topbar.setWeather(world.engine.weather);
  streetUI.setEnv(world.engine.weather, world.engine.timeOfDay);
  topbar.render();
  boot.set(1);

  // foydalanuvchi sessiyasi
  if (!store.get().offline) restoreSession();

  // statistikalar
  const stats = store.get().offline
    ? { total: props.length, available: props.filter((p) => p.status === 'available').length, avgPrice: avg(props) }
    : await Stats.get().catch(() => ({ total: props.length, available: props.length, avgPrice: avg(props) }));

  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      boot.done();
      const m = location.hash.match(/^#\/uy\/([^/]+)(\/tur)?/);
      if (m && props.find((p) => p._id === m[1])) {
        actions.enterCity(false);
        actions.select(m[1]).then(() => m[2] && setTimeout(() => actions.enterTour(m[1]), 2600));
      } else if (/^#\/tower(\/\d+)?$/.test(location.hash)) {
        actions.openTower(Number(location.hash.split('/')[2]) || 0);
      } else if (!inCity) {
        introUI = intro(actions);
        introUI.stats(stats);
        app.appendChild(introUI.el);
        world.intro();
      }
      setTimeout(snapAll, 2500);
    })
  );
}

function avg(list) {
  const s = list.filter((p) => p.dealType === 'sale');
  return s.length ? s.reduce((a, p) => a + p.price, 0) / s.length : 0;
}

/** Serverdan uylar ro'yxati: uyg'onayotgan serverni kutib, 3 marta urinadi. Muvaffaqiyatsiz bo'lsa — null */
async function loadFromApi() {
  for (let i = 0; i < 3; i++) {
    try {
      return await Properties.list(undefined, { timeout: 75000 });
    } catch (e) {
      console.warn('API javob bermadi:', errMsg(e));
      if (e?.response?.status === 404) return null; // server umuman yo'q (masalan, statik hosting)
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
  return null;
}

function restoreSession() {
  if (!localStorage.getItem(TOKEN_KEY)) return;
  Auth.me()
    .then(({ user }) => store.set({ user, favorites: new Set((user.favorites || []).map(String)) }))
    .catch((e) => e?.response?.status === 401 && localStorage.removeItem(TOKEN_KEY));
}

/** Demo rejimdan haqiqiy ma'lumotlarga o'tish (server kech uyg'onganda) */
function switchToLive(real) {
  const s = store.get();
  const prev = s.properties.find((p) => p._id === s.selectedId);
  store.set({ properties: real, offline: false });
  world.setProperties(real);
  restoreSession();
  toast('Server ulandi — haqiqiy e\'lonlar yuklandi');
  if (prev) {
    const match = real.find((p) => (prev.plot && p.plot === prev.plot) || (prev.towerFloor && p.towerFloor === prev.towerFloor && (p.slot || 0) === (prev.slot || 0)));
    if (match) actions.select(match._id);
    else actions.deselect();
  }
  setTimeout(snapAll, 800);
}

start();
