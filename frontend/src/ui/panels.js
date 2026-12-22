// Asosiy panellar: sarlavha, uylar ro'yxati, uy tafsilotlari, interyer turi paneli, kirish ekrani
import { store, filtered } from '../store.js';
import { ICONS, STATUS, STYLE_NAMES, esc, fmtPrice, h, isMine, money, placeLabel, towerName } from '../utils.js';
import { citySalePrice, holdLeft, quickLimit } from '../../../backend/game/rules.js';
import { installApp, onInstallChange } from './install.js';
import { IS_TOUCH } from '../device.js';
import { TIME_LIST, WEATHER_LIST, icon } from './icons3d.js';

const GRADIENTS = {
  modern: 'linear-gradient(135deg,#d9cdb8,#8a7a63)',
  classic: 'linear-gradient(135deg,#9b5a43,#4a2a20)',
  dark: 'linear-gradient(135deg,#4a4c52,#16171a)',
  mediterranean: 'linear-gradient(135deg,#ead7b3,#b4865a)',
  tower: 'linear-gradient(135deg,#5d6f80,#1d2833)',
};

export const thumbs = new Map(); // property id -> dataURL (3D'dan olingan surat)

function thumbStyle(p) {
  const url = thumbs.get(p._id);
  return url ? `background:url(${url}) center/cover` : `background:${GRADIENTS[p.style] || GRADIENTS.modern}`;
}

function statusBadge(p) {
  const s = STATUS[p.status] || STATUS.available;
  return `<span class="inline-flex items-center gap-1.5 ${s.color}"><span class="w-1.5 h-1.5 rounded-full ${s.dot}"></span>${s.label(p)}</span>`;
}

// ─────────────────────────── Sarlavha ───────────────────────────
export function header(actions) {
  const el = h(`<header class="absolute top-0 inset-x-0 flex items-center justify-between gap-4 px-5 py-4 z-20">
    <button data-home class="pe flex items-center gap-3 group">
      <img src="${import.meta.env.BASE_URL}icons/icon-128.png" alt="Sensey City" class="w-11 h-11 rounded-xl ring-1 ring-white/10 transition-transform group-hover:scale-105" />
      <div class="brand-text text-left leading-none">
        <div class="brand-word">SENSEY <span>CITY</span></div>
        <div class="text-[9px] tracking-[0.34em] text-mute uppercase mt-1.5">3D shahar · uy · o'yin</div>
      </div>
    </button>
    <div class="pe topbar flex items-center gap-1 p-1.5 rounded-full">
      <div class="relative" data-menu-wrap>
        <button data-menu class="topbar-btn" aria-haspopup="true" aria-expanded="false" title="Menyu">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="w-4 h-4"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg>
          <span class="hidden sm:inline">Menyu</span>
          <span data-menu-dot class="hidden w-2 h-2 rounded-full bg-ok shadow-[0_0_0_3px_rgba(127,200,160,.25)]"></span>
          <svg data-chev viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-3.5 h-3.5 opacity-60 transition-transform duration-300"><path d="m6 9 6 6 6-6"/></svg>
        </button>
        <div data-dropdown class="menu-drop" role="menu">
          <div class="menu-sec">Sahifalar</div>
          <button class="menu-item" data-nav="city"><span class="menu-ic">🏙️</span><span><b>Shaharcha</b><small>3D shahar xaritasi</small></span></button>
          <button class="menu-item" data-nav="list"><span class="menu-ic">📋</span><span><b>Uylar ro'yxati</b><small>Filtr, qidiruv, narxlar</small></span></button>
          <button class="menu-item" data-go="towers"><span class="menu-ic">🏢</span><span><b>Osmono'par binolar</b><small>Har bir qavat — alohida kvartira</small></span></button>
          <div class="menu-sep"></div>
          <div class="menu-sec">O'yin</div>
          <button class="menu-item" data-go="street"><span class="menu-ic">🚶</span><span><b>Ko'chaga chiqish</b><small>Piyoda yurish, mashina haydash</small></span></button>
          <button class="menu-item" data-go="football"><span class="menu-ic">⚽</span><span><b>Sensey Futbol</b><small>Jahon chempionati, 38 jamoa</small></span><span class="menu-badge">YANGI</span></button>
          <button class="menu-item" data-go="friends"><span class="menu-ic">👥</span><span><b>Do'stlar</b><small>Xona, umumiy hamyon, chat</small></span><span data-online class="menu-badge hidden"></span></button>
          <button class="menu-item" data-go="work"><span class="menu-ic">💼</span><span><b>Ishlash va poyga</b><small>Oshxona, yetkazish, baliq ovi, reyting</small></span></button>
          <div class="menu-sep"></div>
          <div class="menu-sec">Ko'rinish</div>
          <div class="px-3 pb-1">
            <div class="wx-row" data-weathers>
              ${WEATHER_LIST.map(([k, n]) => `<button data-weather="${k}" class="wx-btn" title="${n}" aria-label="${n}">${icon(k)}</button>`).join('')}
              <span class="dock-div"></span>
              ${TIME_LIST.map(([k, n]) => `<button data-time="${k}" class="wx-btn" title="${n}" aria-label="${n}">${icon(k)}</button>`).join('')}
            </div>
            <div class="text-[11px] text-mute mt-3 mb-1.5">Grafika sifati</div>
            <div class="seg" data-quality>
              <button data-q="high"><span>Yuqori</span></button>
              <button data-q="medium"><span>O'rtacha</span></button>
              <button data-q="low"><span>Tez</span></button>
            </div>
          </div>
          <div class="menu-sep"></div>
          <button class="menu-item" data-install><span class="menu-ic">📲</span><span><b>${IS_TOUCH ? "Telefonga o'rnatish" : "Kompyuterga o'rnatish"}</b><small>${IS_TOUCH ? 'Bosh ekranda Sensey City belgisi' : 'Ish stolida Sensey City belgisi'}</small></span></button>
          <button class="menu-item" data-nav="how"><span class="menu-ic">❓</span><span><b>Qanday ishlaydi?</b><small>Qisqa qo'llanma</small></span></button>
        </div>
      </div>
      <span class="topbar-div"></span>
      <button data-install-btn class="topbar-btn hidden" title="Sensey City'ni kompyuterga ilova sifatida o'rnatish">📲<span class="hidden lg:inline">O'rnatish</span></button>
      <button data-wallet class="topbar-btn tabular-nums" title="Hamyon: mulklarim, ish, poyga va reyting"><span class="text-base leading-none">💰</span><span data-balance class="font-bold">$100,000</span></button>
      <button data-user class="topbar-btn" title="Kabinet">${ICONS.user}<span data-user-label class="max-w-[110px] truncate">Kirish</span></button>
      <button data-build class="topbar-btn hidden md:inline-flex">${ICONS.home}<span>Uy qurish</span></button>
      <button data-add class="topbar-btn topbar-primary hidden" data-agent-only>${ICONS.plus}<span>E'lon</span></button>
    </div>
  </header>`);
  const wrap = el.querySelector('[data-menu-wrap]');
  const menuBtn = el.querySelector('[data-menu]');
  const setMenu = (open) => {
    wrap.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
  };
  menuBtn.onclick = (e) => {
    e.stopPropagation();
    setMenu(!wrap.classList.contains('open'));
  };
  document.addEventListener('pointerdown', (e) => !wrap.contains(e.target) && setMenu(false));
  document.addEventListener('keydown', (e) => e.key === 'Escape' && setMenu(false));
  const pick = (fn) => () => {
    setMenu(false);
    fn();
  };
  el.querySelector('[data-home]').onclick = () => actions.home();
  // kun vaqti va sifat — menyu ochiq qoladi (tanlovni darhol ko'rish uchun)
  el.querySelectorAll('[data-time]').forEach((b) => (b.onclick = () => actions.setTime(b.dataset.time)));
  el.querySelectorAll('[data-weather]').forEach((b) => (b.onclick = () => actions.setWeather(b.dataset.weather)));
  const setQ = (v) => el.querySelectorAll('[data-q]').forEach((b) => b.classList.toggle('on', b.dataset.q === v));
  setQ(localStorage.getItem('uys-quality') || 'high');
  addEventListener('uys-quality', (e) => setQ(e.detail)); // avtomatik tanlangan yoki pasaytirilgan sifat
  el.querySelectorAll('[data-q]').forEach(
    (b) =>
      (b.onclick = () => {
        setQ(b.dataset.q);
        actions.setQuality(b.dataset.q);
      })
  );
  el.querySelector('[data-user]').onclick = () => (store.get().user ? actions.openCabinet() : actions.openAuth('login'));
  el.querySelector('[data-add]').onclick = () => actions.openCabinet('add');
  el.querySelector('[data-build]').onclick = () => actions.openBuilder();
  el.querySelector('[data-wallet]').onclick = () => actions.openWallet();
  el.querySelector('[data-go="street"]').onclick = pick(() => actions.enterStreet());
  el.querySelector('[data-go="football"]').onclick = pick(() => actions.openFootball());
  el.querySelector('[data-go="friends"]').onclick = pick(() => actions.openFriends());
  el.querySelector('[data-go="work"]').onclick = pick(() => actions.openWallet());
  el.querySelector('[data-go="towers"]').onclick = pick(() => actions.openTower(7));
  el.querySelectorAll('[data-nav]').forEach((b) => (b.onclick = pick(() => actions.nav(b.dataset.nav))));
  el.querySelector('[data-install]').onclick = pick(() => installApp());
  const instBtn = el.querySelector('[data-install-btn]');
  instBtn.onclick = () => installApp();
  onInstallChange((can) => instBtn.classList.toggle('hidden', !can)); // brauzer o'rnatishga tayyor bo'lsa — tugma ko'rinadi

  const api = {
    el,
    setTime(name) {
      el.querySelectorAll('[data-time]').forEach((b) => b.classList.toggle('on', b.dataset.time === name));
    },
    setWeather(name) {
      el.querySelectorAll('[data-weather]').forEach((b) => b.classList.toggle('on', b.dataset.weather === name));
    },
    setNav(name) {
      el.querySelectorAll('[data-nav]').forEach((b) => b.classList.toggle('on', b.dataset.nav === name));
    },
    render() {
      const s = store.get();
      const u = s.user;
      el.querySelector('[data-user-label]').textContent = u ? u.name.split(' ')[0] : 'Kirish';
      el.querySelector('[data-balance]').textContent = u && s.game ? money(s.game.balance) : '$100,000';
      const add = el.querySelector('[data-add]');
      const agent = u && (u.role === 'agent' || u.role === 'admin');
      add.classList.toggle('hidden', !agent);
      add.classList.toggle('sm:inline-flex', !!agent);
      const on = el.querySelector('[data-online]');
      const room = s.game?.room;
      const n = room ? (room.online || []).length : 0;
      on.textContent = room ? `${n}/${room.members.length} onlayn` : '';
      on.classList.toggle('hidden', !room);
      el.querySelector('[data-menu-dot]').classList.toggle('hidden', !(room && n > 1));
    },
    /** Hamyon raqamini "sakratish" (pul tushganda) */
    flashWallet(up = true) {
      const b = el.querySelector('[data-wallet]');
      b.classList.remove('flash-up', 'flash-down');
      void b.offsetWidth;
      b.classList.add(up ? 'flash-up' : 'flash-down');
    },
  };
  return api;
}

// ─────────────────────────── Uylar ro'yxati ───────────────────────────
export function listPanel(actions) {
  const el = h(`<aside class="pe absolute left-5 top-[88px] bottom-5 w-[372px] glass rounded-3xl flex flex-col overflow-hidden z-10 transition-all duration-500">
    <div class="p-5 pb-3 shrink-0">
      <div class="flex items-end justify-between">
        <h2 class="font-serif text-[32px] leading-none">Uylar</h2>
        <div class="flex items-center gap-2">
          <span class="text-xs text-mute" data-count></span>
          <button data-collapse class="w-8 h-8 rounded-full btn-ghost flex items-center justify-center" title="Yig'ish">${ICONS.arrowL}</button>
        </div>
      </div>
      <label class="mt-4 relative block">
        <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-mute">${ICONS.search}</span>
        <input data-search class="field !pl-10" placeholder="Nomi, tuman yoki ko'cha…" />
      </label>
      <div class="mt-3 flex flex-wrap gap-1.5" data-chips>
        <button class="chip" data-deal="all">Hammasi</button>
        <button class="chip" data-deal="sale">Sotuv</button>
        <button class="chip" data-deal="rent">Ijara</button>
        <span class="w-px bg-white/10 mx-0.5"></span>
        <button class="chip" data-kind="house">Uylar</button>
        <button class="chip" data-kind="apartment">Kvartiralar</button>
        <button class="chip" data-kind="building">Binolar</button>
        <button class="chip" data-kind="village">Qishloq</button>
        <button class="chip" data-kind="pool">Basseynli</button>
        <button class="chip" data-kind="mine">🔑 Mening mulkim</button>
      </div>
      <div class="mt-3 grid grid-cols-2 gap-2">
        <select data-sort class="field !py-2 !text-xs">
          <option value="default">Saralash: shahar bo'yicha</option>
          <option value="price_asc">Narx: arzonidan</option>
          <option value="price_desc">Narx: qimmatidan</option>
          <option value="area_desc">Maydon: kattasidan</option>
        </select>
        <select data-beds class="field !py-2 !text-xs">
          <option value="">Yotoqxona: istalgan</option>
          <option value="2">2+ yotoqxona</option>
          <option value="3">3+ yotoqxona</option>
          <option value="4">4+ yotoqxona</option>
          <option value="5">5+ yotoqxona</option>
        </select>
      </div>
    </div>
    <div data-cards class="flex-1 overflow-y-auto scroll-thin px-3 pb-3 space-y-1.5"></div>
  </aside>`);
  const openBtn = h(`<button class="pe absolute left-5 top-[88px] z-10 glass rounded-full pl-3 pr-4 py-2.5 text-sm font-semibold hidden items-center gap-2">${ICONS.list} Uylar ro'yxati</button>`);

  const setFilter = (patch) => {
    store.set({ filters: { ...store.get().filters, ...patch } });
  };
  el.querySelector('[data-search]').oninput = (e) => setFilter({ search: e.target.value });
  el.querySelectorAll('[data-deal]').forEach((b) => (b.onclick = () => setFilter({ deal: b.dataset.deal })));
  el.querySelectorAll('[data-kind]').forEach((b) => (b.onclick = () => setFilter({ kind: store.get().filters.kind === b.dataset.kind ? 'all' : b.dataset.kind })));
  el.querySelector('[data-sort]').onchange = (e) => setFilter({ sort: e.target.value });
  el.querySelector('[data-beds]').onchange = (e) => setFilter({ bedrooms: e.target.value });
  let collapsed = false;
  const collapse = (on) => {
    collapsed = on;
    el.style.transform = on ? 'translateX(-110%)' : '';
    el.style.opacity = on ? '0' : '';
    el.style.pointerEvents = on ? 'none' : '';
    openBtn.style.display = on ? 'flex' : 'none';
    actions.layout?.();
  };
  el.querySelector('[data-collapse]').onclick = () => collapse(true);
  openBtn.onclick = () => collapse(false);

  const cards = el.querySelector('[data-cards]');
  const api = {
    el,
    openBtn,
    collapse,
    get open() {
      return !collapsed && el.style.display !== 'none';
    },
    render() {
      const s = store.get();
      const list = filtered();
      el.querySelector('[data-count]').textContent = `${list.length} ta e'lon`;
      el.querySelectorAll('[data-deal]').forEach((b) => b.classList.toggle('active', s.filters.deal === b.dataset.deal));
      el.querySelectorAll('[data-kind]').forEach((b) => b.classList.toggle('active', s.filters.kind === b.dataset.kind));
      cards.innerHTML = '';
      if (!list.length) {
        cards.innerHTML = `<div class="text-center text-mute text-sm py-12">Mos uy topilmadi.<br>Filtrlarni o'zgartirib ko'ring.</div>`;
        return;
      }
      for (const p of list) {
        const fav = s.favorites.has(p._id);
        const card = h(`<button data-id="${p._id}" class="w-full text-left rounded-2xl p-2.5 flex gap-3 transition border hover:bg-white/[.04] ${s.selectedId === p._id ? 'bg-white/[.06] border-sand-300/30' : 'border-transparent'}">
          <div class="thumb w-[104px] h-[84px] rounded-xl shrink-0 relative overflow-hidden" style="${thumbStyle(p)}">
            <span class="absolute left-1.5 top-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-black/55">${placeLabel(p)}</span>
            ${fav ? `<span class="absolute right-1.5 top-1.5 text-bad">${ICONS.heartFill}</span>` : ''}
            ${isMine(p, s.user) ? `<span class="absolute left-1.5 bottom-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-sand-100 text-ink">🔑 Meniki</span>` : ''}
          </div>
          <div class="min-w-0 flex-1 py-0.5">
            <div class="text-[11px] text-mute flex items-center gap-1.5">${statusBadge(p)}<span>· ${STYLE_NAMES[p.style] || ''}</span></div>
            <div class="font-semibold truncate text-[14.5px] mt-0.5">${esc(p.title)}</div>
            <div class="font-serif text-[22px] leading-tight text-sand-100">${fmtPrice(p).replace('text-base', 'text-xs')}</div>
            <div class="flex gap-3 text-[11px] text-mute mt-0.5">
              <span class="flex items-center gap-1">${ICONS.bed}${p.bedrooms}</span>
              <span class="flex items-center gap-1">${ICONS.bath}${p.bathrooms}</span>
              <span class="flex items-center gap-1">${ICONS.area}${p.area} m²</span>
            </div>
          </div>
        </button>`);
        card.onclick = () => actions.select(p._id);
        card.onmouseenter = () => actions.hover?.(p._id);
        card.onmouseleave = () => actions.hover?.(null);
        cards.appendChild(card);
      }
    },
    refreshThumbs() {
      for (const c of cards.querySelectorAll('[data-id]')) {
        const p = store.get().properties.find((x) => x._id === c.dataset.id);
        if (p) c.querySelector('.thumb').style.cssText = thumbStyle(p);
      }
    },
    scrollTo(id) {
      cards.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    },
  };
  return api;
}

// ─────────────────────────── O'yin: sotib olish / sotish bloki ───────────────────────────
function economyBlock(p, s) {
  const u = s.user;
  const owners = p.holders || [];
  const mine = isMine(p, u);
  const forSale = p.dealType === 'sale' && p.status === 'available';
  const isHouse = (p.kind || 'house') === 'house';
  const ownersHtml = owners.length
    ? `<div class="text-xs text-mute mt-2">Egalari: ${owners
        .map((o) => `<b class="text-sand-100">${esc(o.name)}</b>${owners.length > 1 ? ` <span class="opacity-70">${Math.round((o.share ?? 1) * 100)}%</span>` : ''}`)
        .join(', ')}</div>`
    : '';
  let body = '';
  if (s.offline) body = forSale || mine ? `<div class="text-xs text-mute">Sotib olish va sotish uchun server ulanishi kerak.</div>` : '';
  else if (!u)
    body = forSale
      ? `<button data-buy class="btn btn-primary w-full">Sotib olish — ${money(p.price)}</button><div class="text-[11px] text-mute mt-1.5">Ro'yxatdan o'tgan har bir o'yinchiga $100,000 beriladi</div>`
      : '';
  else if (mine) {
    const left = holdLeft(p);
    const city = citySalePrice(p);
    const bonus = p.buildCost && p.paidPrice === p.buildCost ? 40 : 12;
    body = `
      <div class="grid grid-cols-2 gap-2">
        <button data-sell-city class="btn btn-primary !text-[12.5px]" ${left > 0 ? 'disabled' : ''}>Shaharga sotish<br>${money(city)}</button>
        ${forSale ? `<button data-unlist class="btn btn-ghost !text-[12.5px]">Sotuvdan olish</button>` : `<button data-sell-market class="btn btn-ghost !text-[12.5px]">Bozorga qo'yish<br><span class="text-mute">o'z narxingizda</span></button>`}
      </div>
      <div class="text-[11px] text-mute mt-1.5">${left > 0 ? `Shaharga sotish ${Math.ceil(left)} daqiqadan keyin ochiladi · ` : ''}Shahar +${bonus}% foyda bilan sotib oladi</div>
      <div data-market-form class="hidden mt-2 gap-2"><input data-market-price type="number" min="1000" step="1000" class="field !py-2" value="${Math.round((city * 1.3) / 1000) * 1000}"/><button data-market-ok class="btn btn-primary !py-2">Qo'yish</button></div>
      ${!forSale ? `<div class="text-[11px] text-mute mt-1.5">Bozorda ${money(quickLimit(p))} gacha narxda qo'ysangiz, 5 daqiqa ichida xaridor topiladi</div>` : ''}
      ${forSale ? `<div class="text-[11px] text-ok mt-1.5">Bozorda ${money(p.price)} ga sotuvda — ${p.price <= quickLimit(p) ? '5 daqiqa ichida xaridor topiladi, pul egalariga tushadi' : `qimmat: ${money(quickLimit(p))} gacha tushirsangiz, 5 daqiqada sotiladi`}</div>` : ''}
      ${isHouse && owners.length === 1 ? `<button data-demolish class="mt-2 text-[11px] text-bad/80 hover:text-bad underline-offset-2 hover:underline">Uyni buzish — uchastka bo'shaydi, yangisini qurasiz</button>` : ''}`;
  } else if (forSale) {
    const room = s.game?.room;
    const bal = s.game?.balance ?? 0;
    body = `
      <button data-buy class="btn btn-primary w-full">Sotib olish — ${money(p.price)}</button>
      ${room ? `<button data-buy-room class="btn btn-ghost w-full mt-2">👥 Do'stlar hamyonidan · ${money(room.fund)}</button>` : `<div class="text-[11px] text-mute mt-1.5">Pul yetmasa — «Do'stlar» xonasida birga pul yig'ing</div>`}
      ${bal < p.price ? `<div class="text-[11px] text-warn mt-1.5">Sizda ${money(bal)} bor — yana ${money(p.price - bal)} kerak. Sensey Oshxonada, taksida yoki boshqa ishlarda pul ishlang!</div>` : ''}`;
  } else if (owners.length) body = `<div class="text-xs text-mute">Bu mulk hozir sotuvda emas.</div>`;
  if (!body && !ownersHtml) return '';
  return `<div class="mt-4 rounded-2xl bg-white/[.04] border ${mine ? 'border-sand-300/30' : 'border-white/5'} p-3.5">
    <div class="text-[11px] uppercase tracking-[0.2em] text-sand-300 mb-2">${mine ? '🔑 Sizning mulkingiz' : "O'yin · bozor"}</div>
    ${body}${ownersHtml}</div>`;
}

// ─────────────────────────── Uy tafsilotlari ───────────────────────────
export function detailPanel(actions) {
  const el = h(`<aside class="pe absolute right-5 top-[88px] bottom-5 w-[408px] max-w-[calc(100vw-2.5rem)] glass rounded-3xl overflow-hidden flex flex-col z-10 transition-all duration-500" style="transform:translateX(115%);opacity:0"></aside>`);
  let current = null;
  const api = {
    el,
    show(p) {
      current = p;
      const s = store.get();
      const fav = s.favorites.has(p._id);
      const isHouse = (p.kind || 'house') === 'house';
      const isBld = p.kind === 'building';
      const stat = (icon, val, label) =>
        `<div class="rounded-2xl bg-white/[.04] border border-white/5 p-3"><div class="text-sand-300">${icon}</div><div class="font-semibold mt-1.5 text-[15px]">${val}</div><div class="text-[10.5px] text-mute uppercase tracking-wider mt-0.5">${label}</div></div>`;
      el.innerHTML = `
        <div class="relative h-[210px] shrink-0">
          <div data-hero class="absolute inset-0" style="${thumbStyle(p)}"></div>
          <div class="absolute inset-0 bg-gradient-to-t from-[#0e1014] via-transparent to-black/20"></div>
          <button data-close class="absolute right-4 top-4 w-9 h-9 rounded-full glass flex items-center justify-center">${ICONS.close}</button>
          ${p.kind === 'apartment' ? `<button data-tower class="absolute left-4 top-4 glass rounded-full px-3.5 py-2 text-xs font-semibold flex items-center gap-1">${ICONS.arrowL} ${esc(towerName(p.slot))}</button>` : ''}
          <button data-fav class="absolute right-15 top-4 w-9 h-9 rounded-full glass flex items-center justify-center ${fav ? 'text-bad' : ''}" title="Sevimlilarga">${fav ? ICONS.heartFill : ICONS.heart}</button>
          <div class="absolute left-5 bottom-4 flex items-center gap-2 text-xs font-semibold">
            <span class="glass rounded-full px-3 py-1.5">${statusBadge(p)}</span>
            <span class="glass rounded-full px-3 py-1.5 flex items-center gap-1.5 text-mute">${ICONS.eye}${p.views || 0}</span>
          </div>
        </div>
        <div class="flex-1 overflow-y-auto scroll-thin px-6 pt-4 pb-6">
          <div class="text-[11px] uppercase tracking-[0.22em] text-mute">${STYLE_NAMES[p.style] || ''} · ${esc(p.district)}</div>
          <h2 class="font-serif text-[34px] leading-[1.05] mt-1.5">${esc(p.title)}</h2>
          <div class="text-sm text-mute mt-1.5">${esc(p.address)}</div>
          <div class="font-serif text-[40px] leading-none mt-5">${fmtPrice(p)}</div>
          ${economyBlock(p, s)}
          <div class="grid grid-cols-3 gap-2 mt-5">
            ${stat(ICONS.area, `${p.area} m²`, 'Maydon')}
            ${stat(ICONS.bed, p.bedrooms, 'Yotoqxona')}
            ${stat(ICONS.bath, p.bathrooms, 'Hammom')}
            ${stat(ICONS.floors, isHouse ? `${p.floors} qavat` : isBld ? `${p.levels} qavat` : `${p.towerFloor}-qavat`, isHouse || isBld ? 'Qavatlar' : 'Joylashuv')}
            ${stat(ICONS.car, p.garage ? `${p.garage} joy` : "Yo'q", isHouse ? 'Garaj' : 'Avtoturargoh')}
            ${stat(ICONS.pool, p.pool ? 'Bor' : "Yo'q", 'Basseyn')}
          </div>
          <p class="text-[14px] leading-relaxed text-sand-100/80 mt-5">${esc(p.description)}</p>
          <div class="flex flex-wrap gap-1.5 mt-4">${(p.features || []).map((f) => `<span class="chip !cursor-default">${esc(f)}</span>`).join('')}</div>
          <div class="mt-5 text-xs text-mute grid grid-cols-2 gap-y-1.5">
            ${p.landArea ? `<span>Yer maydoni</span><span class="text-sand-100 text-right">${p.landArea} m²</span>` : ''}
            <span>Qurilgan yili</span><span class="text-sand-100 text-right">${p.yearBuilt || '—'}</span>
            <span>Bitim turi</span><span class="text-sand-100 text-right">${p.dealType === 'rent' ? 'Ijara' : 'Sotuv'}</span>
          </div>
          <div class="mt-5 rounded-2xl bg-white/[.04] border border-white/5 p-3.5 flex items-center gap-3">
            <div class="w-11 h-11 rounded-full bg-sand-200 text-ink font-bold flex items-center justify-center">${esc((p.agent?.name || 'U').split(' ').map((x) => x[0]).join('').slice(0, 2))}</div>
            <div class="flex-1 min-w-0"><div class="font-semibold text-sm">${esc(p.agent?.name || 'Sensey City')}</div><div class="text-xs text-mute">Ko'chmas mulk agenti</div></div>
            <a href="tel:${esc((p.agent?.phone || '').replace(/\s/g, ''))}" class="btn btn-ghost !px-3 !py-2 text-xs">${ICONS.phone}${esc(p.agent?.phone || '')}</a>
          </div>
        </div>
        <div class="p-4 border-t border-white/5 grid grid-cols-2 gap-2 shrink-0">
          <button data-tour class="btn btn-primary col-span-2 !py-3 !text-[14px]">${ICONS.cube} Ichkariga kirish — 3D tur</button>
          ${isHouse && p.garage ? `<button data-garage class="btn btn-ghost">${ICONS.garage}<span>Garajni ochish</span></button>` : ''}
          <button data-inquiry class="btn btn-ghost ${isHouse && p.garage ? '' : 'col-span-2'}" ${p.status === 'sold' || p.dealType === 'own' ? 'disabled' : ''}>${p.dealType === 'own' ? 'Shaxsiy uy' : p.status === 'sold' ? 'Sotilgan' : "Ko'rishga yozilish"}</button>
        </div>`;
      el.querySelector('[data-close]').onclick = () => actions.deselect();
      el.querySelector('[data-fav]').onclick = () => actions.toggleFav(p._id);
      el.querySelector('[data-tour]').onclick = () => actions.enterTour(p._id);
      el.querySelector('[data-inquiry]').onclick = () => actions.openInquiry(p);
      el.querySelector('[data-tower]')?.addEventListener('click', () => actions.openTower(p.slot || 0));
      // o'yin: sotib olish / sotish
      const on = (sel, fn) => el.querySelector(sel)?.addEventListener('click', fn);
      on('[data-buy]', () => actions.buy(p, false));
      on('[data-buy-room]', () => actions.buy(p, true));
      on('[data-sell-city]', () => actions.sell(p, 'city'));
      on('[data-unlist]', () => actions.unlist(p));
      on('[data-demolish]', () => actions.demolish(p));
      on('[data-sell-market]', () => {
        const f = el.querySelector('[data-market-form]');
        f.classList.toggle('hidden');
        f.classList.toggle('flex');
        f.querySelector('input').focus();
      });
      on('[data-market-ok]', () => actions.sell(p, 'market', Number(el.querySelector('[data-market-price]').value)));
      const g = el.querySelector('[data-garage]');
      if (g)
        g.onclick = () => {
          const open = actions.toggleGarage(p._id);
          g.querySelector('span').textContent = open ? 'Garajni yopish' : 'Garajni ochish';
        };
      el.style.transform = '';
      el.style.opacity = '1';
    },
    hide() {
      current = null;
      el.style.transform = 'translateX(115%)';
      el.style.opacity = '0';
    },
    refresh() {
      if (current) {
        const p = store.get().properties.find((x) => x._id === current._id);
        if (p) api.show(p);
      }
    },
    refreshThumb() {
      if (current) {
        const hero = el.querySelector('[data-hero]');
        if (hero) hero.style.cssText = thumbStyle(current);
      }
    },
    get current() {
      return current;
    },
  };
  return api;
}

// ─────────────────────────── Interyer turi paneli ───────────────────────────
export function tourPanel(actions) {
  const el = h(`<div class="absolute inset-0 z-20 pointer-events-none" style="display:none">
    <div class="pe absolute left-5 top-5 glass rounded-full pl-2 pr-5 py-2 flex items-center gap-3">
      <button data-exit class="w-9 h-9 rounded-full btn-ghost flex items-center justify-center" title="Shaharga qaytish">${ICONS.arrowL}</button>
      <div class="leading-tight"><div data-title class="font-semibold text-sm"></div><div data-price class="text-xs text-sand-300"></div></div>
    </div>
    <div class="absolute right-5 top-6 text-[11px] text-sand-100/70 glass rounded-full px-4 py-2 hidden md:block" data-hint></div>
    <button data-lprompt class="pe absolute left-1/2 -translate-x-1/2 bottom-[150px] glass rounded-full pl-2 pr-5 py-2 flex items-center gap-3 text-sm hover:bg-white/10 transition" style="display:none">
      <span class="w-8 h-8 rounded-full bg-sand-100 text-ink font-bold flex items-center justify-center">E</span>
      <span>Lift tugmasini bosish — chaqirish</span>
    </button>
    <button data-kprompt class="pe absolute left-1/2 -translate-x-1/2 bottom-[150px] glass rounded-full pl-2 pr-5 py-2 flex items-center gap-3 text-sm hover:bg-white/10 transition" style="display:none">
      <span class="w-8 h-8 rounded-full bg-sand-100 text-ink font-bold flex items-center justify-center">E</span>
      <span>Muzlatkichni ochish — ovqat olish va pishirish</span>
    </button>
    <button data-sleep class="pe absolute left-1/2 -translate-x-1/2 bottom-[150px] glass rounded-full pl-2 pr-5 py-2 flex items-center gap-3 text-sm hover:bg-white/10 transition" style="display:none">
      <span class="w-8 h-8 rounded-full bg-sand-100 text-ink font-bold flex items-center justify-center">😴</span>
      <span>Uxlash — energiyani tiklash ⚡</span>
    </button>
    <div data-cabin class="pe absolute right-6 top-1/2 -translate-y-1/2 w-[230px] rounded-[26px] p-4 lift-panel" style="display:none">
      <div class="flex items-center justify-between mb-3">
        <div class="text-[10px] uppercase tracking-[0.25em] text-sand-300">Elyor Tower</div>
        <div data-cabfloor class="lift-screen">1</div>
      </div>
      <div class="text-xs text-sand-100/80 mb-2">Qavatni tanlang</div>
      <div data-cabgrid class="grid grid-cols-4 gap-2 max-h-[46vh] overflow-y-auto scroll-thin pr-1"></div>
      <div class="flex gap-2 mt-3">
        <button data-cabopen class="lift-key flex-1 !w-auto !rounded-xl text-[11px]">◀▶ Ochish</button>
        <button data-cabclose class="lift-key flex-1 !w-auto !rounded-xl text-[11px]">▶◀ Yopish</button>
      </div>
      <div class="text-[10px] text-mute mt-2 leading-snug">Yashil nuqta — sotuvda. Tugmani bosing — lift yuradi.</div>
    </div>
    <div class="tour-bar pe absolute left-1/2 -translate-x-1/2 bottom-5 w-[min(1240px,calc(100vw-2.5rem))] glass rounded-[22px] p-3 flex flex-wrap xl:flex-nowrap items-center gap-x-4 gap-y-2">
      <div class="tour-info pl-3 min-w-[190px] flex-1 xl:flex-none">
        <div data-room class="font-serif text-[30px] leading-none"></div>
        <div data-sub class="text-[11px] uppercase tracking-[0.2em] text-mute mt-1.5"></div>
      </div>
      <div class="order-last xl:order-none w-full xl:w-auto xl:flex-1 min-w-0 flex items-center gap-2">
        <button data-prev class="w-9 h-9 shrink-0 rounded-full btn-ghost flex items-center justify-center">${ICONS.arrowL}</button>
        <div data-rooms class="flex-1 min-w-0 flex gap-1.5 overflow-x-auto scroll-thin py-1"></div>
        <button data-next class="w-9 h-9 shrink-0 rounded-full btn-ghost flex items-center justify-center">${ICONS.arrowR}</button>
      </div>
      <div class="tour-btns flex items-center gap-1.5 shrink-0 flex-wrap">
        <div data-floors class="flex gap-1"></div>
        <button data-light class="btn btn-ghost !py-2.5" title="Svet tugmasi (L)">💡 <span>Svet</span></button>
        <div class="relative">
          <button data-lift class="btn btn-ghost !py-2.5" title="Boshqa qavatga lift bilan">🛗 <span>Lift</span></button>
          <div data-liftbox class="absolute bottom-full mb-3 right-0 w-[min(340px,calc(100vw-2rem))] glass rounded-2xl p-3" style="display:none">
            <div class="flex items-center justify-between mb-2"><div class="text-xs font-semibold">🛗 Lift — qavatni tanlang</div><button data-liftclose class="text-mute text-xs px-2">✕</button></div>
            <div data-liftfloors class="grid grid-cols-7 gap-1.5 max-h-[260px] overflow-y-auto scroll-thin pr-1"></div>
            <div class="text-[10px] text-mute mt-2">Yashil — sotuvda, kulrang — sotilgan/band</div>
          </div>
        </div>
        <button data-game class="btn btn-ghost !py-2.5" title="Sichqoncha qulflanadi: sudramasdan aylantiring, W A S D bilan yuring">🎮 <span>O'yin rejimi</span></button>
        <button data-design class="btn btn-ghost !py-2.5">🛋️ <span>Dizayn</span></button>
        <button data-doll class="btn btn-ghost !py-2.5">${ICONS.cube}<span>3D reja</span></button>
        <button data-garage class="btn btn-ghost !py-2.5">${ICONS.garage}<span>Garaj</span></button>
        <button data-close class="btn btn-primary !py-2.5">${ICONS.close} Chiqish</button>
      </div>
    </div>
  </div>`);
  el.querySelector('[data-exit]').onclick = () => actions.exitTour();
  el.querySelector('[data-close]').onclick = () => actions.exitTour();
  el.querySelector('[data-doll]').onclick = () => actions.dollhouse();
  el.querySelector('[data-prev]').onclick = () => actions.nextRoom(-1);
  el.querySelector('[data-next]').onclick = () => actions.nextRoom(1);
  el.querySelector('[data-garage]').onclick = () => {
    const open = actions.toggleGarage();
    el.querySelector('[data-garage] span').textContent = open ? 'Garajni yopish' : 'Garaj';
  };
  el.querySelector('[data-game]').onclick = () => actions.gameMode();
  el.querySelector('[data-design]').onclick = () => actions.editorToggle();
  el.querySelector('[data-light]').onclick = () => actions.toggleLight();
  const liftBox = el.querySelector('[data-liftbox]');
  el.querySelector('[data-liftclose]').onclick = () => (liftBox.style.display = 'none');
  let cur = null;
  el.querySelector('[data-lift]').onclick = () => {
    if (!cur) return;
    // xususiy uy — ikkinchi qavatga chiqish/tushish
    if (cur.property.kind !== 'apartment') return actions.liftFloor();
    if (liftBox.style.display !== 'none') return (liftBox.style.display = 'none');
    const grid = el.querySelector('[data-liftfloors]');
    grid.innerHTML = '';
    for (const u of actions.liftUnits()) {
      const here = u._id === cur.id;
      const free = u.status === 'available';
      const b = h(`<button class="chip !px-0 !py-2 justify-center text-[12px] ${here ? 'active' : ''}" title="${u.towerFloor}-qavat · ${esc(u.title)}"><span class="w-1.5 h-1.5 rounded-full ${free ? 'bg-ok' : 'bg-sand-300/40'}"></span>${u.towerFloor}</button>`);
      b.onclick = () => {
        liftBox.style.display = 'none';
        if (!here) actions.liftTo(u._id);
      };
      grid.appendChild(b);
    }
    liftBox.style.display = '';
  };

  // Lift chaqirish tugmasi va kabina ichidagi qavat paneli
  const lPrompt = el.querySelector('[data-lprompt]');
  const cabin = el.querySelector('[data-cabin]');
  lPrompt.onclick = () => actions.liftCall();
  const kPrompt = el.querySelector('[data-kprompt]');
  kPrompt.onclick = () => actions.openKitchen?.();
  const sPrompt = el.querySelector('[data-sleep]');
  sPrompt.onclick = () => actions.sleep?.();
  el.querySelector('[data-cabopen]').onclick = () => actions.liftCall();
  el.querySelector('[data-cabclose]').onclick = () => actions.liftCloseDoors();
  let cabFor = null;
  const buildCabin = (t) => {
    const grid = el.querySelector('[data-cabgrid]');
    grid.innerHTML = '';
    for (const u of actions.liftUnits()) {
      const here = u._id === t.id;
      const free = u.status === 'available';
      const b = h(`<button class="lift-key ${here ? 'on' : ''}" title="${u.towerFloor}-qavat · ${esc(u.title)}">${u.towerFloor}<i class="${free ? 'free' : ''}"></i></button>`);
      b.onclick = () => {
        if (here) return actions.liftCall();
        b.classList.add('on');
        actions.liftTo(u._id);
      };
      grid.appendChild(b);
    }
    el.querySelector('[data-cabfloor]').textContent = t.property.towerFloor || 1;
    setTimeout(() => grid.querySelector('.on')?.scrollIntoView({ block: 'center' }), 30);
  };

  return {
    el,
    render(t) {
      if (!t) {
        el.style.display = 'none';
        cabFor = null;
        return;
      }
      el.style.display = '';
      if (cur?.id !== t.id) liftBox.style.display = 'none';
      lPrompt.style.display = t.liftNear && t.mode === 'room' ? '' : 'none';
      kPrompt.style.display = t.kitchenNear && !t.liftNear ? '' : 'none';
      sPrompt.style.display = t.bedroom && t.mine && !t.kitchenNear && !t.liftNear ? '' : 'none';
      const showCab = !!t.liftInside && t.mode === 'room';
      cabin.style.display = showCab ? '' : 'none';
      if (showCab && cabFor !== t.id) buildCabin(t);
      cabFor = showCab ? t.id : null;
      cur = t;
      const p = t.property;
      el.querySelector('[data-title]').textContent = p.title;
      el.querySelector('[data-price]').innerHTML = fmtPrice(p).replace('text-base', 'text-[10px]');
      const room = t.rooms.find((r) => r.id === t.room);
      el.querySelector('[data-room]').textContent = room ? room.name : '3D reja';
      el.querySelector('[data-sub]').textContent = room
        ? `${room.type === 'garage' ? 'Garaj' : `${room.floor + 1}-qavat`} · ${(room.x2 - room.x1) * (room.z2 - room.z1) > 0 ? Math.round((room.x2 - room.x1) * (room.z2 - room.z1)) + ' m²' : ''}`
        : `${t.floors > 1 ? `${t.floor + 1}-qavat · ` : ''}xonani tanlang`;
      el.querySelector('[data-hint]').textContent =
        t.mode === 'room'
          ? 'W A S D — yurish · Shift — yugurish · L — svet · E — lift · sichqonchani suring — qarash · 🎮 yoki ikki marta bosish — o\'yin rejimi'
          : 'Xonani bosing yoki pastdan tanlang · aylantirish uchun torting · W A S D — surish';
      el.querySelector('[data-game]').style.display = t.mode === 'room' ? '' : 'none';
      const rooms = el.querySelector('[data-rooms]');
      rooms.innerHTML = '';
      for (const r of t.rooms) {
        const b = h(`<button class="room-chip chip shrink-0 !py-2 !px-3.5 ${r.id === t.room ? 'active' : ''}">${esc(r.name)}${t.floors > 1 && r.type !== 'garage' ? `<span class="opacity-50 text-[10px]">${r.floor + 1}</span>` : ''}</button>`);
        b.onclick = () => actions.goRoom(r.id);
        rooms.appendChild(b);
        if (r.id === t.room) setTimeout(() => b.scrollIntoView({ inline: 'center', behavior: 'smooth', block: 'nearest' }), 50);
      }
      const floors = el.querySelector('[data-floors]');
      floors.innerHTML = '';
      if (t.floors > 1 && t.mode === 'dollhouse') {
        for (let f = 0; f < t.floors; f++) {
          const b = h(`<button class="chip !py-2 ${f === t.floor ? 'active' : ''}">${f + 1}-qavat</button>`);
          b.onclick = () => actions.setFloor(f);
          floors.appendChild(b);
        }
      }
      el.querySelector('[data-doll]').classList.toggle('!bg-sand-100', t.mode === 'dollhouse');
      el.querySelector('[data-doll]').classList.toggle('!text-ink', t.mode === 'dollhouse');
      el.querySelector('[data-garage]').style.display = t.hasGarage ? '' : 'none';
      el.querySelector('[data-light] span').textContent =
        t.mode === 'room' ? (t.lightOn ? "Svetni o'chirish" : 'Svetni yoqish') : t.allOff ? 'Hamma svetni yoqish' : "Hamma svetni o'chirish";
      el.querySelector('[data-lift]').parentElement.style.display = t.lift ? '' : 'none';
      el.querySelector('[data-lift] span').textContent = p.kind === 'apartment' ? 'Lift' : t.floor ? 'Lift ↓ 1-qavat' : 'Lift ↑ 2-qavat';
    },
  };
}

// ─────────────────────────── Kirish (intro) ───────────────────────────
export function intro(actions) {
  document.body.classList.add('intro');
  const el = h(`<div class="pe absolute inset-0 z-[15] flex items-end transition-opacity duration-700" style="background:linear-gradient(90deg,rgba(8,9,12,.82) 0%,rgba(8,9,12,.45) 45%,rgba(8,9,12,0) 75%)">
    <div class="intro-hero max-w-[760px] px-8 md:px-16 pb-16 md:pb-24 fade-up">
      <div class="text-[11px] tracking-[0.38em] uppercase text-[#ff6fae]">Sensey City · 3D shahar</div>
      <h1 class="font-serif text-[54px] md:text-[84px] leading-[0.92] mt-5">Kelajak uyini<br><i class="text-sand-200">3D shaharchada</i> tanlang</h1>
      <p class="mt-6 text-sand-100/80 max-w-[460px] text-[15px] leading-relaxed">Har bir uyning ichiga kiring, xonama-xona ko'ring, garaj eshigini oching. Ko'chalarda odamlar yuradi, mashinalar qatnaydi — hammasi brauzerda, real vaqtda.</p>
      <div class="mt-9 flex flex-wrap gap-3">
        <button data-go class="btn btn-primary !px-7 !py-3.5 !text-[14px]">Shaharga kirish ${ICONS.arrowR}</button>
        <button data-list class="btn btn-ghost !px-6 !py-3.5">${ICONS.list} Uylar ro'yxati</button>
      </div>
      <div class="mt-12 flex gap-10" data-stats></div>
    </div>
  </div>`);
  el.querySelector('[data-go]').onclick = () => actions.enterCity();
  el.querySelector('[data-list]').onclick = () => actions.nav('list');
  return {
    el,
    stats(s) {
      const item = (v, l) => `<div><div class="font-serif text-[38px] leading-none">${v}</div><div class="text-[10px] uppercase tracking-[0.24em] text-mute mt-2">${l}</div></div>`;
      el.querySelector('[data-stats]').innerHTML =
        item(s.total, "E'lonlar") + item(s.available, 'Sotuvda / ijarada') + item(s.avgPrice ? '$' + Math.round(s.avgPrice / 1000) + 'K' : '—', "O'rtacha narx");
    },
    hide() {
      document.body.classList.remove('intro');
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      setTimeout(() => el.remove(), 800);
    },
  };
}
