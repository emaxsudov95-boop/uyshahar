// Plyaj o'yinlari interfeysi: o'yin tanlash oynasi, o'yindagi hisob va natija oynasi.
import { modal } from './components.js';
import { IS_TOUCH } from '../device.js';
import { esc, h, money } from '../utils.js';
import { MEDALS, beachRecords } from '../three/beachGames.js';

const GAMES = {
  volley: { icon: '🏐', name: 'Voleybol 2 × 2', text: "Sherigingiz bilan 7 ochkogacha. To'p tushayotganda uring!", bg: 'from-[#f0a81c] to-[#e0461f]', diff: true },
  cans: { icon: '🥫', name: 'Banka urish tiri', text: "12 ta to'p: bankalar +10, suzuvchi o'rdaklar +30", bg: 'from-[#18a999] to-[#2f7dd8]' },
  jet: { icon: '🌊', name: 'Gidrotsikl slalomi', text: `14 ta darvoza. 🥇 ${MEDALS.jet[0]} s · 🥈 ${MEDALS.jet[1]} s · 🥉 ${MEDALS.jet[2]} s`, bg: 'from-[#ff5a1f] to-[#b8159a]' },
  swim: { icon: '🏊', name: 'Suzish poygasi', text: "Uchta raqib: qalqovuchgacha va orqaga", bg: 'from-[#1f8fd8] to-[#1a3fa8]', diff: true },
};
const DIFF = [['easy', 'Oson'], ['mid', "O'rta"], ['hard', 'Qiyin']];
const sec = (t) => `${t.toFixed(2)} s`;
const best = (R, k) => (R[k] === undefined ? 'hali rekord yo\'q' : k === 'cans' ? `rekord: ${R[k]} ochko` : k === 'volley' ? `g'alabalar: ${R[k]}` : `rekord: ${sec(R[k])}`);

/** O'yin tanlash. onPick(game, diff) */
export function beachDialog(only, onPick) {
  const R = beachRecords();
  let diff = localStorage.getItem('uys-beach-diff') || 'easy';
  const list = only ? [only] : Object.keys(GAMES);
  const body = h(`<div class="p-7">
    <div class="text-[11px] uppercase tracking-[0.22em] text-sand-300">Sohil plyaji</div>
    <h3 class="font-serif text-[30px] leading-tight pr-8">🏖 Plyaj o'yinlari</h3>
    <div class="flex gap-1.5 mt-3" data-d>${DIFF.map(([k, n]) => `<button data-k="${k}" class="px-3.5 py-1.5 rounded-full text-xs font-semibold glass-light">${n}</button>`).join('')}</div>
    <div class="space-y-2 mt-3">${list
      .map((k) => {
        const g = GAMES[k];
        return `<button data-g="${k}" class="w-full rounded-2xl p-3.5 flex items-center gap-3 text-left bg-gradient-to-r ${g.bg} hover:brightness-125 transition border border-white/15"><div class="text-4xl">${g.icon}</div><div class="flex-1 min-w-0"><div class="font-bold text-[15px]">${g.name}</div><div class="text-[11.500px] opacity-90">${g.text}</div><div class="text-[11px] opacity-75 mt-0.5">🏅 ${best(R, k)}</div></div><div class="text-xl">▶</div></button>`;
      })
      .join('')}</div></div>`);
  const m = modal(body, { width: 'max-w-md' });
  const paint = () => body.querySelectorAll('[data-k]').forEach((b) => ((b.style.background = b.dataset.k === diff ? 'linear-gradient(135deg,#ff3d9a,#5b3df0)' : ''), (b.style.color = b.dataset.k === diff ? '#fff' : '')));
  body.querySelectorAll('[data-k]').forEach(
    (b) =>
      (b.onclick = () => {
        diff = b.dataset.k;
        localStorage.setItem('uys-beach-diff', diff);
        paint();
      })
  );
  body.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => (m.close(), onPick(b.dataset.g, diff))));
  paint();
}

/** O'yindagi ko'rsatkichlar */
export function beachHud() {
  const el = h(`<div class="bg-hud" style="display:none"><div class="bg-top"><div data-a class="bg-box"></div><div data-b class="bg-box alt"></div></div><div data-c class="bg-count"></div><div data-m class="bg-msg"></div><div data-h class="bg-hint"></div><div data-aim class="bg-aim"></div><div data-arr class="bg-arr"><svg viewBox="0 0 48 48"><path d="M24 4 40 40 24 31 8 40Z" fill="#ffe23d" stroke="#1b1d2c" stroke-width="2"/></svg></div></div>`);
  const $ = (s) => el.querySelector(s);
  let last = '',
    msg = '';
  const fix = (t) => (IS_TOUCH ? t.replace(/Space \/ sichqoncha/, 'ekranga teging').replace(/Space/g, '⤒ tugmasi').replace(/WASD/, 'Joystik').replace(/W \+ Shift/, 'Joystik + 🏃').replace(/Shift/, '🏃') : t);
  return {
    el,
    render(s) {
      const on = !!s;
      if (el.style.display === (on ? 'none' : '')) el.style.display = on ? '' : 'none';
      if (!on) return void (last = '');
      const a =
        s.game === 'volley' ? `<b>${s.a}</b><i>SIZ</i><u>:</u><i>RAQIB</i><b>${s.b}</b>` : s.game === 'cans' ? `<b>${s.score}</b><i>OCHKO</i>` : `<b>${s.time.toFixed(1)}</b><i>soniya</i>`;
      const b = s.game === 'cans' ? `🎾 ${s.left}` : s.game === 'jet' ? `🚩 ${s.left} · ${s.dist} m` : s.game === 'swim' ? `${['🥇', '🥈', '🥉', '4'][s.place - 1]} ${s.left} · ${s.dist} m` : '';
      const key = a + b + s.hint + s.count + s.hot;
      if (key !== last) {
        last = key;
        $('[data-a]').innerHTML = a;
        $('[data-b]').innerHTML = b;
        $('[data-b]').style.display = b ? '' : 'none';
        $('[data-h]').innerHTML = s.hint ? esc(fix(s.hint)) : '';
        $('[data-h]').classList.toggle('hot', !!s.hot);
        $('[data-c]').textContent = s.count || '';
        $('[data-aim]').style.display = s.aim ? '' : 'none';
        $('[data-arr]').style.display = s.arrow !== undefined ? '' : 'none';
      }
      if (s.arrow !== undefined) $('[data-arr]').style.transform = `translateX(-50%) rotate(${s.arrow}rad)`;
      if ((s.msg || '') !== msg) {
        msg = s.msg || '';
        const m = $('[data-m]');
        if (msg) m.textContent = msg;
        m.classList.toggle('on', !!msg);
      }
    },
  };
}

/** Natija. onAgain(), reward — { sum } yoki { text } va'dasi */
export function beachResult(r, reward, onAgain) {
  const g = GAMES[r.game];
  const T =
    r.game === 'volley'
      ? [r.win ? "G'ALABA! 🏆" : "Mag'lubiyat", `${r.score[0]} : ${r.score[1]}`]
      : r.game === 'cans'
        ? [r.all ? 'HAMMASI QULADI! 🎯' : 'Natija', `${r.score} ochko`]
        : r.game === 'jet'
          ? [['OLTIN MEDAL! 🥇', 'KUMUSH MEDAL 🥈', 'BRONZA MEDAL 🥉'][r.medal] || 'Marraga yetdingiz', sec(r.time)]
          : [["BIRINCHI O'RIN! 🥇", "Ikkinchi o'rin 🥈", "Uchinchi o'rin 🥉", "To'rtinchi o'rin"][r.place - 1], sec(r.time)];
  const body = h(`<div class="p-7 text-center">
    <div class="text-[11px] uppercase tracking-[0.22em] text-sand-300">${g.name}</div>
    <h3 class="font-serif text-[34px] leading-tight mt-1">${T[0]}</h3>
    <div class="text-[44px] font-bold mt-1 tabular-nums">${T[1]}</div>
    ${r.record ? '<div class="text-sm font-semibold" style="color:#ffe23d">🎉 Yangi rekord!</div>' : ''}
    <div data-p class="text-sm mt-2 min-h-5 text-sand-100"></div>
    <div class="grid grid-cols-2 gap-2 mt-5"><button data-x class="btn btn-ghost">Yopish</button><button data-r class="btn btn-primary">Yana o'ynash</button></div></div>`);
  const m = modal(body, { width: 'max-w-sm' });
  body.querySelector('[data-x]').onclick = () => m.close();
  body.querySelector('[data-r]').onclick = () => (m.close(), onAgain());
  reward?.then((x) => x && (body.querySelector('[data-p]').innerHTML = x.sum ? `💰 Mukofot: <b>+${money(x.sum)}</b>` : esc(x.text || ''))).catch(() => {});
}
