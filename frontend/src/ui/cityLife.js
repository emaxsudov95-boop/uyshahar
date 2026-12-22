// Shahar hayoti oynalari: jarima kvitansiyasi, avtomoyka/avtoservis, City Mall (oziq-ovqat va kiyimlar),
// uydagi muzlatkich va oshxona (taom pishirish, yeyish).
import { h, money } from '../utils.js';
import { modal } from './components.js';
import { BOATS, CLOTHES, FOODS, FUEL_PRICE, FUEL_TANK, MEALS, OSH_MENU, RECIPES, fuelCost, serviceCost } from '../../../backend/game/rules.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ─────────────────────────── Jarima ───────────────────────────
let fineWrap = null;
/** Ekran tepasida qizil "jarima kvitansiyasi" (bir necha soniya turadi) */
export function fineBanner(title, sub, amount) {
  if (!fineWrap) {
    fineWrap = h('<div class="fixed left-1/2 -translate-x-1/2 top-[132px] z-50 flex flex-col items-center gap-2 pointer-events-none"></div>');
    document.body.appendChild(fineWrap);
  }
  const el = h(`<div class="fade-up rounded-2xl px-5 py-3 flex items-center gap-4 shadow-2xl" style="background:linear-gradient(135deg,#7d1d16,#b3291e);border:1px solid rgba(255,190,170,.35);min-width:300px">
    <div class="text-3xl">🧾</div>
    <div class="flex-1">
      <div class="text-[10px] uppercase tracking-[0.25em] text-white/70">Jarima · YHXB</div>
      <div data-t class="font-semibold text-white text-sm"></div>
      <div data-s class="text-[11px] text-white/75"></div>
    </div>
    <div data-a class="font-serif text-[30px] leading-none text-white tabular-nums"></div>
  </div>`);
  el.querySelector('[data-t]').textContent = title;
  el.querySelector('[data-s]').textContent = sub || '';
  el.querySelector('[data-a]').textContent = amount != null ? `−${money(amount)}` : '';
  fineWrap.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity .5s, transform .5s';
    el.style.opacity = '0';
    el.style.transform = 'translateY(-8px)';
    setTimeout(() => el.remove(), 500);
  }, 4200);
}

/** Radar chaqnaganda ekran bir lahza oqarib ketadi */
export function screenFlash() {
  const el = h('<div class="fixed inset-0 z-40 pointer-events-none" style="background:#fff;opacity:.55;transition:opacity .45s ease-out"></div>');
  document.body.appendChild(el);
  requestAnimationFrame(() => requestAnimationFrame(() => (el.style.opacity = '0')));
  setTimeout(() => el.remove(), 600);
}

// ─────────────────────────── Avtomoyka ───────────────────────────
/** Avtomoyka va avtoservis: yuvish, ta'mirlash yoki ikkalasi. onPick(kind) — Promise (true bo'lsa yopiladi) */
export function serviceDialog({ dirt = 0, dmg = 0, guest = false, balance = null }, onPick) {
  const pct = (v) => `${Math.round(v)}%`;
  const opts = [
    { kind: 'wash', icon: '🧽', title: 'Yuvish', text: 'Ko\'pik, cho\'tkalar, suv va quritish', cost: serviceCost('wash'), off: dirt < 0.02 && dmg < 1 },
    { kind: 'repair', icon: '🔧', title: "Ta'mirlash", text: "Kuzov to'g'rilanadi, oyna va faralar almashtiriladi", cost: serviceCost('repair', dmg), off: dmg < 1 },
    { kind: 'full', icon: '✨', title: "To'liq servis", text: "Ta'mirlash + yuvish (10% chegirma)", cost: serviceCost('full', dmg), off: dmg < 1 },
  ];
  const body = h(`<div class="p-7">
    <div class="text-[11px] uppercase tracking-[0.22em] text-sand-300">Sensey Car Wash</div>
    <h3 class="font-serif text-[30px] leading-tight pr-8">Avtomoyka va servis</h3>
    <div class="grid grid-cols-2 gap-2 mt-4 text-xs">
      <div class="glass-light rounded-xl p-3"><div class="text-mute">Ifloslik</div><div class="font-semibold text-base mt-0.5">${dirt > 0.02 ? '🟤 ' + pct(dirt * 100) : '✓ toza'}</div></div>
      <div class="glass-light rounded-xl p-3"><div class="text-mute">Shikast</div><div class="font-semibold text-base mt-0.5">${dmg >= 1 ? '💥 ' + pct(dmg) : '✓ butun'}</div></div>
    </div>
    <div data-opts class="space-y-2 mt-4"></div>
    <div data-msg class="text-xs text-mute mt-3 min-h-4">${guest ? 'Mehmon rejimi: xizmat bepul (pul bilan ishlash uchun tizimga kiring)' : balance != null ? `Hisobingiz: ${money(balance)}` : ''}</div>
  </div>`);
  const box = body.querySelector('[data-opts]');
  let busy = false;
  for (const o of opts) {
    const b = h(`<button class="w-full glass-light rounded-2xl p-3.5 flex items-center gap-3 text-left hover:bg-white/10 transition disabled:opacity-40 disabled:cursor-not-allowed">
      <div class="text-2xl">${o.icon}</div>
      <div class="flex-1"><div class="font-semibold text-sm">${o.title}</div><div class="text-[11px] text-mute">${o.text}</div></div>
      <div class="font-serif text-xl tabular-nums">${guest ? 'bepul' : money(o.cost)}</div></button>`);
    b.disabled = o.off;
    b.onclick = async () => {
      if (busy) return;
      busy = true;
      body.querySelector('[data-msg]').textContent = 'Kuting…';
      const ok = await onPick(o.kind).catch(() => false);
      busy = false;
      if (ok === true) m.close();
      else if (typeof ok === 'string') body.querySelector('[data-msg]').textContent = ok;
    };
    box.appendChild(b);
  }
  const m = modal(body, { width: 'max-w-md' });
  return m;
}

// ─────────────────────────── AZS (SENSEY OIL) ───────────────────────────
/** Benzin quyish: bakni to'ldirish yoki bir necha litr. onPick(liters) — Promise (true bo'lsa yopiladi) */
export function fuelDialog({ liters = 0, guest = false, balance = null, ev = false }, onPick) {
  const free = Math.max(0, Math.floor(FUEL_TANK - liters));
  const pct = Math.round((liters / FUEL_TANK) * 100);
  const opts = [
    { l: free, title: "Bakni to'ldirish", text: `${free} L — to'la bak (${FUEL_TANK} L)` },
    { l: Math.min(free, 20), title: '20 litr', text: "Shahar bo'ylab ~4 km" },
    { l: Math.min(free, 10), title: '10 litr', text: 'Eng yaqin joygacha' },
  ].filter((o, i, a) => o.l > 0 && a.findIndex((x) => x.l === o.l) === i);
  const body = h(`<div class="p-7">
    <div class="text-[11px] uppercase tracking-[0.22em] text-sand-300">Sensey Oil · AZS</div>
    <h3 class="font-serif text-[30px] leading-tight pr-8">${ev ? '⚡ Tez quvvatlash · 150 kW' : '⛽ Benzin quyish'}</h3>
    <div class="glass-light rounded-xl p-3 mt-4">
      <div class="flex justify-between text-xs"><span class="text-mute">Bakda</span><span class="font-semibold tabular-nums">${Math.round(liters)} / ${FUEL_TANK} L</span></div>
      <div class="h-2.5 rounded-full bg-white/10 overflow-hidden mt-2"><div class="h-full rounded-full" style="width:${pct}%;background:${pct < 15 ? '#f0706a' : pct < 35 ? '#f3c45a' : '#7fd69b'}"></div></div>
      <div class="text-[11px] text-mute mt-1.5">AI-95 · ${money(FUEL_PRICE)} / litr</div>
    </div>
    <div data-opts class="space-y-2 mt-4"></div>
    <div data-msg class="text-xs text-mute mt-3 min-h-4">${free <= 0 ? "Bak to'la ✓" : guest ? 'Mehmon rejimi: benzin bepul (pul bilan ishlash uchun tizimga kiring)' : balance != null ? `Hisobingiz: ${money(balance)}` : ''}</div>
  </div>`);
  const box = body.querySelector('[data-opts]');
  let busy = false;
  for (const o of opts) {
    const b = h(`<button class="w-full glass-light rounded-2xl p-3.5 flex items-center gap-3 text-left hover:bg-white/10 transition">
      <div class="text-2xl">${ev ? '⚡' : '⛽'}</div>
      <div class="flex-1"><div class="font-semibold text-sm">${o.title}</div><div class="text-[11px] text-mute">${o.text}</div></div>
      <div class="font-serif text-xl tabular-nums">${guest ? 'bepul' : money(fuelCost(o.l))}</div></button>`);
    b.onclick = async () => {
      if (busy) return;
      busy = true;
      body.querySelector('[data-msg]').textContent = 'Kuting…';
      const ok = await onPick(o.l).catch(() => false);
      busy = false;
      if (ok === true) m.close();
      else if (typeof ok === 'string') body.querySelector('[data-msg]').textContent = ok;
    };
    box.appendChild(b);
  }
  const m = modal(body, { width: 'max-w-md' });
  return m;
}

// ─────────────────────────── SENSEY BOATS ───────────────────────────
/** Qayiq tanlash: o'zingizniki — bepul, aks holda ijara (bir marta) yoki sotib olish. onPick(id, mode) — Promise */
export function boatDialog({ owned = [], guest = false, balance = null }, onPick) {
  const body = h(`<div class="p-7">
    <div class="text-[11px] uppercase tracking-[0.22em] text-sand-300">Sensey Boats · Pirs</div>
    <h3 class="font-serif text-[30px] leading-tight pr-8">🚤 Qayiq tanlang</h3>
    <div class="text-[11px] text-mute mt-1">Sotib olsangiz — abadiy sizniki, har safar bepul minasiz. Ko'l o'rtasida suvdagi dachalar bor: qayiqni bog'lab, terassada dam oling 🌅</div>
    <div data-opts class="space-y-2 mt-4"></div>
    <div data-msg class="text-xs text-mute mt-3 min-h-4">${guest ? 'Mehmon rejimi: qayiqlar bepul (pul bilan ishlash uchun tizimga kiring)' : balance != null ? `Hisobingiz: ${money(balance)}` : ''}</div>
  </div>`);
  const box = body.querySelector('[data-opts]');
  const msg = body.querySelector('[data-msg]');
  let busy = false;
  const run = async (id, mode) => {
    if (busy) return;
    busy = true;
    msg.textContent = 'Kuting…';
    const ok = await onPick(id, mode).catch(() => false);
    busy = false;
    if (ok === true) m.close();
    else if (typeof ok === 'string') msg.textContent = ok;
  };
  for (const [id, b] of Object.entries(BOATS)) {
    const mine = owned.includes(id);
    const row = h(`<div class="glass-light rounded-2xl p-3.5 flex items-center gap-3">
      <div class="text-3xl">${b.emoji}</div>
      <div class="flex-1 min-w-0"><div class="font-semibold text-sm">${esc(b.name)}${mine ? ' · <span class="text-[#7fd69b]">sizniki ✓</span>' : ''}</div>
        <div class="text-[11px] text-mute">${b.top} km/soatgacha · ${b.seats} o'rin</div></div>
      <div data-btns class="flex flex-col gap-1.5 items-stretch"></div></div>`);
    const btns = row.querySelector('[data-btns]');
    const btn = (label, cls, fn) => {
      const e = h(`<button class="px-3 py-1.5 rounded-xl text-xs font-semibold transition ${cls}"></button>`);
      e.textContent = label;
      e.onclick = fn;
      btns.appendChild(e);
    };
    if (mine || guest) btn(mine ? 'Minish' : 'Minish (bepul)', 'bg-sand-300 text-ink hover:brightness-110', () => run(id, 'own'));
    else {
      btn(`Ijara · ${money(b.rent)}`, 'bg-white/10 hover:bg-white/20', () => run(id, 'rent'));
      btn(`Sotib olish · ${money(b.price)}`, 'bg-sand-300 text-ink hover:brightness-110', () => run(id, 'buy'));
    }
    box.appendChild(row);
  }
  const m = modal(body, { width: 'max-w-md' });
  return m;
}

// ─────────────────────────── Sensey Arena: kirish ───────────────────────────
/** Stadion eshigi: futbol o'ynash, tomosha qilish yoki bayram konserti. onPick('play' | 'watch' | 'fest') */
export function arenaDialog(fest, onPick) {
  const body = h(`<div class="p-7">
    <div class="text-[11px] uppercase tracking-[0.22em] text-sand-300">Sensey Arena · Kirish</div>
    <h3 class="font-serif text-[30px] leading-tight pr-8">${fest.emoji} Bugun Arena'da bayram!</h3>
    <div class="text-[11px] text-mute mt-1">Jahon chempionati futboli va ${esc(fest.title)} konserti</div>
    <div class="space-y-2 mt-4">
      <button data-p class="w-full rounded-2xl p-4 flex items-center gap-3 text-left transition bg-gradient-to-r from-[#ff2f9c]/80 to-[#5b3df0]/80 hover:brightness-125 border border-white/20">
        <div class="text-4xl">⚽</div><div><div class="font-semibold text-base">Maydonga tushib o'ynash — SENSEY FUTBOL</div>
        <div class="text-[11px] opacity-85">11 × 11 · 32 davlat va 6 klub · Jahon chempionati · penaltilar</div></div></button>
      <button data-f class="w-full rounded-2xl p-3.5 flex items-center gap-3 text-left transition bg-gradient-to-r from-[#3a1d5c]/80 to-[#1d3a5c]/80 hover:brightness-125 border border-white/10">
        <div class="text-3xl">🎆</div><div><div class="font-semibold text-sm">${esc(fest.title)} — konsert va salyut</div>
        <div class="text-[11px] text-mute">Sahna, jonli musiqa, raqs, chiroqlar shousi · osmonga qarang — salyut!</div></div></button>
      <button data-w class="w-full glass-light rounded-2xl p-3.5 flex items-center gap-3 text-left hover:bg-white/10 transition">
        <div class="text-3xl">🎟</div><div><div class="font-semibold text-sm">Tribunada tomosha qilish</div>
        <div class="text-[11px] text-mute">Istalgan ikki jamoani tanlang — o'zlari o'ynaydi, siz tomosha qilasiz</div></div></button>
    </div>
  </div>`);
  const m = modal(body, { width: 'max-w-md' });
  body.querySelector('[data-w]').onclick = () => (m.close(), onPick('watch'));
  body.querySelector('[data-p]').onclick = () => (m.close(), onPick('play'));
  body.querySelector('[data-f]').onclick = () => (m.close(), onPick('fest'));
  return m;
}

// ─────────────────────────── Sensey Oshxona: olib ketish ───────────────────────────
/** Tayyor ovqat sotib olib yeyish (to'qlik va energiya). onPick(id) — Promise (true bo'lsa yopiladi) */
export function mealDialog({ guest = false, balance = null, life = null }, onPick) {
  const body = h(`<div class="p-7">
    <div class="text-[11px] uppercase tracking-[0.22em] text-sand-300">Sensey Oshxona · Olib ketish</div>
    <h3 class="font-serif text-[30px] leading-tight pr-8">🍽 Nima yeysiz?</h3>
    ${life ? `<div class="text-[11px] text-mute mt-1">Hozir: 🍔 to'qlik ${life.food}% · ⚡ energiya ${life.energy}%</div>` : ''}
    <div data-opts class="grid grid-cols-2 gap-2 mt-4"></div>
    <div data-msg class="text-xs text-mute mt-3 min-h-4">${guest ? 'Mehmon rejimi: ovqat bepul (pul bilan ishlash uchun tizimga kiring)' : balance != null ? `Hisobingiz: ${money(balance)}` : ''}</div>
  </div>`);
  const box = body.querySelector('[data-opts]');
  let busy = false;
  for (const [id, d] of Object.entries(OSH_MENU)) {
    const f = MEALS[id];
    if (!f) continue;
    const b = h(`<button class="glass-light rounded-2xl p-3 flex flex-col gap-0.5 text-left hover:bg-white/10 transition">
      <div class="flex items-start justify-between"><span class="text-3xl">${d.emoji}</span><span class="font-serif text-lg tabular-nums">${guest ? 'bepul' : money(d.price)}</span></div>
      <div class="font-semibold text-sm">${esc(d.name)}</div>
      <div class="text-[11px] text-mute">🍔 +${f.food}%${f.energy ? ` · ⚡ +${f.energy}%` : ''}</div></button>`);
    b.onclick = async () => {
      if (busy) return;
      busy = true;
      body.querySelector('[data-msg]').textContent = 'Tayyorlanmoqda…';
      const ok = await onPick(id).catch(() => false);
      busy = false;
      if (ok === true) m.close();
      else if (typeof ok === 'string') body.querySelector('[data-msg]').textContent = ok;
    };
    box.appendChild(b);
  }
  const m = modal(body, { width: 'max-w-md' });
  return m;
}

// ─────────────────────────── City Mall ───────────────────────────
/** Do'kon oynasi: section 'food' (supermarket) yoki 'clothes' (kiyim do'koni) */
export function shopDialog({ section = 'food', game = null, guest = false }, actions) {
  const cart = new Map();
  const isFood = section === 'food';
  const items = isFood ? FOODS : CLOTHES;
  const body = h(`<div class="p-6 pb-5 flex flex-col" style="max-height:86vh">
    <div class="text-[11px] uppercase tracking-[0.22em] text-sand-300">City Mall · ${isFood ? 'Supermarket' : 'Kiyim do\'koni'}</div>
    <h3 class="font-serif text-[30px] leading-tight pr-8">${isFood ? '🛒 Oziq-ovqat' : '👗 Kiyimlar'}</h3>
    <div class="text-[11px] text-mute mt-1">${isFood ? "Xarid muzlatkichingizga tushadi — uyda ovqat pishiring" : 'Kiyim sizning qahramoningiz qiyofasini o\'zgartiradi'}</div>
    <div data-grid class="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-4 overflow-y-auto scroll-thin pr-1" style="max-height:52vh"></div>
    <div class="flex items-center gap-3 mt-4 pt-3 border-t border-white/10">
      <div class="flex-1"><div class="text-[11px] text-mute">Jami</div><div data-total class="font-serif text-2xl tabular-nums">$0</div></div>
      <div data-msg class="text-xs text-mute max-w-[180px] text-right"></div>
      <button data-buy class="btn btn-primary !py-2.5">To'lash</button>
    </div>
  </div>`);
  const grid = body.querySelector('[data-grid]');
  const owned = new Set(game?.wardrobe || []);
  const inv = game?.inventory || {};
  const total = () => [...cart].reduce((s, [id, q]) => s + items[id].price * q, 0);
  const refresh = () => {
    body.querySelector('[data-total]').textContent = money(total());
    body.querySelector('[data-buy]').disabled = !cart.size;
    for (const card of grid.children) {
      const id = card.dataset.id;
      const q = cart.get(id) || 0;
      card.querySelector('[data-q]').textContent = isFood ? (q ? `×${q}` : '') : owned.has(id) ? (game?.outfit === id ? 'kiyilgan' : 'sizda bor') : q ? '✓ savatda' : '';
      card.classList.toggle('ring-2', q > 0);
    }
  };
  for (const [id, it] of Object.entries(items)) {
    const card = h(`<div data-id="${id}" class="glass-light rounded-2xl p-3 flex flex-col gap-1 ring-sand-200">
      <div class="flex items-start justify-between"><div class="text-3xl">${it.emoji}</div><div data-q class="text-[10px] font-semibold text-sand-200"></div></div>
      <div class="font-semibold text-sm leading-tight">${esc(it.name)}</div>
      <div class="text-[11px] text-mute">${isFood ? (it.eat && !it.cook ? 'tayyor ovqat' : 'masalliq') + (inv[id] ? ` · uyda ${inv[id]}` : '') : 'kiyim'}</div>
      <div class="flex items-center justify-between mt-1">
        <div class="font-serif text-lg tabular-nums">${money(it.price)}</div>
        <div class="flex gap-1">${isFood ? '<button data-minus class="w-7 h-7 rounded-full btn-ghost">−</button>' : ''}<button data-plus class="w-7 h-7 rounded-full btn-ghost">${isFood ? '+' : '🛍'}</button></div>
      </div>
      ${!isFood && owned.has(id) ? `<button data-wear class="btn btn-ghost !py-1.5 !text-xs mt-1">${game?.outfit === id ? '✓ Kiyilgan' : 'Kiyish'}</button>` : ''}
    </div>`);
    card.querySelector('[data-plus]').onclick = () => {
      if (!isFood && owned.has(id)) return;
      if (isFood) cart.set(id, Math.min(50, (cart.get(id) || 0) + 1));
      else if (cart.has(id)) cart.delete(id);
      else cart.set(id, 1);
      refresh();
    };
    card.querySelector('[data-minus]')?.addEventListener('click', () => {
      const q = (cart.get(id) || 0) - 1;
      if (q > 0) cart.set(id, q);
      else cart.delete(id);
      refresh();
    });
    card.querySelector('[data-wear]')?.addEventListener('click', async () => {
      const r = await actions.wear(game?.outfit === id ? '' : id);
      if (r) m.close();
    });
    grid.appendChild(card);
  }
  body.querySelector('[data-buy]').onclick = async () => {
    const msg = body.querySelector('[data-msg]');
    if (guest) return (msg.textContent = 'Xarid qilish uchun tizimga kiring');
    msg.textContent = 'To\'lanmoqda…';
    const res = await actions.buy([...cart].map(([id, qty]) => ({ id, qty })));
    if (res === true) m.close();
    else msg.textContent = res || 'Xatolik';
  };
  const m = modal(body, { width: 'max-w-2xl' });
  refresh();
  return m;
}

// ─────────────────────────── Muzlatkich va oshxona ───────────────────────────
/** Uy oshxonasi: muzlatkichdagi narsalar, pishiriladigan taomlar va tayyor ovqatlar */
export function kitchenDialog({ game = null, guest = false, tab = 'fridge' }, actions) {
  const body = h(`<div class="p-6 pb-5">
    <div class="text-[11px] uppercase tracking-[0.22em] text-sand-300">Uyingiz oshxonasi</div>
    <h3 class="font-serif text-[30px] leading-tight pr-8">🧊 Muzlatkich va oshxona</h3>
    <div class="flex gap-1.5 mt-3">
      <button data-tab="fridge" class="chip">🧊 Muzlatkich</button>
      <button data-tab="cook" class="chip">🍳 Pishirish</button>
    </div>
    <div data-fed class="text-[11px] text-ok mt-2 min-h-4"></div>
    <div data-pane class="mt-2 overflow-y-auto scroll-thin pr-1" style="max-height:56vh"></div>
    <div data-msg class="text-xs text-mute mt-3 min-h-4"></div>
  </div>`);
  let g = game;
  const pane = body.querySelector('[data-pane]');
  const msg = body.querySelector('[data-msg]');
  const inv = () => g?.inventory || {};
  const fed = () => {
    const left = g?.fedUntil ? Math.round((new Date(g.fedUntil) - Date.now()) / 60000) : 0;
    body.querySelector('[data-fed]').textContent = left > 0 ? `😋 To'qsiz: yana ${left} daqiqa ish haqi +15%` : 'Och qorin — ovqatlansangiz, ish haqi +15% bo\'ladi';
  };
  const render = () => {
    for (const b of body.querySelectorAll('[data-tab]')) b.classList.toggle('active', b.dataset.tab === tab);
    fed();
    if (guest) {
      pane.innerHTML = '<div class="text-sm text-mute py-6 text-center">Muzlatkich va oshxonadan foydalanish uchun tizimga kiring.<br/>Oziq-ovqatni City Mall supermarketidan olasiz.</div>';
      return;
    }
    const I = inv();
    if (tab === 'fridge') {
      const ids = Object.keys(I).filter((k) => I[k] > 0);
      if (!ids.length) {
        pane.innerHTML = '<div class="text-sm text-mute py-6 text-center">Muzlatkich bo\'sh 🫙<br/>City Mall supermarketidan oziq-ovqat oling.</div>';
        return;
      }
      pane.innerHTML = '';
      const grid = h('<div class="grid grid-cols-2 sm:grid-cols-3 gap-2"></div>');
      for (const id of ids) {
        const it = RECIPES[id] || FOODS[id];
        if (!it) continue;
        const edible = RECIPES[id] || FOODS[id].eat;
        const card = h(`<div class="glass-light rounded-2xl p-3 flex flex-col gap-1">
          <div class="flex items-start justify-between"><div class="text-3xl">${it.emoji}</div><div class="text-xs font-semibold text-sand-200">×${I[id]}</div></div>
          <div class="font-semibold text-sm leading-tight">${esc(it.name)}</div>
          <div class="text-[11px] text-mute">${RECIPES[id] ? 'tayyor taom' : FOODS[id].home ? "uy-ro'zg'or buyumi" : FOODS[id].cook ? 'masalliq' : 'tayyor ovqat'}</div>
          ${edible ? `<button data-eat class="btn btn-ghost !py-1.5 !text-xs mt-1">😋 Yeyish</button>` : ''}
        </div>`);
        card.querySelector('[data-eat]')?.addEventListener('click', () => run(() => actions.eat(id), `${it.emoji} ${it.name} — mazali!`));
        grid.appendChild(card);
      }
      pane.appendChild(grid);
    } else {
      pane.innerHTML = '';
      for (const [id, r] of Object.entries(RECIPES)) {
        const can = Object.entries(r.needs).every(([k, n]) => (I[k] || 0) >= n);
        const needs = Object.entries(r.needs)
          .map(([k, n]) => `<span class="${(I[k] || 0) >= n ? 'text-sand-100' : 'text-bad'}">${FOODS[k].emoji} ${esc(FOODS[k].name)} ${I[k] || 0}/${n}</span>`)
          .join(' · ');
        const row = h(`<div class="glass-light rounded-2xl p-3 flex items-center gap-3 mb-2">
          <div class="text-3xl">${r.emoji}</div>
          <div class="flex-1"><div class="font-semibold text-sm">${esc(r.name)} <span class="text-[11px] text-mute font-normal">· ${r.eat} daq to'qlik</span></div><div class="text-[11px] mt-0.5 leading-relaxed">${needs}</div></div>
          <button data-cook class="btn ${can ? 'btn-primary' : 'btn-ghost'} !py-2 !text-xs">🔥 Pishirish</button>
        </div>`);
        row.querySelector('[data-cook]').disabled = !can;
        row.querySelector('[data-cook]').onclick = () => run(() => actions.cook(id, r), null, true);
        pane.appendChild(row);
      }
    }
  };
  const run = async (fn, okText, close = false) => {
    msg.textContent = 'Kuting…';
    const res = await fn();
    if (res && typeof res === 'object') {
      g = { ...g, ...res };
      msg.textContent = okText || '';
      if (close) return m.close();
      render();
    } else msg.textContent = res || 'Xatolik';
  };
  for (const b of body.querySelectorAll('[data-tab]'))
    b.onclick = () => {
      tab = b.dataset.tab;
      msg.textContent = '';
      render();
    };
  const m = modal(body, { width: 'max-w-2xl' });
  render();
  return m;
}
