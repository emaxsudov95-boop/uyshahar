// Telefon va planshet uchun ekrandagi boshqaruv (faqat sensorli ekranda, ko'chada yurganda):
//   chapda — joystik (piyoda: yurish; mashinada: rul va gaz/tormoz),
//   o'ngda — E (amal), sakrash, yugurish/nitro, signal, mashina chaqirish; mashinada — GAZ va TORMOZ pedallari.
// Atrofga qarash — ekranni barmoq bilan surish (world.js). Klaviatura tugmalari world.keys orqali "bosiladi".
import { IS_TOUCH } from '../device.js';
import { h } from '../utils.js';

export function touchControls(world) {
  const stub = { el: null, render() {} };
  if (!IS_TOUCH) return stub;
  document.documentElement.classList.add('touch'); // ko'cha interfeysi ixcham joylashadi (style.css)
  const el = h(`<div class="touch-ui" style="display:none">
    <div data-stick class="t-stick pe"><div data-knob class="t-knob"></div></div>
    <div class="t-right">
      <div class="t-col">
        <button data-phone class="t-btn pe" aria-label="Telefon">📱</button>
        <button data-car class="t-btn pe" aria-label="Mashina chaqirish">🚗</button>
        <button data-horn class="t-btn pe" aria-label="Signal">📯</button>
        <button data-run class="t-btn pe" aria-label="Yugurish">🏃</button>
      </div>
      <div class="t-col">
        <button data-act class="t-btn t-act pe" aria-label="Amal (E)">E</button>
        <button data-jump class="t-btn pe" aria-label="Sakrash">⤒</button>
      </div>
      <div data-pedals class="t-pedals" style="display:none">
        <button data-brake class="t-pedal t-brake pe" aria-label="Tormoz">TORMOZ</button>
        <button data-gas class="t-pedal t-gas pe" aria-label="Gaz">GAZ</button>
      </div>
    </div>
    <div data-rotate class="t-rotate">📱↻ Telefonni yotqizing — o'ynash qulayroq</div>
  </div>`);

  // barmoq tugmadan chiqib ketsa ham hodisalar shu tugmaga kelsin (ba'zi brauzerlarda xato berishi mumkin)
  const capture = (node, id) => {
    try {
      node.setPointerCapture(id);
    } catch {
      /* muhim emas */
    }
  };

  // ── joystik ──
  const stick = el.querySelector('[data-stick]');
  const knob = el.querySelector('[data-knob]');
  world.stick = { x: 0, y: 0 };
  let sid = null,
    cx = 0,
    cy = 0;
  const R = 52;
  const move = (e) => {
    let dx = e.clientX - cx,
      dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      dx = (dx / d) * R;
      dy = (dy / d) * R;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const dz = (v) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88); // o'lik zona
    world.stick.x = dz(dx / R);
    world.stick.y = dz(dy / R);
  };
  stick.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sid = e.pointerId;
    capture(stick, sid);
    const r = stick.getBoundingClientRect();
    cx = r.left + r.width / 2;
    cy = r.top + r.height / 2;
    move(e);
  });
  stick.addEventListener('pointermove', (e) => e.pointerId === sid && move(e));
  const release = (e) => {
    if (e.pointerId !== sid) return;
    sid = null;
    knob.style.transform = '';
    world.stick.x = world.stick.y = 0;
  };
  stick.addEventListener('pointerup', release);
  stick.addEventListener('pointercancel', release);

  // ── tugmalar: bosib turish (hold) yoki bir marta bosish (tap) ──
  const hold = (sel, on, off) => {
    const b = el.querySelector(sel);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      capture(b, e.pointerId);
      b.classList.add('on');
      on();
    });
    const up = () => {
      if (!b.classList.contains('on')) return;
      b.classList.remove('on');
      off?.();
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  const keys = world.keys;
  hold('[data-act]', () => world.street.interact());
  hold('[data-jump]', () => world.jump());
  hold('[data-car]', () => world.street.summonCar());
  // telefon (Sensey Go taksi, hamyon…) — P tugmasi bilan bir xil
  hold('[data-phone]', () => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p' })));
  hold(
    '[data-horn]',
    () => world.street.horn(true),
    () => world.street.horn(false)
  );
  hold(
    '[data-run]',
    () => keys.add('shift'),
    () => keys.delete('shift')
  );
  hold(
    '[data-gas]',
    () => keys.add('w'),
    () => keys.delete('w')
  );
  hold(
    '[data-brake]',
    () => keys.add('s'),
    () => keys.delete('s')
  );

  let shown = false;
  return {
    el,
    render(s) {
      const on = !!s && !s.modal && !s.pad; // joystik ulangan bo'lsa — ekrandagi tugmalar kerak emas
      if (on !== shown) {
        shown = on;
        el.style.display = on ? '' : 'none';
        if (!on) {
          world.stick.x = world.stick.y = 0;
          keys.clear();
        }
      }
      if (!on) return;
      const car = s.driving;
      el.classList.toggle('driving', car);
      el.querySelector('[data-pedals]').style.display = car ? '' : 'none';
      el.querySelector('[data-car]').style.display = car ? 'none' : '';
      el.querySelector('[data-horn]').style.display = car ? '' : 'none';
      el.querySelector('[data-run]').textContent = car ? '🚀' : '🏃';
      // E tugmasi: hozir nima qilsa — shuni ko'rsatadi (mashinaga o'tirish, buyurtma olish…)
      const act = el.querySelector('[data-act]');
      act.classList.toggle('hint', /^E —/.test(s.prompt || '') && !car);
      el.querySelector('[data-car]').style.display = car || s.ride || s.boat ? 'none' : ''; // transport ichida mashina chaqirilmaydi
    },
  };
}
