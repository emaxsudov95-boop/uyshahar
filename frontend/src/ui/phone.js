// O'yinchining telefoni (P tugmasi yoki 📱): Sensey Go taksi, Hamyon, Qayiqlar, Ishlar, Xarita, Kamera, Sozlamalar.
// Telefon ochiq bo'lsa ham yurish mumkin (GTA'dagidek) — faqat sichqoncha qulfi bo'shatiladi.
import { h, money } from '../utils.js';
import { store } from '../store.js';
import { cabPlaces } from '../three/cab.js';
import { BOATS } from '../../../backend/game/rules.js';
import { IS_TOUCH } from '../device.js';
import { installApp } from './install.js';
import { setSteerMode, steerMode } from './touch.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const APPS = [
  { id: 'go', name: 'Sensey Go', icon: '🚕', bg: 'linear-gradient(140deg,#ffd43b,#f59f00)' },
  { id: 'football', name: 'Futbol', icon: '⚽', bg: 'linear-gradient(140deg,#ff4fa3,#5b3df0)' },
  { id: 'wallet', name: 'Hamyon', icon: '💳', bg: 'linear-gradient(140deg,#4dabf7,#1864ab)' },
  { id: 'boats', name: 'Qayiqlar', icon: '🚤', bg: 'linear-gradient(140deg,#3bc9db,#0b7285)' },
  { id: 'jobs', name: 'Ishlar', icon: '💼', bg: 'linear-gradient(140deg,#a9e34b,#2b8a3e)' },
  { id: 'map', name: 'Xarita', icon: '🗺', bg: 'linear-gradient(140deg,#69db7c,#087f5b)' },
  { id: 'camera', name: 'Kamera', icon: '📷', bg: 'linear-gradient(140deg,#868e96,#212529)' },
  { id: 'settings', name: 'Sozlamalar', icon: '⚙️', bg: 'linear-gradient(140deg,#adb5bd,#495057)' },
];

export function phoneUI(world, { fps, toast, toggleSound, openJobs, openFootball }) {
  const el = h(`<div id="phone" class="phone" style="display:none">
    <div class="phone-notch"></div>
    <div class="phone-status"><span data-clock></span><span>📶 5G · 🔋 87%</span></div>
    <div data-screen class="phone-screen"></div>
    <button data-home class="phone-home" title="Bosh ekran"></button>
  </div>`);
  const screen = el.querySelector('[data-screen]');
  let app = null,
    timer = null;
  const clock = () => {
    const d = new Date();
    el.querySelector('[data-clock]').textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const header = (title, sub = '') => `<div class="ph-head"><button data-back class="ph-back">‹</button><div><div class="ph-title">${title}</div>${sub ? `<div class="ph-sub">${sub}</div>` : ''}</div></div>`;
  const bindBack = () => {
    const b = screen.querySelector('[data-back]');
    if (b) b.onclick = () => open(null);
  };

  function home() {
    screen.innerHTML = `<div class="ph-wall"><div class="ph-time" data-big></div><div class="ph-date">Sensey City</div>
      <div class="ph-grid">${APPS.map((a) => `<button data-app="${a.id}" class="ph-app"><span class="ph-ico" style="background:${a.bg}">${a.icon}</span><span>${a.name}</span></button>`).join('')}</div></div>`;
    const d = new Date();
    screen.querySelector('[data-big]').textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    for (const b of screen.querySelectorAll('[data-app]')) b.onclick = () => open(b.dataset.app);
  }

  // ─────────── Sensey Go ───────────
  function go() {
    const cab = world.cab;
    const info = cab.info();
    if (info) {
      const stage = { coming: `Taksi yo'lda — ${info.dist} m qoldi`, waiting: 'Taksi keldi! Yoniga borib E bosing', riding: `Yo'ldasiz — ${info.left} m qoldi`, leaving: 'Safar tugadi ✓' }[info.state];
      screen.innerHTML = `${header('Sensey Go', 'Taksi xizmati')}
        <div class="ph-body"><div class="go-card">
          <div class="go-car">🚕</div>
          <div class="go-stage">${esc(stage)}</div>
          <div class="go-row"><span>Manzil</span><b>${esc(info.dest)}</b></div>
          <div class="go-row"><span>Narx</span><b>$${info.cost}</b></div>
          <div class="go-row"><span>Haydovchi</span><b>Sardor · ⭐ 4.9</b></div>
          <div class="go-row"><span>Mashina</span><b>Sariq sedan · 01 S 777 GO</b></div>
          ${info.state === 'riding' ? `<button data-skip class="ph-btn">⏩ Safarni o'tkazib yuborish</button>` : ''}
          ${info.state !== 'riding' && info.state !== 'leaving' ? `<button data-cancel class="ph-btn ph-btn-red">Bekor qilish</button>` : ''}
        </div></div>`;
      bindBack();
      screen.querySelector('[data-skip]')?.addEventListener('click', () => cab.skip());
      screen.querySelector('[data-cancel]')?.addEventListener('click', () => {
        cab.cancel();
        go();
      });
      return;
    }
    const s = store.get();
    const guest = !s.user || s.offline;
    const places = cabPlaces(world);
    screen.innerHTML = `${header('Sensey Go', 'Qayerga boramiz?')}
      <div class="ph-body">
        <div class="go-hero">🚕 <div><b>Taksi 2 daqiqada</b><div class="ph-sub">${guest ? 'Mehmon rejimi: bepul' : `Hisobingiz: ${money(s.game?.balance ?? 0)}`}</div></div></div>
        <div class="ph-list">${places
          .map((p) => {
            const q = world.cab.quote(p);
            return `<button data-place="${p.id}" class="ph-item"><span class="ph-item-ico">${p.icon}</span><span class="ph-item-main"><b>${esc(p.name)}</b><small>${(q.meters / 1000).toFixed(1)} km · ~${q.min} daq</small></span><span class="ph-price">${guest ? 'bepul' : `$${q.cost}`}</span></button>`;
          })
          .join('')}</div>
        <div data-msg class="ph-msg"></div>
      </div>`;
    bindBack();
    for (const b of screen.querySelectorAll('[data-place]'))
      b.onclick = () => {
        const p = places.find((q) => q.id === b.dataset.place);
        const ok = world.cab.call(p);
        if (ok === true) go();
        else screen.querySelector('[data-msg]').textContent = ok;
      };
  }

  // ─────────── Hamyon ───────────
  function wallet() {
    const s = store.get();
    const g = s.game;
    const props = g?.properties || [];
    screen.innerHTML = `${header('Hamyon', 'Sensey Bank')}
      <div class="ph-body">
        <div class="bank-card"><div class="ph-sub" style="color:#ffffffb0">Balans</div><div class="bank-sum">${g ? money(g.balance) : '—'}</div><div class="bank-num">**** 2026 · SENSEY</div></div>
        ${
          s.user && g
            ? `<div class="go-row"><span>Jami ishlab topilgan</span><b>${money(g.earned || 0)}</b></div>
          <div class="go-row"><span>Mulklar</span><b>${props.length} ta</b></div>
          <div class="go-row"><span>Qayiqlar</span><b>${(g.boats || []).length} ta</b></div>
          <div class="go-row"><span>Kiyimlar</span><b>${(g.wardrobe || []).length} ta</b></div>
          <div class="ph-list" style="margin-top:10px">${props
            .slice(0, 8)
            .map((p) => `<div class="ph-item"><span class="ph-item-ico">🏠</span><span class="ph-item-main"><b>${esc(p.title)}</b><small>${p.status === 'sale' ? 'Sotuvda' : 'Sizniki'}</small></span></div>`)
            .join('')}</div>`
            : `<div class="ph-msg">Pul ishlash va uy sotib olish uchun tizimga kiring</div>`
        }
      </div>`;
    bindBack();
  }

  // ─────────── Qayiqlar ───────────
  function boats() {
    const g = store.get().game;
    const own = g?.boats || [];
    screen.innerHTML = `${header('Qayiqlar', 'SENSEY BOATS · pirs')}
      <div class="ph-body"><div class="ph-list">${Object.entries(BOATS)
        .map(([id, b]) => `<div class="ph-item"><span class="ph-item-ico">${b.emoji}</span><span class="ph-item-main"><b>${esc(b.name)}</b><small>${own.includes(id) ? 'sizniki ✓' : `ijara $${b.rent} · narxi ${money(b.price)}`}</small></span></div>`)
        .join('')}</div>
        <div class="ph-sub" style="margin:10px 2px">Qayiqni plyajdagi pirs yonidagi kioskdan olasiz. Ko'l o'rtasida 5 ta suvdagi dacha bor 🌅</div>
        <button data-goboats class="ph-btn">🚕 Pirsga taksi chaqirish</button>
        <div data-msg class="ph-msg"></div></div>`;
    bindBack();
    screen.querySelector('[data-goboats]').onclick = () => {
      const p = cabPlaces(world).find((q) => q.id === 'boats');
      const ok = world.cab.call(p);
      if (ok === true) open('go');
      else screen.querySelector('[data-msg]').textContent = ok;
    };
  }

  // ─────────── Sozlamalar ───────────
  function settings() {
    const q = world.engine.quality;
    screen.innerHTML = `${header('Sozlamalar')}
      <div class="ph-body">
        <div class="ph-sec">Grafika</div>
        <div class="ph-seg">${[
          ['low', 'Tez'],
          ['medium', "O'rta"],
          ['high', 'Yuqori'],
        ]
          .map(([k, n]) => `<button data-q="${k}" class="${q === k ? 'on' : ''}">${n}</button>`)
          .join('')}</div>
        <div class="ph-sub" style="margin:6px 2px 12px">Telefon yoki kuchsiz kompyuterda qotsa — "Tez" ni tanlang</div>
        ${
          IS_TOUCH
            ? `<div class="ph-sec">Mashinani boshqarish</div>
        <div class="ph-seg" style="margin-bottom:12px">${[
          ['wheel', '🛞 Rul'],
          ['arrows', '◀ ▶ Strelka'],
        ]
          .map(([k, n]) => `<button data-steer="${k}" class="${steerMode() === k ? 'on' : ''}">${n}</button>`)
          .join('')}</div>`
            : ''
        }
        <button data-inst class="ph-toggle"><span>📲 Ilova sifatida o'rnatish</span><b>›</b></button>
        <button data-fps class="ph-toggle"><span>FPS hisoblagich (Tab)</span><i class="${fps?.on ? 'on' : ''}"></i></button>
        <button data-snd class="ph-toggle"><span>Ovozlar</span><i class="${world.street.audio?.enabled !== false ? 'on' : ''}"></i></button>
      </div>`;
    bindBack();
    for (const b of screen.querySelectorAll('[data-q]'))
      b.onclick = () => {
        world.setQuality(b.dataset.q);
        settings();
      };
    for (const b of screen.querySelectorAll('[data-steer]'))
      b.onclick = () => {
        setSteerMode(b.dataset.steer);
        settings();
      };
    screen.querySelector('[data-inst]').onclick = () => {
      hide();
      installApp();
    };
    screen.querySelector('[data-fps]').onclick = () => {
      fps?.toggle();
      settings();
    };
    screen.querySelector('[data-snd]').onclick = () => {
      toggleSound();
      settings();
    };
  }

  // ─────────── Kamera: ekran surati ───────────
  function camera() {
    try {
      const eng = world.engine;
      el.style.visibility = 'hidden';
      eng._draw?.(0); // shu zahoti chiziladi — kanvas bo'sh bo'lib qolmasin
      el.style.visibility = '';
      const url = eng.renderer.domElement.toDataURL('image/jpeg', 0.92);
      screen.innerHTML = `${header('Kamera', 'Surat olindi 📸')}<div class="ph-body"><img src="${url}" class="ph-photo" alt="Surat"><a data-save class="ph-btn" download="sensey-city.jpg" href="${url}">⬇ Saqlash</a></div>`;
    } catch {
      screen.innerHTML = `${header('Kamera')}<div class="ph-body"><div class="ph-msg">Suratga olib bo'lmadi</div></div>`;
    }
    bindBack();
  }

  function open(id) {
    app = id;
    clearInterval(timer);
    timer = null;
    if (!id) return home();
    if (id === 'go') {
      go();
      timer = setInterval(() => app === 'go' && world.cab.state && go(), 700);
    } else if (id === 'wallet') wallet();
    else if (id === 'boats') boats();
    else if (id === 'settings') settings();
    else if (id === 'camera') camera();
    else if (id === 'football') {
      hide();
      openFootball();
    } else if (id === 'jobs') {
      hide();
      openJobs();
    } else if (id === 'map') {
      hide();
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM', key: 'm' }));
    }
  }

  function show() {
    world.releaseInput?.();
    el.style.display = '';
    requestAnimationFrame(() => el.classList.add('on'));
    clock();
    open(world.cab?.state ? 'go' : null);
  }
  function hide() {
    el.classList.remove('on');
    clearInterval(timer);
    timer = null;
    setTimeout(() => !el.classList.contains('on') && (el.style.display = 'none'), 250);
  }
  const toggle = () => (el.classList.contains('on') ? hide() : show());
  el.querySelector('[data-home]').onclick = () => open(null);
  setInterval(clock, 15000);
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyP' || e.repeat || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    if (!world.street.active || +document.body.dataset.modals > 0) return;
    toggle();
  });
  return {
    el,
    toggle,
    hide,
    /** Ko'chadan chiqilganda telefon yopiladi */
    render(s) {
      if (!s) hide();
    },
  };
}
