import './style.css';
import { World } from './three/world.js';
import { progress } from './three/assets.js';
import { store } from './store.js';
import { Auth, Favorites, Properties, Stats, TOKEN_KEY, errMsg } from './api.js';
import { detailPanel, header, intro, listPanel, thumbs, tourPanel } from './ui/panels.js';
import { openAuth, openCabinet, openHow, openInquiry } from './ui/forms.js';
import { loader, toast } from './ui/components.js';
import { h } from './utils.js';
import demo from './demo.json';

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
    const right = detail.current ? 428 : 0;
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
};

// ─────────────────────────── UI ───────────────────────────
const topbar = header(actions);
const list = listPanel(actions);
const detail = detailPanel(actions);
const tour = tourPanel(actions);
app.append(topbar.el, list.el, list.openBtn, detail.el, tour.el);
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
    for (const el of [topbar.el, list.el, list.openBtn, offlineChip]) el.style.visibility = hide ? 'hidden' : '';
  },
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
  let props;
  try {
    props = await Properties.list();
    store.set({ offline: false });
  } catch (e) {
    console.warn('API ishlamayapti, demo maʼlumotlar:', errMsg(e));
    props = demo;
    store.set({ offline: true });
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
  if (localStorage.getItem(TOKEN_KEY) && !store.get().offline) {
    Auth.me()
      .then(({ user }) => store.set({ user, favorites: new Set((user.favorites || []).map(String)) }))
      .catch(() => localStorage.removeItem(TOKEN_KEY));
  }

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
      } else {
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

start();
