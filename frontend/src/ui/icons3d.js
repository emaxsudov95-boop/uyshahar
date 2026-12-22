// Rangli "hajmli" belgilar (SVG): ko'cha rejimidagi yuqori tugmalar, ob-havo va kun vaqti uchun.
// Emoji har qurilmada har xil chiqadi — bular hamma joyda bir xil va tiniq. Ichki sinflar (i-…) — animatsiya uchun (style.css).
const grad = (id, a, b, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const rad = (id, a, b, c = '35%') => `<radialGradient id="${id}" cx="${c}" cy="30%" r="80%"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
const svg = (defs, body, cls = '') => `<svg viewBox="0 0 48 48" class="i3 ${cls}" aria-hidden="true"><defs>${defs}</defs>${body}</svg>`;

const CLOUD = 'M14 33a8 8 0 0 1-.6-16A11 11 0 0 1 34.4 15.6 8.8 8.8 0 0 1 35 33Z';

export const I3 = {
  phone: svg(
    grad('ip1', '#7aa2ff', '#4a38e8') + grad('ip2', '#1c2350', '#0b0e26'),
    `<rect x="13" y="4" width="22" height="40" rx="6" fill="url(#ip1)"/><rect x="15.4" y="7.4" width="17.2" height="33.2" rx="3.6" fill="url(#ip2)"/>
    <rect x="21" y="8.8" width="6" height="1.8" rx=".9" fill="#5b6cff"/>
    <g class="i-dots"><rect x="17.6" y="14" width="5.4" height="5.4" rx="1.6" fill="#ffd43b"/><rect x="25" y="14" width="5.4" height="5.4" rx="1.6" fill="#40dcb0"/><rect x="17.6" y="21.4" width="5.4" height="5.4" rx="1.6" fill="#ff5fa8"/><rect x="25" y="21.4" width="5.4" height="5.4" rx="1.6" fill="#4dc3ff"/></g>
    <rect x="17.6" y="31" width="12.8" height="5.6" rx="2.8" fill="#8f7bff"/><path d="M15 9.5c0-2 1.4-3.6 3.4-3.6h3L15 24Z" fill="#fff" opacity=".22"/>`,
    'i-shake'
  ),
  jobs: svg(
    grad('ij1', '#ffb85c', '#d9601a') + grad('ij2', '#ffe2a8', '#e59a3a'),
    `<path d="M17 14v-3.4A3.6 3.6 0 0 1 20.6 7h6.8a3.6 3.6 0 0 1 3.6 3.6V14" fill="none" stroke="#8c3d10" stroke-width="3.4"/>
    <rect x="5" y="13" width="38" height="28" rx="6" fill="url(#ij1)"/><path d="M5 19a6 6 0 0 1 6-6h26a6 6 0 0 1 6 6v5.5C37 28 30.5 29.6 24 29.6S11 28 5 24.500Z" fill="url(#ij2)"/>
    <rect x="20.4" y="25.600" width="7.200" height="7.800" rx="2.200" fill="#fff3d0" stroke="#a5500f" stroke-width="1.400"/><path d="M8 17.500c1-2 2.600-2.700 4.500-2.700h10" stroke="#fff" stroke-width="1.700" stroke-linecap="round" opacity=".7" fill="none"/>`,
    'i-bump'
  ),
  race: svg(
    grad('ir1', '#d6dde8', '#7c8798'),
    `<rect x="9" y="5" width="3.600" height="39" rx="1.800" fill="url(#ir1)"/><circle cx="10.800" cy="5.400" r="2.900" fill="#ffd43b"/>
    <g class="i-wave"><path d="M12.600 9c8-4.500 14 4.500 27 0v19c-13 4.500-19-4.500-27 0Z" fill="#fff"/>
    <path d="M12.600 9c2.400-1.350 4.600-1.500 6.800-1.200v6.400c-2.200-.300-4.400-.150-6.800 1.100ZM26.200 9.900c2.200.8 4.400 1.200 6.700 1V17c-2.300.200-4.500-.200-6.700-1Zm-6.800 4.300c2.200.300 4.400 1 6.800 1.800v6.300c-2.400-.800-4.600-1.500-6.800-1.800ZM32.900 17c2.200-.200 4.400-.600 6.700-1.400v6.200c-2.300.8-4.500 1.200-6.700 1.400Zm-20.300 4.600c2.400-1.300 4.600-1.400 6.800-1.100v6.300c-2.200-.300-4.400-.200-6.800 1.200Zm13.600.7c2.200.8 4.400 1.200 6.700.900v6.300c-2.300.200-4.500-.200-6.700-1Z" fill="#14161c"/></g>`
  ),
  soundOn: svg(
    grad('is1', '#5df0cf', '#0c9a8a'),
    `<path d="M6 19.500a3 3 0 0 1 3-3h6.500L25 8.600c1.400-1.200 3.400-.2 3.400 1.600v27.600c0 1.800-2 2.800-3.400 1.600L15.500 31.500H9a3 3 0 0 1-3-3Z" fill="url(#is1)"/><path d="M8.500 19.800c0-.8.600-1.200 1.400-1.200h6.200L25 11.500" stroke="#fff" stroke-width="1.600" opacity=".6" fill="none" stroke-linecap="round"/>
    <g fill="none" stroke-linecap="round" stroke-width="3.400"><path class="i-w1" d="M33 18.500c1.800 3.300 1.800 7.700 0 11" stroke="#8ffbe2"/><path class="i-w2" d="M38 14c3.600 6 3.600 14 0 20" stroke="#5df0cf"/></g>`
  ),
  soundOff: svg(
    grad('io1', '#a3adbd', '#5b6577'),
    `<path d="M6 19.500a3 3 0 0 1 3-3h6.500L25 8.600c1.400-1.200 3.400-.2 3.400 1.600v27.600c0 1.800-2 2.800-3.400 1.600L15.500 31.500H9a3 3 0 0 1-3-3Z" fill="url(#io1)"/><path d="m33.500 19.500 9 9m0-9-9 9" stroke="#ff5a6a" stroke-width="4" stroke-linecap="round"/>`
  ),
  game: svg(
    grad('ig1', '#c58bff', '#6a2be0'),
    `<path d="M14.500 13h19c6.500 0 10.500 8 10.500 17.500 0 5-2.600 7.500-5.600 7.500-3.400 0-5-3.500-8-6.500H17.600c-3 3-4.600 6.500-8 6.500C6.600 38 4 35.500 4 30.500 4 21 8 13 14.500 13Z" fill="url(#ig1)"/><path d="M8 24c1-5 3.500-8.400 7-8.400h8" stroke="#fff" stroke-width="1.700" opacity=".55" fill="none" stroke-linecap="round"/>
    <path d="M16 18.500v8M12 22.500h8" stroke="#fff" stroke-width="3.200" stroke-linecap="round"/><circle cx="33" cy="18.800" r="2.200" fill="#ffd43b"/><circle cx="33" cy="26.200" r="2.200" fill="#40dcb0"/><circle cx="29.300" cy="22.500" r="2.200" fill="#4dc3ff"/><circle cx="36.700" cy="22.500" r="2.200" fill="#ff5a6a"/>`,
    'i-shake'
  ),
  car: svg(
    grad('ic1', '#ff7a6a', '#d01035') + grad('ic2', '#cfeaff', '#3a5a86'),
    `<path d="M12.500 11.500C13.500 9 15 8 17.500 8h13c2.500 0 4 1 5 3.500L39 20H9Z" fill="#8d0c26"/><path d="M14.800 12.700c.500-1.300 1.200-1.800 2.600-1.800h13.200c1.400 0 2.100.500 2.600 1.800L35.700 20H12.300Z" fill="url(#ic2)"/>
    <path d="M6 24c0-3 2-5 5-5h26c3 0 5 2 5 5v10.500c0 1.400-1 2.500-2.500 2.500h-31C7 37 6 36 6 34.500Z" fill="url(#ic1)"/><rect x="7.500" y="35" width="7.500" height="7" rx="2.200" fill="#15171d"/><rect x="33" y="35" width="7.500" height="7" rx="2.200" fill="#15171d"/>
    <g class="i-lamp"><rect x="8.500" y="24" width="8" height="4.200" rx="2" fill="#fff8d8"/><rect x="31.500" y="24" width="8" height="4.200" rx="2" fill="#fff8d8"/></g><rect x="18.500" y="25" width="11" height="5" rx="1.500" fill="#2a0811"/><rect x="18" y="32" width="12" height="3.600" rx="1" fill="#fff"/><path d="M10 21.600h22" stroke="#fff" stroke-width="1.500" opacity=".5" stroke-linecap="round"/>`,
    'i-drive'
  ),
  exit: svg(
    grad('ix1', '#ff8fa3', '#e11d48') + grad('ix2', '#40202c', '#1d0c14'),
    `<path d="M9 9a4 4 0 0 1 4-4h15a4 4 0 0 1 4 4v30a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4Z" fill="url(#ix1)"/><path d="M13 10.500a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v27a2 2 0 0 1-2 2H15a2 2 0 0 1-2-2Z" fill="url(#ix2)"/>
    <g class="i-go"><path d="M20 24h19m-6.500-7L40 24l-7.500 7" fill="none" stroke="#fff" stroke-width="4.200" stroke-linecap="round" stroke-linejoin="round"/></g>`
  ),
  // ───────── ob-havo ─────────
  clear: svg(
    rad('wc1', '#fff3a6', '#ff9d1c'),
    `<g class="i-spin" stroke="#ffc53d" stroke-width="3.400" stroke-linecap="round"><path d="M24 4.500v4M24 39.500v4M4.500 24h4M39.500 24h4M10.200 10.200l2.800 2.800M35 35l2.800 2.800M10.200 37.800 13 35M35 13l2.800-2.800"/></g><circle cx="24" cy="24" r="10.500" fill="url(#wc1)"/><circle cx="20.500" cy="20" r="3" fill="#fff" opacity=".55"/>`
  ),
  cloudy: svg(
    grad('wo1', '#ffffff', '#a9bad4') + grad('wo2', '#9fb2d0', '#6b7fa3'),
    `<g class="i-c2"><path d="${CLOUD}" transform="translate(12 -3) scale(.72)" fill="url(#wo2)"/></g><g class="i-c1"><path d="${CLOUD}" transform="translate(-2 6)" fill="url(#wo1)"/></g>`
  ),
  rain: svg(
    grad('wr1', '#c4d3ea', '#6f86ac') + grad('wr2', '#8fe0ff', '#2f8dff'),
    `<path d="${CLOUD}" transform="translate(0 -5)" fill="url(#wr1)"/><g class="i-drops" stroke="url(#wr2)" stroke-width="3.300" stroke-linecap="round"><path d="M15.200 32.500 13 38"/><path d="M24.200 32.500 22 38"/><path d="M33.200 32.500 31 38"/></g>`
  ),
  snow: svg(
    grad('ws1', '#ffffff', '#b9cdf0'),
    `<path d="${CLOUD}" transform="translate(0 -5)" fill="url(#ws1)"/><g class="i-flakes" fill="none" stroke="#a9e4ff" stroke-width="2.200" stroke-linecap="round"><path d="M14 32.500v7M11 34.200l6 3.500m0-3.500-6 3.500"/><path d="M24 34.500v7M21 36.200l6 3.500m0-3.500-6 3.500"/><path d="M34 32.500v7M31 34.200l6 3.500m0-3.500-6 3.500"/></g>`
  ),
  // ───────── kun vaqti ─────────
  day: svg(
    grad('td1', '#8fdcff', '#2f8fff'),
    `<circle cx="24" cy="24" r="19" fill="url(#td1)"/><circle cx="24" cy="21" r="7.500" fill="#ffe066"/><path d="M8 32.500c5-3.500 10-3.500 16 0s11 3 16-.5A19 19 0 0 1 8 32.500Z" fill="#fff" opacity=".85"/>`,
    'i-rise'
  ),
  golden: svg(
    grad('tg1', '#ff8a5c', '#a5317f') + grad('tg2', '#ffe27a', '#ff7a3c'),
    `<clipPath id="tgc"><circle cx="24" cy="24" r="19"/></clipPath><circle cx="24" cy="24" r="19" fill="url(#tg1)"/><g clip-path="url(#tgc)"><circle cx="24" cy="29" r="10" fill="url(#tg2)"/><rect x="4" y="29.500" width="40" height="15" fill="#3b1b52"/><path d="M14 33.500h20M18 37.500h12" stroke="#ffb16a" stroke-width="2" stroke-linecap="round" opacity=".8"/></g>`,
    'i-rise'
  ),
  night: svg(
    grad('tn1', '#3d4fc4', '#10143f') + rad('tn2', '#fffbe0', '#ffd66b'),
    `<circle cx="24" cy="24" r="19" fill="url(#tn1)"/><path d="M30.500 30.500A11 11 0 0 1 19 14.500a11 11 0 1 0 15 14.300 11 11 0 0 1-3.500 1.700Z" fill="url(#tn2)"/><g class="i-tw" fill="#fff"><circle cx="31" cy="14" r="1.500"/><circle cx="36" cy="20.500" r="1.100"/><circle cx="29.500" cy="21" r=".9"/></g>`,
    'i-rise'
  ),
  keys: svg(
    grad('ik1', '#dfe6f2', '#8693a8'),
    `<rect x="4" y="12" width="40" height="25" rx="6" fill="url(#ik1)"/><g fill="#1a2030"><rect x="9" y="17" width="5" height="5" rx="1.400"/><rect x="16" y="17" width="5" height="5" rx="1.400"/><rect x="23" y="17" width="5" height="5" rx="1.400"/><rect x="30" y="17" width="9" height="5" rx="1.400"/><rect x="9" y="25" width="7" height="6" rx="1.400"/><rect x="18" y="25" width="13" height="6" rx="1.400"/><rect x="33" y="25" width="6" height="6" rx="1.400"/></g>`
  ),
};

let uid = 0;
/** Belgi: rang gradiyentlari id'si har safar yangi - yashirin nusxa ko'rinayotganini buzmasin */
export function icon(name) {
  const k = ++uid;
  return I3[name].replace(/(id="|url\(#)([a-z]+\d*)/g, (m, a, b) => a + b + '_' + k);
}

export const WEATHER_LIST = [
  ['clear', 'Ochiq havo'],
  ['cloudy', 'Bulutli'],
  ['rain', "Yomg'ir"],
  ['snow', 'Qor'],
];
export const TIME_LIST = [
  ['day', 'Kunduz'],
  ['golden', 'Oqshom'],
  ['night', 'Tun'],
];
