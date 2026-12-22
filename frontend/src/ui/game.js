// "O'yin" rejimlari interfeysi: minora qavatlari, uy quruvchi va mebel muharriri panellari
import { store } from '../store.js';
import { ICONS, STATUS, STYLE_NAMES, esc, fmtPricePlain, h, isMine, money, towerName } from '../utils.js';
import { CATALOG } from '../three/catalog.js';
import { towerOf } from '../three/layout.js';
import { JOB_LIST, JOB_NAME, MISSION_LIST } from '../three/missions.js';
import { buildCost } from '../../../backend/game/rules.js';
import { IS_TOUCH } from '../device.js';
import { TIME_LIST, WEATHER_LIST, icon } from './icons3d.js';

// ─────────────────────────── Sensey Tower: qavatlar ro'yxati ───────────────────────────
export function towerPanel(actions) {
  const el = h(`<aside class="pe absolute right-5 top-[88px] bottom-5 w-[408px] max-w-[calc(100vw-2.5rem)] glass rounded-3xl overflow-hidden flex flex-col z-10 transition-all duration-500" style="transform:translateX(115%);opacity:0">
    <div class="p-6 pb-4 shrink-0 relative">
      <button data-close class="absolute right-4 top-4 w-9 h-9 rounded-full btn-ghost flex items-center justify-center">${ICONS.close}</button>
      <div class="text-[11px] uppercase tracking-[0.22em] text-mute" data-place>Sohil bo'yi · 28 qavat</div>
      <h2 class="font-serif text-[34px] leading-tight mt-1 pr-10" data-title>Sensey Tower</h2>
      <div class="text-sm text-mute mt-1" data-sum></div>
      <div data-towers class="mt-3 -mx-1 px-1 flex gap-1.5 overflow-x-auto scroll-thin pb-1.5"></div>
      <div class="mt-2 flex gap-1.5" data-filter>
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
    slot: 0,
    show(slot = 0) {
      api.open = true;
      api.slot = slot || 0;
      el.querySelector('[data-list]').scrollTop = 0;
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
      const spec = towerOf(api.slot);
      el.querySelector('[data-title]').textContent = towerName(api.slot);
      el.querySelector('[data-place]').textContent = `${!api.slot ? "Sohil bo'yi" : spec.place || 'Biznes markaz'} · ${spec.floors} qavat`;
      const all = store
        .get()
        .properties.filter((p) => p.kind === 'apartment' && (p.slot || 0) === api.slot)
        .sort((a, b) => b.towerFloor - a.towerFloor);
      const free = all.filter((p) => p.status === 'available').length;
      const mine = all.filter((p) => isMine(p, store.get().user)).length;
      el.querySelector('[data-sum]').textContent = `${all.length} ta kvartira · ${free} tasi bo'sh${mine ? ` · ${mine} tasi sizniki` : ''}`;
      // boshqa binolarga tez o'tish
      const slots = [...new Set(store.get().properties.filter((p) => p.kind === 'apartment').map((p) => p.slot || 0))].sort((a, b) => (a >= 7 ? a / 10 - 0.2 : a) - (b >= 7 ? b / 10 - 0.2 : b)); // Sensey, Markaz, Elyor, keyin biznes markaz
      const tb = el.querySelector('[data-towers]');
      tb.innerHTML = '';
      for (const sl of slots) {
        const b = h(`<button class="chip shrink-0 ${sl === api.slot ? 'active' : ''}">${esc(towerName(sl))}</button>`);
        b.onclick = () => sl !== api.slot && actions.openTower(sl);
        tb.appendChild(b);
      }
      const list = all.filter((p) => (filter === 'all' ? true : filter === 'free' ? p.status === 'available' : p.dealType === filter));
      const box = el.querySelector('[data-list]');
      box.innerHTML = '';
      for (const p of list) {
        const s = STATUS[p.status] || STATUS.available;
        const pent = /penthaus/i.test(p.title);
        const mine = isMine(p, store.get().user);
        const owners = (p.holders || []).map((x) => x.name.split(' ')[0]);
        const row = h(`<button class="w-full text-left rounded-2xl px-3 py-2.5 flex items-center gap-3 hover:bg-white/[.05] transition ${mine ? 'bg-white/[.04]' : ''}">
          <div class="w-12 h-12 rounded-xl ${pent ? 'bg-sand-100/15 border-sand-200/40' : 'bg-white/[.06] border-white/10'} border flex flex-col items-center justify-center shrink-0">
            <div class="font-serif text-xl leading-none">${p.towerFloor}</div><div class="text-[8px] uppercase tracking-wider text-mute">qavat</div>
          </div>
          <div class="flex-1 min-w-0">
            <div class="font-semibold text-sm truncate">${pent ? '✦ Penthaus' : `${p.bedrooms + 1} xonali`} · ${p.area} m²${mine ? ' · 🔑' : ''}</div>
            <div class="text-[11px] flex items-center gap-1.5 ${s.color}"><span class="w-1.5 h-1.5 rounded-full ${s.dot}"></span>${owners.length && p.status === 'sold' ? `Egasi: ${esc(owners.slice(0, 2).join(', '))}` : s.label(p)}</div>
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
      <div data-costbox class="rounded-2xl bg-white/[.04] border border-white/5 p-3.5">
        <div class="flex justify-between items-baseline"><span class="label !mb-0">Qurilish narxi</span><span data-cost class="font-serif text-[28px] tabular-nums"></span></div>
        <div data-cost-sub class="text-[11px] text-mute mt-0.5"></div>
        <div data-fund class="mt-2.5 flex gap-1.5"><button class="chip flex-1 justify-center !py-1.5" data-pay="me">O'z pulimdan</button><button class="chip flex-1 justify-center !py-1.5" data-pay="room">👥 Do'stlar hamyonidan</button></div>
        <div class="text-[11px] text-mute mt-2">10 daqiqadan keyin shaharga <b class="text-sand-100">+40%</b> qimmatiga sotish mumkin.</div>
      </div>
      <div data-coop class="text-[11px] text-sand-200 leading-relaxed" style="display:none">👥 <b>Birga qurish</b> — sozlamalarni kim o'zgartirsa ham, xonadagi hammada darhol ko'rinadi. <span data-coop-last class="text-mute"></span></div>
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
  const draft = { title: 'Mening uyim', style: 'modern', floors: 2, area: 220, bedrooms: 3, bathrooms: 2, garage: 1, pool: false, dealType: 'own', price: 250000, pay: 'me' };
  let plotId = null;
  let timer = null;
  let coop = false;
  let freeList = [];
  const q = (s) => el.querySelector(s);
  const SHARED = ['title', 'style', 'floors', 'area', 'bedrooms', 'bathrooms', 'garage', 'pool'];
  const changed = (local = true) => {
    clearTimeout(timer);
    sync();
    timer = setTimeout(() => {
      if (!plotId) return;
      actions.previewBuild(plotId, { ...draft });
      if (coop && local) actions.builderSync?.(plotId, Object.fromEntries(SHARED.map((k) => [k, draft[k]])));
    }, 220);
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
    const s = store.get();
    const u = s.user;
    const agent = u && (u.role === 'agent' || u.role === 'admin');
    q('[data-sale]').style.display = agent ? '' : 'none';
    q('[data-price]').style.display = agent && draft.dealType !== 'own' ? '' : 'none';
    // qurilish narxi (server bilan bir xil formula)
    const listing = agent && draft.dealType !== 'own';
    q('[data-costbox]').style.display = listing ? 'none' : '';
    const room = s.game?.room;
    if (!room && draft.pay === 'room') draft.pay = 'me';
    const cost = buildCost({ ...draft, plot: plotId });
    const have = draft.pay === 'room' ? room?.fund ?? 0 : s.game?.balance ?? 0;
    q('[data-cost]').textContent = money(cost);
    q('[data-cost-sub]').innerHTML = !u
      ? "Qurish uchun tizimga kiring — har bir o'yinchiga $100,000 beriladi"
      : `${draft.pay === 'room' ? 'Xona hamyonida' : 'Sizda'}: <b class="${have >= cost ? 'text-ok' : 'text-warn'}">${money(have)}</b>${have < cost ? ` · yana ${money(cost - have)} kerak` : ''}${plotId >= 101 ? ' · qishloqda 40% arzon' : ''}`;
    q('[data-fund]').style.display = room ? '' : 'none';
    q('[data-fund]').querySelectorAll('[data-pay]').forEach((b) => b.classList.toggle('active', b.dataset.pay === draft.pay));
    q('[data-save]').innerHTML = listing ? `${ICONS.home} Qurish` : `${ICONS.home} Qurish — ${money(cost)}`;
    q('[data-save]').disabled = !listing && !!u && have < cost; // pul yetmasa — tugma o'chiq
    q('[data-coop]').style.display = coop ? '' : 'none';
  };
  q('[data-fund]').querySelectorAll('[data-pay]').forEach((b) => (b.onclick = () => ((draft.pay = b.dataset.pay), sync())));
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
  q('[data-k="title"]').oninput = (e) => ((draft.title = e.target.value), coop && changed());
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

  const plotName = (p) => (p >= 101 ? `Qishloq · ${p - 100}-uchastka` : `${p}-uchastka`);
  const api = {
    el,
    get open() {
      return !!plotId;
    },
    get plotId() {
      return plotId;
    },
    get coop() {
      return coop;
    },
    show(freePlots, startPlot, opts = {}) {
      freeList = freePlots;
      const sel = q('[data-k="plot"]');
      sel.innerHTML = freePlots.map((p) => `<option value="${p}">${plotName(p)}</option>`).join('');
      plotId = startPlot || freePlots[0] || null;
      if (plotId) sel.value = plotId;
      draft.dealType = 'own';
      coop = !!opts.coop;
      if (coop) draft.pay = 'room';
      if (opts.draft) Object.assign(draft, opts.draft);
      q('[data-coop-last]').textContent = '';
      el.style.transform = '';
      el.style.opacity = '1';
      sync();
      if (plotId) {
        actions.focusPlot(plotId);
        actions.previewBuild(plotId, { ...draft });
        if (coop) actions.builderSync?.(plotId, Object.fromEntries(SHARED.map((k) => [k, draft[k]])));
      }
    },
    /** Do'st quruvchida biror narsani o'zgartirdi */
    applyRemote(remotePlot, remote, name) {
      if (!plotId || !coop) return;
      for (const k of SHARED) if (remote[k] !== undefined) draft[k] = remote[k];
      draft.area = Math.min(420, Math.max(100, Number(draft.area) || 200));
      draft.floors = Number(draft.floors) === 1 ? 1 : 2;
      draft.garage = Math.min(2, Math.max(0, Number(draft.garage) || 0));
      draft.bedrooms = Math.min(6, Math.max(1, Number(draft.bedrooms) || 2));
      draft.bathrooms = Math.min(4, Math.max(1, Number(draft.bathrooms) || 1));
      draft.pool = !!draft.pool;
      draft.title = String(draft.title || '').slice(0, 60);
      if (!['modern', 'classic', 'dark', 'mediterranean'].includes(draft.style)) draft.style = 'modern';
      if (remotePlot !== plotId && freeList.includes(remotePlot)) {
        actions.previewBuild(plotId, null);
        plotId = remotePlot;
        q('[data-k="plot"]').value = plotId;
        actions.focusPlot(plotId);
      }
      q('[data-coop-last]').textContent = `Oxirgi o'zgarish: ${String(name || '').split(' ')[0]}`;
      changed(false);
    },
    refresh() {
      if (plotId) sync();
    },
    hide() {
      plotId = null;
      coop = false;
      el.style.transform = 'translateX(115%)';
      el.style.opacity = '0';
    },
  };
  return api;
}

// ─────────────────────────── Haydash simulyatori: asboblar paneli ───────────────────────────
// Aylana asbob (spidometr / taxometr): 270° yoy, strelka CSS transform bilan buriladi (silliq).
const G0 = -135;
const gPt = (a, r) => {
  const t = (a * Math.PI) / 180;
  return [(50 + r * Math.sin(t)).toFixed(2), (50 - r * Math.cos(t)).toFixed(2)];
};
const gArc = (a0, a1, r) => {
  const [x0, y0] = gPt(a0, r);
  const [x1, y1] = gPt(a1, r);
  return `M${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
};
function gaugeSVG(max, step, red, center) {
  let s = `<path d="${gArc(G0, -G0, 45)}" class="g-track"/>`;
  if (red != null && red < max) s += `<path d="${gArc(G0 + (red / max) * 270, -G0, 45)}" class="g-red"/>`;
  const n = Math.round((max / step) * 2);
  for (let i = 0; i <= n; i++) {
    const v = (i * step) / 2;
    const major = i % 2 === 0;
    const a = G0 + (v / max) * 270;
    const [x0, y0] = gPt(a, major ? 36 : 39.5);
    const [x1, y1] = gPt(a, 42.5);
    s += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" class="${major ? 'g-tk' : 'g-tk2'}${red != null && v >= red ? ' r' : ''}"/>`;
    if (major) {
      const [tx, ty] = gPt(a, 28);
      s += `<text x="${tx}" y="${ty}" class="g-num${red != null && v >= red ? ' r' : ''}">${v}</text>`;
    }
  }
  return `<svg viewBox="0 0 100 100" class="gauge">${s}${center}
    <g data-needle class="g-needle"><line x1="50" y1="57" x2="50" y2="11"/></g><circle cx="50" cy="50" r="3.6" class="g-hub"/></svg>`;
}
const gDeg = (frac) => G0 + Math.max(0, Math.min(1.04, frac)) * 270;

// ─────────────────────────── Ko'chada yurish / mashina ───────────────────────────
/** Yuqoridagi rasmli tugma: belgi va ostida kichik nomi */
const tile = (ic, attr, label, title, cls = '') => `<button ${attr} class="tile tile-${ic} ${cls}" title="${title}"><span class="tile-ic">${icon(ic)}</span><span class="tile-tx">${label}</span></button>`;

export function streetPanel(actions) {
  const el = h(`<div class="street-ui absolute inset-0 z-20 pointer-events-none${IS_TOUCH ? ' st-touch' : ''}" style="display:none">
    <div class="absolute left-1/2 -translate-x-1/2 top-24 glass rounded-full px-5 py-2.5 text-sm font-semibold text-sand-50 transition-opacity" data-prompt style="opacity:0"></div>
    <div data-cc class="cc" aria-live="polite"><span data-cc-name class="cc-name"></span><span data-cc-text></span></div>
    <div data-race class="absolute left-1/2 -translate-x-1/2 top-[150px] text-center" style="display:none">
      <div data-race-big class="font-serif text-[88px] leading-none text-sand-50 drop-shadow-[0_4px_18px_rgba(0,0,0,.6)] tabular-nums"></div>
      <div data-race-sub class="glass rounded-full px-4 py-1.5 text-xs font-semibold inline-block mt-2"></div>
    </div>
    <div data-radar class="radar-warn glass" style="display:none">
      <div class="radar-sign"><span data-radar-limit>80</span></div>
      <div class="min-w-0">
        <div class="radar-top">📸 Radar · <b data-radar-dist class="tabular-nums"></b></div>
        <div data-radar-msg class="radar-msg tabular-nums"></div>
      </div>
    </div>
    <div data-job class="absolute right-5 top-5 glass rounded-2xl px-4 py-3 flex items-center gap-3 max-w-[340px]" style="display:none">
      <div data-arrow class="w-10 h-10 shrink-0 rounded-full bg-sand-100 text-ink flex items-center justify-center text-xl font-bold transition-transform">↑</div>
      <div><div data-job-text class="font-semibold text-sm"></div><div data-job-sub class="text-xs text-sand-200 tabular-nums mt-0.5"></div><div data-job-dist class="text-xs text-mute tabular-nums"></div></div>
    </div>
    <div data-shift class="absolute right-5 top-5 glass rounded-2xl p-4 w-[310px] max-w-[calc(100vw-2.5rem)] text-sm" style="display:none"></div>
    <div class="st-top absolute left-5 top-5 flex items-center gap-2">
      <div data-wallet class="glass rounded-full px-4 py-2 text-sm font-semibold tabular-nums"></div>
      <div data-life class="life-pill glass rounded-full px-3.5 py-2 flex items-center gap-3 text-xs font-semibold tabular-nums" style="display:none">
        <span data-lf="food" class="life-stat" title="To'qlik — Sensey Oshxona, restoran yoki uyda ovqatlaning"><span>🍔</span><span class="life-bar"><i></i></span><b></b></span>
        <span data-lf="energy" class="life-stat" title="Energiya — o'z uyingizdagi yotoqxonada uxlang yoki choy iching"><span>⚡</span><span class="life-bar"><i></i></span><b></b></span>
      </div>
    </div>
    <div class="dock pe" data-dock>
      <div class="dock-main sb-btns">
        ${tile('phone', 'data-phone', 'Telefon', 'Telefon: Sensey Go taksi, hamyon, qayiqlar, sozlamalar (P)')}
        ${tile('jobs', 'data-jobs', 'Ishlar', 'Oshxona, yetkazish, taksi, baliq ovi, missiyalar')}
        ${tile('race', 'data-racebtn', 'Poyga', 'Poyga trassasiga borish va raqiblar bilan yugurish')}
        ${tile('car', 'data-car', 'Mashina', 'Mashinani yoningizga chaqirish (C)')}
        ${tile('game', 'data-game', "O'yin", "O'yin rejimi: butun ekran, sichqoncha bilan qarash")}
        ${tile('soundOn', 'data-sound', 'Ovoz', 'Mashina va shahar ovozlari')}
      </div>
      <div class="dock-wx" data-wx>
        ${WEATHER_LIST.map(([k, n]) => `<button data-weather="${k}" class="wx-btn" title="${n}" aria-label="${n}">${icon(k)}</button>`).join('')}
        <span class="dock-div"></span>
        <button data-tod class="wx-btn wx-tod" title="Kun vaqti" aria-label="Kun vaqti"></button>
      </div>
      ${tile('exit', 'data-exit', 'Chiqish', "Ko'chadan bosh sahifaga qaytish", 'dock-exit')}
    </div>
    <div data-pop-wrap class="jobs-pop" style="display:none">
      <div class="pe glass rounded-[22px] p-3 w-[360px] max-w-full">
        <div class="flex items-center justify-between px-1 pb-2">
          <div><div class="text-[11px] uppercase tracking-[0.22em] text-sand-300">Pul ishlash</div><div class="font-serif text-[22px] leading-tight">Ish tanlang</div></div>
          <button data-pop-close class="w-8 h-8 rounded-full btn-ghost flex items-center justify-center">${ICONS.close}</button>
        </div>
        <div class="space-y-1 max-h-[min(62vh,560px)] overflow-y-auto scroll-thin pr-1">${[...JOB_LIST, null, ...MISSION_LIST].map((j) =>
          !j
            ? `<div class="px-1 pt-2.5 pb-1 text-[11px] uppercase tracking-[0.22em] text-sand-300">🎯 Missiyalar</div>`
            : `<button data-pick="${j.kind}" class="w-full text-left rounded-2xl px-3 py-2.5 flex items-center gap-3 bg-white/[.04] border border-white/5 hover:bg-white/[.09] transition">
            <span class="text-2xl leading-none w-8 text-center">${j.icon}</span>
            <span class="min-w-0"><span class="block font-semibold text-[13px]">${esc(j.title)}</span><span class="block text-[11px] text-mute leading-snug">${esc(j.sub)}</span></span></button>`
        ).join('')}</div>
      </div>
    </div>
    <div data-bar class="hud-bar">
      <div class="sb-info">
        <div data-mode class="sb-mode"></div>
        <div data-sub class="sb-sub"></div>
      </div>
      <div data-dash class="dash" style="display:none">
        <div data-speedo class="dash-g"></div>
        <div class="dash-mid">
          <div data-dstat class="dash-stat"></div>
          <div class="dash-fuel" title="Benzin — SENSEY OIL shoxobchasida quying (avtomoykaning yonida)">
            <span data-fuel-ico class="dash-fuel-ico">⛽</span>
            <div class="dash-fbar"><span>E</span><div><i data-fuel></i></div><span>F</span></div>
          </div>
          <div data-liters class="dash-liters"></div>
          <div data-cond class="dash-cond"></div>
        </div>
        <div data-tacho class="dash-g"></div>
      </div>
      <div data-keys class="hud-keys"></div>
      <button data-keysbtn class="hud-keysbtn pe" title="Boshqaruv tugmalari" aria-label="Boshqaruv tugmalari">${icon('keys')}</button>
    </div>
  </div>`);
  // ── ob-havo va kun vaqti: faqat rasmlar, nomsiz ──
  const wx = el.querySelector('[data-wx]');
  let curTime = 'golden';
  wx.querySelectorAll('[data-weather]').forEach(
    (b) =>
      (b.onclick = () => {
        // tor ekranda faqat hozirgi ob-havo turadi: bosilsa — qolganlari ochiladi
        if (b.classList.contains('on') && getComputedStyle(wx).getPropertyValue('--fold').trim() === '1') return wx.classList.toggle('open');
        wx.classList.remove('open');
        actions.setWeather(b.dataset.weather);
      })
  );
  el.querySelector('[data-tod]').onclick = () => {
    const k = TIME_LIST.findIndex((t) => t[0] === curTime);
    actions.setTime(TIME_LIST[(k + 1) % TIME_LIST.length][0]);
  };
  // ── tugmalar yordami: rejim almashganda bir necha soniya ko'rinadi, keyin joy bo'shatadi ──
  const keysEl = el.querySelector('[data-keys]');
  let keysPin = localStorage.getItem('uys-keys') === 'on',
    keysMode = '',
    keysT = 0;
  const showKeys = (ms) => {
    clearTimeout(keysT);
    keysEl.classList.add('on');
    if (!keysPin) keysT = setTimeout(() => keysEl.classList.remove('on'), ms);
  };
  el.querySelector('[data-keysbtn]').onclick = () => {
    keysPin = !keysEl.classList.contains('on') || !keysPin;
    localStorage.setItem('uys-keys', keysPin ? 'on' : 'off');
    if (keysPin) showKeys(0);
    else clearTimeout(keysT), keysEl.classList.remove('on');
    el.querySelector('[data-keysbtn]').classList.toggle('on', keysPin);
  };
  el.querySelector('[data-keysbtn]').classList.toggle('on', keysPin);
  el.querySelector('[data-game]').onclick = () => actions.gameMode();
  el.querySelector('[data-phone]').onclick = () => actions.phone?.();
  el.querySelector('[data-sound]').onclick = () => actions.toggleSound();
  el.querySelector('[data-car]').onclick = () => actions.streetCar();
  el.querySelector('[data-exit]').onclick = () => actions.exitStreet();
  el.querySelector('[data-racebtn]').onclick = () => actions.streetRace();
  // ishlar menyusi: faol ish bo'lsa tugma uni tugatadi, aks holda ro'yxatni ochadi
  const pop = el.querySelector('[data-pop-wrap]');
  const bar = el.querySelector('[data-bar]');
  let curJob = null;
  const showPop = (on) => {
    pop.style.display = on ? '' : 'none';
  };
  el.querySelector('[data-jobs]').onclick = () => {
    if (curJob) return showPop(false), actions.streetJob(curJob);
    showPop(pop.style.display === 'none');
  };
  el.querySelector('[data-pop-close]').onclick = () => showPop(false);
  el.querySelectorAll('[data-pick]').forEach(
    (b) =>
      (b.onclick = () => {
        showPop(false);
        actions.streetJob(b.dataset.pick);
      })
  );
  // ── radar ogohlantirishi ──
  const radarEl = el.querySelector('[data-radar]');
  const radarLimit = el.querySelector('[data-radar-limit]');
  const radarDist = el.querySelector('[data-radar-dist]');
  const radarMsg = el.querySelector('[data-radar-msg]');
  // ── asboblar paneli (spidometr, taxometr, benzin) ──
  const dash = el.querySelector('[data-dash]');
  const speedo = el.querySelector('[data-speedo]');
  const tacho = el.querySelector('[data-tacho]');
  const fuelBar = el.querySelector('[data-fuel]');
  let dashKey = '';
  let spMax = 1;
  let rpmMax = 1;
  let spNeedle = null;
  let rpmNeedle = null;
  let spVal = null;
  let gearEl = null;
  const renderDash = (car, speed) => {
    const k = `${car.top}|${car.red}`;
    if (k !== dashKey) {
      // mashina almashdi — asbob yuzini qayta chizamiz (maks tezlik va qizil zona har xil)
      dashKey = k;
      const step = car.top <= 150 ? 20 : car.top <= 260 ? 40 : 50;
      spMax = Math.ceil(car.top / step) * step;
      rpmMax = Math.ceil(car.red / 1000) + 1;
      speedo.innerHTML = gaugeSVG(spMax, step, null, `<text data-val x="50" y="70" class="g-val">0</text><text x="50" y="80" class="g-unit">km/soat</text>`);
      tacho.innerHTML = gaugeSVG(rpmMax, 1, car.red / 1000, `<text data-gear x="50" y="72" class="g-gear">N</text><text x="50" y="82" class="g-unit">×1000 rpm</text>`);
      spNeedle = speedo.querySelector('[data-needle]');
      rpmNeedle = tacho.querySelector('[data-needle]');
      spVal = speedo.querySelector('[data-val]');
      gearEl = tacho.querySelector('[data-gear]');
    }
    spNeedle.style.transform = `rotate(${gDeg(speed / spMax)}deg)`;
    rpmNeedle.style.transform = `rotate(${gDeg(car.rpm / 1000 / rpmMax)}deg)`;
    spVal.textContent = speed;
    gearEl.textContent = car.stalled ? '—' : car.gear;
    tacho.classList.toggle('redline', car.rpm >= car.red * 0.97);
    const f = Math.max(0, Math.min(100, car.fuel));
    fuelBar.style.width = `${f}%`;
    fuelBar.style.background = f < 12 ? '#f0706a' : f < 30 ? '#f3c45a' : '#7fd69b';
    dash.classList.toggle('low-fuel', f < 12);
    el.querySelector('[data-liters]').textContent = `${car.liters} L`;
    // mashina holati: shikast (ezilgan) va ifloslik — avtomoykada tuzatiladi
    el.querySelector('[data-cond]').innerHTML = `<span class="${car.dmg > 50 ? 'text-bad' : car.dmg > 0 ? 'text-warn' : 'text-ok'}" title="Mashina holati">🔧 ${100 - car.dmg}%</span>${car.dirt > 5 ? `<span class="text-sand-300" title="Ifloslik — avtomoykada yuving">🟤 ${car.dirt}%</span>` : ''}`;
    const st = el.querySelector('[data-dstat]');
    st.textContent = car.fueling ? '⛽ Quyilmoqda' : car.stalled ? "⚠ Dvigatel o'chgan" : f < 12 ? '⛽ Benzin kam!' : '';
    st.className = `dash-stat${car.stalled || f < 12 ? ' bad' : car.fueling ? ' ok' : ''}`;
  };
  // ── hayot simulyatori: to'qlik va energiya ──
  const lifeEl = el.querySelector('[data-life]');
  const lifeParts = Object.fromEntries(
    [...lifeEl.querySelectorAll('[data-lf]')].map((x) => [x.dataset.lf, { root: x, bar: x.querySelector('i'), num: x.querySelector('b') }])
  );
  const renderLife = (life) => {
    lifeEl.style.display = life ? '' : 'none';
    if (!life) return;
    for (const k of ['food', 'energy']) {
      const v = Math.round(life[k]);
      const p = lifeParts[k];
      p.bar.style.width = `${v}%`;
      p.bar.style.background = v < 20 ? '#f0706a' : v < 45 ? '#f3c45a' : k === 'food' ? '#f2a65a' : '#7cc8ff';
      p.num.textContent = `${v}%`;
      p.root.classList.toggle('low', v < 20);
    }
  };
  const key = (k) => `<b class="text-sand-50 px-1.5 py-0.5 rounded bg-white/10 mx-0.5">${k}</b>`;
  // joystik yuz tugmalari (Xbox ranglari: A yashil, B qizil, X ko'k, Y sariq)
  const PB = { A: '#3fb950', B: '#e5534b', X: '#3b82f6', Y: '#e3b341' };
  const pb = (k) => `<b class="pad-btn" style="background:${PB[k]}">${k}</b>`;
  const fmtT = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
  const fmtS = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const barOf = (frac) => {
    const f = Math.max(0, Math.min(1, frac));
    const c = f > 0.55 ? '#7fd69b' : f > 0.25 ? '#f3c45a' : '#f0706a';
    return `<div class="h-1.5 rounded-full bg-white/10 overflow-hidden mt-1"><div class="h-full rounded-full" style="width:${(f * 100).toFixed(0)}%;background:${c}"></div></div>`;
  };
  // Sensey Oshxonadagi smena: buyurtmalar, o'choqlar, qo'ldagi taom
  const shiftHTML = (sh) => {
    const orders = sh.orders.length
      ? sh.orders
          .map(
            (o) => `<div class="rounded-xl bg-white/[.05] px-2.5 py-1.5">
              <div class="flex items-center justify-between gap-2 text-[12px]"><span><b class="text-sand-50">${o.n}-stol</b> ${o.emoji} ${esc(o.name)}</span>
              <span class="text-[11px] ${o.stage === 'menu' ? 'text-sand-300' : 'text-mute'}">${o.stage === 'menu' ? '📝 kuting' : o.stage === 'eat' ? '😋 yeyapti' : '⏳ kutyapti'}</span></div>
              ${o.frac == null ? '' : barOf(o.frac)}</div>`
          )
          .join('')
      : `<div class="text-[12px] text-mute px-1">Hozircha mijoz yo'q — tez orada kirib keladi…</div>`;
    const stations = sh.stations.length
      ? `<div class="text-[10px] uppercase tracking-[0.2em] text-mute mt-3 mb-1">O'choqlar</div><div class="space-y-1">${sh.stations
          .map(
            (st) => `<div class="text-[12px] px-1"><div class="flex justify-between"><span>${st.emoji} ${esc(st.name)}</span><span class="${st.state === 'burnt' ? 'text-bad' : st.state === 'ready' ? 'text-ok' : 'text-mute'}">${st.state === 'cook' ? `${Math.round(st.frac * 100)}%` : st.state === 'ready' ? '✅ tayyor — oling' : '🔥 kuydi!'}</span></div>
              ${st.state === 'cook' ? `<div class="h-1 rounded-full bg-white/10 overflow-hidden mt-1"><div class="h-full rounded-full bg-sand-200" style="width:${(st.frac * 100).toFixed(0)}%"></div></div>` : ''}</div>`
          )
          .join('')}</div>`
      : '';
    return `<div class="flex items-center justify-between">
        <div><div class="text-[10px] uppercase tracking-[0.22em] text-sand-300">Smenada · ${fmtS(sh.time)}</div><div class="font-serif text-[22px] leading-tight">👨‍🍳 Sensey Oshxona</div></div>
      </div>
      <div class="grid grid-cols-3 gap-1.5 mt-2.5 text-center">
        <div class="rounded-xl bg-white/[.05] py-1.5"><div class="font-semibold tabular-nums">${sh.served}</div><div class="text-[10px] text-mute">xizmat</div></div>
        <div class="rounded-xl bg-white/[.05] py-1.5"><div class="font-semibold tabular-nums ${sh.lost ? 'text-bad' : ''}">${sh.lost}</div><div class="text-[10px] text-mute">ketib qoldi</div></div>
        <div class="rounded-xl bg-white/[.05] py-1.5"><div class="font-semibold tabular-nums text-ok">${money(sh.earned)}</div><div class="text-[10px] text-mute">ishlandi</div></div>
      </div>
      <div class="mt-2.5 rounded-xl px-2.5 py-2 text-[12px] ${sh.carry ? (sh.carry.burnt ? 'bg-[#f0706a]/15' : 'bg-[#7fd69b]/15') : 'bg-white/[.04] text-mute'}">${
        sh.carry ? `🍽 Qo'lingizda: <b>${sh.carry.emoji} ${sh.carry.burnt ? 'kuygan ' : ''}${esc(sh.carry.name)}</b>` : "🍽 Qo'lingiz bo'sh"
      }</div>
      <div class="text-[10px] uppercase tracking-[0.2em] text-mute mt-3 mb-1">Buyurtmalar</div>
      <div class="space-y-1">${orders}</div>
      ${stations}
      ${sh.dirty.length ? `<div class="mt-2.5 text-[12px] text-sand-200">🧽 Tozalash kerak: ${sh.dirty.map((n) => `${n}-stol`).join(', ')}</div>` : ''}
      <div class="mt-3 text-[10.5px] text-mute leading-relaxed">Stol yonida ${key('E')} — buyurtma olish / taomni berish · orqadagi o'choq yonida ${key('E')} — pishirish va olish · eshikdan chiqsangiz smena tugaydi</div>`;
  };
  const cc = el.querySelector('[data-cc]');
  // subtitr pastki paneldan yuqorida tursin: panel balandligi yozuv va asboblarga qarab o'zgaradi
  new ResizeObserver(() => document.documentElement.style.setProperty('--bar-h', `${bar.offsetHeight}px`)).observe(bar);
  /** Tugma yozuvi va belgisi (faqat o'zgarganda — har kadr DOM'ga tegilmaydi) */
  const setTile = (sel, name, label, active) => {
    const b = el.querySelector(sel),
      key = name + '|' + label + '|' + active;
    if (b.dataset.k === key) return;
    b.dataset.k = key;
    b.querySelector('.tile-ic').innerHTML = icon(name);
    b.querySelector('.tile-tx').textContent = label;
    b.classList.toggle('busy', !!active);
  };
  return {
    el,
    /** Tanlangan ob-havo va kun vaqti belgilari */
    setEnv(weather, time) {
      wx.querySelectorAll('[data-weather]').forEach((b) => b.classList.toggle('on', b.dataset.weather === weather));
      if (time !== curTime || !el.querySelector('[data-tod]').innerHTML) el.querySelector('[data-tod]').innerHTML = icon(time);
      curTime = time;
    },
    /** Subtitr: { name, text, phone, scared } yoki null — yopish */
    subtitle(s) {
      cc.classList.toggle('on', !!s);
      if (!s) return;
      cc.classList.toggle('scared', !!s.scared);
      cc.querySelector('[data-cc-name]').textContent = `${s.phone ? '📱 ' : ''}${s.name}:`;
      cc.querySelector('[data-cc-text]').textContent = s.text;
    },
    render(s) {
      el.style.display = s ? '' : 'none';
      if (!s) return showPop(false), cc.classList.remove('on');
      const cabOn = s.cab?.state === 'riding';
      el.querySelector('[data-mode]').textContent = cabOn ? `🚕 Taksida · ${s.cab.speed} km/soat` : s.arena ? (s.arena === 'watch' ? '🎟 Tribunada' : s.arena === 'fest' ? '🎆 Bayramda' : "⚽ Maydonda") : s.boat ? `${s.boat.emoji} ${s.boat.name} · ${s.boat.speed} km/soat` : s.driving ? `🚗 ${s.car?.name || 'Mashinada'}` : s.ride ? (s.ride === 'bus' ? '🚌 Avtobusda' : '🚇 Metroda') : s.under ? '🚇 Metro bekatida' : '🚶 Ko\'chada';
      el.querySelector('[data-sub]').textContent = s.area || (s.driving ? "Sensey City yo'llari" : 'Piyoda sayr');
      el.classList.toggle('is-driving', !!s.driving);
      // radar: oldinda bo'lsa — cheklov, masofa va hozirgi tezlik holati
      const rd = s.driving ? s.radar : null;
      radarEl.style.display = rd ? '' : 'none';
      if (rd) {
        const over = s.speed > rd.limit;
        radarLimit.textContent = rd.limit;
        radarDist.textContent = rd.dist > 3 ? `${rd.dist} m` : 'shu yerda';
        radarMsg.textContent = over ? `Sekinlang! ${s.speed} → ${rd.limit} km/soat` : `${rd.limit} km/soatdan oshmang · siz ${s.speed} ✓`;
        radarEl.classList.toggle('over', over);
      }
      dash.style.display = s.driving && s.car ? '' : 'none';
      if (s.driving && s.car) renderDash(s.car, s.speed);
      renderLife(s.life);
      const km = `${s.pad}|${s.arena}|${cabOn}|${!!s.boat}|${!!s.driving}|${s.ride}`;
      if (km !== keysMode) {
        keysMode = km;
        showKeys(11000);
      }
      keysEl.innerHTML = s.pad
        ? s.driving
          ? `🎮 ${key('RT')} gaz · ${key('LT')} tormoz · ${key('Chap stik')} rul · ${key('RB')} nitro · ${pb('A')} sakrash · ${key('LB')} signal · ${pb('Y')} tushish · ${key("O'ng stik")} kamera`
          : `🎮 ${key('Chap stik')} yurish · ${key("O'ng stik")} qarash · ${key('RB')} yugurish · ${pb('A')} sakrash · ${pb('Y')} amal (mashina/uy) · ${pb('X')} mashina chaqirish`
        : s.arena === 'watch' || s.arena === 'fest'
        ? `sichqoncha — atrofga${s.arena === 'fest' ? ' va osmonga (salyut!)' : ''} qarash · ${key('E')} stadiondan chiqish`
        : s.arena === 'play'
        ? `${key('W A S D')} yugurish (to'p oyog'ingizda yuradi) · ${key('Shift')} tezroq · ${key('E')} to'pni tepish (qaragan tomonga, yuqoriga qarasangiz — baland) · tunnelda ${key('E')} — chiqish`
        : cabOn
        ? `🚕 ${s.cab.dest} gacha ${s.cab.left} m · ${key('Space')} safarni o'tkazib yuborish · ${key('E')} shu yerda tushish · sichqoncha — atrofga qarash`
        : s.boat
        ? `${key('W')} gaz · ${key('S')} orqaga · ${key('A')}${key('D')} rul · ${key('Shift')} tezroq · sichqoncha — kamera · ${key('E')} qirg'oq/pirs/dacha yonida tushish`
        : s.driving
        ? `${key('W')} gaz · ${key('S')} tormoz · ${key('A')}${key('D')} rul · ${key('Shift')} nitro · ${key('Space')} sakrash · ${key('H')} signal · ${key('E')} tushish${s.race ? ` · ${key('R')} poygani to'xtatish` : ''}`
        : `${key('W A S D')} yurish · ${key('Shift')} yugurish · ${key('Space')} sakrash · sichqoncha — qarash · ${key('E')} mashina/uy · ${key('C')} mashina`;
      el.querySelector('[data-car]').style.display = s.driving || s.boat || cabOn || s.arena ? 'none' : '';
      setTile('[data-sound]', s.sound ? 'soundOn' : 'soundOff', 'Ovoz', false);
      el.querySelector('[data-sound]').title = s.sound ? "Ovozni o'chirish" : 'Ovozni yoqish';
      el.querySelector('[data-game]').style.display = s.driving ? 'none' : '';
      const g = store.get();
      el.querySelector('[data-wallet]').textContent = g.user && g.game ? `💰 ${money(g.game.balance)}` : '💰 Kirmagansiz';
      // topshiriq tugmalari (faol bo'lsa — "bekor qilish")
      const job = s.job;
      curJob = job?.kind || null;
      const jbtn = el.querySelector('[data-jobs]');
      setTile('[data-jobs]', 'jobs', job ? 'Tugatish' : 'Ishlar', !!job);
      jbtn.title = job ? `${job.mission ? 'Missiyani' : `Ishni (${JOB_NAME[job.kind] || job.kind})`} tugatish` : 'Oshxona, yetkazish, taksi, baliq ovi, missiyalar';
      if (job) showPop(false);
      const racing = !!s.race && s.race.mode !== 'done';
      setTile('[data-racebtn]', 'race', racing ? "To'xtatish" : 'Poyga', racing);
      const pr = el.querySelector('[data-prompt]');
      const showPrompt = s.prompt && (!s.driving || s.prompt !== 'E — mashinadan tushish');
      pr.textContent = (s.pad ? s.prompt?.replace(/^E —/, '🎮 Y —') : s.prompt) || ''; // joystikda amal tugmasi — Y
      pr.style.opacity = showPrompt ? '1' : '0';
      // poyga
      const r = s.race;
      const rb = el.querySelector('[data-race]');
      rb.style.display = r ? '' : 'none';
      if (r) {
        const big = el.querySelector('[data-race-big]');
        const sub = el.querySelector('[data-race-sub]');
        if (r.mode === 'countdown') {
          big.textContent = r.countdown > 0 ? r.countdown : 'START!';
          sub.textContent = 'Tayyorlaning…';
        } else if (r.mode === 'run') {
          big.textContent = fmtT(r.time);
          sub.textContent = `${r.place ? `🏎 ${r.place}/${r.racers}-o'rin · ` : ''}Nazorat nuqtasi ${r.cp}/${r.total} · oltin halqa tomon haydang`;
        } else {
          big.textContent = fmtT(r.last || 0);
          sub.textContent = r.place ? `${['🥇', '🥈', '🥉'][r.place - 1] || '🏁'} Marra! ${r.place}-o'rin` : '🏁 Marra! Natija saqlandi';
        }
      }
      // ish
      const jb = el.querySelector('[data-job]');
      const shBox = el.querySelector('[data-shift]');
      shBox.style.display = s.shift ? '' : 'none';
      if (s.shift) shBox.innerHTML = shiftHTML(s.shift);
      jb.style.display = job && !s.shift ? '' : 'none';
      if (job && !s.shift) {
        el.querySelector('[data-job-text]').textContent = job.text;
        const sub = el.querySelector('[data-job-sub]');
        sub.textContent = job.sub || '';
        sub.style.display = job.sub ? '' : 'none';
        const dist = el.querySelector('[data-job-dist]');
        dist.textContent = job.hideArrow ? '' : `${job.dist} m`;
        dist.style.display = job.hideArrow ? 'none' : '';
        const ar = el.querySelector('[data-arrow]');
        ar.style.display = job.hideArrow ? 'none' : '';
        ar.style.transform = `rotate(${job.angle}rad)`;
      }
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
