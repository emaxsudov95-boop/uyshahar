// 3D grafika (WebGL2) ishlamaydigan brauzer yoki qurilma uchun tushunarli ekran.
// Aks holda sayt "Shahar qurilmoqda…" ekranida qotib qolardi.
import { h } from '../utils.js';

/** Brauzer WebGL2 ni qo'llab-quvvatlaydimi (three.js shuni talab qiladi) */
export function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch {
    return false;
  }
}

let shown = false;
export function showNoWebGL() {
  if (shown) return;
  shown = true;
  document.getElementById('boot-splash')?.remove();
  document.getElementById('loader')?.remove();
  const el = h(`<div class="fixed inset-0 z-[80] bg-ink flex items-center justify-center p-6">
    <div class="glass rounded-3xl max-w-md w-full p-8 text-center fade-up">
      <img src="${import.meta.env.BASE_URL}logo-512.png" alt="Sensey City" class="w-24 h-24 rounded-[22px] mx-auto" />
      <div class="font-serif text-[30px] leading-tight mt-5">3D shahar bu qurilmada ochilmadi</div>
      <p class="text-sm text-sand-100/80 mt-3 leading-relaxed">Brauzeringiz 3D grafikani (WebGL) ishga tushira olmadi. Quyidagilarni sinab ko'ring:</p>
      <ul class="text-sm text-mute mt-4 space-y-2 text-left">
        <li>• Brauzerni yangilang (Chrome, Edge, Firefox yoki Safari).</li>
        <li>• Brauzer sozlamalarida «apparat tezlatish» (hardware acceleration) yoqilganini tekshiring.</li>
        <li>• Saytni boshqa brauzer yoki qurilmada oching.</li>
      </ul>
      <button data-retry class="btn btn-primary mt-7 !px-7">Qayta urinish</button>
    </div>
  </div>`);
  el.querySelector('[data-retry]').onclick = () => location.reload();
  document.body.appendChild(el);
}
