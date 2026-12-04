// O'yin panellari: hamyon (pul ishlash, mulklarim, reyting) va do'stlar xonasi (ID bilan qo'shilish,
// birga pul yig'ish, chat, birga uy qurish).
import { store } from '../store.js';
import { ICONS, esc, h, money, placeLabel } from '../utils.js';

// telefon klaviaturasida yoki nusxada kirill harflari kelsa — shakli bir xil lotin harfi
const LOOKALIKE = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', Р: 'P', С: 'C', Т: 'T', Х: 'X', У: 'Y', Ү: 'Y' };

const panelShell = (inner) =>
  h(`<aside class="pe absolute right-5 top-[88px] bottom-5 w-[400px] max-w-[calc(100vw-2.5rem)] glass rounded-3xl overflow-hidden flex flex-col z-20 transition-all duration-500" style="transform:translateX(115%);opacity:0">${inner}</aside>`);

function slide(el, on) {
  el.style.transform = on ? '' : 'translateX(115%)';
  el.style.opacity = on ? '1' : '0';
  el.style.pointerEvents = on ? '' : 'none';
}

// ─────────────────────────── Hamyon ───────────────────────────
export function walletPanel(actions) {
  const el = panelShell(`
    <div class="p-6 pb-3 shrink-0 relative">
      <button data-close class="absolute right-4 top-4 w-9 h-9 rounded-full btn-ghost flex items-center justify-center">${ICONS.close}</button>
      <div class="text-[11px] uppercase tracking-[0.22em] text-sand-300">Hamyon</div>
      <div data-bal class="font-serif text-[46px] leading-none mt-2 tabular-nums">$0</div>
      <div data-sub class="text-xs text-mute mt-1.5"></div>
    </div>
    <div data-body class="flex-1 overflow-y-auto scroll-thin px-6 pb-6 space-y-5"></div>`);
  el.querySelector('[data-close]').onclick = () => actions.closeWallet();
  let tab = 'rich';
  let leaders = null;
  let races = null;

  const api = {
    el,
    open: false,
    show() {
      api.open = true;
      slide(el, true);
      api.render();
      api.loadBoards();
    },
    hide() {
      api.open = false;
      slide(el, false);
    },
    async loadBoards() {
      if (store.get().offline) return;
      try {
        [leaders, races] = await Promise.all([actions.api.leaders(), actions.api.races()]);
        if (api.open) api.render();
      } catch {
        /* reyting ixtiyoriy */
      }
    },
    render() {
      const s = store.get();
      const g = s.game;
      const body = el.querySelector('[data-body]');
      el.querySelector('[data-bal]').textContent = s.user && g ? money(g.balance) : '$100,000';
      el.querySelector('[data-sub]').textContent = s.user && g ? `Jami ishlab topilgan: ${money(g.earned || 0)}` : "Ro'yxatdan o'ting — har bir o'yinchiga $100,000 beriladi";
      const job = (k, icon, title, sub) =>
        `<button data-job="${k}" class="w-full text-left rounded-2xl p-3 flex items-center gap-3 bg-white/[.04] border border-white/5 hover:bg-white/[.08] transition">
          <span class="text-2xl">${icon}</span><span class="flex-1"><span class="block font-semibold text-sm">${title}</span><span class="block text-[11px] text-mute">${sub}</span></span>${ICONS.arrowR}</button>`;
      const mine = g?.properties || [];
      const boardRows =
        tab === 'rich'
          ? (leaders || []).map((r, i) => `<div class="flex items-center gap-2 py-1.5 text-sm"><span class="w-5 text-mute tabular-nums">${i + 1}</span><span class="flex-1 truncate">${esc(r.name)}</span><span class="tabular-nums font-semibold">${money(r.total)}</span></div>`)
          : (races || []).map((r, i) => `<div class="flex items-center gap-2 py-1.5 text-sm"><span class="w-5 text-mute tabular-nums">${i + 1}</span><span class="flex-1 truncate">${esc(r.name)}</span><span class="tabular-nums font-semibold">${r.time.toFixed(2)} s</span></div>`);
      body.innerHTML = `
        ${!s.user ? `<button data-login class="btn btn-primary w-full !py-3">Ro'yxatdan o'tish va $100,000 olish</button>` : ''}
        <section>
          <div class="label mb-2">Pul ishlash</div>
          <div class="space-y-1.5">
            ${job('taxi', '🚕', 'Taksi haydash', "Yo'lovchini manzilga olib boring · $250–2,500")}
            ${job('courier', '📦', 'Kuryer', 'Posilkani uyga yetkazing · $180–1,800')}
            ${job('race', '🏁', 'Poyga trassasi', "1 aylana vaqtga · $300–6,000, rekord uchun +$3,000")}
          </div>
          <div class="text-[11px] text-mute mt-2 leading-relaxed">💡 Eng katta foyda: uy quring, 10 daqiqa egalik qiling va shaharga <b class="text-sand-100">+40%</b> qimmatiga soting. Qishloqda qurilish 40% arzon!</div>
        </section>
        <section>
          <div class="flex items-center justify-between mb-2"><span class="label !mb-0">Mening mulkim</span><span class="text-[11px] text-mute">${mine.length} ta</span></div>
          ${
            mine.length
              ? `<div class="space-y-1">${mine
                  .map(
                    (p) => `<button data-prop="${p._id}" class="w-full text-left rounded-xl px-3 py-2 flex items-center gap-3 hover:bg-white/[.05]">
                <span class="text-lg">${p.kind === 'building' || p.slot ? '🏢' : p.kind === 'apartment' ? '🏬' : '🏡'}</span>
                <span class="flex-1 min-w-0"><span class="block text-sm font-semibold truncate">${esc(p.title)}</span><span class="block text-[11px] text-mute">${placeLabel(p)}${(p.holders || []).length > 1 ? ` · ${p.holders.length} egasi` : ''}</span></span>
                <span class="text-xs tabular-nums text-sand-100">${money(p.paidPrice || p.buildCost || p.price)}</span></button>`
                  )
                  .join('')}</div>`
              : `<div class="text-xs text-mute">Hali mulkingiz yo'q. Shahardan uy tanlang yoki bo'sh uchastkada o'zingiz quring.</div>`
          }
          <button data-build class="btn btn-ghost w-full mt-2">${ICONS.home} Uy qurish</button>
        </section>
        <section>
          <div class="flex gap-1.5 mb-2"><button data-tab="rich" class="chip ${tab === 'rich' ? 'active' : ''}">💎 Eng boylar</button><button data-tab="race" class="chip ${tab === 'race' ? 'active' : ''}">🏁 Poyga rekordlari</button></div>
          <div>${boardRows.length ? boardRows.join('') : `<div class="text-xs text-mute py-2">${s.offline ? 'Server ulanmagan' : 'Hali natija yo\'q — birinchi bo\'ling!'}</div>`}</div>
        </section>`;
      body.querySelector('[data-login]')?.addEventListener('click', () => actions.openAuth('register'));
      body.querySelectorAll('[data-job]').forEach((b) => (b.onclick = () => actions.startJob(b.dataset.job)));
      body.querySelectorAll('[data-prop]').forEach((b) => (b.onclick = () => actions.select(b.dataset.prop)));
      body.querySelector('[data-build]').onclick = () => actions.openBuilder();
      body.querySelectorAll('[data-tab]').forEach(
        (b) =>
          (b.onclick = () => {
            tab = b.dataset.tab;
            api.render();
          })
      );
    },
  };
  return api;
}

// ─────────────────────────── Do'stlar xonasi ───────────────────────────
export function friendsPanel(actions) {
  const el = panelShell(`
    <div class="p-6 pb-3 shrink-0 relative">
      <button data-close class="absolute right-4 top-4 w-9 h-9 rounded-full btn-ghost flex items-center justify-center">${ICONS.close}</button>
      <div class="text-[11px] uppercase tracking-[0.22em] text-sand-300">Do'stlar bilan</div>
      <h2 data-title class="font-serif text-[32px] leading-tight mt-1">Xona</h2>
      <div data-sub class="text-xs text-mute mt-1"></div>
    </div>
    <div data-body class="flex-1 overflow-y-auto scroll-thin px-6 pb-3 space-y-4"></div>
    <div data-chat class="shrink-0 border-t border-white/5 hidden">
      <div data-msgs class="h-[150px] overflow-y-auto scroll-thin px-5 py-2 space-y-1 text-[13px]"></div>
      <form data-chat-form class="p-3 pt-0 flex gap-2"><input data-chat-input class="field !py-2" maxlength="300" placeholder="Xabar yozing…"/><button class="btn btn-primary !py-2 !px-3">➤</button></form>
    </div>`);
  el.querySelector('[data-close]').onclick = () => actions.closeFriends();
  const msgs = [];
  const msgBox = el.querySelector('[data-msgs]');
  el.querySelector('[data-chat-form]').onsubmit = (e) => {
    e.preventDefault();
    const inp = el.querySelector('[data-chat-input]');
    const t = inp.value.trim();
    if (!t) return;
    actions.chat(t);
    inp.value = '';
  };
  const renderMsgs = () => {
    msgBox.innerHTML = msgs
      .map((m) =>
        m.system
          ? `<div class="text-[11px] text-mute text-center">${esc(m.text)}</div>`
          : `<div><b class="text-sand-200">${esc(m.name.split(' ')[0])}:</b> <span class="text-sand-50/90">${esc(m.text)}</span></div>`
      )
      .join('');
    msgBox.scrollTop = msgBox.scrollHeight;
  };

  // ID maydoni: kichik harf, bo'sh joy, "ID:" yozilsa ham — faqat 6 ta harf/raqam qoladi.
  // Klaviatura kirillda bo'lsa ham yoziladi: tugma joyiga qarab lotin harfi qo'yiladi (Ц → W, К → R ...)
  const wireJoin = (body, errBox) => {
    const inp = body.querySelector('[data-code]');
    const btn = body.querySelector('[data-join]');
    const clean = (v) =>
      [...v.toUpperCase().replace(/^\s*(ID|ИД)\s*[:\-]?\s*/, '')]
        .map((ch) => LOOKALIKE[ch] || ch)
        .join('')
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 6);
    inp.oninput = () => {
      const pos = inp.selectionStart;
      const raw = inp.value;
      const v = clean(raw);
      if (v !== raw) {
        inp.value = v;
        inp.setSelectionRange(Math.min(pos, v.length), Math.min(pos, v.length));
      }
      const dropped = [...raw.toUpperCase().replace(/^\s*(ID|ИД)/, '')].some((ch) => !/[A-Z0-9\s:\-]/.test(ch) && !LOOKALIKE[ch]);
      errBox.textContent = dropped ? 'ID faqat lotin harflari va raqamlardan iborat (masalan: KX7M2P)' : '';
    };
    inp.onkeydown = (e) => {
      if (e.key === 'Enter') return btn.click();
      // kirill (yoki boshqa) tartib: jismoniy tugma bo'yicha lotin harfini qo'yamiz
      const m = /^Key([A-Z])$/.exec(e.code || '');
      if (m && !e.ctrlKey && !e.metaKey && !e.altKey && !/^[a-z]$/i.test(e.key)) {
        e.preventDefault();
        const s = inp.selectionStart ?? inp.value.length,
          en = inp.selectionEnd ?? s;
        inp.value = inp.value.slice(0, s) + m[1] + inp.value.slice(en);
        inp.setSelectionRange(s + 1, s + 1);
        inp.oninput();
      }
    };
    btn.onclick = async () => {
      errBox.textContent = '';
      btn.disabled = true;
      try {
        await actions.joinRoom(inp.value);
      } catch (e) {
        errBox.textContent = e.message;
      } finally {
        btn.disabled = false;
      }
    };
  };

  const api = {
    el,
    open: false,
    unread: 0,
    show() {
      api.open = true;
      api.unread = 0;
      slide(el, true);
      api.render();
    },
    hide() {
      api.open = false;
      slide(el, false);
    },
    addChat(m) {
      msgs.push(m);
      if (msgs.length > 120) msgs.shift();
      renderMsgs();
      if (!api.open && !m.system) api.unread++;
    },
    clearChat() {
      msgs.length = 0;
      renderMsgs();
    },
    render() {
      const body = el.querySelector('[data-body]');
      // panel serverdan kelgan har yangilanishda qayta chiziladi — yozilayotgan matn va kursor yo'qolmasin
      const kept = {};
      body.querySelectorAll('[data-keep]').forEach((i) => (kept[i.dataset.keep] = i.value));
      const act = document.activeElement;
      const focusKey = body.contains(act) ? act.dataset?.keep : null;
      const caret = focusKey ? [act.selectionStart, act.selectionEnd] : null;
      api._render();
      body.querySelectorAll('[data-keep]').forEach((i) => {
        if (kept[i.dataset.keep]) i.value = kept[i.dataset.keep];
        if (i.dataset.keep === focusKey) {
          i.focus();
          try {
            i.setSelectionRange(...caret);
          } catch {
            /* number maydonida tanlash yo'q */
          }
        }
      });
    },
    _render() {
      const s = store.get();
      const room = s.game?.room;
      const body = el.querySelector('[data-body]');
      el.querySelector('[data-chat]').classList.toggle('hidden', !room);
      if (!s.user) {
        el.querySelector('[data-title]').textContent = "Do'stlar xonasi";
        el.querySelector('[data-sub]').textContent = "Do'stlaringiz bilan birga pul yig'ing, uy va binolar sotib oling.";
        body.innerHTML = `<button data-login class="btn btn-primary w-full !py-3">Kirish / ro'yxatdan o'tish</button>`;
        body.querySelector('[data-login]').onclick = () => actions.openAuth('login');
        return;
      }
      if (s.offline) {
        el.querySelector('[data-title]').textContent = "Do'stlar xonasi";
        el.querySelector('[data-sub]').textContent = '';
        body.innerHTML = `<div class="text-sm text-mute">Server bilan aloqa yo'q — xonalar ishlamaydi.</div>`;
        return;
      }
      if (!room) {
        el.querySelector('[data-title]').textContent = "Do'stlar xonasi";
        el.querySelector('[data-sub]').textContent = "Xona oching va ID ni do'stlaringizga yuboring — ular shu ID bilan qo'shiladi.";
        body.innerHTML = `
          <section class="rounded-2xl bg-white/[.04] border border-white/5 p-4 space-y-2">
            <div class="font-semibold">Yangi xona yaratish</div>
            <input data-room-name data-keep="name" class="field" maxlength="40" placeholder="Xona nomi (ixtiyoriy)"/>
            <button data-create class="btn btn-primary w-full">Xona yaratish</button>
          </section>
          <section class="rounded-2xl bg-white/[.04] border border-white/5 p-4 space-y-2">
            <div class="font-semibold">ID bilan qo'shilish</div>
            <div class="text-[11px] text-mute">Do'stingiz yuborgan 6 belgili ID ni yozing yoki qo'ying (Ctrl+V).</div>
            <input data-code data-keep="code" class="field uppercase tracking-[0.3em] font-semibold text-center" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="AB12CD"/>
            <button data-join class="btn btn-primary w-full">Qo'shilish</button>
          </section>
          <div class="text-[11px] text-mute leading-relaxed">Xonada: umumiy hamyonga pul qo'shasiz, birga uy quriladi (quruvchi sozlamalari hammada ko'rinadi), shaharda bir-biringizni ko'rasiz. Sotilganda pul har kimga qo'shgan hissasiga qarab bo'linadi.</div>
          <div data-err class="text-bad text-sm"></div>`;
        const err = body.querySelector('[data-err]');
        body.querySelector('[data-create]').onclick = () => actions.createRoom(body.querySelector('[data-room-name]').value).catch((e) => (err.textContent = e.message));
        wireJoin(body, err);
        return;
      }
      const online = new Set(room.online || []);
      const total = room.members.reduce((a, m) => a + (m.contributed || 0), 0);
      el.querySelector('[data-title]').textContent = room.name;
      el.querySelector('[data-sub]').textContent = `${room.members.length}/8 a'zo · ${online.size} kishi onlayn`;
      body.innerHTML = `
        <section class="rounded-2xl bg-white/[.04] border border-white/5 p-4 flex items-center gap-3">
          <div class="flex-1"><div class="text-[10px] uppercase tracking-[0.22em] text-mute">Xona ID</div><div class="font-serif text-[34px] leading-none tracking-[0.2em] mt-1">${esc(room.code)}</div></div>
          <button data-copy class="btn btn-ghost !py-2 !text-xs">Nusxa olish</button>
        </section>
        <section class="rounded-2xl bg-white/[.04] border border-white/5 p-4">
          <div class="text-[10px] uppercase tracking-[0.22em] text-mute">Umumiy hamyon</div>
          <div class="font-serif text-[36px] leading-none mt-1 tabular-nums">${money(room.fund)}</div>
          <div class="text-[11px] text-mute mt-1">Sizda: ${money(s.game.balance)}</div>
          <div class="flex gap-1.5 mt-3">${[10000, 50000, 100000].map((v) => `<button data-add="${v}" class="chip flex-1 justify-center !py-1.5">+${v / 1000}K</button>`).join('')}</div>
          <div class="flex gap-2 mt-2"><input data-amount data-keep="amount" type="number" min="1" step="1000" class="field !py-2" placeholder="Summa ($)"/><button data-contrib class="btn btn-primary !py-2">Qo'shish</button></div>
          <div data-err class="text-bad text-xs mt-1.5"></div>
        </section>
        <section>
          <div class="label mb-1.5">A'zolar</div>
          ${room.members
            .map(
              (m) => `<div class="flex items-center gap-2.5 py-1.5">
              <span class="w-2 h-2 rounded-full ${online.has(String(m.user)) ? 'bg-ok' : 'bg-white/20'}"></span>
              <span class="flex-1 text-sm truncate">${esc(m.name)}${String(m.user) === String(room.owner) ? ' <span title="Xona egasi">👑</span>' : ''}${String(m.user) === String(s.user._id) ? ' <span class="text-mute text-xs">(siz)</span>' : ''}</span>
              <span class="text-xs tabular-nums text-mute">${money(m.contributed || 0)}${total ? ` · ${Math.round(((m.contributed || 0) / total) * 100)}%` : ''}</span></div>`
            )
            .join('')}
        </section>
        <div class="grid grid-cols-2 gap-2">
          <button data-build class="btn btn-primary">🏗️ Birga uy qurish</button>
          <button data-street class="btn btn-ghost">🚶 Shaharda uchrashish</button>
        </div>
        <section class="rounded-2xl bg-white/[.04] border border-white/5 p-4 space-y-2">
          <div class="font-semibold text-sm">Do'stingizning xonasiga o'tish</div>
          <div class="flex gap-2">
            <input data-code data-keep="code2" class="field !py-2 uppercase tracking-[0.25em] font-semibold text-center" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ID: AB12CD"/>
            <button data-join class="btn btn-ghost !py-2 shrink-0">O'tish</button>
          </div>
          <div data-join-err class="text-bad text-xs"></div>
        </section>
        <button data-leave class="w-full btn btn-ghost !py-2 !text-xs !text-bad/90">Xonadan chiqish (ishlatilmagan hissangiz qaytariladi)</button>`;
      const err = body.querySelector('[data-err]');
      wireJoin(body, body.querySelector('[data-join-err]'));
      body.querySelector('[data-copy]').onclick = () => {
        navigator.clipboard?.writeText(room.code);
        actions.toast("ID nusxalandi — do'stlaringizga yuboring");
      };
      body.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => (body.querySelector('[data-amount]').value = b.dataset.add)));
      body.querySelector('[data-contrib]').onclick = () => {
        err.textContent = '';
        actions.contribute(Number(body.querySelector('[data-amount]').value)).catch((e) => (err.textContent = e.message));
      };
      body.querySelector('[data-build]').onclick = () => actions.openBuilder(null, true);
      body.querySelector('[data-street]').onclick = () => actions.enterStreet();
      body.querySelector('[data-leave]').onclick = () => actions.leaveRoom();
      renderMsgs();
    },
  };
  return api;
}
