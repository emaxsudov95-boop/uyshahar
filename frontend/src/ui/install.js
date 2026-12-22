// Saytni kompyuter (noutbuk) yoki telefonga ilova sifatida o'rnatish (PWA):
// ish stolida / Pusk menyusida Sensey City belgisi paydo bo'ladi, alohida oynada ochiladi.
import { h } from '../utils.js';
import { modal, toast } from './components.js';

let deferred = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn(canPrompt()));

export const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches || navigator.standalone === true || (matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement && /Android/.test(navigator.userAgent));
export const canPrompt = () => !!deferred && !isInstalled();
/** O'rnatish tugmasini ko'rsatish/yashirish uchun kuzatuvchi */
export function onInstallChange(fn) {
  listeners.add(fn);
  fn(canPrompt());
}

export function setupInstall() {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // brauzerning o'z bannerini emas, o'zimizning tugmamizni ko'rsatamiz
    deferred = e;
    notify();
  });
  addEventListener('appinstalled', () => {
    deferred = null;
    notify();
    toast("Sensey City o'rnatildi — ish stolidagi belgidan oching");
  });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    const reg = () => navigator.serviceWorker.register('./sw.js').catch(() => {});
    if (document.readyState === 'complete') reg();
    else addEventListener('load', reg);
  }
}

export async function installApp() {
  if (isInstalled()) return toast("Sensey City allaqachon ilova sifatida ochilgan");
  if (deferred) {
    deferred.prompt();
    const { outcome } = await deferred.userChoice.catch(() => ({}));
    deferred = null;
    notify();
    if (outcome === 'accepted') toast("O'rnatilmoqda… ish stolida Sensey City belgisi paydo bo'ladi");
    return;
  }
  showGuide();
}

function showGuide() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua);
  const safari = /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua);
  const firefox = /Firefox/.test(ua);
  const step = (n, t) => `<div class="flex gap-3 items-start"><div class="w-7 h-7 shrink-0 rounded-full bg-[#e83e8c] text-white text-sm font-bold flex items-center justify-center">${n}</div><div class="text-sm leading-relaxed pt-0.5">${t}</div></div>`;
  const android = /Android/.test(ua);
  const steps = android
    ? [
        step(1, 'Chrome\'da saytni oching va o\'ng tepadagi <b>⋮</b> (uch nuqta) tugmasini bosing.'),
        step(2, '<b>«Ilovani o\'rnatish»</b> yoki <b>«Bosh ekranga qo\'shish»</b> ni tanlang (Samsung Internet\'da: <b>☰ → Sahifani qo\'shish → Bosh ekran</b>).'),
        step(3, '<b>O\'rnatish</b> ni bosing — ekranda Sensey City belgisi paydo bo\'ladi va o\'yin butun ekranda ochiladi.'),
      ]
    : ios
    ? [step(1, 'Safari pastidagi <b>Ulashish</b> tugmasini bosing (kvadrat va strelka).'), step(2, '<b>«Bosh ekranga qo\'shish»</b> ni tanlang.'), step(3, '<b>Qo\'shish</b> — ekranda Sensey City belgisi paydo bo\'ladi.')]
    : safari
      ? [step(1, 'Safari menyusidan <b>Fayl → Dock\'ga qo\'shish</b> (Add to Dock) ni tanlang.'), step(2, 'Sensey City Dock\'da va Launchpad\'da alohida ilova bo\'lib turadi.')]
      : firefox
        ? [step(1, 'Firefox bu imkoniyatni hali qo\'llamaydi.'), step(2, 'Saytni <b>Google Chrome</b> yoki <b>Microsoft Edge</b> da oching va shu tugmani qayta bosing.')]
        : [
            step(1, 'Manzil satrining o\'ng chetidagi <b>o\'rnatish belgisini</b> (monitor va strelka yoki ⊕) bosing.'),
            step(2, 'Yoki brauzer menyusi <b>⋮ → «Saqlash va ulashish» → «Sahifani ilova sifatida o\'rnatish»</b> (Edge\'da: <b>Ilovalar → Bu saytni ilova sifatida o\'rnatish</b>).'),
            step(3, '<b>O\'rnatish</b> ni bosing — ish stolida va Pusk menyusida Sensey City belgisi paydo bo\'ladi.'),
          ];
  const el = h(`<div class="p-7">
    <div class="flex items-center gap-4">
      <img src="${import.meta.env.BASE_URL}icons/icon-128.png" class="w-14 h-14 rounded-2xl" alt="">
      <div><div class="text-[11px] uppercase tracking-[0.3em] text-[#ff6fae]">Sensey City</div><div class="font-serif text-[30px] leading-tight">${ios || android ? "Telefonga o'rnatish" : "Kompyuterga o'rnatish"}</div></div>
    </div>
    <div class="text-sm text-mute mt-3">O'rnatilgach, Sensey City ${ios || android ? 'bosh ekrandagi belgidan butun ekranda' : 'ish stolidagi belgidan alohida oynada'} ochiladi — xuddi oddiy o'yin kabi.</div>
    <div class="mt-5 space-y-3">${steps.join('')}</div>
  </div>`);
  modal(el, { width: 'max-w-md' });
}
