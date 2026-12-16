// Birinchi marta shaharga kirganda boshqaruv bo'yicha qisqa 3 qadamli yo'riqnoma (faqat bir marta ko'rsatiladi).
import { IS_TOUCH } from '../device.js';
import { h } from '../utils.js';

const KEY = 'sc-guide-v1';

export function firstVisitGuide({ onMore } = {}) {
  try {
    if (localStorage.getItem(KEY)) return;
    localStorage.setItem(KEY, '1');
  } catch {
    return; // xotira yopiq bo'lsa (maxfiy rejim) — har safar chiqmasligi uchun ko'rsatmaymiz
  }
  const steps = IS_TOUCH
    ? [
        ['Aylantiring', 'Bir barmoq bilan ekranni suring.'],
        ['Yaqinlashtiring', 'Ikki barmoq bilan qisib-oching.'],
        ['Uyni tanlang', 'Narx belgisiga yoki uyga bosing.'],
      ]
    : [
        ['Aylantiring', 'Sichqonchani bosib turib suring.'],
        ['Yaqinlashtiring', "Sichqoncha g'ildiragini aylantiring."],
        ['Uyni tanlang', 'Narx belgisini yoki uyning o\'zini bosing.'],
      ];
  const el = h(`<div class="pe fixed left-1/2 -translate-x-1/2 bottom-24 z-30 w-[min(92vw,560px)] glass rounded-3xl p-5 fade-up transition-opacity duration-500">
    <div class="text-[11px] uppercase tracking-[0.3em] text-[#ff6fae]">Qanday boshqariladi</div>
    <div class="grid grid-cols-3 gap-4 mt-4">
      ${steps
        .map(
          ([t, d], i) => `<div><div class="font-serif text-3xl text-sand-300 leading-none">${i + 1}</div>
        <div class="font-semibold text-sm mt-2">${t}</div><div class="text-xs text-mute mt-1 leading-snug">${d}</div></div>`
        )
        .join('')}
    </div>
    <div class="flex justify-end gap-2 mt-5">
      <button data-more class="btn btn-ghost !py-2">Batafsil</button>
      <button data-ok class="btn btn-primary !py-2 !px-6">Tushunarli</button>
    </div>
  </div>`);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    setTimeout(() => el.remove(), 500);
  };
  el.querySelector('[data-ok]').onclick = close;
  el.querySelector('[data-more]').onclick = () => {
    close();
    onMore?.();
  };
  setTimeout(close, 15000);
  document.body.appendChild(el);
}
