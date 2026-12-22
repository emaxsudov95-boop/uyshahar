// Telefon va planshet uchun ekrandagi boshqaruv (faqat sensorli ekranda, ko'chada yurganda):
//   piyoda/qayiqda — chapda joystik; mashinada — chapda RUL (barmoq bilan aylantiriladi) yoki STRELKALAR (◀ ▶),
//   ular orasida bitta tugma bilan almashiladi (tanlov eslab qolinadi). O'ngda — GAZ, TORMOZ, amal, nitro, signal.
// Atrofga qarash — ekranni barmoq bilan surish (world.js). Klaviatura tugmalari world.keys orqali "bosiladi".
import { IS_TOUCH } from '../device.js';
import { h } from '../utils.js';

const WHEEL = `<svg viewBox="0 0 200 200" aria-hidden="true"><defs>
    <linearGradient id="swR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4f5c"/><stop offset=".5" stop-color="#1b1e26"/><stop offset="1" stop-color="#0c0e13"/></linearGradient>
    <radialGradient id="swH" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="#3b404d"/><stop offset="1" stop-color="#10131a"/></radialGradient>
    <linearGradient id="swA" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff4fa3"/><stop offset="1" stop-color="#8a5bff"/></linearGradient></defs>
  <circle cx="100" cy="100" r="84" fill="none" stroke="url(#swR)" stroke-width="24"/>
  <circle cx="100" cy="100" r="95.500" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1.500"/><circle cx="100" cy="100" r="72.500" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="1.500"/>
  <path d="M88 5.500a95 95 0 0 1 24 0l-2.800 22a74 74 0 0 0-18.400 0Z" fill="url(#swA)"/>
  <path d="M29 92c20-9 34-10 46-9l50 0c12-1 26 0 46 9l-1.500 15c-18-3-32 1-42 13l-9 48c-6 4-31 4-37 0l-9-48c-10-12-24-16-42-13Z" fill="url(#swH)" stroke="#fff" stroke-opacity=".12"/>
  <circle cx="100" cy="103" r="23" fill="#0d1016" stroke="url(#swA)" stroke-width="3"/><text x="100" y="110.500" text-anchor="middle" font-family="Exo 2, Manrope, sans-serif" font-weight="800" font-size="19" fill="#fff">SC</text>
  <g fill="#fff" fill-opacity=".55"><rect x="43" y="93" width="15" height="5" rx="2.500"/><rect x="43" y="101" width="10" height="5" rx="2.500"/><rect x="142" y="93" width="15" height="5" rx="2.500"/><rect x="147" y="101" width="10" height="5" rx="2.500"/></g></svg>`;
const ARROW = (d) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${d < 0 ? 'M31 8 14 24l17 16' : 'm17 8 17 16-17 16'}" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const MINI_WHEEL = `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="17" fill="none" stroke="currentColor" stroke-width="5"/><path d="M8 23h10m12 0h10M24 30v10" stroke="currentColor" stroke-width="5"/><circle cx="24" cy="24" r="6" fill="currentColor"/></svg>`;
const MINI_ARROWS = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="m19 12-12 12 12 12M29 12l12 12-12 12" fill="none" stroke="currentColor" stroke-width="5.500" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export const steerMode = () => (localStorage.getItem('uys-steer') === 'arrows' ? 'arrows' : 'wheel');
export function setSteerMode(m) {
  localStorage.setItem('uys-steer', m);
  dispatchEvent(new CustomEvent('uys-steer', { detail: m }));
}

export function touchControls(world) {
  const stub = { el: null, render() {} };
  if (!IS_TOUCH) return stub;
  document.documentElement.classList.add('touch'); // ko'cha interfeysi ixcham joylashadi (style.css)
  const el = h(`<div class="touch-ui" style="display:none">
    <div data-stick class="t-stick pe"><div data-knob class="t-knob"></div></div>
    <div data-steer class="t-steer" style="display:none">
      <div data-wheel class="t-wheel pe" aria-label="Rul">${WHEEL}</div>
      <div data-arrows class="t-arrows"><button data-left class="t-arrow pe" aria-label="Chapga">${ARROW(-1)}</button><button data-right class="t-arrow pe" aria-label="O'ngga">${ARROW(1)}</button></div>
      <button data-swap class="t-swap pe" aria-label="Rul va strelkani almashtirish"></button>
    </div>
    <div class="t-right">
      <div class="t-col">
        <button data-horn class="t-btn t-horn pe" aria-label="Signal">📯</button>
        <button data-run class="t-btn t-run pe" aria-label="Yugurish">🏃</button>
      </div>
      <div class="t-col">
        <button data-act class="t-btn t-act pe" aria-label="Amal (E)">E</button>
        <button data-jump class="t-btn t-jump pe" aria-label="Sakrash">⤒</button>
      </div>
      <div data-pedals class="t-pedals" style="display:none">
        <button data-brake class="t-pedal t-brake pe" aria-label="Tormoz"><i></i><span>TORMOZ</span></button>
        <button data-gas class="t-pedal t-gas pe" aria-label="Gaz"><i></i><span>GAZ</span></button>
      </div>
    </div>
    <div data-rotate class="t-rotate">📱↻ Telefonni yotqizing — o'ynash qulayroq</div>
  </div>`);
  const $ = (s) => el.querySelector(s);

  // barmoq tugmadan chiqib ketsa ham hodisalar shu tugmaga kelsin (ba'zi brauzerlarda xato berishi mumkin)
  const capture = (node, id) => {
    try {
      node.setPointerCapture(id);
    } catch {
      /* muhim emas */
    }
  };

  // ── joystik (piyoda va qayiqda) ──
  const stick = $('[data-stick]');
  const knob = $('[data-knob]');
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

  // ── rul: barmoq qayerdan ushlasa — o'sha joydan aylanadi, qo'yib yuborilsa markazga qaytadi ──
  const wheel = $('[data-wheel]');
  const wheelSvg = wheel.querySelector('svg');
  const MAX = 150; // eng katta burilish (gradus)
  let wid = null,
    wa = 0,
    rot = 0,
    back = 0;
  const setRot = (v) => {
    rot = Math.max(-MAX, Math.min(MAX, v));
    wheelSvg.style.transform = `rotate(${rot.toFixed(1)}deg)`;
    // markaz atrofida yumshoq, chetda to'liq burilish
    const k = Math.min(1, Math.abs(rot) / 115);
    world.stick.x = k < 0.03 ? 0 : Math.sign(rot) * Math.pow(k, 1.25);
  };
  const angle = (e) => {
    const r = wheel.getBoundingClientRect();
    return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI;
  };
  wheel.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (wid !== null) return;
    cancelAnimationFrame(back);
    wid = e.pointerId;
    capture(wheel, wid);
    wa = angle(e);
    world.stick.y = 0;
    wheel.classList.add('on');
  });
  wheel.addEventListener('pointermove', (e) => {
    if (e.pointerId !== wid) return;
    const a = angle(e);
    let d = a - wa;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    wa = a;
    setRot(rot + d);
  });
  const letGo = (e) => {
    if (e && e.pointerId !== wid) return;
    wid = null;
    wheel.classList.remove('on');
    let last = performance.now();
    const tick = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      setRot(Math.abs(rot) < 0.8 ? 0 : rot * Math.exp(-dt * 11));
      if (rot) back = requestAnimationFrame(tick);
    };
    back = requestAnimationFrame(tick);
  };
  wheel.addEventListener('pointerup', letGo);
  wheel.addEventListener('pointercancel', letGo);

  // ── tugmalar: bosib turish (hold) yoki bir marta bosish (tap) ──
  const hold = (sel, on, off) => {
    const b = $(sel);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      capture(b, e.pointerId);
      b.classList.add('on');
      navigator.vibrate?.(8);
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
  const holdKey = (sel, k) =>
    hold(
      sel,
      () => keys.add(k),
      () => keys.delete(k)
    );
  hold('[data-act]', () => world.street.interact());
  hold('[data-jump]', () => world.jump());
  hold(
    '[data-horn]',
    () => world.street.horn(true),
    () => world.street.horn(false)
  );
  holdKey('[data-run]', 'shift');
  holdKey('[data-gas]', 'w');
  holdKey('[data-brake]', 's');
  holdKey('[data-left]', 'a');
  holdKey('[data-right]', 'd');

  // ── rul ⇄ strelka ──
  const applySteer = () => {
    const m = steerMode();
    wheel.style.display = m === 'wheel' ? '' : 'none';
    $('[data-arrows]').style.display = m === 'arrows' ? '' : 'none';
    $('[data-swap]').innerHTML = m === 'wheel' ? MINI_ARROWS : MINI_WHEEL; // tugmada — nimaga almashishi
    keys.delete('a');
    keys.delete('d');
    cancelAnimationFrame(back);
    wid = null;
    setRot(0);
  };
  $('[data-swap]').onclick = () => setSteerMode(steerMode() === 'wheel' ? 'arrows' : 'wheel');
  addEventListener('uys-steer', applySteer);
  applySteer();

  let shown = false,
    drove = null;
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
      const car = !!s.driving;
      if (car !== drove) {
        drove = car;
        el.classList.toggle('driving', car);
        stick.style.display = car ? 'none' : '';
        $('[data-steer]').style.display = car ? '' : 'none';
        $('[data-pedals]').style.display = car ? '' : 'none';
        $('[data-horn]').style.display = car ? '' : 'none';
        $('[data-run]').textContent = car ? '🚀' : '🏃';
        // tushganda barmoq rulda qolgan bo'lsa — burilish "yopishib" qolmasin
        sid = wid = null;
        knob.style.transform = '';
        setRot(0);
        world.stick.x = world.stick.y = 0;
        for (const k of ['w', 's', 'a', 'd', 'shift']) keys.delete(k);
      }
      // E tugmasi: hozir nima qilsa — shuni ko'rsatadi (mashinaga o'tirish, buyurtma olish…)
      $('[data-act]').classList.toggle('hint', /^E —/.test(s.prompt || '') && !car);
    },
  };
}
