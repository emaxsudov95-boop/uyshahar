// SENSEY FUTBOL interfeysi: menyu (Jahon chempionati, do'stona o'yin, penaltilar, tomosha), jamoa tanlash, turnir jadvali,
// o'yindagi hisob taxtasi, radar, kuch shkalasi, telefon tugmalari, tanaffus va natija oynalari.
import { IS_TOUCH } from '../device.js';
import { esc, h, money } from '../utils.js';
import { CLUB_LIST, NATIONS, POS_NAME, TEAMS, flag } from '../three/football/teams.js';
import { Cup, LETTERS, STAGES } from '../three/football/cup.js';
import { DIFFS } from '../three/football/match.js';
import { PITCH } from '../three/football/pitch.js';

const hx = (n) => '#' + n.toString(16).padStart(6, '0');
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const PREF = 'uys-football';
const pref = () => {
  try {
    return { my: 'uz', opp: 'br', diff: 'easy', min: 5, time: 'night', ...JSON.parse(localStorage.getItem(PREF) || '{}') };
  } catch {
    return { my: 'uz', opp: 'br', diff: 'easy', min: 5, time: 'night' };
  }
};
const savePref = (p) => localStorage.setItem(PREF, JSON.stringify(p));

let kid = 0;
/** Forma rasmi (futbolka va shorti) */
function kitSvg(k, n = 10) {
  const id = 'fk' + ++kid,
    a = hx(k.c1),
    b = hx(k.c2);
  const body = 'M36 8 48 14h24l12-6 26 14-10 26-14-5v55H34V43l-14 5L10 22Z';
  const P = {
    stripes: [34, 50, 66, 82].map((x) => `<rect x="${x}" y="0" width="8" height="100" fill="${b}"/>`).join(''),
    checks: Array.from({ length: 48 }, (_, i) => ((i % 6) + Math.floor(i / 6)) % 2 ? `<rect x="${30 + (i % 6) * 10}" y="${10 + Math.floor(i / 6) * 11.500}" width="10" height="11.500" fill="${b}"/>` : '').join(''),
    sash: `<path d="M30 78 84 14h16L46 98H30Z" fill="${b}"/>`,
    halves: `<rect x="60" y="0" width="60" height="100" fill="${b}"/>`,
    hoops: [20, 42, 64, 86].map((y) => `<rect x="0" y="${y}" width="120" height="10" fill="${b}"/>`).join(''),
    sleeves: `<path d="M36 8 10 22l10 26 14-5ZM84 8l26 14-10 26-14-5Z" fill="${b}"/>`,
    band: `<rect x="0" y="40" width="120" height="14" fill="${b}"/>`,
  };
  return `<svg viewBox="0 0 120 150" class="fb-kit" aria-hidden="true"><defs><clipPath id="${id}"><path d="${body}"/></clipPath><linearGradient id="${id}g" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset=".35" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient></defs>
    <path d="M36 98h48l5 44H63l-3-22-3 22H31Z" fill="${hx(k.shorts)}"/><path d="M36 98h48l5 44H63l-3-22-3 22H31Z" fill="url(#${id}g)"/>
    <g clip-path="url(#${id})"><rect width="120" height="100" fill="${a}"/>${P[k.pattern] || ''}<rect width="120" height="100" fill="url(#${id}g)"/></g>
    <path d="M48 14c2 7 22 7 24 0" fill="none" stroke="${b}" stroke-width="4"/>
    <text x="60" y="72" text-anchor="middle" font-family="Exo 2,Arial" font-weight="800" font-size="32" fill="${hx(k.num)}" stroke="${a}" stroke-width=".8">${n}</text></svg>`;
}
const stars = (o) => {
  const n = o >= 86 ? 5 : o >= 83 ? 4.5 : o >= 80 ? 4 : o >= 78 ? 3.5 : 3;
  return `<span class="fb-stars">${[1, 2, 3, 4, 5].map((i) => `<i class="${n >= i ? 'on' : n >= i - 0.5 ? 'half' : ''}"></i>`).join('')}</span>`;
};
const TROPHY = `<svg viewBox="0 0 120 150" class="fb-trophy" aria-hidden="true"><defs><linearGradient id="fbT" x1="0" x2="1"><stop offset="0" stop-color="#a86a12"/><stop offset=".3" stop-color="#ffe89a"/><stop offset=".55" stop-color="#f0b429"/><stop offset="1" stop-color="#8a5208"/></linearGradient></defs>
  <circle cx="60" cy="36" r="27" fill="url(#fbT)"/><path d="M42 20c10 8 26 8 36 0M35 40c14 8 36 8 50 0M60 9c-10 16-10 38 0 54" stroke="#8a5208" stroke-width="2.500" fill="none" opacity=".55"/>
  <path d="M38 52c-9 14 6 26 10 38 3 9 0 18-4 24h32c-4-6-7-15-4-24 4-12 19-24 10-38-6 8-13 11-22 11s-16-3-22-11Z" fill="url(#fbT)"/><path d="M47 66c6 10 8 22 5 36M73 66c-6 10-8 22-5 36" stroke="#fff4c8" stroke-width="2" fill="none" opacity=".6"/>
  <rect x="38" y="113" width="44" height="9" rx="2" fill="#0d6b3f"/><rect x="35" y="122" width="50" height="12" rx="3" fill="url(#fbT)"/><rect x="38" y="134" width="44" height="8" rx="2" fill="#0d6b3f"/></svg>`;
const BALL = `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="fbB" cx="36%" cy="28%" r="80%"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#dfe4f0"/><stop offset="1" stop-color="#7d86a3"/></radialGradient></defs><circle cx="50" cy="50" r="44" fill="url(#fbB)"/><path d="m50 33 16 12-6 19H40l-6-19Z" fill="#1b1d2c"/><path d="M50 33V14M66 45l19-5M60 64l12 16M40 64 28 80M34 45l-19-5" stroke="#1b1d2c" stroke-width="3"/><path d="M42 7.500 50 14l8-6.500a44 44 0 0 0-16 0ZM93 36l-8 4 2 14 7 2a44 44 0 0 0-1-20ZM7 36l8 4-2 14-7 2a44 44 0 0 1 1-20ZM72 80l-4 11a44 44 0 0 0 15-12l-5-6ZM28 80l4 11a44 44 0 0 1-15-12l5-6Z" fill="#1b1d2c"/></svg>`;
const EYE = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M6 70V46l18-10h52l18 10v24" fill="#3b2a7a"/><path d="M6 52h88M12 60h76M18 68h64" stroke="#ff4fa3" stroke-width="4"/><path d="M14 70h72l8 18H6Z" fill="#2f9e4a"/><path d="M50 70v18M36 70c0 9 28 9 28 0" stroke="#fff" stroke-width="2.500" fill="none"/><path d="M24 36V16M76 36V16" stroke="#cfd6ea" stroke-width="3"/><rect x="16" y="9" width="16" height="8" rx="2" fill="#fff6c8"/><rect x="68" y="9" width="16" height="8" rx="2" fill="#fff6c8"/></svg>`;
const GOALI = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M14 78V24h72v54" fill="none" stroke="#fff" stroke-width="6"/><path d="M17 36h66M17 50h66M17 64h66M28 27v50M42 27v50M58 27v50M72 27v50" stroke="#fff" stroke-width="1.300" opacity=".5"/><circle cx="66" cy="42" r="10" fill="#fff"/><path d="m66 37 5 4-2 6h-6l-2-6Z" fill="#1b1d2c"/><path d="M34 86 58 52" stroke="#ffe23d" stroke-width="4" stroke-dasharray="6 6"/></svg>`;
const WX = { day: 'Kunduzi', night: 'Kechqurun' };

/** Tugmalar jadvali */
const HELP = [
  ['W A S D / ↑ ↓ ← →', 'yugurish', 'Chap stik'],
  ['Shift', 'tez yugurish (sprint)', 'R2 / RB'],
  ['Space (bosib turing)', 'ZARBA — qancha bossangiz, shuncha kuchli · himoyada PODKAT', 'B / ○'],
  ['E', "PAS · himoyada to'pni olib qo'yish", 'A / ✕'],
  ['Q', "ORAGA uzatma · himoyada boshqa o'yinchiga o'tish", 'Y / △'],
  ['F', 'BALAND uzatma, qanotdan — darvoza oldiga · himoyada sherik bosimi', 'X / □'],
];

const QUIT = Symbol('quit'); // yuklash oynasida "Ortga" bosildi

export function footballUI(world, hooks) {
  const F = world.football;
  const root = h(`<div class="fb" style="display:none"></div>`);
  document.body.appendChild(root);
  let open = false,
    cup = null,
    last = null; // oxirgi o'yin sozlamalari
  const block = (on) => {
    const b = document.body;
    b.dataset.modals = String(Math.max(0, (+b.dataset.modals || 0) + (on ? 1 : -1)));
  };
  let blocked = false;
  const setBlock = (on) => {
    if (on === blocked) return;
    blocked = on;
    block(on);
  };
  const show = () => {
    if (!open) {
      open = true;
      root.style.display = '';
      document.body.classList.add('fb-on');
      world.releaseInput?.();
    }
  };
  const close = () => {
    open = false;
    root.style.display = 'none';
    root.innerHTML = '';
    document.body.classList.remove('fb-on');
    setBlock(false);
  };
  const click = () => F.sound.play('click');

  /** Menyu sahifasi */
  const page = (html, cls = '') => {
    show();
    setBlock(true);
    root.innerHTML = '';
    const el = h(`<div class="fb-page ${cls}"><div class="fb-bg"></div><div class="fb-in">${html}</div></div>`);
    root.appendChild(el);
    return el;
  };
  const head = (title, sub, back = true) => `<header class="fb-head">${back ? '<button class="fb-back" data-back aria-label="Orqaga">‹</button>' : ''}<div><small>${sub}</small><h2>${title}</h2></div><div class="fb-logo">${BALL}<b>SENSEY<span>FUTBOL</span></b></div></header>`;

  // ─────────── bosh menyu ───────────
  function home() {
    cup = Cup.load();
    const c = cup && !cup.done && !cup.out ? cup : null;
    const el = page(
      `${head('SENSEY FUTBOL', 'Sensey Arena · 11 × 11', false)}
      <div class="fb-tiles">
        <button class="fb-tile t-cup" data-m="cup"><div class="fb-art">${TROPHY}</div><div class="fb-tt"><b>JAHON CHEMPIONATI</b><span>${c ? `Davom etish: ${esc(TEAMS.get(c.team).name)} · ${esc(c.stage)}` : '32 davlat · guruhlar, pley-off, final'}</span></div></button>
        <button class="fb-tile t-match" data-m="match"><div class="fb-art">${BALL}</div><div class="fb-tt"><b>DO'STONA O'YIN</b><span>Istalgan davlat yoki klub</span></div></button>
        <button class="fb-tile t-pen" data-m="pens"><div class="fb-art">${GOALI}</div><div class="fb-tt"><b>PENALTILAR</b><span>Zarba bering va darvozani himoya qiling</span></div></button>
        <button class="fb-tile t-watch" data-m="watch"><div class="fb-art">${EYE}</div><div class="fb-tt"><b>TOMOSHA</b><span>Ikki jamoa o'zi o'ynaydi</span></div></button>
        <button class="fb-tile t-help" data-m="help"><div class="fb-art"><div class="fb-keys"><i>W</i><i>A</i><i>S</i><i>D</i></div></div><div class="fb-tt"><b>BOSHQARUV</b><span>${IS_TOUCH ? 'Telefon tugmalari' : 'Klaviatura va joystik'}</span></div></button>
      </div>
      <button class="fb-exit" data-x>✕ Shaharga qaytish</button>`,
      'home'
    );
    el.querySelectorAll('[data-m]').forEach(
      (b) =>
        (b.onclick = () => {
          click();
          const m = b.dataset.m;
          if (m === 'cup') return c ? cupHub() : cupNew();
          if (m === 'help') return help(home);
          teams(m);
        })
    );
    el.querySelector('[data-x]').onclick = () => (click(), close());
  }

  function help(back) {
    const el = page(
      `${head('BOSHQARUV', "Qanday o'ynaladi")}
      <div class="fb-card fb-help">${IS_TOUCH ? `<p>Chapda — joystik (barmog'ingizni ekranning chap yarmiga qo'ying). O'ngda — tugmalar:</p>` : ''}
        <table>${IS_TOUCH ? '' : '<tr><th>Klaviatura</th><th>Amal</th><th>Joystik</th></tr>'}${(IS_TOUCH
          ? [
              ['ZARBA', 'bosib turing — kuch yig\'iladi; himoyada — podkat'],
              ['PAS', "yaqin sherikka; himoyada — to'pni olib qo'yish"],
              ['ORAGA', "sherik oldiga; himoyada — o'yinchini almashtirish"],
              ['UZATMA', 'baland to\'p; himoyada — sherik bosimi'],
              ['TEZ', 'bosib turing — sprint'],
            ]
          : HELP
        )
          .map((r) => `<tr>${r.map((x, i) => `<td>${i !== 1 ? `<kbd>${x}</kbd>` : esc(x)}</td>`).join('')}</tr>`)
          .join('')}</table>
        <ul><li>Zarbada yo'nalish tugmasi tepa/pastga — darvozaning o'sha burchagiga uradi. Kuch 85% dan oshsa — to'p darvoza ustidan ketishi mumkin.</li>
        <li>Penaltida: chap/o'ng bilan burchakni tanlang va <b>${IS_TOUCH ? 'ZARBA' : 'Space'}</b>ni bosib turib qo'yib yuboring. Raqib tepganda chap/o'ng — darvozabon sakraydigan tomon.</li>
        <li>Orqadan podkat — jarima yoki kartochka. Ikki sariq — qizil!</li></ul></div>`,
      'help'
    );
    el.querySelector('[data-back]').onclick = () => (click(), back());
  }

  // ─────────── jamoa tanlash ───────────
  const seg = (key, list, val) => `<div class="fb-seg" data-seg="${key}">${list.map(([v, t]) => `<button data-v="${v}" class="${String(v) === String(val) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const bars = (t) => [['HUJUM', t.a], ['MARKAZ', t.m], ['HIMOYA', t.d], ['DARVOZA', t.g]].map(([n, v]) => `<div class="fb-bar"><span>${n}</span><i><b style="width:${(v - 60) * 2.5}%"></b></i><em>${v}</em></div>`).join('');

  function teams(mode) {
    const p = pref();
    let side = 0,
      tab = 'n';
    const names = mode === 'watch' ? ['1-jamoa', '2-jamoa'] : ['Sizning jamoangiz', 'Raqib'];
    const el = page(
      `${head(mode === 'pens' ? 'PENALTILAR' : mode === 'watch' ? 'TOMOSHA' : "DO'STONA O'YIN", 'Jamoalarni tanlang')}
      <div class="fb-vs"><div data-c="0" class="fb-team"></div><div class="fb-x">VS<button data-rnd title="Tasodifiy raqib" aria-label="Tasodifiy raqib">🎲</button></div><div data-c="1" class="fb-team"></div></div>
      <div class="fb-row"><div class="fb-seg" data-tab><button data-t="n" class="on">DAVLATLAR</button><button data-t="c">KLUBLAR</button></div>
        ${mode === 'match' || mode === 'pens' ? seg('diff', Object.entries(DIFFS).map(([k, d]) => [k, d.name]), p.diff) : ''}
        ${mode !== 'pens' ? seg('min', [[3, '3 daq'], [5, '5 daq'], [8, '8 daq']], p.min) : ''}
        ${seg('time', Object.entries(WX), p.time)}</div>
      <div class="fb-grid" data-g></div>
      <button class="fb-go" data-go>BOSHLASH ▸</button>`,
      'teams'
    );
    const $ = (s) => el.querySelector(s);
    const ids = () => [p.my, p.opp];
    const card = () => {
      ids().forEach((id, i) => {
        const t = TEAMS.get(id);
        const box = $(`[data-c="${i}"]`);
        box.className = `fb-team ${side === i ? 'on' : ''}`;
        box.innerHTML = `<small>${names[i]}</small><div class="fb-tc"><div class="fb-f">${flag(id)}</div><div class="fb-tn"><b>${esc(t.name)}</b>${stars(t.ovr)}</div>${kitSvg(i ? t.away : t.home, 10)}<div class="fb-ovr">${t.ovr}</div></div><div class="fb-bars">${bars(t)}</div>`;
      });
    };
    const grid = () => {
      const g = $('[data-g]');
      g.innerHTML = (tab === 'n' ? NATIONS : CLUB_LIST).map((t) => `<button data-id="${t.id}" class="${ids()[side] === t.id ? 'on' : ''} ${ids()[1 - side] === t.id ? 'opp' : ''}">${flag(t.id)}<span>${esc(t.name)}</span><em>${t.ovr}</em></button>`).join('');
      g.querySelectorAll('button').forEach(
        (b) =>
          (b.onclick = () => {
            click();
            const id = b.dataset.id;
            const k = side ? 'opp' : 'my',
              o = side ? 'my' : 'opp';
            if (p[o] === id) p[o] = p[k]; // bir xil jamoa bo'lib qolmasin
            p[k] = id;
            card();
            grid();
          })
      );
    };
    el.querySelectorAll('[data-c]').forEach(
      (b) =>
        (b.onclick = () => {
          click();
          side = +b.dataset.c;
          tab = TEAMS.get(ids()[side]).club ? 'c' : 'n';
          el.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x.dataset.t === tab));
          card();
          grid();
        })
    );
    el.querySelectorAll('[data-t]').forEach(
      (b) =>
        (b.onclick = () => {
          click();
          tab = b.dataset.t;
          el.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x === b));
          grid();
        })
    );
    el.querySelectorAll('[data-seg]').forEach((s) =>
      s.querySelectorAll('button').forEach(
        (b) =>
          (b.onclick = () => {
            click();
            p[s.dataset.seg] = s.dataset.seg === 'min' ? +b.dataset.v : b.dataset.v;
            s.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
          })
      )
    );
    $('[data-rnd]').onclick = () => {
      click();
      const pool = [...TEAMS.keys()].filter((id) => id !== p.my);
      p.opp = pick(pool);
      card();
      grid();
    };
    $('[data-back]').onclick = () => (click(), home());
    $('[data-go]').onclick = () => {
      click();
      savePref(p);
      play({ home: p.my, away: p.opp, human: mode === 'watch' ? -1 : 0, diff: mode === 'watch' ? 'hard' : p.diff, half: p.min * 30, time: p.time, cup: false, mode: mode === 'pens' ? 'pens' : 'match', kind: mode });
    };
    card();
    grid();
  }

  // ─────────── Jahon chempionati ───────────
  function cupNew() {
    const p = pref();
    if (TEAMS.get(p.my).club) p.my = 'uz';
    const el = page(
      `${head('JAHON CHEMPIONATI', 'Terma jamoangizni tanlang')}
      <div class="fb-cupnew"><div class="fb-team on" data-c></div><div class="fb-cupside">${TROPHY}<p>32 davlat, 8 guruh. Guruhdan 2 ta jamoa chiqadi, keyin 1/8, chorak final, yarim final va <b>FINAL</b>. Durang bo'lsa — penaltilar!</p></div></div>
      <div class="fb-row">${seg('diff', Object.entries(DIFFS).map(([k, d]) => [k, d.name]), p.diff)}${seg('min', [[3, '3 daq'], [5, '5 daq'], [8, '8 daq']], p.min)}</div>
      <div class="fb-grid" data-g></div>
      <button class="fb-go gold" data-go>TURNIRNI BOSHLASH ▸</button>`,
      'teams'
    );
    const $ = (s) => el.querySelector(s);
    const draw = () => {
      const t = TEAMS.get(p.my);
      $('[data-c]').innerHTML = `<small>Sizning terma jamoangiz</small><div class="fb-tc"><div class="fb-f">${flag(t.id)}</div><div class="fb-tn"><b>${esc(t.name)}</b>${stars(t.ovr)}</div>${kitSvg(t.home, 10)}<div class="fb-ovr">${t.ovr}</div></div><div class="fb-bars">${bars(t)}</div>`;
      $('[data-g]').innerHTML = NATIONS.map((x) => `<button data-id="${x.id}" class="${x.id === p.my ? 'on' : ''}">${flag(x.id)}<span>${esc(x.name)}</span><em>${x.ovr}</em></button>`).join('');
      el.querySelectorAll('[data-id]').forEach(
        (b) =>
          (b.onclick = () => {
            click();
            p.my = b.dataset.id;
            draw();
          })
      );
    };
    el.querySelectorAll('[data-seg]').forEach((s) =>
      s.querySelectorAll('button').forEach(
        (b) =>
          (b.onclick = () => {
            click();
            p[s.dataset.seg] = s.dataset.seg === 'min' ? +b.dataset.v : b.dataset.v;
            s.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
          })
      )
    );
    $('[data-back]').onclick = () => (click(), home());
    $('[data-go]').onclick = () => {
      click();
      savePref(p);
      cup = Cup.create({ team: p.my, diff: p.diff, half: p.min * 30 });
      cupHub();
    };
    draw();
  }

  const res = (m) => (m.r ? `<b>${m.r[0]}:${m.r[1]}</b>${m.r.length > 2 ? `<i>(${m.r[2]}:${m.r[3]})</i>` : ''}` : '<b class="q">–:–</b>');
  const nm = (id, cls = '') => `<span class="fb-nm ${cls} ${id === cup.team ? 'me' : ''}">${flag(id)}${esc(TEAMS.get(id).code)}</span>`;

  function cupHub(note = '') {
    const c = cup,
      m = c.next(),
      ko = c.round >= 3 || c.done;
    let tab = ko ? 'k' : 'g';
    const me = TEAMS.get(c.team);
    const el = page(
      `${head('JAHON CHEMPIONATI', `${esc(me.name)} · ${DIFFS[c.diff].name}`)}
      ${note ? `<div class="fb-note">${note}</div>` : ''}
      <div class="fb-hub"><section class="fb-card fb-next" data-n></section>
      <section class="fb-card fb-tabs"><div class="fb-seg" data-tab><button data-t="g">GURUHLAR</button><button data-t="k">PLEY-OFF</button></div><div data-b class="fb-tb"></div></section></div>`,
      'cup'
    );
    const $ = (s) => el.querySelector(s);
    const n = $('[data-n]');
    if (m) {
      const opp = TEAMS.get(m.a === c.team ? m.b : m.a);
      n.innerHTML = `<small>${esc(c.stage)}</small><div class="fb-nx"><div>${flag(m.a)}<b>${esc(TEAMS.get(m.a).name)}</b><em>${TEAMS.get(m.a).ovr}</em></div><i>VS</i><div>${flag(m.b)}<b>${esc(TEAMS.get(m.b).name)}</b><em>${TEAMS.get(m.b).ovr}</em></div></div>
        <button class="fb-go gold" data-go>O'YNASH ▸</button><button class="fb-lnk" data-new>Turnirni qaytadan boshlash</button><p class="fb-tip">Raqib: ${esc(opp.name)} — hujum ${opp.a}, himoya ${opp.d}.</p>`;
      n.querySelector('[data-go]').onclick = () => {
        click();
        const day = (c.round + c.group) % 3 === 0;
        play({ home: m.a, away: m.b, human: m.a === c.team ? 0 : 1, diff: c.diff, half: c.half, cup: m.s === 'k', time: day ? 'day' : 'night', mode: 'match', kind: 'cup', title: c.stage });
      };
      let sure = false;
      n.querySelector('[data-new]').onclick = (e) => {
        if (!sure) {
          sure = true;
          e.target.textContent = 'Rostdan ham? Yana bir marta bosing';
          return;
        }
        Cup.clear();
        cupNew();
      };
    } else {
      const ch = TEAMS.get(c.champ),
        win = c.champ === c.team;
      n.innerHTML = `<small>${win ? 'TABRIKLAYMIZ!' : 'Turnir yakunlandi'}</small>${TROPHY}<h3>${win ? `${esc(ch.name)} — JAHON CHEMPIONI!` : `Chempion: ${esc(ch.name)}`}</h3><div class="fb-champ">${flag(ch.id)}</div><p>${win ? `Siz ${c.goals} ta gol urib, kubokni ko'tardingiz! 🏆` : 'Sizning jamoangiz bu safar yetib bormadi. Yana urinib ko\'ring!'}</p><button class="fb-go gold" data-new>YANGI TURNIR ▸</button>`;
      n.querySelector('[data-new]').onclick = () => (click(), Cup.clear(), cupNew());
      if (win) confetti();
    }
    const body = $('[data-b]');
    const draw = () => {
      el.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x.dataset.t === tab));
      if (tab === 'g') {
        const order = [c.group, ...[0, 1, 2, 3, 4, 5, 6, 7].filter((i) => i !== c.group)];
        body.innerHTML = `<div class="fb-groups">${order
          .map(
            (g) => `<table class="${g === c.group ? 'mine' : ''}"><caption>${LETTERS[g]} GURUHI</caption><tr><th></th><th>O'</th><th>±</th><th>O</th></tr>${c
              .table(g)
              .map((t, i) => `<tr class="${i < 2 ? 'q' : ''} ${t.id === c.team ? 'me' : ''}"><td>${flag(t.id)}${esc(TEAMS.get(t.id).name)}</td><td>${t.p}</td><td>${t.gf - t.ga > 0 ? '+' : ''}${t.gf - t.ga}</td><td><b>${t.pts}</b></td></tr>`)
              .join('')}</table>`
          )
          .join('')}</div>`;
      } else {
        const B = c.bracket();
        body.innerHTML = B[0].length
          ? `<div class="fb-br">${B.map((l, k) => `<div><h4>${STAGES[k]}</h4>${(l.length ? l : Array.from({ length: 8 >> k }, () => null)).map((x) => (x ? `<div class="fb-mt ${x.a === c.team || x.b === c.team ? 'me' : ''}">${nm(x.a, Cup.winner(x) === x.b ? 'lost' : '')}${res(x)}${nm(x.b, Cup.winner(x) === x.a ? 'lost' : '')}</div>` : '<div class="fb-mt e">—</div>')).join('')}</div>`).join('')}</div>`
          : '<p class="fb-tip">Pley-off juftliklari guruh bosqichidan keyin aniqlanadi.</p>';
      }
    };
    el.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => (click(), (tab = b.dataset.t), draw())));
    $('[data-back]').onclick = () => (click(), home());
    draw();
  }

  // ─────────── o'yin ───────────
  let hud = null;
  async function play(o) {
    last = o;
    show();
    setBlock(true);
    const A = TEAMS.get(o.home),
      B = TEAMS.get(o.away);
    root.innerHTML = '';
    const el = h(`<div class="fb-page load"><div class="fb-bg"></div><div class="fb-in"><small>${esc(o.title || (o.kind === 'pens' ? 'Penaltilar seriyasi' : 'Sensey Arena'))}</small>
      <div class="fb-lvs"><div>${flag(A.id)}${kitSvg(A.home)}<b>${esc(A.name)}</b></div><i>VS</i><div>${flag(B.id)}${kitSvg(B.home)}<b>${esc(B.name)}</b></div></div>
      <div class="fb-prog"><i></i></div><p data-s>Stadion tayyorlanmoqda…</p><button class="fb-exit" data-x style="visibility:hidden">‹ Ortga</button></div></div>`);
    root.appendChild(el);
    if (F.active) F.stop();
    // sekin internetda kutish uzoq bo'lsa — qaytib ketsa bo'ladi (modellar fonda yuklanaveradi)
    const x = el.querySelector('[data-x]');
    let quit = false;
    x.onclick = () => {
      click();
      quit = true;
      x.style.visibility = 'hidden';
    };
    try {
      await F.start(o, async (k, s, wait = false) => {
        if (quit) throw QUIT;
        el.querySelector('.fb-prog i').style.width = `${Math.round(k * 100)}%`;
        if (s) el.querySelector('[data-s]').textContent = s;
        x.style.visibility = wait ? '' : 'hidden';
        await new Promise((r) => setTimeout(r, 30)); // brauzer ekranni yangilab olsin
      });
    } catch (e) {
      if (e === QUIT) {
        F.stop();
        return o.kind === 'cup' ? cupHub() : home();
      }
      console.error(e);
      F.stop();
      hooks.toast?.("Stadionni ochib bo'lmadi. Sahifani yangilab ko'ring", 'error');
      return close();
    }
    makeHud(o);
    el.classList.add('out');
    setTimeout(() => el.remove(), 500);
    setBlock(false);
  }

  function makeHud(o) {
    const [A, B] = F.teams,
      [ka, kb] = F.hex;
    hud?.el.remove();
    const el = h(`<div class="fb-hud ${o.human < 0 ? 'watch' : ''}">
      <div class="fb-score"><div class="fb-sb"><i style="background:${ka}"></i>${flag(A.id)}<b>${A.code}</b><strong data-a>0</strong><strong data-b>0</strong><b>${B.code}</b>${flag(B.id)}<i style="background:${kb}"></i></div><div class="fb-clk"><span data-clk>0'</span><em data-add></em></div></div>
      <div class="fb-pens" data-pens></div>
      <button class="fb-pause" data-pause aria-label="Pauza">❚❚</button>
      <div class="fb-msg" data-msg></div><div class="fb-goal" data-goal></div>
      <div class="fb-rep" data-rep><b>TAKROR</b><span>${IS_TOUCH ? "bosing — o'tkazish" : "Space — o'tkazish"}</span></div>
      <div class="fb-bot"><div class="fb-me"><div data-me></div><div class="fb-st"><i data-st></i></div></div><canvas class="fb-radar" width="260" height="168" data-r></canvas><div class="fb-pw"><small>KUCH</small><div><i data-pw></i></div></div></div>
      <div class="fb-cc" data-cc></div>
      <div class="fb-hint" data-hint></div>
      <div class="fb-touch" data-touch><div class="fb-tz" data-tz><div class="fb-stick" data-stick><i></i></div></div>
        <div class="fb-btns"><button data-k="sprint" class="b-run">TEZ</button><button data-k="thru" class="b-thru"><span>ORAGA</span><span>ALMASH</span></button><button data-k="lob" class="b-lob"><span>UZATMA</span><span>BOSIM</span></button><button data-k="pass" class="b-pass"><span>PAS</span><span>OLISH</span></button><button data-k="shoot" class="b-shot"><span>ZARBA</span><span>PODKAT</span></button></div></div>
    </div>`);
    root.appendChild(el);
    const $ = (s) => el.querySelector(s);
    hud = { el, $, sc: [$('[data-a]'), $('[data-b]')], clk: $('[data-clk]'), me: $('[data-me]'), st: $('[data-st]'), pw: $('[data-pw]'), pwb: $('.fb-pw'), radar: $('[data-r]').getContext('2d'), t: 0, key: '', def: null };
    $('[data-pause]').onclick = () => pause();
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button,.fb-panel,.fb-tz')) return;
      F.skip();
    });
    if (IS_TOUCH && o.human >= 0) touch($);
    else $('[data-touch]').remove();
    if (o.human >= 0 && !IS_TOUCH && !localStorage.getItem('uys-fb-seen')) {
      localStorage.setItem('uys-fb-seen', '1');
      hint("<kbd>WASD</kbd> yugurish · <kbd>Shift</kbd> tez · <kbd>E</kbd> pas · <kbd>Space</kbd> zarba (bosib turing) · <kbd>Q</kbd> oraga · <kbd>F</kbd> baland uzatma", 14);
    }
    pensRow();
  }

  function touch($) {
    const tz = $('[data-tz]'),
      stick = $('[data-stick]'),
      knob = stick.firstElementChild;
    let id = null,
      cx = 0,
      cy = 0;
    const R = 54;
    const mv = (e) => {
      let dx = e.clientX - cx,
        dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > R) {
        // barmoq uzoqqa ketsa — joystik ortidan suriladi
        cx += dx * (1 - R / d);
        cy += dy * (1 - R / d);
        dx *= R / d;
        dy *= R / d;
        stick.style.transform = `translate(${cx}px,${cy}px)`;
      }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      const k = Math.hypot(dx, dy) / R;
      F.touch.x = k < 0.15 ? 0 : dx / R;
      F.touch.z = k < 0.15 ? 0 : dy / R;
    };
    tz.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (F.m?.phase === 'replay' || F.m?.phase === 'intro') return F.skip();
      if (id !== null) return;
      id = e.pointerId;
      try {
        tz.setPointerCapture(id);
      } catch {
        /* muhim emas */
      }
      cx = e.clientX;
      cy = e.clientY;
      stick.classList.add('on');
      stick.style.transform = `translate(${cx}px,${cy}px)`;
      mv(e);
    });
    tz.addEventListener('pointermove', (e) => e.pointerId === id && mv(e));
    const up = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      stick.classList.remove('on');
      knob.style.transform = '';
      F.touch.x = F.touch.z = 0;
    };
    tz.addEventListener('pointerup', up);
    tz.addEventListener('pointercancel', up);
    $('[data-touch]')
      .querySelectorAll('[data-k]')
      .forEach((b) => {
        const k = b.dataset.k;
        const set = (on) => {
          if (b.classList.contains('on') === on) return;
          b.classList.toggle('on', on);
          if (k === 'sprint') F.touch.sprint = on;
          else F.act(k, on);
        };
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          try {
            b.setPointerCapture(e.pointerId);
          } catch {
            /* muhim emas */
          }
          navigator.vibrate?.(8);
          set(true);
        });
        for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => set(false));
        b.addEventListener('contextmenu', (e) => e.preventDefault());
      });
  }

  // ── xabarlar ──
  const msg = (t, cls = '', ms = 1700) => {
    if (!hud) return;
    const m = hud.$('[data-msg]');
    m.className = `fb-msg on ${cls}`;
    m.innerHTML = t;
    clearTimeout(hud.mt);
    hud.mt = setTimeout(() => m.classList.remove('on'), ms);
  };
  const hint = (t, s = 4) => {
    if (!hud) return;
    const m = hud.$('[data-hint]');
    m.innerHTML = t;
    m.classList.toggle('on', !!t);
    clearTimeout(hud.ht);
    if (t) hud.ht = setTimeout(() => m.classList.remove('on'), s * 1000);
  };
  /** Sharhlovchi so'zi (pastdagi qator) */
  const say = (t, ms = 3600) => {
    if (!hud) return;
    const m = hud.$('[data-cc]');
    m.textContent = t;
    m.classList.add('on');
    clearTimeout(hud.ct);
    hud.ct = setTimeout(() => m.classList.remove('on'), ms);
  };
  const who = (p) => `${F.teams[p.t].name} — ${p.n}-raqam`;

  function pensRow() {
    const m = F.m,
      el = hud?.$('[data-pens]');
    if (!el) return;
    el.classList.toggle('on', !!m?.pens);
    hud.el.classList.toggle('pen', !!m?.pens); // penaltilarda radar kerak emas
    if (!m?.pens) return;
    el.innerHTML = m.pens.s.map((l, t) => `<div><b>${F.teams[t].code}</b>${Array.from({ length: Math.max(5, l.length + (m.pens.turn === t && m.pens.s[0].length >= 5 ? 1 : 0)) }, (_, i) => `<i class="${l[i] === undefined ? '' : l[i] ? 'ok' : 'no'}"></i>`).join('')}</div>`).join('');
  }

  const shoot = IS_TOUCH ? '<kbd>ZARBA</kbd>' : '<kbd>Space</kbd>';
  F.ui = {
    event(e, d) {
      const m = F.m;
      if (e === 'pause') return pause();
      if (e === 'ok') return root.querySelector('.fb-panel [data-ok]')?.click();
      if (!hud || !m) return;
      const T = F.teams;
      if (e === 'set') {
        const mine = d.team === m.human;
        const N = { corner: 'BURCHAK ZARBASI', free: 'JARIMA ZARBASI', penalty: 'PENALTI!', goalkick: '', throw: 'AUT', kickoff: '' }[d.type];
        if (N) msg(`${flag(T[d.team].id)} ${N}`, d.type === 'penalty' ? 'big' : '');
        if (mine && d.type === 'corner') hint(`Yo'nalishni tanlang · ${IS_TOUCH ? '<kbd>UZATMA</kbd>' : '<kbd>F</kbd>'} — darvoza oldiga`);
        if (mine && d.type === 'free') hint(`${shoot} — zarba · ${IS_TOUCH ? '<kbd>PAS</kbd>' : '<kbd>E</kbd>'} — pas · ${IS_TOUCH ? '<kbd>UZATMA</kbd>' : '<kbd>F</kbd>'} — uzatma`);
        if (mine && d.type === 'kickoff' && m.clock < 2) hint(`${IS_TOUCH ? '<kbd>PAS</kbd>' : '<kbd>E</kbd>'} — o'yinni boshlang!`);
        if (mine && d.type === 'penalty') hint(`Chap/o'ng — burchak · ${shoot} bosib turing va qo'yib yuboring`, 7);
        if (d.type === 'corner') say(pick([`${T[d.team].name} burchak zarbasini amalga oshiradi.`, "Burchakdan xavfli uzatma bo'lishi mumkin!"]));
      } else if (e === 'foul') {
        const c = d.card;
        if (c) msg(`<i class="fb-cardi ${c}"></i> ${c === 'red' ? 'QIZIL KARTOCHKA!' : 'SARIQ KARTOCHKA'}<small>${esc(who(d.p))}</small>`, c === 'red' ? 'big' : '', 2300);
        else msg('QOIDABUZARLIK');
        say(d.pen ? `Penalti! ${T[d.p.t].name} jarima maydonida qoidani buzdi!` : pick(["Hakam hushtak chaldi — qoidabuzarlik.", "Qo'pol o'yin, jarima zarbasi belgilandi."]));
      } else if (e === 'goal') {
        hud.sc.forEach((s, i) => (s.textContent = m.score[i]));
        hud.sc[d.t].classList.remove('pop');
        void hud.sc[d.t].offsetWidth;
        hud.sc[d.t].classList.add('pop');
        const g = hud.$('[data-goal]');
        g.innerHTML = `<b>G${'O'.repeat(3)}L!</b><span>${flag(T[d.t].id)} ${esc(T[d.t].name)} · ${d.own ? 'avtogol' : `${d.n}-raqam`} · ${d.min}'</span>`;
        g.classList.remove('on');
        void g.offsetWidth;
        g.classList.add('on');
        say(d.own ? "Avtogol! Himoyachi to'pni o'z darvozasiga kiritib yubordi…" : pick([`GOOOL! ${T[d.t].name} hisobni o'zgartirdi — ${m.score[0]}:${m.score[1]}!`, `Ajoyib zarba! ${d.n}-raqamli futbolchi to'pni to'rga joylashtirdi!`, `Qanday gol! Stadion oyoqqa turdi — ${T[d.t].name}!`, d.as ? `${d.as}-raqamdan zo'r uzatma va ${d.n}-raqam xatosiz zarba berdi!` : `${d.n}-raqam darvozabonga imkon qoldirmadi!`]), 5000);
        navigator.vibrate?.([60, 40, 120]);
      } else if (e === 'replay') hud.$('[data-rep]').classList.add('on');
      else if (e === 'replayEnd') hud.$('[data-rep]').classList.remove('on');
      else if (e === 'save') say(pick([`Ajoyib seyv! ${T[d.p.t].name} darvozaboni jamoasini qutqardi!`, "Darvozabon joyida — to'p qaytarildi!", 'Qanday reaksiya! Darvozabon zarbani qaytardi.']));
      else if (e === 'post') (msg('USTUN!', 'big', 1200), say("Ustunga! To'p darvozaga kirishiga bir necha santimetr yetmadi!"));
      else if (e === 'miss') say(pick(["To'p darvoza yonidan o'tib ketdi.", 'Xavfli zarba edi, lekin aniq emas!', 'Eh, biroz yuqori ketdi!']));
      else if (e === 'added') hud.$('[data-add]').textContent = `+${d}`;
      else if (e === 'half') half();
      else if (e === 'pens') (msg('PENALTILAR SERIYASI', 'big', 2600), pensRow());
      else if (e === 'penset') {
        pensRow();
        const mine = d.t === m.human;
        if (m.human >= 0) hint(mine ? `Siz tepasiz: chap/o'ng — burchak · ${shoot} bosib turing` : "Darvozabonsiz: chap yoki o'ng — sakrash tomoni", 6);
      } else if (e === 'pen') {
        pensRow();
        msg(d.ok ? 'GOL!' : "O'TKAZIB YUBORDI!", d.ok ? 'big ok' : 'big no', 1900);
      } else if (e === 'end') end(d);
    },
    frame(g, dt) {
      if (!hud || !g.m) return;
      const m = g.m;
      hud.t += dt;
      const t = m.pens ? 'PEN' : m.phase === 'intro' ? "0'" : m.timeText;
      if (t !== hud.key) {
        hud.key = t;
        hud.clk.textContent = t;
        if (!/\+/.test(t)) hud.$('[data-add]').textContent = '';
      }
      const p = m.me,
        k = p ? `${p.n}|${p.t}|${p.yellow}` : '';
      if (k !== hud.mk) {
        hud.mk = k;
        hud.me.innerHTML = p ? `<em>${p.n}</em><span>${POS_NAME[p.f.pos]}${p.yellow ? ' <i class="fb-cardi yellow"></i>' : ''}</span>` : '';
      }
      if (p) hud.st.style.width = `${Math.round(p.st * 100)}%`;
      const pw = m.power > 0;
      hud.pwb.classList.toggle('on', pw);
      if (pw) hud.pw.style.width = `${Math.round(m.power * 100)}%`;
      const def = m.human >= 0 && !g.mine && !m.pens;
      if (def !== hud.def) {
        hud.def = def;
        hud.el.classList.toggle('def', def);
      }
      if (hud.t > 0.07) {
        hud.t = 0;
        radar(m);
      }
    },
  };

  function radar(m) {
    const g = hud.radar,
      W = 260,
      H = 168,
      k = 2.25,
      cx = W / 2,
      cy = H / 2;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(16,60,34,.62)';
    g.fillRect(cx - PITCH.L * k, cy - PITCH.W * k, PITCH.L * 2 * k, PITCH.W * 2 * k);
    g.strokeStyle = 'rgba(255,255,255,.5)';
    g.lineWidth = 1.5;
    g.strokeRect(cx - PITCH.L * k, cy - PITCH.W * k, PITCH.L * 2 * k, PITCH.W * 2 * k);
    g.beginPath();
    g.moveTo(cx, cy - PITCH.W * k);
    g.lineTo(cx, cy + PITCH.W * k);
    g.moveTo(cx + 20, cy);
    g.arc(cx, cy, 20, 0, 7);
    g.stroke();
    for (const s of [-1, 1]) g.strokeRect(s < 0 ? cx - PITCH.L * k : cx + (PITCH.L - 16.5) * k, cy - 20 * k, 16.5 * k, 40 * k);
    for (const p of m.players) {
      if (p.off) continue;
      const x = cx + p.x * k,
        y = cy + p.z * k;
      g.beginPath();
      g.arc(x, y, p === m.me ? 6.5 : 4.6, 0, 7);
      g.fillStyle = F.hex[p.t];
      g.fill();
      g.lineWidth = p === m.me ? 2.5 : 1;
      g.strokeStyle = p === m.me ? '#ffe23d' : 'rgba(0,0,0,.7)';
      g.stroke();
    }
    g.beginPath();
    g.arc(cx + m.b.x * k, cy + m.b.z * k, 3.6, 0, 7);
    g.fillStyle = '#fff';
    g.fill();
    g.strokeStyle = '#000';
    g.lineWidth = 1.2;
    g.stroke();
  }

  // ─────────── oynalar: pauza, tanaffus, natija ───────────
  const panel = (html, cls = '') => {
    root.querySelector('.fb-panel')?.remove();
    const el = h(`<div class="fb-panel ${cls}"><div class="fb-pin">${html}</div></div>`);
    root.appendChild(el);
    return el;
  };
  const statRows = () => {
    const [a, b] = F.m.stats,
      tot = a.poss + b.poss || 1,
      ps = Math.round((100 * a.poss) / tot);
    const R = [
      ["To'pga egalik, %", ps, 100 - ps],
      ['Zarbalar', a.shots, b.shots],
      ['Aniq zarbalar', a.target, b.target],
      ['Paslar aniqligi, %', Math.round((100 * a.passOk) / Math.max(1, a.pass)), Math.round((100 * b.passOk) / Math.max(1, b.pass))],
      ['Burchaklar', a.corner, b.corner],
      ['Qoidabuzarliklar', a.foul, b.foul],
      ['Seyvlar', a.save, b.save],
    ];
    return `<div class="fb-stats">${R.map(([n, x, y]) => `<div><b>${x}</b><span>${n}<i><u style="width:${(100 * x) / (x + y || 1)}%;background:${F.hex[0]}"></u><u style="width:${(100 * y) / (x + y || 1)}%;background:${F.hex[1]}"></u></i></span><b>${y}</b></div>`).join('')}</div>`;
  };
  const board = () => {
    const [A, B] = F.teams,
      m = F.m;
    const list = (t) => m.scorers.filter((g) => g.t === t).map((g) => `<span>⚽ ${g.min}' ${g.own ? 'avtogol' : `№${g.n}`}</span>`).join('');
    return `<div class="fb-final"><div>${flag(A.id)}<b>${esc(A.name)}</b>${list(0)}</div><strong>${m.score[0]} : ${m.score[1]}${m.pens ? `<small>penaltilar ${m.pens.s.map((l) => l.filter(Boolean).length).join(' : ')}</small>` : ''}</strong><div>${flag(B.id)}<b>${esc(B.name)}</b>${list(1)}</div></div>`;
  };

  function pause() {
    if (!F.active || F.paused || root.querySelector('.fb-panel')) {
      if (F.paused) resume();
      return;
    }
    F.paused = true;
    F.keys.clear();
    const el = panel(`<h3>PAUZA</h3>${board()}<div class="fb-acts"><button class="fb-go" data-ok>DAVOM ETISH ▸</button><button class="fb-alt" data-help>Boshqaruv</button>${last?.kind === 'cup' ? '' : '<button class="fb-alt" data-re>Qaytadan boshlash</button>'}<button class="fb-alt red" data-q>O'yindan chiqish</button></div>${last?.kind === 'cup' ? "<p class=\"fb-tip\">Chiqsangiz, turnirda bu o'yin qaytadan o'ynaladi.</p>" : ''}`);
    el.querySelector('[data-ok]').onclick = resume;
    el.querySelector('[data-help]').onclick = () => {
      el.querySelector('.fb-pin').innerHTML = `<h3>BOSHQARUV</h3><table class="fb-ht">${HELP.map((r) => `<tr><td><kbd>${r[0]}</kbd></td><td>${esc(r[1])}</td><td><kbd>${r[2]}</kbd></td></tr>`).join('')}</table><div class="fb-acts"><button class="fb-go" data-ok>DAVOM ETISH ▸</button></div>`;
      el.querySelector('[data-ok]').onclick = resume;
    };
    if (el.querySelector('[data-re]')) el.querySelector('[data-re]').onclick = () => (click(), play(last));
    el.querySelector('[data-q]').onclick = () => (click(), quit());
  }
  function resume() {
    root.querySelector('.fb-panel')?.remove();
    F.paused = false;
  }
  function quit() {
    F.stop();
    hud = null;
    if (last?.kind === 'cup') cupHub();
    else home();
  }

  function half() {
    const el = panel(`<h3>TANAFFUS</h3>${board()}${statRows()}<div class="fb-acts"><button class="fb-go" data-ok>2-TAYM ▸</button></div>`);
    const go = () => {
      if (!el.isConnected) return;
      el.remove();
      F.m?.second();
    };
    el.querySelector('[data-ok]').onclick = go;
    if (last.human < 0) setTimeout(go, 5000);
  }

  function end({ score, pens }) {
    const me = last.human,
      a = pens || score;
    const r = me < 0 ? '' : a[me] > a[1 - me] ? 'win' : a[me] === a[1 - me] ? 'draw' : 'lose';
    setTimeout(
      () => {
        if (!F.m) return;
        const T = { win: "G'ALABA!", draw: 'DURANG', lose: "MAG'LUBIYAT", '': "O'YIN TUGADI" }[r];
        let extra = '';
        if (last.kind === 'cup') {
          cup.report(score, pens);
          const win = cup.champ === cup.team;
          extra = win ? '🏆 SIZ JAHON CHEMPIONISIZ!' : cup.out ? 'Turnirdan chiqdingiz' : cup.round === 3 ? 'Guruhdan chiqdingiz — pley-off boshlanadi!' : '';
          if (win) confetti();
        }
        const el = panel(
          `<h3 class="r-${r}">${T}</h3>${extra ? `<p class="fb-ex">${extra}</p>` : ''}${board()}${last.kind === 'pens' ? '' : statRows()}<p class="fb-pay" data-pay></p>
          <div class="fb-acts">${last.kind === 'cup' ? '<button class="fb-go gold" data-ok>TURNIRGA QAYTISH ▸</button>' : '<button class="fb-go" data-ok>YANA O\'YNASH ▸</button><button class="fb-alt" data-menu>Menyu</button>'}<button class="fb-alt" data-city>Shaharga qaytish</button></div>`,
          'final'
        );
        if (r === 'win') confetti();
        el.querySelector('[data-ok]').onclick = () => {
          click();
          if (last.kind !== 'cup') return play(last);
          F.stop();
          hud = null;
          cupHub();
        };
        if (el.querySelector('[data-menu]')) el.querySelector('[data-menu]').onclick = () => (click(), F.stop(), (hud = null), home());
        el.querySelector('[data-city]').onclick = () => (click(), F.stop(), (hud = null), close());
        if (r === 'win' || r === 'draw')
          hooks
            .reward?.({ res: r, diff: last.diff, pens: last.kind === 'pens', champ: last.kind === 'cup' && cup.champ === cup.team })
            .then((x) => {
              const p = el.querySelector('[data-pay]');
              if (p && x) p.innerHTML = x.sum ? `💰 Mukofot: <b>+${money(x.sum)}</b>` : esc(x.text || '');
            })
            .catch(() => {});
      },
      me < 0 ? 600 : 1400
    );
  }

  /** Bayram qog'ozchalari */
  function confetti() {
    const c = h('<canvas class="fb-conf"></canvas>');
    root.appendChild(c);
    c.width = innerWidth;
    c.height = innerHeight;
    const g = c.getContext('2d');
    const P = Array.from({ length: 170 }, () => ({ x: Math.random() * c.width, y: -Math.random() * c.height * 0.9, v: 90 + Math.random() * 170, w: 5 + Math.random() * 7, a: Math.random() * 6, s: 2 + Math.random() * 5, c: pick(['#ff2f9c', '#ffe23d', '#5b6cff', '#40dcb0', '#fff', '#ff9d1c']) }));
    let t0 = performance.now(),
      T = 0;
    const f = (t) => {
      const dt = Math.min(0.05, (t - t0) / 1000);
      t0 = t;
      T += dt;
      g.clearRect(0, 0, c.width, c.height);
      for (const p of P) {
        p.y += p.v * dt;
        p.a += p.s * dt;
        p.x += Math.sin(p.a) * 40 * dt;
        if (p.y > c.height && T < 5) p.y = -12;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.a);
        g.scale(1, Math.cos(p.a * 1.7));
        g.fillStyle = p.c;
        g.fillRect(-p.w / 2, -p.w / 3, p.w, p.w * 0.66);
        g.restore();
      }
      if (T < 8 && c.isConnected) requestAnimationFrame(f);
      else c.remove();
    };
    requestAnimationFrame(f);
  }

  return { open: home, close, watch: () => teams('watch'), get active() { return open; } };
}
