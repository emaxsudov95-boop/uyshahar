// Bosish animatsiyasi — butun saytdagi har bir tugma uchun bitta joyda:
//   tugma "prujinadek" bosilib qaytadi, barmoq/sichqoncha tekkan nuqtadan rangli halqa tarqaladi.
// `scale` xossasi ishlatiladi (transform emas) — tugmaning o'z joylashuviga xalaqit bermaydi.
const SEL = 'button, .btn, .chip, a[href], [role="button"], label.pe, .minimap, .pin-inner, select, input[type="checkbox"]';
const HOLD = '.t-stick, .t-wheel, .lift-key';
const COLORS = ['#ff4fa3', '#4dc3ff', '#ffd43b', '#9d7bff', '#40dcb0'];
let n = 0;

export function setupFx() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const layer = document.createElement('div');
  layer.className = 'fx-layer';
  document.body.appendChild(layer);
  addEventListener(
    'pointerdown',
    (e) => {
      if (calm.matches || e.button > 0) return;
      const b = e.target.closest?.(SEL);
      if (!b || b.disabled || b.closest(HOLD)) return;
      // juda katta elementlar (kartochka) kamroq qisqaradi
      const w = b.offsetWidth || 60,
        k = w > 260 ? 0.985 : w > 140 ? 0.965 : 0.88;
      b.animate?.([{ scale: 1 }, { scale: k, offset: 0.28 }, { scale: 2 - k - (w > 140 ? 0 : 0.04), offset: 0.62 }, { scale: 1 }], { duration: 380, easing: 'cubic-bezier(.3,.7,.3,1)' });
      const c = COLORS[n++ % COLORS.length];
      const r = document.createElement('i');
      r.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;--c:${c}`;
      layer.appendChild(r);
      r.animate([{ opacity: 0.85, scale: 0.15 }, { opacity: 0, scale: 1 }], { duration: 520, easing: 'cubic-bezier(.15,.7,.3,1)' }).onfinish = () => r.remove();
      // belgining o'z harakati (qo'ng'iroq, bayroq, mashina …)
      const i = b.querySelector('.i3');
      if (i) {
        i.classList.remove('go');
        void i.getBoundingClientRect();
        i.classList.add('go');
      }
    },
    { capture: true, passive: true }
  );
}
