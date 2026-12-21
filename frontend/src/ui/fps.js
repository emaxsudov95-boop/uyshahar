// Tab tugmasi: ekran burchagida FPS (soniyadagi kadrlar), bitta kadr vaqti, protsessor ulushi va grafika sifati.
// Telefonda Tab yo'q — u yerda sozlamalardagi tugma (yoki manzilga ?fps qo'shish) yoqadi.
const KEY = 'uys-fps';
const QUALITY = { low: 'Tez', medium: "O'rta", high: 'Yuqori' };

export function fpsMeter(engine) {
  const el = document.createElement('div');
  el.id = 'fps';
  el.setAttribute('aria-live', 'off');
  el.innerHTML = '<b data-f>--</b><span>FPS</span><i data-d></i>';
  const f = el.querySelector('[data-f]');
  const d = el.querySelector('[data-d]');
  let on = localStorage.getItem(KEY) === '1' || /[?&]fps\b/.test(location.search);
  let n = 0,
    acc = 0,
    work = 0,
    worst = 0,
    last = performance.now();

  const show = (v) => {
    on = v;
    el.style.display = on ? '' : 'none';
    localStorage.setItem(KEY, on ? '1' : '0');
    n = acc = work = worst = 0;
    last = performance.now();
  };
  show(on);

  engine.add({
    update() {
      if (!on) return;
      const now = performance.now();
      const ms = now - last;
      last = now;
      if (ms > 1000) return; // oyna yashirin edi
      n++;
      acc += ms;
      worst = Math.max(worst, ms);
      work += (engine._work || 0) * 1000;
      if (acc < 500) return;
      const fps = Math.round((n * 1000) / acc);
      f.textContent = fps;
      el.dataset.level = fps >= 50 ? 'good' : fps >= 30 ? 'ok' : 'bad';
      const pr = Math.round((engine.resScale || 1) * 100);
      d.textContent = `${(acc / n).toFixed(1)} ms · eng sekini ${worst.toFixed(0)} ms · CPU ${(work / n).toFixed(1)} ms · ${QUALITY[engine.quality] || engine.quality}${pr < 100 ? ` · ${pr}%` : ''}`;
      n = acc = work = worst = 0;
    },
  });

  addEventListener('keydown', (e) => {
    if (e.code !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    if (+document.body.dataset.modals > 0) return; // oynadagi maydonlar orasida Tab odatdagidek ishlasin
    e.preventDefault();
    if (!e.repeat) show(!on);
  });

  return { el, toggle: () => show(!on), get on() { return on; } };
}
