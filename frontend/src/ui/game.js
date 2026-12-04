// "O'yin" rejimlari interfeysi: minora qavatlari, uy quruvchi va mebel muharriri panellari
import { store } from '../store.js';
import { ICONS, STATUS, STYLE_NAMES, esc, fmtPricePlain, h } from '../utils.js';
import { CATALOG } from '../three/catalog.js';

// ─────────────────────────── Sensey Tower: qavatlar ro'yxati ───────────────────────────
export function towerPanel(actions) {
  const el = h(`<aside class="pe absolute right-5 top-[88px] bottom-5 w-[408px] max-w-[calc(100vw-2.5rem)] glass rounded-3xl overflow-hidden flex flex-col z-10 transition-all duration-500" style="transform:translateX(115%);opacity:0">
    <div class="p-6 pb-4 shrink-0 relative">
      <button data-close class="absolute right-4 top-4 w-9 h-9 rounded-full btn-ghost flex items-center justify-center">${ICONS.close}</button>
      <div class="text-[11px] uppercase tracking-[0.22em] text-mute">Sohil bo'yi · 28 qavat</div>
      <h2 class="font-serif text-[34px] leading-tight mt-1">Sensey Tower</h2>
      <div class="text-sm text-mute mt-1" data-sum></div>
      <div class="mt-4 flex gap-1.5" data-filter>
        <button class="chip active" data-f="all">Hammasi</button>
        <button class="chip" data-f="sale">Sotuv</button>
        <button class="chip" data-f="rent">Ijara</button>
        <button class="chip" data-f="free">Faqat bo'sh</button>
      </div>
    </div>
    <div data-list class="flex-1 overflow-y-auto scroll-thin px-3 pb-4 space-y-1"></div>
  </aside>`);
  let filter = 'all';
  el.querySelector('[data-close]').onclick = () => actions.closeTower();
  el.querySelectorAll('[data-f]').forEach(
    (b) =>
      (b.onclick = () => {
        filter = b.dataset.f;
        el.querySelectorAll('[data-f]').forEach((x) => x.classList.toggle('active', x === b));
        api.render();
      })
  );
  const api = {
    el,
    open: false,
    show() {
      api.open = true;
      api.render();
      el.style.transform = '';
      el.style.opacity = '1';
    },
    hide() {
      api.open = false;
      el.style.transform = 'translateX(115%)';
      el.style.opacity = '0';
    },
    render() {
      const all = store
        .get()
        .properties.filter((p) => p.kind === 'apartment')
        .sort((a, b) => b.towerFloor - a.towerFloor);
      const free = all.filter((p) => p.status === 'available').length;
      el.querySelector('[data-sum]').textContent = `${all.length} ta kvartira · ${free} tasi bo'sh`;
      const list = all.filter((p) => (filter === 'all' ? true : filter === 'free' ? p.status === 'available' : p.dealType === filter));
      const box = el.querySelector('[data-list]');
      box.innerHTML = '';
      for (const p of list) {
        const s = STATUS[p.status] || STATUS.available;
        const row = h(`<button class="w-full text-left rounded-2xl px-3 py-2.5 flex items-center gap-3 hover:bg-white/[.05] transition">
          <div class="w-12 h-12 rounded-xl bg-white/[.06] border border-white/10 flex flex-col items-center justify-center shrink-0">
            <div class="font-serif text-xl leading-none">${p.towerFloor}</div><div class="text-[8px] uppercase tracking-wider text-mute">qavat</div>
          </div>
          <div class="flex-1 min-w-0">
            <div class="font-semibold text-sm truncate">${p.bedrooms + 1} xonali · ${p.area} m²</div>
            <div class="text-[11px] flex items-center gap-1.5 ${s.color}"><span class="w-1.5 h-1.5 rounded-full ${s.dot}"></span>${s.label(p)}</div>
          </div>
          <div class="font-serif text-lg whitespace-nowrap">${esc(fmtPricePlain(p))}</div>
        </button>`);
        row.onclick = () => actions.select(p._id);
        row.onmouseenter = () => actions.highlightFloor?.(p._id);
        box.appendChild(row);
      }
    },
  };
  return api;
}

// ─────────────────────────── Uy quruvchi ───────────────────────────
export function builderPanel(actions) {
  const el = h(`<aside class="pe absolute right-5 top-[88px] bottom-5 w-[380px] max-w-[calc(100vw-2.5rem)] glass rounded-3xl overflow-hidden flex flex-col z-20 transition-all duration-500" style="transform:translateX(115%);opacity:0">
    <div class="p-6 pb-3 shrink-0 relative">
      <button data-close class="absolute right-4 top-4 w-9 h-9 rounded-full btn-ghost flex items-center justify-center">${ICONS.close}</button>
      <div class="text-[11px] uppercase tracking-[0.22em] text-sand-300">O'yin rejimi</div>
      <h2 class="font-serif text-[32px] leading-tight mt-1">Uyingizni quring</h2>
      <div class="text-xs text-mute mt-1">Sozlamalarni o'zgartiring — uy shaharda darhol quriladi.</div>
    </div>
    <div class="flex-1 overflow-y-auto scroll-thin px-6 pb-4 space-y-4" data-form>
      <div><label class="label">Uchastka</label><select data-k="plot" class="field"></select></div>
      <div><label class="label">Nomi</label><input data-k="title" class="field" value="Mening uyim" maxlength="60"/></div>
      <div>
        <label class="label">Uslub</label>
        <div class="grid grid-cols-2 gap-1.5" data-style>
          ${['modern', 'classic', 'dark', 'mediterranean'].map((s) => `<button class="chip justify-center !py-2" data-v="${s}">${STYLE_NAMES[s]}</button>`).join('')}
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="label">Qavatlar</label><div class="flex gap-1.5" data-floors><button class="chip flex-1 justify-center" data-v="1">1</button><button class="chip flex-1 justify-center" data-v="2">2</button></div></div>
        <div><label class="label">Garaj</label><div class="flex gap-1.5" data-garage><button class="chip flex-1 justify-center" data-v="0">Yo'q</button><button class="chip flex-1 justify-center" data-v="1">1</button><button class="chip flex-1 justify-center" data-v="2">2</button></div></div>
      </div>
      <div><div class="flex justify-between items-baseline"><span class="label">Maydon</span><span data-out="area" class="text-sm font-semibold text-sand-100"></span></div><input type="range" data-k="area" min="100" max="420" step="10" class="w-full accent-[#dccbb0]"/></div>
      <div><div class="flex justify-between items-baseline"><span class="label">Yotoqxonalar</span><span data-out="bedrooms" class="text-sm font-semibold text-sand-100"></span></div><input type="range" data-k="bedrooms" min="1" max="6" step="1" class="w-full accent-[#dccbb0]"/></div>
      <div><div class="flex justify-between items-baseline"><span class="label">Hammomlar</span><span data-out="bathrooms" class="text-sm font-semibold text-sand-100"></span></div><input type="range" data-k="bathrooms" min="1" max="4" step="1" class="w-full accent-[#dccbb0]"/></div>
      <label class="flex items-center justify-between glass-light rounded-xl px-4 py-3 text-sm cursor-pointer"><span>Basseyn</span><input type="checkbox" data-k="pool" class="w-4 h-4 accent-[#dccbb0]"/></label>
      <div data-sale class="space-y-3" style="display:none">
        <div><label class="label">Maqsad</label><select data-k="dealType" class="field"><option value="own">O'zim uchun (shaxsiy)</option><option value="sale">Sotuvga qo'yish</option><option value="rent">Ijaraga berish</option></select></div>
        <div data-price style="display:none"><label class="label">Narx ($)</label><input data-k="price" type="number" min="0" class="field" value="250000"/></div>
      </div>
      <div data-err class="text-bad text-sm min-h-5"></div>
    </div>
    <div class="p-4 border-t border-white/5 grid grid-cols-2 gap-2 shrink-0">
      <button data-cancel class="btn btn-ghost">Bekor qilish</button>
      <button data-save class="btn btn-primary">${ICONS.home} Qurish</button>
    </div>
  </aside>`);
  const draft = { title: 'Mening uyim', style: 'modern', floors: 2, area: 220, bedrooms: 3, bathrooms: 2, garage: 1, pool: false, dealType: 'own', price: 250000 };
  let plotId = null;
  let timer = null;
  const q = (s) => el.querySelector(s);
  const changed = () => {
    clearTimeout(timer);
    sync();
    timer = setTimeout(() => plotId && actions.previewBuild(plotId, { ...draft }), 220);
  };
  const sync = () => {
    for (const k of ['area', 'bedrooms', 'bathrooms']) {
      q(`[data-k="${k}"]`).value = draft[k];
      q(`[data-out="${k}"]`).textContent = k === 'area' ? `${draft.area} m²` : draft[k];
    }
    q('[data-k="pool"]').checked = draft.pool;
    q('[data-k="title"]').value = draft.title;
    for (const [sel, key] of [['[data-style]', 'style'], ['[data-floors]', 'floors'], ['[data-garage]', 'garage']])
      q(sel).querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('active', String(draft[key]) === b.dataset.v));
    const u = store.get().user;
    const agent = u && (u.role === 'agent' || u.role === 'admin');
    q('[data-sale]').style.display = agent ? '' : 'none';
    q('[data-price]').style.display = agent && draft.dealType !== 'own' ? '' : 'none';
  };
  for (const [sel, key, num] of [['[data-style]', 'style', false], ['[data-floors]', 'floors', true], ['[data-garage]', 'garage', true]])
    q(sel).querySelectorAll('[data-v]').forEach(
      (b) =>
        (b.onclick = () => {
          draft[key] = num ? Number(b.dataset.v) : b.dataset.v;
          changed();
        })
    );
  for (const k of ['area', 'bedrooms', 'bathrooms']) q(`[data-k="${k}"]`).oninput = (e) => ((draft[k] = Number(e.target.value)), changed());
  q('[data-k="pool"]').onchange = (e) => ((draft.pool = e.target.checked), changed());
  q('[data-k="title"]').oninput = (e) => (draft.title = e.target.value);
  q('[data-k="dealType"]').onchange = (e) => ((draft.dealType = e.target.value), sync());
  q('[data-k="price"]').oninput = (e) => (draft.price = Number(e.target.value));
  q('[data-k="plot"]').onchange = (e) => {
    const prev = plotId;
    plotId = Number(e.target.value);
    actions.previewBuild(prev, null, true);
    actions.focusPlot(plotId);
    changed();
  };
  q('[data-close]').onclick = () => actions.closeBuilder();
  q('[data-cancel]').onclick = () => actions.closeBuilder();
  q('[data-save]').onclick = async () => {
    const btn = q('[data-save]');
    q('[data-err]').textContent = '';
    btn.disabled = true;
    try {
      await actions.saveBuild(plotId, { ...draft });
    } catch (e) {
      q('[data-err]').textContent = e.message || 'Xatolik';
    } finally {
      btn.disabled = false;
    }
  };

  const api = {
    el,
    get open() {
      return !!plotId;
    },
    show(freePlots, startPlot) {
      const sel = q('[data-k="plot"]');
      sel.innerHTML = freePlots.map((p) => `<option value="${p}">${p}-uchastka</option>`).join('');
      plotId = startPlot || freePlots[0] || null;
      if (plotId) sel.value = plotId;
      draft.dealType = 'own';
      el.style.transform = '';
      el.style.opacity = '1';
      sync();
      if (plotId) {
        actions.focusPlot(plotId);
        actions.previewBuild(plotId, { ...draft });
      }
    },
    hide() {
      plotId = null;
      el.style.transform = 'translateX(115%)';
      el.style.opacity = '0';
    },
  };
  return api;
}

// ─────────────────────────── Ko'chada yurish / mashina ───────────────────────────
export function streetPanel(actions) {
  const el = h(`<div class="absolute inset-0 z-20 pointer-events-none" style="display:none">
    <div class="absolute left-1/2 -translate-x-1/2 top-24 glass rounded-full px-5 py-2.5 text-sm font-semibold text-sand-50 transition-opacity" data-prompt style="opacity:0"></div>
    <div class="pe absolute left-1/2 -translate-x-1/2 bottom-5 glass rounded-[22px] p-3 flex flex-wrap items-center gap-3 w-[min(980px,calc(100vw-2.5rem))]">
      <div class="pl-2 min-w-[170px]">
        <div data-mode class="font-serif text-[28px] leading-none"></div>
        <div data-sub class="text-[11px] uppercase tracking-[0.2em] text-mute mt-1.5"></div>
      </div>
      <div data-speed class="font-serif text-[34px] leading-none tabular-nums min-w-[110px]" style="display:none"></div>
      <div data-keys class="flex-1 min-w-[260px] text-[11px] text-sand-100/75 leading-relaxed"></div>
      <div class="flex gap-1.5 flex-wrap">
        <button data-game class="btn btn-ghost !py-2.5">🎮 O'yin rejimi</button>
        <button data-car class="btn btn-ghost !py-2.5">🚗 Mashina chaqirish</button>
        <button data-exit class="btn btn-primary !py-2.5">${ICONS.close} Chiqish</button>
      </div>
    </div>
  </div>`);
  el.querySelector('[data-game]').onclick = () => actions.gameMode();
  el.querySelector('[data-car]').onclick = () => actions.streetCar();
  el.querySelector('[data-exit]').onclick = () => actions.exitStreet();
  const key = (k) => `<b class="text-sand-50 px-1.5 py-0.5 rounded bg-white/10 mx-0.5">${k}</b>`;
  return {
    el,
    render(s) {
      el.style.display = s ? '' : 'none';
      if (!s) return;
      el.querySelector('[data-mode]').textContent = s.driving ? '🚗 Mashinada' : '🚶 Ko\'chada';
      el.querySelector('[data-sub]').textContent = s.driving ? 'Sensey City yo\'llari' : 'Piyoda sayr';
      const sp = el.querySelector('[data-speed]');
      sp.style.display = s.driving ? '' : 'none';
      sp.innerHTML = `${s.speed}<span class="text-xs font-sans text-mute ml-1">km/soat</span>`;
      el.querySelector('[data-keys]').innerHTML = s.driving
        ? `${key('W')} gaz · ${key('S')} tormoz/orqaga · ${key('A')}${key('D')} rul · ${key('Shift')} tezlik · ${key('Space')} sakrash · ${key('E')} tushish`
        : `${key('W A S D')} yurish · ${key('Shift')} yugurish · ${key('Space')} sakrash · sichqoncha — qarash · ${key('E')} mashina/uy · ${key('C')} mashina chaqirish`;
      el.querySelector('[data-car]').style.display = s.driving ? 'none' : '';
      el.querySelector('[data-game]').style.display = s.driving ? 'none' : '';
      const pr = el.querySelector('[data-prompt]');
      pr.textContent = s.prompt || '';
      pr.style.opacity = s.prompt && !s.driving ? '1' : '0';
    },
  };
}

// ─────────────────────────── Mebel muharriri ───────────────────────────
export function editorPanel(actions) {
  const cats = [...new Set(CATALOG.map((c) => c.cat))];
  const el = h(`<aside class="pe absolute right-5 top-[88px] bottom-[150px] w-[330px] max-w-[calc(100vw-2.5rem)] glass rounded-3xl overflow-hidden flex flex-col z-30" style="display:none">
    <div class="p-5 pb-3 shrink-0">
      <div class="flex items-center justify-between">
        <div><div class="text-[11px] uppercase tracking-[0.22em] text-sand-300">Dizayn rejimi</div><div class="font-serif text-[26px] leading-tight">Mebel joylash</div></div>
        <button data-close class="w-9 h-9 rounded-full btn-ghost flex items-center justify-center">${ICONS.close}</button>
      </div>
      <div class="text-[11px] text-mute mt-2 leading-relaxed">Buyumni tanlang → polni bosing. Bosib sudrang — ko'chadi. <b class="text-sand-100">R</b> — burish, <b class="text-sand-100">Delete</b> — o'chirish.</div>
      <div class="flex flex-wrap gap-1 mt-3" data-cats>${cats.map((c, i) => `<button class="chip !py-1 !px-2.5 ${i === 0 ? 'active' : ''}" data-cat="${c}">${c}</button>`).join('')}</div>
    </div>
    <div data-grid class="flex-1 overflow-y-auto scroll-thin px-4 grid grid-cols-3 gap-1.5 content-start pb-3"></div>
    <div class="p-3 border-t border-white/5 space-y-2 shrink-0">
      <div class="flex gap-1.5" data-sel-tools>
        <button data-rot class="btn btn-ghost flex-1 !py-2 !text-xs">↻ Burish</button>
        <button data-del class="btn btn-ghost flex-1 !py-2 !text-xs !text-bad">O'chirish</button>
      </div>
      <label class="flex items-center justify-between text-xs px-1"><span>Standart mebelni yashirish</span><input type="checkbox" data-hide class="w-4 h-4 accent-[#dccbb0]"/></label>
      <div class="flex gap-1.5">
        <button data-clear class="btn btn-ghost !py-2 !text-xs">Tozalash</button>
        <button data-save class="btn btn-primary flex-1 !py-2 !text-xs">Saqlash</button>
      </div>
      <div data-status class="text-[11px] text-mute text-center min-h-4"></div>
    </div>
  </aside>`);
  let cat = cats[0];
  const grid = el.querySelector('[data-grid]');
  const renderGrid = (placing) => {
    grid.innerHTML = '';
    for (const c of CATALOG.filter((x) => x.cat === cat)) {
      const b = h(`<button class="rounded-xl p-2 flex flex-col items-center gap-1 text-center border transition ${placing === c.type ? 'bg-sand-100 text-ink border-transparent' : 'bg-white/[.04] border-white/5 hover:bg-white/[.09]'}">
        <span class="text-2xl leading-none">${c.icon}</span><span class="text-[10px] leading-tight">${esc(c.name)}</span></button>`);
      b.onclick = () => actions.editorPick(c.type);
      grid.appendChild(b);
    }
  };
  el.querySelectorAll('[data-cat]').forEach(
    (b) =>
      (b.onclick = () => {
        cat = b.dataset.cat;
        el.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('active', x === b));
        renderGrid(state?.placing);
      })
  );
  el.querySelector('[data-close]').onclick = () => actions.editorToggle(false);
  el.querySelector('[data-rot]').onclick = () => actions.editorRotate();
  el.querySelector('[data-del]').onclick = () => actions.editorRemove();
  el.querySelector('[data-hide]').onchange = (e) => actions.editorHideDefault(e.target.checked);
  el.querySelector('[data-clear]').onclick = () => actions.editorClear();
  el.querySelector('[data-save]').onclick = () => actions.editorSave();
  let state = null;
  renderGrid(null);
  return {
    el,
    render(s) {
      state = s;
      el.style.display = s?.active ? 'flex' : 'none';
      if (!s?.active) return;
      renderGrid(s.placing);
      el.querySelector('[data-hide]').checked = s.hideDefault;
      el.querySelector('[data-sel-tools]').style.opacity = s.selected || s.placing ? '1' : '.4';
      el.querySelector('[data-status]').textContent = s.placing
        ? 'Joylash uchun polni bosing (Esc — bekor)'
        : `${s.count} ta buyum${s.dirty ? ' · saqlanmagan o\'zgarishlar bor' : ''}`;
    },
    status(text) {
      el.querySelector('[data-status]').textContent = text;
    },
  };
}
