// Sensey Market: ekrandagi aravacha ro'yxati (xarid paytida), kassadagi jonli chek va to'lov oynasi (chek).
import { h, money } from '../utils.js';
import { modal } from './components.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Aravachadagi mahsulotlar ro'yxati; kassada — skanerlanayotgan chek. actions.removeLast() — oxirgisini qaytarish */
export function marketHud(actions) {
  const el = h(`<div class="mk-hud glass pe" style="display:none">
    <div class="mk-head"><span data-title></span><b data-count></b></div>
    <div data-list class="mk-list scroll-thin"></div>
    <div class="mk-total"><span data-tlabel>Jami</span><b data-total></b></div>
    <div data-hint class="mk-hint"></div>
    <button data-back class="mk-back">↩ Oxirgisini qaytarish <span class="mk-key">Q</span></button>
  </div>`);
  const $ = (s) => el.querySelector(s);
  $('[data-back]').onclick = () => actions.removeLast();
  let last = '';
  return {
    el,
    render(s) {
      const m = s?.market;
      el.style.display = m && !s.modal ? '' : 'none';
      if (!m) return;
      const scan = m.stage !== 'shop';
      const key = JSON.stringify([m.stage, m.items, m.scanned.length, s.pad]);
      if (key === last) return;
      last = key;
      el.classList.toggle('mk-scan', scan);
      $('[data-title]').textContent = scan ? '🧾 SENSEY MARKET · kassa' : '🛒 Aravacha';
      $('[data-count]').textContent = scan ? `${m.scanned.length}/${m.count}` : `${m.count} ta`;
      const list = $('[data-list]');
      if (scan) {
        list.innerHTML = m.scanned.map((it) => `<div class="mk-row"><span>${it.emoji} ${esc(it.name)}</span><b>${money(it.price)}</b></div>`).join('');
        list.scrollTop = list.scrollHeight;
      } else {
        list.innerHTML = m.items.length
          ? m.items.map((it) => `<div class="mk-row"><span>${it.emoji} ${esc(it.name)}${it.qty > 1 ? ` <i>×${it.qty}</i>` : ''}</span><b>${money(it.price * it.qty)}</b></div>`).join('')
          : '<div class="mk-empty">Aravacha bo\'sh — javonga qarab E bosing</div>';
      }
      $('[data-tlabel]').textContent = scan ? "To'lovga" : 'Jami';
      $('[data-total]').textContent = money(scan ? m.scanTotal : m.total);
      const E = s.pad ? 'Y' : 'E';
      $('[data-hint]').textContent = scan ? 'Kassir skanerlayapti… pip!' : m.count ? `${E} — yana olish · kassaga borib ${E} — to'lash` : `${E} — javondan mahsulot olish`;
      $('[data-back]').style.display = !scan && m.count ? '' : 'none';
      $('[data-back] .mk-key').textContent = s.pad ? 'X' : 'Q';
    },
  };
}

/** Kassa cheki: mahsulotlar, jami summa va to'lash. onPay() → true | xato matni. Natija: Promise<boolean> (true — to'landi) */
export function receiptDialog({ items, total, guest = false, balance = null }, onPay) {
  return new Promise((resolve) => {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const no = String(Math.floor(100000 + Math.random() * 899999));
    const rows = items
      .map(
        (it) => `<div class="rc-row"><span>${it.emoji} ${esc(it.name)}</span><span>${it.qty} × ${money(it.price)}</span><b>${money(it.qty * it.price)}</b></div>`
      )
      .join('');
    const body = h(`<div class="p-5 sm:p-6 flex flex-col items-center">
      <div class="receipt">
        <div class="rc-logo">SENSEY <span>MARKET</span></div>
        <div class="rc-sub">City Mall · Sensey City</div>
        <div class="rc-meta"><span>Chek № ${no}</span><span>${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}</span></div>
        <div class="rc-line"></div>
        ${rows}
        <div class="rc-line"></div>
        <div class="rc-total"><span>JAMI</span><b>${money(total)}</b></div>
        <div class="rc-meta"><span>${items.reduce((s, it) => s + it.qty, 0)} ta mahsulot</span><span>QQS bilan</span></div>
        ${guest ? '<div class="rc-stamp demo">DEMO</div>' : '<div data-stamp class="rc-stamp" style="display:none">TO\'LANDI</div>'}
        <div data-thanks class="rc-thanks" style="display:none">Xaridingiz uchun rahmat! 🧡</div>
        <div class="rc-bar"></div>
      </div>
      <div data-msg class="text-xs text-mute mt-3 text-center min-h-[16px]">${
        guest ? "Mehmon rejimi: pul yechilmaydi, xarid saqlanmaydi (demo chek)" : balance != null ? `Hamyoningizda: ${money(balance)}` : ''
      }</div>
      <div class="grid grid-cols-2 gap-2 mt-3 w-full max-w-[340px]">
        <button data-cancel class="btn btn-ghost">Bekor qilish</button>
        <button data-pay class="btn btn-primary">${guest ? 'Chekni olish' : "💳 Karta bilan to'lash"}</button>
      </div>
    </div>`);
    let paid = false;
    let busy = false;
    const m = modal(body, { width: 'max-w-sm', onClose: () => resolve(paid) });
    const msg = body.querySelector('[data-msg]');
    body.querySelector('[data-cancel]').onclick = () => m.close();
    body.querySelector('[data-pay]').onclick = async (e) => {
      if (paid) return m.close();
      if (busy) return;
      busy = true;
      const btn = e.currentTarget;
      btn.disabled = true;
      msg.textContent = guest ? '' : "To'lanmoqda…";
      const res = guest ? true : await onPay();
      busy = false;
      btn.disabled = false;
      if (res !== true) {
        msg.textContent = res || 'Xatolik — qayta urinib ko\'ring';
        msg.classList.add('text-bad');
        return;
      }
      paid = true;
      msg.classList.remove('text-bad');
      body.querySelector('[data-stamp]')?.style.removeProperty('display');
      body.querySelector('[data-thanks]').style.display = '';
      msg.textContent = guest ? 'Demo xarid yakunlandi' : "✓ To'lov qabul qilindi — xarid uyingizdagi muzlatkichga tushdi";
      btn.textContent = 'Yopish';
      body.querySelector('[data-cancel]').style.display = 'none';
      btn.parentElement.classList.remove('grid-cols-2');
    };
  });
}
