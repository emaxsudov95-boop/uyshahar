import './style.css';
import { World } from './three/world.js';
import { progress } from './three/assets.js';
import { store } from './store.js';
import { Auth, Designs, Favorites, Properties, Stats, TOKEN_KEY, errMsg } from './api.js';
import { detailPanel, header, intro, listPanel, thumbs, tourPanel } from './ui/panels.js';
import { builderPanel, editorPanel, streetPanel, towerPanel } from './ui/game.js';
import { openAuth, openCabinet, openHow, openInquiry } from './ui/forms.js';
import { loader, toast } from './ui/components.js';
import { h } from './utils.js';
import { PLOTS, plotById } from './three/layout.js';
import demoBase from './demo.json';
import { extraApartments, extraHouses } from '../../backend/seed/extra.js';

// Server ishlamaganda ko'rsatiladigan demo ma'lumotlar (backend'dagi boshlang'ich ma'lumotlar bilan bir xil)
const demo = [
  ...demoBase,
  ...extraHouses().map((p) => ({ _id: 'demo-h' + p.plot, views: 0, ...p })),
  ...extraApartments(demoBase.filter((p) => p.kind === 'apartment').map((p) => p.towerFloor)).map((p) => ({ _id: 'demo-a' + p.towerFloor, views: 0, ...p })),
];

const app = document.getElementById('app');
const boot = loader();
const pins = h('<div id="pins" class="absolute inset-0 overflow-hidden"></div>');
app.appendChild(pins);
document.body.appendChild(h('<div id="fade"></div>'));

let world;
let introUI;
let inCity = false;

// ─────────────────────────── Amallar ───────────────────────────
const actions = {
  async select(id) {
    let p = store.get().properties.find((x) => x._id === id);
    if (!p) return;
    if (store.get().tour) await world.exitTour();
    if (!inCity) actions.enterCity();
    if (builderUI.open) actions.closeBuilder(false);
    towerUI.hide();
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
    const right = detail.current ? 428 : towerUI?.open ? 428 : builderUI?.open ? 400 : 0;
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
  },
  setQuality: (q) => world.setQuality(q),
  home() {
    if (store.get().tour) return actions.exitTour();
    actions.deselect();
  },
  nav(name) {
    if (name === 'how') return openHow();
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
    if (showList) list.collapse(false);
  },

  // ── Sensey Tower ──
  openTower() {
    if (!inCity) actions.enterCity(false);
    if (builderUI.open) actions.closeBuilder(false);
    detail.hide();
    store.set({ selectedId: null });
    if (innerWidth < 1500 && list.open) list.collapse(true);
    towerUI.show();
    actions.layout();
    world.focusTower();
    history.replaceState(null, '', '#/tower');
  },
  closeTower() {
    towerUI.hide();
    actions.layout();
    world.home();
    history.replaceState(null, '', '#/');
  },

  // ── Uy quruvchi ──
  openBuilder(plot) {
    if (store.get().tour) return;
    if (!inCity) actions.enterCity(false);
    detail.hide();
    towerUI.hide();
    store.set({ selectedId: null });
    if (innerWidth < 1500 && list.open) list.collapse(true);
    const free = PLOTS.filter((pl) => world.plotEntries.get(pl.id)?.empty || pl.id === world.previewId).map((pl) => pl.id);
    if (!free.length) return toast("Hozir bo'sh uchastka yo'q", 'warn');
    builderUI.show(free, plot?.id && free.includes(plot.id) ? plot.id : free[0]);
    actions.layout();
    if (!store.get().user) toast("Uyni saqlash uchun tizimga kirishingiz kerak bo'ladi", 'warn');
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
    try {
      const saved = await Properties.create({
        title: draft.title || 'Mening uyim',
        description: `${u.name} tomonidan UyShahar quruvchisida qurilgan uy.`,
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

  // ── Ko'chada yurish va mashina ──
  enterStreet() {
    if (store.get().tour) return;
    if (!inCity) actions.enterCity(false);
    if (builderUI.open) actions.closeBuilder(false);
    detail.hide();
    towerUI.hide();
    list.collapse(true);
    world.setViewShift(0);
    world.enterStreet();
  },
  exitStreet() {
    world.street.exit();
    actions.layout();
  },
  streetCar: () => world.street.summonCar(),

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
const crosshair = h(`<div class="pointer-events-none" style="display:none"><div class="crosshair"></div>
  <div class="fixed left-1/2 -translate-x-1/2 top-6 glass rounded-full px-4 py-2 text-xs text-sand-100/80">🎮 O'yin rejimi · W A S D — yurish · Shift — yugurish · Space — sakrash · <b>Esc</b> — chiqish</div></div>`);
app.append(topbar.el, list.el, list.openBtn, detail.el, towerUI.el, builderUI.el, tour.el, editorUI.el, streetUI.el, crosshair);
list.el.style.display = 'none';

const offlineChip = h(`<div class="pe absolute left-1/2 -translate-x-1/2 top-[84px] z-20 glass rounded-full px-4 py-2 text-xs text-warn hidden items-center gap-2">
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
  }
  if ('offline' in patch) offlineChip.style.display = s.offline ? 'flex' : 'none';
});

function filteredIds() {
  return list.el.querySelectorAll('[data-id]').length ? [...list.el.querySelectorAll('[data-id]')].map((x) => x.dataset.id) : [];
}

// ─────────────────────────── 3D dunyo ───────────────────────────
world = new World(document.getElementById('scene'), pins, {
  onSelect: (p) => actions.select(p._id),
  onHover: () => {},
  onTour: (t) => {
    store.set({ tour: t });
    tour.render(t);
    const hide = !!t;
    for (const el of [topbar.el, list.el, list.openBtn, offlineChip, towerUI.el, builderUI.el]) el.style.visibility = hide ? 'hidden' : '';
  },
  onSelectTower: () => actions.openTower(),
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
    for (const el of [topbar.el, list.el, list.openBtn, offlineChip]) el.style.visibility = s ? 'hidden' : '';
  },
  onToast: (msg) => toast(msg, 'warn'),
  onLockChange: (locked) => (crosshair.style.display = locked ? '' : 'none'),
  onExitRequest: () => actions.exitTour(),
  onProgress: (p) => updateModelChip(p),
});
window.uyshahar = world; // konsoldan sinash uchun

function updateModelChip(p = progress) {
  if (p.total && p.loaded >= p.total) {
    modelChip.style.opacity = '0';
    setTimeout(() => (modelChip.style.display = 'none'), 800);
    setTimeout(snapAll, 1500);
  } else if (p.total) modelChip.querySelector('[data-t]').textContent = `Odamlar va mashinalar yuklanmoqda… ${p.loaded}/${p.total}`;
}

async function snapAll() {
  for (const p of store.get().properties) {
    const url = await world.snapshot(p._id);
    if (url) thumbs.set(p._id, url);
  }
  list.refreshThumbs();
  detail.refreshThumb();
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
  topbar.setTime(savedTime);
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
      } else if (location.hash === '#/tower') {
        actions.openTower();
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
    const match = real.find((p) => (prev.plot && p.plot === prev.plot) || (prev.towerFloor && p.towerFloor === prev.towerFloor));
    if (match) actions.select(match._id);
    else actions.deselect();
  }
  setTimeout(snapAll, 800);
}

start();
