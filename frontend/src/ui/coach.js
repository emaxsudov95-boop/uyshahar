// Birinchi marta ko'chaga chiqqanda — 3 qadamli qisqa yo'riqnoma:
//   1) yurish  2) mashinaga o'tirib haydash  3) uylar, do'konlar va ishlar.
// Har qadam o'yinchi haqiqatan bajarganda o'zi keyingisiga o'tadi. Matn qurilmaga qarab:
// klaviatura, sensorli ekran yoki joystik. Bir marta ko'rilgach (yoki "O'tkazib yuborish") qayta chiqmaydi.
import { IS_TOUCH } from '../device.js';
import { h } from '../utils.js';

const DONE_KEY = 'uys-coach-done';
const WALK_M = 8; // 1-qadam: shuncha metr yurish
const DRIVE_KMH = 20; // 2-qadam: shu tezlikka chiqish

const key = (k) => `<b class="coach-key">${k}</b>`;
const PB = { A: '#3fb950', B: '#e5534b', X: '#3b82f6', Y: '#e3b341' };
const pb = (k) => `<b class="pad-btn" style="background:${PB[k]}">${k}</b>`;

/** Qadam matnlari: mode — 'kb' | 'touch' | 'pad' */
const STEPS = [
  {
    icon: '🚶',
    title: 'Yurib ko\'ring',
    body: {
      kb: `${key('W A S D')} — yurish, ${key('Shift')} — yugurish. Atrofga sichqoncha bilan qarang.`,
      touch: 'Chapdagi <b>joystikni</b> suring — yurish. Ekranning bo\'sh joyini barmoq bilan suring — atrofga qarash.',
      pad: `${key('Chap stik')} — yurish, ${key("O'ng stik")} — qarash, ${key('RB')} — yugurish.`,
    },
    goal: 'Bir necha qadam yuring',
  },
  {
    icon: '🚗',
    title: 'Mashina haydang',
    body: {
      kb: `${key('C')} — mashinani yoningizga chaqiring, keyin ${key('E')} — o'tiring. ${key('W')} gaz, ${key('S')} tormoz, ${key('A')}${key('D')} rul.`,
      touch: '<b>🚗</b> tugmasi — mashina chaqirish, <b>E</b> — o\'tirish. <b>GAZ</b> va <b>TORMOZ</b> pedallari, joystik — rul.',
      pad: `${pb('X')} — mashina chaqirish, ${pb('Y')} — o'tirish. ${key('RT')} gaz, ${key('LT')} tormoz, ${key('Chap stik')} rul.`,
    },
    goal: `Mashinada ${DRIVE_KMH} km/soat tezlikka chiqing`,
  },
  {
    icon: '🏡',
    title: 'Shaharni kashf qiling',
    body: {
      kb: `${key('E')} — mashinadan tushish. Uy, City Mall yoki restoran eshigi yonida ${key('E')} — ichkariga kirish. Sensey Market'da aravacha olib xarid qiling, <b>💼 Ishlar</b> orqali pul ishlang.`,
      touch: '<b>E</b> — mashinadan tushish. Uy, City Mall yoki restoran eshigi yonida <b>E</b> — ichkariga kirish. Sensey Market\'da aravacha olib xarid qiling, <b>💼 Ishlar</b> orqali pul ishlang.',
      pad: `${pb('Y')} — mashinadan tushish. Uy, City Mall yoki restoran eshigi yonida ${pb('Y')} — ichkariga kirish. Sensey Market'da aravacha olib xarid qiling, <b>💼 Ishlar</b> orqali pul ishlang.`,
    },
    goal: null, // oxirgi qadam — tugma bilan yopiladi
  },
];

const seen = () => {
  try {
    return localStorage.getItem(DONE_KEY) === '1';
  } catch {
    return false;
  }
};
const markSeen = () => {
  try {
    localStorage.setItem(DONE_KEY, '1');
  } catch {
    /* yashirin rejim — muhim emas */
  }
};

export function coachPanel(world) {
  const el = h(`<div class="coach glass pe${IS_TOUCH ? ' coach-touch' : ''}" style="display:none" role="dialog" aria-live="polite">
    <div class="coach-head">
      <span data-icon class="coach-icon"></span>
      <div class="min-w-0 flex-1">
        <div data-count class="coach-count"></div>
        <div data-title class="coach-title"></div>
      </div>
      <button data-skip class="coach-skip" title="Yo'riqnomani yopish">O'tkazib yuborish</button>
    </div>
    <div data-body class="coach-body"></div>
    <div data-goal class="coach-goal">
      <div class="coach-goal-row"><span data-goal-text></span><span data-goal-ok class="coach-ok" style="display:none">✓</span></div>
      <div class="coach-bar"><i data-bar></i></div>
    </div>
    <div class="coach-foot">
      <div class="coach-dots">${STEPS.map(() => '<i></i>').join('')}</div>
      <button data-next class="btn btn-primary !py-2 !px-4 text-sm" style="display:none">Boshladik! 🎉</button>
    </div>
  </div>`);
  const $ = (s) => el.querySelector(s);

  let step = 0;
  let active = !seen(); // hali ko'rilmagan bo'lsa — birinchi ko'chaga chiqishda ko'rsatiladi
  let last = null; // oxirgi ko'cha holati
  let walkFrom = null; // 1-qadam boshidagi joy
  let walked = 0;
  let passing = false; // qadam bajarildi — "✓" ko'rsatilib, keyingisiga o'tilmoqda
  let timer = 0;

  // telefonda o'yin yozuvi (E — ...) yo'riqnoma ostida qolmasin: style.css uni pastroqqa suradi
  const show = (on) => {
    el.style.display = on ? '' : 'none';
    document.documentElement.classList.toggle('coach-on', on);
  };

  const mode = (s) => (s?.pad ? 'pad' : IS_TOUCH ? 'touch' : 'kb');

  const finish = () => {
    active = false;
    markSeen();
    clearInterval(timer);
    timer = 0;
    show(false);
  };

  const draw = () => {
    const s = last;
    const st = STEPS[step];
    $('[data-icon]').textContent = st.icon;
    $('[data-count]').textContent = `Yo'riqnoma · ${step + 1}/${STEPS.length}`;
    $('[data-title]').textContent = st.title;
    $('[data-body]').innerHTML = st.body[mode(s)];
    $('[data-goal]').style.display = st.goal ? '' : 'none';
    $('[data-next]').style.display = st.goal ? 'none' : '';
    $('[data-skip]').style.display = st.goal ? '' : 'none';
    if (st.goal) {
      let p = 0;
      if (step === 0) p = Math.min(1, walked / WALK_M);
      else if (step === 1) p = s?.driving ? Math.min(1, (s.speed || 0) / DRIVE_KMH) : 0;
      $('[data-goal-text]').textContent = step === 1 && s?.driving && !passing ? `Gazni bosing — ${s.speed || 0} / ${DRIVE_KMH} km/soat` : st.goal;
      $('[data-bar]').style.width = `${Math.round((passing ? 1 : p) * 100)}%`;
      $('[data-goal-ok]').style.display = passing ? '' : 'none';
      el.classList.toggle('coach-pass', passing);
    }
    el.querySelectorAll('.coach-dots i').forEach((d, i) => d.classList.toggle('on', i <= step));
  };

  const advance = () => {
    passing = true;
    draw();
    setTimeout(() => {
      passing = false;
      step = Math.min(step + 1, STEPS.length - 1);
      walkFrom = null;
      if (active) draw();
    }, 1100);
  };

  // o'yinchi harakatini kuzatish (ko'cha holati har kadrda kelmaydi — o'zimiz tekshiramiz)
  const tick = () => {
    if (!active || !last || passing) return;
    const st = world.street;
    if (step === 0) {
      const p = st?.pos;
      if (!p) return;
      if (!walkFrom) walkFrom = { x: p.x, z: p.z };
      walked = Math.hypot(p.x - walkFrom.x, p.z - walkFrom.z);
      if (walked >= WALK_M || last.driving) return advance(); // darrov mashinaga o'tirgan bo'lsa ham — o'tdi
    } else if (step === 1) {
      const c = st?.driving;
      if (c) last = { ...last, driving: true, speed: Math.round(Math.abs(c.speed || 0) * 3.6) };
      if (last.driving && last.speed >= DRIVE_KMH) return advance();
    }
    draw();
  };

  $('[data-skip]').onclick = finish;
  $('[data-next]').onclick = finish;

  return {
    el,
    /** Ko'cha holati (world.hooks.onStreet) */
    render(s) {
      if (!active) return;
      // ko'chadan chiqdi / oyna ochiq / ish yoki xarid ketyapti — vaqtincha yashiramiz
      const hide = !s || s.modal || s.job || s.market || (s.race && s.race.mode !== 'done');
      if (!s) {
        clearInterval(timer);
        timer = 0;
        walkFrom = null;
      } else if (!timer) timer = setInterval(tick, 200);
      last = s || null;
      show(!hide);
      if (!hide && !passing) draw();
    },
    /** Yo'riqnomani boshidan qayta ko'rsatish ("Qanday ishlaydi?" oynasidan) */
    restart() {
      step = 0;
      walked = 0;
      walkFrom = null;
      passing = false;
      active = true;
      if (last) {
        show(true);
        draw();
      }
    },
  };
}
