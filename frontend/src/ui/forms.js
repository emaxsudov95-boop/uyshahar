// Formalar: kirish/ro'yxatdan o'tish, ko'rishga yozilish, shaxsiy kabinet, yangi e'lon
import { Auth, Favorites, Inquiries, Properties, TOKEN_KEY, errMsg } from '../api.js';
import { store } from '../store.js';
import { ICONS, INQUIRY_STATUS, STYLE_NAMES, esc, fmtDate, fmtPricePlain, h } from '../utils.js';
import { modal, toast } from './components.js';

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function busy(btn, on, text) {
  btn.disabled = on;
  if (on) {
    btn.dataset.text = btn.innerHTML;
    btn.innerHTML = text || 'Yuborilmoqda…';
  } else if (btn.dataset.text) btn.innerHTML = btn.dataset.text;
}

// ─────────────────────────── Kirish / Ro'yxatdan o'tish ───────────────────────────
export function openAuth(mode = 'login', onDone) {
  const el = h(`<div class="p-7 pt-8">
    <div class="font-serif text-[34px] leading-none" data-title></div>
    <div class="text-sm text-mute mt-2" data-sub></div>
    <div class="mt-5 glass-light rounded-full p-1 flex text-sm font-semibold">
      <button data-tab="login" class="flex-1 rounded-full py-2">Kirish</button>
      <button data-tab="register" class="flex-1 rounded-full py-2">Ro'yxatdan o'tish</button>
    </div>
    <form class="mt-5 space-y-3" novalidate>
      <div data-reg><label class="label">Ism familiya</label><input name="name" class="field" placeholder="Masalan: Aziz Karimov" autocomplete="name" /></div>
      <div><label class="label">Email</label><input name="email" type="email" class="field" placeholder="siz@pochta.uz" autocomplete="email" required /></div>
      <div data-reg><label class="label">Telefon</label><input name="phone" class="field" placeholder="+998 90 123 45 67" autocomplete="tel" /></div>
      <div><label class="label">Parol</label><input name="password" type="password" class="field" placeholder="Kamida 6 ta belgi" autocomplete="current-password" required minlength="6" /></div>
      <div data-reg>
        <label class="label">Men…</label>
        <div class="grid grid-cols-2 gap-2 text-sm">
          <label class="glass-light rounded-xl p-3 flex items-center gap-2 cursor-pointer"><input type="radio" name="role" value="user" checked class="accent-[#dccbb0]"/> Uy qidiryapman</label>
          <label class="glass-light rounded-xl p-3 flex items-center gap-2 cursor-pointer"><input type="radio" name="role" value="agent" class="accent-[#dccbb0]"/> Agent / sotuvchi</label>
        </div>
      </div>
      <div data-err class="text-bad text-sm min-h-5"></div>
      <button class="btn btn-primary w-full !py-3" data-submit></button>
    </form>
  </div>`);
  const m = modal(el);
  const form = el.querySelector('form');
  const set = (md) => {
    mode = md;
    el.querySelector('[data-title]').textContent = md === 'login' ? 'Xush kelibsiz' : 'Hisob yaratish';
    el.querySelector('[data-sub]').textContent = md === 'login' ? 'Sevimli uylaringiz va arizalaringiz sizni kutmoqda.' : "Uylarni saqlang, ko'rishga yoziling yoki o'z e'loningizni joylang.";
    el.querySelectorAll('[data-reg]').forEach((x) => (x.style.display = md === 'login' ? 'none' : ''));
    el.querySelectorAll('[data-tab]').forEach((b) => {
      b.classList.toggle('bg-sand-100', b.dataset.tab === md);
      b.classList.toggle('text-ink', b.dataset.tab === md);
    });
    el.querySelector('[data-submit]').textContent = md === 'login' ? 'Kirish' : "Ro'yxatdan o'tish";
    el.querySelector('[data-err]').textContent = '';
  };
  el.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => set(b.dataset.tab)));
  set(mode);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(form);
    const err = el.querySelector('[data-err]');
    if (!d.email || !d.password) return (err.textContent = 'Email va parolni kiriting');
    if (mode === 'register' && !d.name) return (err.textContent = 'Ismingizni kiriting');
    if (d.password.length < 6) return (err.textContent = "Parol kamida 6 ta belgidan iborat bo'lsin");
    const btn = el.querySelector('[data-submit]');
    busy(btn, true, 'Kutilmoqda…');
    try {
      const res = mode === 'login' ? await Auth.login({ email: d.email, password: d.password }) : await Auth.register(d);
      localStorage.setItem(TOKEN_KEY, res.token);
      store.set({ user: res.user, favorites: new Set((res.user.favorites || []).map(String)) });
      toast(mode === 'login' ? `Xush kelibsiz, ${res.user.name}!` : "Hisob yaratildi!");
      m.close();
      onDone?.(res.user);
    } catch (ex) {
      err.textContent = errMsg(ex);
    } finally {
      busy(btn, false);
    }
  };
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY);
  store.set({ user: null, favorites: new Set() });
  toast('Tizimdan chiqdingiz');
}

// ─────────────────────────── Ko'rishga yozilish ───────────────────────────
export function openInquiry(p) {
  const u = store.get().user;
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const el = h(`<div class="p-7 pt-8">
    <div class="text-[11px] uppercase tracking-[0.22em] text-mute">Ko'rishga yozilish</div>
    <div class="font-serif text-[30px] leading-tight mt-1">${esc(p.title)}</div>
    <div class="text-sm text-sand-300 mt-1">${esc(fmtPricePlain(p))}</div>
    <form class="mt-5 space-y-3">
      <div><label class="label">Ismingiz</label><input name="name" class="field" required value="${esc(u?.name || '')}" /></div>
      <div><label class="label">Telefon</label><input name="phone" class="field" required placeholder="+998 __ ___ __ __" value="${esc(u?.phone || '')}" /></div>
      <div><label class="label">Qulay sana</label><input name="date" type="date" class="field" min="${tomorrow}" value="${tomorrow}" /></div>
      <div><label class="label">Izoh</label><textarea name="message" rows="3" class="field resize-none" placeholder="Masalan: shanba kuni tushdan keyin qulay"></textarea></div>
      <div data-err class="text-bad text-sm min-h-5"></div>
      <button class="btn btn-primary w-full !py-3" data-submit>Arizani yuborish</button>
    </form>
  </div>`);
  const m = modal(el);
  const form = el.querySelector('form');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(form);
    if (!d.name || !d.phone) return (el.querySelector('[data-err]').textContent = 'Ism va telefonni kiriting');
    if (store.get().offline) return (el.querySelector('[data-err]').textContent = "Server bilan aloqa yo'q — ariza yuborib bo'lmaydi");
    const btn = el.querySelector('[data-submit]');
    busy(btn, true);
    try {
      await Inquiries.create({ ...d, property: p._id });
      m.close();
      toast("Ariza qabul qilindi! Agent tez orada bog'lanadi.");
    } catch (ex) {
      el.querySelector('[data-err]').textContent = errMsg(ex);
    } finally {
      busy(btn, false);
    }
  };
}

// ─────────────────────────── Shaxsiy kabinet ───────────────────────────
export function openCabinet(tab = 'favorites', ctx) {
  const u = store.get().user;
  if (!u) return openAuth('login', () => openCabinet(tab, ctx));
  const canList = u.role === 'agent' || u.role === 'admin';
  if (tab === 'add' && !canList) {
    toast("E'lon joylash uchun agent hisobi kerak", 'warn');
    tab = 'favorites';
  }
  const roleName = { user: 'Xaridor', agent: 'Agent', admin: 'Administrator' }[u.role];
  const el = h(`<div class="flex flex-col md:flex-row min-h-[560px]">
    <div class="md:w-60 shrink-0 p-6 md:border-r border-white/5">
      <div class="w-14 h-14 rounded-full bg-sand-200 text-ink font-bold text-lg flex items-center justify-center">${esc(u.name.split(' ').map((x) => x[0]).join('').slice(0, 2))}</div>
      <div class="font-serif text-2xl mt-3 leading-tight">${esc(u.name)}</div>
      <div class="text-xs text-mute">${esc(u.email)} · ${roleName}</div>
      <nav class="mt-6 flex md:flex-col gap-1 text-sm font-semibold overflow-x-auto">
        <button data-tab="favorites" class="text-left rounded-xl px-3 py-2.5">${ICONS.heart.replace('w-4 h-4', 'w-4 h-4 inline mr-2')}Sevimlilar</button>
        <button data-tab="inquiries" class="text-left rounded-xl px-3 py-2.5">Arizalar</button>
        ${canList ? `<button data-tab="mine" class="text-left rounded-xl px-3 py-2.5">E'lonlarim</button><button data-tab="add" class="text-left rounded-xl px-3 py-2.5">${ICONS.plus.replace('w-4 h-4', 'w-4 h-4 inline mr-2')}Yangi e'lon</button>` : ''}
        <button data-logout class="text-left rounded-xl px-3 py-2.5 text-bad md:mt-6">Chiqish</button>
      </nav>
    </div>
    <div data-pane class="flex-1 p-6 md:p-8 min-w-0"></div>
  </div>`);
  const m = modal(el, { width: 'max-w-5xl' });
  const pane = el.querySelector('[data-pane]');
  el.querySelector('[data-logout]').onclick = () => {
    logout();
    m.close();
  };
  const show = async (t) => {
    el.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('bg-white/10', b.dataset.tab === t));
    pane.innerHTML = `<div class="text-mute text-sm py-10">Yuklanmoqda…</div>`;
    try {
      if (t === 'favorites') await renderFavorites(pane, m, ctx);
      if (t === 'inquiries') await renderInquiries(pane, u);
      if (t === 'mine') await renderMine(pane, m, ctx);
      if (t === 'add') await renderListingForm(pane, m, ctx);
    } catch (ex) {
      pane.innerHTML = `<div class="text-bad text-sm py-10">${esc(errMsg(ex))}</div>`;
    }
  };
  el.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => show(b.dataset.tab)));
  show(tab);
}

function propRow(p, extra = '') {
  return `<div class="flex items-center gap-3 rounded-2xl bg-white/[.03] border border-white/5 p-3">
    <div class="flex-1 min-w-0"><div class="font-semibold truncate">${esc(p.title)}</div>
    <div class="text-xs text-mute">${STYLE_NAMES[p.style] || ''} · ${p.kind === 'apartment' ? `${p.towerFloor}-qavat` : `${p.plot}-uchastka`} · ${p.area} m²</div></div>
    <div class="font-serif text-xl whitespace-nowrap">${esc(fmtPricePlain(p))}</div>${extra}</div>`;
}

async function renderFavorites(pane, m, ctx) {
  const list = await Favorites.list();
  pane.innerHTML = `<h3 class="font-serif text-3xl">Sevimli uylar</h3><div class="mt-5 space-y-2" data-list></div>`;
  const box = pane.querySelector('[data-list]');
  if (!list.length) box.innerHTML = `<div class="text-mute text-sm py-8">Hali sevimli uy yo'q. Uy kartasidagi ♥ tugmasini bosing.</div>`;
  for (const p of list) {
    const row = h(propRow(p, `<button class="btn btn-ghost !py-2 text-xs">Ko'rish</button>`));
    row.querySelector('button').onclick = () => {
      m.close();
      ctx?.select(p._id);
    };
    box.appendChild(row);
  }
}

async function renderInquiries(pane, u) {
  const list = await Inquiries.list();
  const manage = u.role === 'agent' || u.role === 'admin';
  pane.innerHTML = `<h3 class="font-serif text-3xl">${manage ? 'Kelgan arizalar' : 'Mening arizalarim'}</h3>
    <div class="text-sm text-mute mt-1">${manage ? "Mijozlarning uyni ko'rishga yozilishlari" : "Siz yuborgan ko'rish so'rovlari"}</div>
    <div class="mt-5 space-y-2" data-list></div>`;
  const box = pane.querySelector('[data-list]');
  if (!list.length) box.innerHTML = `<div class="text-mute text-sm py-8">Arizalar yo'q.</div>`;
  for (const q of list) {
    const row = h(`<div class="rounded-2xl bg-white/[.03] border border-white/5 p-4">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0"><div class="font-semibold">${esc(q.property?.title || "O'chirilgan e'lon")}</div>
        <div class="text-xs text-mute mt-0.5">${esc(q.name)} · ${esc(q.phone)} · ko'rish sanasi: ${fmtDate(q.date)}</div></div>
        <div data-status></div>
      </div>
      ${q.message ? `<div class="text-sm text-sand-100/80 mt-2">${esc(q.message)}</div>` : ''}
      <div class="text-[11px] text-mute mt-2">Yuborilgan: ${fmtDate(q.createdAt)}</div>
    </div>`);
    const st = row.querySelector('[data-status]');
    if (manage) {
      const sel = h(`<select class="field !py-1.5 !text-xs !w-auto">${Object.entries(INQUIRY_STATUS)
        .map(([k, v]) => `<option value="${k}" ${q.status === k ? 'selected' : ''}>${v}</option>`)
        .join('')}</select>`);
      sel.onchange = async () => {
        try {
          await Inquiries.setStatus(q._id, sel.value);
          toast('Holat yangilandi');
        } catch (ex) {
          toast(errMsg(ex), 'error');
        }
      };
      st.appendChild(sel);
    } else st.innerHTML = `<span class="chip !cursor-default">${INQUIRY_STATUS[q.status]}</span>`;
    box.appendChild(row);
  }
}

async function renderMine(pane, m, ctx) {
  const list = await Properties.mine();
  pane.innerHTML = `<div class="flex items-end justify-between"><h3 class="font-serif text-3xl">E'lonlarim</h3><button data-new class="btn btn-primary !py-2">${ICONS.plus} Yangi e'lon</button></div><div class="mt-5 space-y-2" data-list></div>`;
  pane.querySelector('[data-new]').onclick = () => renderListingForm(pane, m, ctx);
  const box = pane.querySelector('[data-list]');
  if (!list.length) box.innerHTML = `<div class="text-mute text-sm py-8">Hali e'lon joylamagansiz.</div>`;
  for (const p of list) {
    const row = h(
      propRow(
        p,
        `<div class="flex gap-1.5"><button data-view class="btn btn-ghost !py-2 text-xs">Ko'rish</button><button data-edit class="btn btn-ghost !py-2 text-xs">Tahrirlash</button><button data-del class="btn btn-ghost !py-2 text-xs !text-bad">O'chirish</button></div>`
      )
    );
    row.querySelector('[data-view]').onclick = () => {
      m.close();
      ctx?.select(p._id);
    };
    row.querySelector('[data-edit]').onclick = () => renderListingForm(pane, m, ctx, p);
    row.querySelector('[data-del]').onclick = async () => {
      if (!confirm(`"${p.title}" e'lonini o'chirasizmi? Bu amalni qaytarib bo'lmaydi.`)) return;
      try {
        await Properties.remove(p._id);
        toast("E'lon o'chirildi");
        await ctx?.reload();
        renderMine(pane, m, ctx);
      } catch (ex) {
        toast(errMsg(ex), 'error');
      }
    };
    box.appendChild(row);
  }
}

async function renderListingForm(pane, m, ctx, edit = null) {
  const plots = await Properties.plots();
  const free = edit?.plot ? [...new Set([edit.plot, ...plots.free])].sort((a, b) => a - b) : plots.free;
  const v = (k, d = '') => esc(edit?.[k] ?? d);
  const sel = (k, val) => ((edit?.[k] ?? '') === val ? 'selected' : '');
  pane.innerHTML = `<h3 class="font-serif text-3xl">${edit ? "E'lonni tahrirlash" : "Yangi e'lon"}</h3>
    <div class="text-sm text-mute mt-1">${edit ? "O'zgarishlar 3D shaharda darhol ko'rinadi." : "Uy shaharchaning bo'sh uchastkasida avtomatik 3D'da quriladi — ichki xonalari bilan."}</div>
    <form class="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3">
      <div class="col-span-2 md:col-span-4"><label class="label">Sarlavha</label><input name="title" class="field" required value="${v('title')}" placeholder="Masalan: Bog'li zamonaviy villa"/></div>
      <div class="col-span-2 md:col-span-4"><label class="label">Tavsif</label><textarea name="description" rows="3" class="field resize-none">${v('description')}</textarea></div>
      <div><label class="label">Turi</label><select name="kind" class="field"><option value="house" ${sel('kind', 'house')}>Hovli uy</option><option value="apartment" ${sel('kind', 'apartment')}>Kvartira (minorada)</option></select></div>
      <div data-house><label class="label">Uslub</label><select name="style" class="field">${['modern', 'classic', 'dark', 'mediterranean'].map((s) => `<option value="${s}" ${sel('style', s)}>${STYLE_NAMES[s]}</option>`).join('')}</select></div>
      <div data-house><label class="label">Uchastka</label><select name="plot" class="field">${free.length ? free.map((n) => `<option value="${n}" ${edit?.plot === n ? 'selected' : ''}>${n}-uchastka</option>`).join('') : '<option value="">Bo\'sh uchastka yo\'q</option>'}</select></div>
      <div data-apt style="display:none"><label class="label">Qavat (1–28)</label><input name="towerFloor" type="number" min="1" max="28" class="field" value="${v('towerFloor', 20)}"/></div>
      <div><label class="label">Bitim</label><select name="dealType" class="field"><option value="sale" ${sel('dealType', 'sale')}>Sotuv</option><option value="rent" ${sel('dealType', 'rent')}>Ijara (oyiga)</option></select></div>
      <div><label class="label">Narx ($)</label><input name="price" type="number" min="0" required class="field" value="${v('price')}"/></div>
      <div><label class="label">Maydon (m²)</label><input name="area" type="number" min="40" max="600" required class="field" value="${v('area', 180)}"/></div>
      <div><label class="label">Yer maydoni (m²)</label><input name="landArea" type="number" min="0" class="field" value="${v('landArea', 1000)}"/></div>
      <div><label class="label">Yotoqxonalar</label><input name="bedrooms" type="number" min="1" max="6" class="field" value="${v('bedrooms', 3)}"/></div>
      <div><label class="label">Hammomlar</label><input name="bathrooms" type="number" min="1" max="5" class="field" value="${v('bathrooms', 2)}"/></div>
      <div data-house><label class="label">Qavatlar</label><select name="floors" class="field"><option value="1" ${edit?.floors === 1 ? 'selected' : ''}>1</option><option value="2" ${edit?.floors !== 1 ? 'selected' : ''}>2</option></select></div>
      <div><label class="label">Garaj (joy)</label><select name="garage" class="field">${[0, 1, 2].map((n) => `<option value="${n}" ${(edit?.garage ?? 1) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div><label class="label">Qurilgan yili</label><input name="yearBuilt" type="number" min="1950" max="2030" class="field" value="${v('yearBuilt', 2025)}"/></div>
      <div><label class="label">Holati</label><select name="status" class="field"><option value="available" ${sel('status', 'available')}>Faol</option><option value="reserved" ${sel('status', 'reserved')}>Band qilingan</option><option value="sold" ${sel('status', 'sold')}>Sotilgan</option></select></div>
      <div><label class="label">Tuman</label><input name="district" class="field" value="${v('district', 'Markaz')}"/></div>
      <div class="col-span-2 md:col-span-3"><label class="label">Manzil</label><input name="address" class="field" value="${v('address')}"/></div>
      <div class="col-span-2 md:col-span-3"><label class="label">Qulayliklar (vergul bilan)</label><input name="features" class="field" value="${esc((edit?.features || []).join(', '))}" placeholder="Basseyn, Kamin, Aqlli uy"/></div>
      <label class="flex items-center gap-2 text-sm mt-6" data-house><input type="checkbox" name="pool" ${edit?.pool ? 'checked' : ''} class="w-4 h-4 accent-[#dccbb0]"/> Basseyn bor</label>
      <div data-err class="col-span-2 md:col-span-4 text-bad text-sm min-h-5"></div>
      <div class="col-span-2 md:col-span-4 flex gap-2"><button class="btn btn-primary !py-3 !px-6" data-submit>${edit ? 'Saqlash' : "E'lonni joylash va 3D'da qurish"}</button></div>
    </form>`;
  const form = pane.querySelector('form');
  const kind = form.querySelector('[name=kind]');
  const sync = () => {
    const apt = kind.value === 'apartment';
    form.querySelectorAll('[data-house]').forEach((x) => (x.style.display = apt ? 'none' : ''));
    form.querySelectorAll('[data-apt]').forEach((x) => (x.style.display = apt ? '' : 'none'));
  };
  kind.onchange = sync;
  sync();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(form);
    const err = form.querySelector('[data-err]');
    const body = {
      title: d.title,
      description: d.description,
      kind: d.kind,
      style: d.kind === 'apartment' ? 'tower' : d.style,
      dealType: d.dealType,
      status: d.status,
      price: Number(d.price),
      area: Number(d.area),
      landArea: Number(d.landArea) || 0,
      bedrooms: Number(d.bedrooms),
      bathrooms: Number(d.bathrooms),
      floors: d.kind === 'apartment' ? 1 : Number(d.floors),
      garage: Number(d.garage),
      pool: d.kind === 'apartment' ? false : !!d.pool,
      yearBuilt: Number(d.yearBuilt),
      district: d.district,
      address: d.address,
      features: d.features ? d.features.split(',').map((s) => s.trim()).filter(Boolean) : [],
    };
    if (d.kind === 'apartment') body.towerFloor = Number(d.towerFloor);
    else body.plot = Number(d.plot);
    if (!body.title || !body.price) return (err.textContent = 'Sarlavha va narxni kiriting');
    if (d.kind !== 'apartment' && !body.plot) return (err.textContent = "Bo'sh uchastka tanlang");
    const btn = form.querySelector('[data-submit]');
    busy(btn, true, 'Saqlanmoqda…');
    try {
      const saved = edit ? await Properties.update(edit._id, body) : await Properties.create(body);
      toast(edit ? "E'lon yangilandi" : "E'lon joylandi — uy 3D shaharchada qurildi!");
      await ctx?.reload();
      m.close();
      ctx?.select(saved._id);
    } catch (ex) {
      err.textContent = errMsg(ex);
    } finally {
      busy(btn, false);
    }
  };
}

// ─────────────────────────── Qanday ishlaydi ───────────────────────────
export function openHow(onCoach) {
  const step = (n, t, d) => `<div class="flex gap-4"><div class="font-serif text-4xl text-sand-300 w-8">${n}</div><div><div class="font-semibold">${t}</div><div class="text-sm text-mute mt-1">${d}</div></div></div>`;
  const el = h(`<div class="p-8">
    <div class="text-[11px] uppercase tracking-[0.3em] text-[#ff6fae]">Sensey City</div>
    <div class="font-serif text-[38px] leading-tight mt-2">Qanday ishlaydi?</div>
    <div class="mt-6 space-y-5">
      ${step(1, 'Shaharchani kezing', "Sichqoncha bilan aylantiring, g'ildirak bilan yaqinlashtiring. Narx belgisini yoki uyni bosing.")}
      ${step(2, 'Uyning ichiga kiring', "«Ichkariga kirish» — uy kesilgan 3D reja ko'rinishida ochiladi. Xonani bosing — kamera ichkariga uchib kiradi.")}
      ${step(3, 'Xonama-xona yuring', "Polni bosib yuring, W A S D tugmalari bilan harakatlaning, garaj eshigini oching.")}
      ${step(4, "Ko'rishga yoziling", "Yoqqan uyni sevimlilarga qo'shing va agent bilan uchrashuvga ariza qoldiring.")}
    </div>
    <div class="mt-7 text-xs text-mute">Kun vaqtini (kunduz, oqshom, tun) yuqoridagi tugmalar bilan o'zgartiring — tunda derazalar va ko'cha chiroqlari yonadi.</div>
    ${onCoach ? `<button data-coach class="btn btn-primary w-full mt-6">🚶 Ko'chada o'yin yo'riqnomasini boshlash</button>` : ''}
  </div>`);
  const m = modal(el, { width: 'max-w-lg' });
  const cb = el.querySelector('[data-coach]');
  if (cb)
    cb.onclick = () => {
      m.close();
      onCoach();
    };
}
