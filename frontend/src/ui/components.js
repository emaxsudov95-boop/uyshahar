// Umumiy UI komponentlar: bildirishnoma (toast), modal oyna, yuklanish ekrani
import { h, ICONS } from '../utils.js';

let toastWrap;
export function toast(message, type = 'ok') {
  if (!toastWrap) {
    toastWrap = h('<div class="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 pointer-events-none"></div>');
    document.body.appendChild(toastWrap);
  }
  const color = type === 'error' ? 'bg-bad' : type === 'warn' ? 'bg-warn' : 'bg-ok';
  const el = h(`<div class="toast glass rounded-full pl-3 pr-5 py-2.5 text-sm flex items-center gap-2.5 pointer-events-auto">
    <span class="w-2 h-2 rounded-full ${color}"></span><span></span></div>`);
  el.lastElementChild.textContent = message;
  toastWrap.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity .4s, transform .4s';
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    setTimeout(() => el.remove(), 400);
  }, 3200);
}

/** Modal oyna. content — HTML element. Qaytaradi: { el, close } */
export function modal(content, { width = 'max-w-md', onClose } = {}) {
  const wrap = h(`<div class="fixed inset-0 z-40 flex items-center justify-center p-4 pe" style="background:rgba(5,6,8,.55);backdrop-filter:blur(6px)">
    <div class="glass rounded-3xl w-full ${width} max-h-[90vh] overflow-hidden flex flex-col fade-up relative">
      <button data-close class="absolute right-4 top-4 z-10 w-9 h-9 rounded-full btn-ghost flex items-center justify-center">${ICONS.close}</button>
      <div data-body class="overflow-y-auto scroll-thin"></div>
    </div></div>`);
  wrap.querySelector('[data-body]').appendChild(content);
  // ochiq oynalar soni (3D sahna klaviaturasi shu vaqtda ishlamaydi)
  const body = document.body;
  body.dataset.modals = String((+body.dataset.modals || 0) + 1);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    wrap.remove();
    removeEventListener('keydown', onKey);
    body.dataset.modals = String(Math.max(0, (+body.dataset.modals || 0) - 1));
    onClose?.();
  };
  const onKey = (e) => e.key === 'Escape' && close();
  addEventListener('keydown', onKey);
  wrap.addEventListener('pointerdown', (e) => {
    if (e.target === wrap) close();
  });
  wrap.querySelector('[data-close]').addEventListener('click', close);
  document.body.appendChild(wrap);
  return { el: wrap, close };
}

/** Tasdiqlash oynasi. Qaytaradi: Promise<boolean> */
export function confirmBox({ title, text, ok = 'Tasdiqlash', danger = false }) {
  return new Promise((resolve) => {
    const body = h(`<div class="p-7">
      <h3 class="font-serif text-[28px] leading-tight pr-8"></h3>
      <p class="text-sm text-sand-100/80 mt-3 leading-relaxed whitespace-pre-line"></p>
      <div class="grid grid-cols-2 gap-2 mt-6">
        <button data-no class="btn btn-ghost">Bekor qilish</button>
        <button data-yes class="btn ${danger ? 'btn-ghost !text-bad !border-bad/40' : 'btn-primary'}"></button>
      </div></div>`);
    body.querySelector('h3').textContent = title;
    body.querySelector('p').textContent = text || '';
    body.querySelector('[data-yes]').textContent = ok;
    let done = false;
    const finish = (v) => {
      if (done) return;
      done = true;
      m.close();
      resolve(v);
    };
    const m = modal(body, { onClose: () => finish(false) });
    body.querySelector('[data-no]').onclick = () => finish(false);
    body.querySelector('[data-yes]').onclick = () => finish(true);
    body.querySelector('[data-yes]').focus();
  });
}

export function loader() {
  const el = h(`<div id="loader" class="fixed inset-0 z-50 bg-ink flex flex-col items-center justify-center transition-opacity duration-700">
    <img src="${import.meta.env.BASE_URL}logo-512.png" alt="Sensey City" class="w-52 h-52 rounded-[28px]" />
    <div class="text-xs text-mute mt-1 tracking-[0.2em] uppercase">Shahar qurilmoqda…</div>
    <div class="w-56 h-[2px] bg-white/10 rounded-full mt-6 overflow-hidden"><div class="loader-bar h-full w-[8%]"></div></div>
  </div>`);
  document.body.appendChild(el);
  document.getElementById('boot-splash')?.remove(); // index.html dagi dastlabki ekran o'rnini shu egallaydi
  return {
    set(p) {
      el.querySelector('.loader-bar').style.width = `${Math.round(8 + p * 92)}%`;
    },
    done() {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      setTimeout(() => el.remove(), 800);
    },
  };
}
