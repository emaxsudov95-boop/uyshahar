// Terma jamoalar va klublar: nomi, bayrog'i (SVG), formalari va kuchi. O'yinchi ismlari ishlatilmaydi (raqam va lavozim) —
// haqiqiy futbolchilar ismi va klub belgilari litsenziya talab qiladi.
// Kuch: a — hujum, m — yarim himoya, d — himoya, g — darvozabon (0…100, o'yin muvozanati uchun taxminiy).

const st3h = (a, b, c) => `<rect width="60" height="40" fill="${b}"/><rect width="60" height="13.340" fill="${a}"/><rect y="26.660" width="60" height="13.340" fill="${c}"/>`;
const st3v = (a, b, c) => `<rect width="60" height="40" fill="${b}"/><rect width="20" height="40" fill="${a}"/><rect x="40" width="20" height="40" fill="${c}"/>`;
const nordic = (bg, a, b) => `<rect width="60" height="40" fill="${bg}"/><path d="M0 20h60M22 0v40" stroke="${a}" stroke-width="${b ? 11 : 8}"/>${b ? `<path d="M0 20h60M22 0v40" stroke="${b}" stroke-width="5"/>` : ''}`;
const star = (x, y, r, c, rot = -90) => {
  let p = '';
  for (let i = 0; i < 10; i++) {
    const a = ((rot + i * 36) * Math.PI) / 180,
      q = i % 2 ? r * 0.382 : r;
    p += `${i ? 'L' : 'M'}${(x + Math.cos(a) * q).toFixed(2)} ${(y + Math.sin(a) * q).toFixed(2)}`;
  }
  return `<path d="${p}Z" fill="${c}"/>`;
};
const crescent = (x, y, r, c, bg) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x + r * 0.32}" cy="${y}" r="${r * 0.82}" fill="${bg}"/>`;
const uz = () => {
  let s = `<rect width="60" height="40" fill="#fff"/><rect width="60" height="12.800" fill="#0099b5"/><rect y="27.200" width="60" height="12.800" fill="#1eb53a"/><path d="M0 13.200h60M0 26.800h60" stroke="#ce1126" stroke-width=".9"/>`;
  s += crescent(9, 6.4, 4.2, '#fff', '#0099b5');
  for (let r = 0; r < 3; r++) for (let k = r === 0 ? 2 : r === 1 ? 1 : 0; k < 5; k++) s += star(16 + k * 3.2, 3.2 + r * 3.2, 1.15, '#fff');
  return s;
};
const brazil = `<rect width="60" height="40" fill="#009b3a"/><path d="M30 4 56 20 30 36 4 20Z" fill="#fedf00"/><circle cx="30" cy="20" r="8.200" fill="#002776"/><path d="M22.200 18.200c5-1.200 11 .2 15.300 4" stroke="#fff" stroke-width="1.500" fill="none"/>`;
const england = `<rect width="60" height="40" fill="#fff"/><path d="M30 0v40M0 20h60" stroke="#cf142b" stroke-width="8"/>`;
const usa = () => {
  let s = '<rect width="60" height="40" fill="#fff"/>';
  for (let i = 0; i < 13; i += 2) s += `<rect y="${(i * 40) / 13}" width="60" height="3.080" fill="#b22234"/>`;
  s += '<rect width="25" height="21.540" fill="#3c3b6e"/>';
  for (let r = 0; r < 4; r++) for (let k = 0; k < 5; k++) s += `<circle cx="${2.8 + k * 4.8}" cy="${3 + r * 5.1}" r=".9" fill="#fff"/>`;
  return s;
};
const korea = `<rect width="60" height="40" fill="#fff"/><g transform="rotate(33 30 20)"><path d="M21 20a9 9 0 0 1 18 0Z" fill="#cd2e3a"/><path d="M21 20a9 9 0 0 0 18 0Z" fill="#0047a0"/><circle cx="25.500" cy="20" r="4.500" fill="#cd2e3a"/><circle cx="34.500" cy="20" r="4.500" fill="#0047a0"/></g><g stroke="#111" stroke-width="1.500"><path d="m9 10 5-6m-3 7.500 5-6m-3 7.500 5-6M46 34l5-6m-7 4.500 5-6m-7 4.500 5-6M9 30l5 6m-3-7.500 5 6m-3-7.500 5 6M46 6l5 6m-7-4.500 5 6m-7-4.500 5 6"/></g>`;
const croatia = () => {
  let s = st3h('#ff0000', '#fff', '#171796');
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) s += `<rect x="${24 + k * 3}" y="${12 + r * 4}" width="3" height="4" fill="${(r + k) % 2 ? '#fff' : '#e00'}"/>`;
  return s;
};
const mexico = st3v('#006847', '#fff', '#ce1126') + '<circle cx="30" cy="20" r="4.500" fill="none" stroke="#6b8e23" stroke-width="1.500"/><circle cx="30" cy="19.500" r="2.600" fill="#8b5a2b"/>';
const canada = `<rect width="60" height="40" fill="#fff"/><path d="M0 0h15v40H0zM45 0h15v40H45z" fill="#f00"/><path d="m30 7 2.500 5 3-1.500-1 6.500 3.500-3 .800 2.500 3.500-.500-1.500 3 1.500 1-6 5 .700 2.500-6-1v6h-2v-6l-6 1 .700-2.500-6-5 1.500-1-1.500-3 3.500.500.800-2.500 3.500 3-1-6.500 3 1.500Z" fill="#f00"/>`;
const argentina = st3h('#74acdf', '#fff', '#74acdf') + '<circle cx="30" cy="20" r="3.600" fill="#f6b40e"/><g stroke="#f6b40e" stroke-width=".8"><path d="M30 14v12M24 20h12M25.800 15.800l8.400 8.400m0-8.400-8.400 8.400"/></g>';
const uruguay = () => {
  let s = '<rect width="60" height="40" fill="#fff"/>';
  for (let i = 1; i < 9; i += 2) s += `<rect y="${(i * 40) / 9}" width="60" height="4.450" fill="#0038a8"/>`;
  return s + '<rect width="22" height="22.200" fill="#fff"/><circle cx="11" cy="11" r="4.800" fill="#fcd116"/><g stroke="#fcd116" stroke-width="1.200"><path d="M11 3v16M3 11h16M5.500 5.500l11 11m0-11-11 11"/></g>';
};
const portugal = `<rect width="60" height="40" fill="#f00"/><rect width="24" height="40" fill="#060"/><circle cx="24" cy="20" r="7" fill="#ff0"/><path d="M20.500 16h7v5a3.500 3.500 0 0 1-7 0Z" fill="#fff" stroke="#f00" stroke-width="1.500"/>`;
const swiss = `<rect width="60" height="40" fill="#d52b1e"/><path d="M30 9v22M19 20h22" stroke="#fff" stroke-width="7"/>`;
const turkey = `<rect width="60" height="40" fill="#e30a17"/>${crescent(22, 20, 9, '#fff', '#e30a17')}${star(35, 20, 4.6, '#fff', 180)}`;
const saudi = `<rect width="60" height="40" fill="#165d31"/><path d="M14 14c4-3 6 3 10 0s6 3 10 0 6 3 11 0M15 19c5 2 9-2 14 0s10-2 16 0" stroke="#fff" stroke-width="2" fill="none"/><path d="M15 28h28l3-1.500" stroke="#fff" stroke-width="1.800" fill="none"/>`;
const iran = st3h('#239f40', '#fff', '#da0000') + '<path d="M30 14.500c-4 3-4 8 0 10.500 4-2.500 4-7.500 0-10.500Zm0 0v10.500" stroke="#da0000" stroke-width="1.500" fill="none"/>';
const australia = `<rect width="60" height="40" fill="#00247d"/><path d="m0 0 30 20M30 0 0 20" stroke="#fff" stroke-width="4"/><path d="M15 0v20M0 10h30" stroke="#fff" stroke-width="6.500"/><path d="M15 0v20M0 10h30" stroke="#cf142b" stroke-width="3.500"/>${star(15, 30, 4.5, '#fff')}${star(45, 7, 2.2, '#fff')}${star(45, 33, 2.4, '#fff')}${star(38, 18, 2.2, '#fff')}${star(52, 16, 2.2, '#fff')}`;
const senegal = st3v('#00853f', '#fdef42', '#e31b23') + star(30, 20, 5.5, '#00853f');
const ghana = st3h('#ce1126', '#fcd116', '#006b3f') + star(30, 20, 6, '#111');
const egypt = st3h('#ce1126', '#fff', '#111') + '<path d="M30 15c-3 0-4 4-3 9h6c1-5 0-9-3-9Z" fill="#c09300"/>';
const morocco = `<rect width="60" height="40" fill="#c1272d"/><path d="m30 11 5.300 16.300L21.400 17.200h17.200L24.700 27.300Z" fill="none" stroke="#006233" stroke-width="1.700"/>`;
const japan = `<rect width="60" height="40" fill="#fff"/><circle cx="30" cy="20" r="11" fill="#bc002d"/>`;
const spain = `<rect width="60" height="40" fill="#aa151b"/><rect y="10" width="60" height="20" fill="#f1bf00"/><rect x="13" y="15" width="7" height="9" rx="2" fill="#aa151b"/>`;

const K = (c1, c2, shorts, socks, num, pattern = 'plain') => ({ c1, c2, shorts, socks, num, pattern });

/** [kalit, nom, qisqa, bayroq, uy formasi, safar formasi, a, m, d, g] */
const T = [
  ['uz', "O'zbekiston", 'UZB', uz(), K(0xffffff, 0x1670c9, 0xffffff, 0xffffff, 0x1670c9, 'plain'), K(0x1670c9, 0xffffff, 0x1670c9, 0x1670c9, 0xffffff), 80, 79, 80, 80],
  ['br', 'Braziliya', 'BRA', brazil, K(0xf7d417, 0x159447, 0x1f45a5, 0xffffff, 0x159447), K(0x1b3fa0, 0xf7d417, 0xffffff, 0x1b3fa0, 0xffffff), 90, 87, 86, 88],
  ['ar', 'Argentina', 'ARG', argentina, K(0x75aadb, 0xffffff, 0x10131a, 0xffffff, 0x10131a, 'stripes'), K(0x23294d, 0x75aadb, 0x23294d, 0x23294d, 0xffffff), 91, 88, 86, 88],
  ['fr', 'Fransiya', 'FRA', st3v('#002395', '#fff', '#ed2939'), K(0x1b2a63, 0xe8b64c, 0xffffff, 0xd0202e, 0xffffff), K(0xffffff, 0x1b2a63, 0x1b2a63, 0xffffff, 0x1b2a63), 91, 87, 87, 87],
  ['es', 'Ispaniya', 'ESP', spain, K(0xc8102e, 0xf1bf00, 0x1a2350, 0x1a2350, 0xf1bf00), K(0xf6f1d5, 0xc8102e, 0xf6f1d5, 0xf6f1d5, 0xc8102e), 89, 90, 86, 86],
  ['de', 'Germaniya', 'GER', st3h('#111', '#d00', '#ffce00'), K(0xffffff, 0x15161a, 0x15161a, 0xffffff, 0x15161a), K(0xd0327a, 0x4a1f7a, 0x4a1f7a, 0xd0327a, 0xffffff, 'hoops'), 86, 87, 84, 87],
  ['en', 'Angliya', 'ENG', england, K(0xffffff, 0x1b2a55, 0x1b2a55, 0xffffff, 0x1b2a55), K(0xc8102e, 0xffffff, 0xffffff, 0xc8102e, 0xffffff), 89, 87, 86, 85],
  ['pt', 'Portugaliya', 'POR', portugal, K(0xb8112b, 0x0b6b3a, 0x0b6b3a, 0xb8112b, 0xf4d35e), K(0xffffff, 0x0b6b3a, 0xffffff, 0xffffff, 0xb8112b, 'band'), 89, 87, 86, 85],
  ['nl', 'Niderlandiya', 'NED', st3h('#ae1c28', '#fff', '#21468b'), K(0xf36c21, 0x10131a, 0x10131a, 0xf36c21, 0xffffff), K(0x1c3f94, 0xf36c21, 0x1c3f94, 0x1c3f94, 0xf36c21), 85, 85, 87, 84],
  ['it', 'Italiya', 'ITA', st3v('#009246', '#fff', '#ce2b37'), K(0x1f5fc4, 0xffffff, 0xffffff, 0x1f5fc4, 0xffffff), K(0xffffff, 0x1f5fc4, 0x1f5fc4, 0xffffff, 0x1f5fc4), 83, 84, 86, 89],
  ['be', 'Belgiya', 'BEL', st3v('#111', '#fae042', '#ed2939'), K(0xc4122f, 0x15161a, 0x15161a, 0xc4122f, 0xf4d35e), K(0xf2f2ee, 0x86b9e0, 0x5a4030, 0xf2f2ee, 0x15161a), 85, 85, 82, 87],
  ['hr', 'Xorvatiya', 'CRO', croatia(), K(0xffffff, 0xe0182d, 0xffffff, 0x1c3fa8, 0x1c3fa8, 'checks'), K(0x15254f, 0xe0182d, 0x15254f, 0x15254f, 0xffffff), 81, 86, 83, 84],
  ['uy', 'Urugvay', 'URU', uruguay(), K(0x6cb4e4, 0x15161a, 0x15161a, 0x15161a, 0xffffff), K(0xffffff, 0x6cb4e4, 0xffffff, 0xffffff, 0x15161a), 84, 84, 84, 82],
  ['co', 'Kolumbiya', 'COL', `<rect width="60" height="40" fill="#fcd116"/><rect y="20" width="60" height="10" fill="#003893"/><rect y="30" width="60" height="10" fill="#ce1126"/>`, K(0xf8d117, 0x16356f, 0x16356f, 0xc8102e, 0x16356f), K(0x16356f, 0xf8d117, 0x16356f, 0x16356f, 0xffffff), 84, 83, 82, 81],
  ['mx', 'Meksika', 'MEX', mexico, K(0x0b6b45, 0xc8102e, 0xffffff, 0xc8102e, 0xffffff), K(0xffffff, 0x0b6b45, 0x10131a, 0xffffff, 0x0b6b45), 81, 81, 80, 82],
  ['us', 'AQSH', 'USA', usa(), K(0xffffff, 0xb22234, 0x1d2f5f, 0xffffff, 0x1d2f5f, 'hoops'), K(0x1d2f5f, 0xb22234, 0x1d2f5f, 0x1d2f5f, 0xffffff), 81, 81, 79, 80],
  ['ca', 'Kanada', 'CAN', canada, K(0xd80621, 0xffffff, 0xd80621, 0xd80621, 0xffffff), K(0xffffff, 0xd80621, 0xffffff, 0xffffff, 0xd80621), 80, 79, 78, 78],
  ['jp', 'Yaponiya', 'JPN', japan, K(0x1b2f8a, 0xffffff, 0x1b2f8a, 0x1b2f8a, 0xffffff), K(0xffffff, 0xd0202e, 0xffffff, 0xffffff, 0x1b2f8a), 82, 84, 81, 80],
  ['kr', 'Janubiy Koreya', 'KOR', korea, K(0xd8213b, 0x15161a, 0x15161a, 0xd8213b, 0xffffff), K(0xffffff, 0x15161a, 0xffffff, 0xffffff, 0x15161a), 83, 81, 80, 80],
  ['ir', 'Eron', 'IRN', iran, K(0xffffff, 0xda1a1a, 0xffffff, 0xffffff, 0xda1a1a), K(0xda1a1a, 0xffffff, 0xda1a1a, 0xda1a1a, 0xffffff), 81, 78, 79, 79],
  ['sa', 'Saudiya Arabistoni', 'KSA', saudi, K(0x146b3a, 0xffffff, 0xffffff, 0x146b3a, 0xffffff), K(0xffffff, 0x146b3a, 0x146b3a, 0xffffff, 0x146b3a), 76, 77, 76, 78],
  ['au', 'Avstraliya', 'AUS', australia, K(0xf5c51b, 0x0b6b45, 0x0b6b45, 0xffffff, 0x0b6b45), K(0x123f5c, 0xf5c51b, 0x123f5c, 0x123f5c, 0xf5c51b), 77, 77, 78, 79],
  ['ma', 'Marokash', 'MAR', morocco, K(0xc1272d, 0x0b6b45, 0x0b6b45, 0xc1272d, 0xffffff), K(0xffffff, 0xc1272d, 0xffffff, 0xffffff, 0xc1272d), 84, 84, 85, 87],
  ['sn', 'Senegal', 'SEN', senegal, K(0xffffff, 0x0b8a45, 0xffffff, 0xffffff, 0x0b8a45), K(0x0b8a45, 0xfdef42, 0x0b8a45, 0x0b8a45, 0xffffff), 84, 81, 83, 82],
  ['ng', 'Nigeriya', 'NGA', st3v('#008751', '#fff', '#008751'), K(0x0a8f55, 0xffffff, 0xffffff, 0x0a8f55, 0xffffff, 'sleeves'), K(0xffffff, 0x0a8f55, 0x0a8f55, 0xffffff, 0x0a8f55), 84, 80, 79, 77],
  ['eg', 'Misr', 'EGY', egypt, K(0xc8102e, 0x15161a, 0xffffff, 0x15161a, 0xffffff), K(0xffffff, 0xc8102e, 0x15161a, 0xffffff, 0xc8102e), 83, 78, 79, 80],
  ['gh', 'Gana', 'GHA', ghana, K(0xffffff, 0xf5c51b, 0xffffff, 0xffffff, 0x15161a), K(0xf5c51b, 0xc8102e, 0x0b6b45, 0xf5c51b, 0x15161a), 80, 79, 77, 76],
  ['tr', 'Turkiya', 'TUR', turkey, K(0xe30a17, 0xffffff, 0xe30a17, 0xe30a17, 0xffffff, 'band'), K(0xffffff, 0xe30a17, 0xffffff, 0xffffff, 0xe30a17), 83, 84, 81, 81],
  ['pl', 'Polsha', 'POL', `<rect width="60" height="40" fill="#fff"/><rect y="20" width="60" height="20" fill="#dc143c"/>`, K(0xffffff, 0xdc143c, 0xdc143c, 0xffffff, 0xdc143c), K(0xdc143c, 0xffffff, 0xffffff, 0xdc143c, 0xffffff), 82, 79, 79, 83],
  ['se', 'Shvetsiya', 'SWE', nordic('#006aa7', '#fecc00'), K(0xf7cf1c, 0x1259a6, 0x1259a6, 0xf7cf1c, 0x1259a6), K(0x1259a6, 0xf7cf1c, 0x1259a6, 0x1259a6, 0xf7cf1c), 85, 79, 79, 78],
  ['dk', 'Daniya', 'DEN', nordic('#c60c30', '#fff'), K(0xc60c30, 0xffffff, 0xffffff, 0xc60c30, 0xffffff), K(0xffffff, 0xc60c30, 0xc60c30, 0xffffff, 0xc60c30), 81, 83, 82, 84],
  ['ch', 'Shveytsariya', 'SUI', swiss, K(0xd52b1e, 0xffffff, 0xffffff, 0xd52b1e, 0xffffff), K(0xffffff, 0xd52b1e, 0xffffff, 0xffffff, 0xd52b1e), 80, 82, 83, 85],
];

const crest = (a, b, t) => `<path d="M10 3h40v18c0 9-9 15-20 18C19 36 10 30 10 21Z" fill="${a}"/><path d="M30 3h20v18c0 9-9 15-20 18Z" fill="${b}"/><path d="M10 3h40v18c0 9-9 15-20 18C19 36 10 30 10 21Z" fill="none" stroke="#fff" stroke-width="1.800"/><text x="30" y="24" text-anchor="middle" font-family="Exo 2,Arial" font-weight="800" font-size="13" fill="#fff">${t}</text>`;
/** Shaharning o'z klublari (o'ylab topilgan) */
const CLUBS = [
  ['c-sensey', 'Sensey FC', 'SEN', crest('#ff3d9a', '#5b3df0', 'SC'), K(0xff2f8f, 0x5b3df0, 0x1a1440, 0xff2f8f, 0xffffff, 'halves'), K(0xffffff, 0xff2f8f, 0xffffff, 0xffffff, 0x5b3df0), 86, 85, 84, 85],
  ['c-koklar', "Ko'klar", 'KOK', crest('#2f7dd8', '#123f7a', 'KO'), K(0x2f7dd8, 0xffffff, 0x123f7a, 0x2f7dd8, 0xffffff), K(0xffffff, 0x2f7dd8, 0xffffff, 0xffffff, 0x2f7dd8), 82, 82, 82, 82],
  ['c-qizil', 'Qizillar', 'QIZ', crest('#e03b30', '#7a120c', 'QZ'), K(0xe03b30, 0x15161a, 0x15161a, 0xe03b30, 0xffffff, 'stripes'), K(0x15161a, 0xe03b30, 0x15161a, 0x15161a, 0xe03b30), 82, 82, 82, 82],
  ['c-zaraf', 'Zarafshon', 'ZAR', crest('#f0b429', '#0b6b45', 'ZA'), K(0xf0b429, 0x0b6b45, 0x0b6b45, 0xf0b429, 0x15161a, 'sleeves'), K(0x0b6b45, 0xf0b429, 0x0b6b45, 0x0b6b45, 0xf0b429), 79, 80, 79, 80],
  ['c-qishloq', 'Qishloq yulduzlari', 'QYU', crest('#3aa655', '#1c5a2c', 'QY'), K(0x3aa655, 0xffffff, 0xffffff, 0x3aa655, 0xffffff, 'hoops'), K(0xffffff, 0x3aa655, 0x3aa655, 0xffffff, 0x1c5a2c), 76, 76, 77, 78],
  ['c-sohil', 'Sohil', 'SOH', crest('#20b2c8', '#0b4f6c', 'SO'), K(0x20b2c8, 0xf7e7a1, 0xf7e7a1, 0x20b2c8, 0x0b4f6c, 'sash'), K(0xf7e7a1, 0x20b2c8, 0x20b2c8, 0xf7e7a1, 0x0b4f6c), 78, 78, 76, 77],
];

const make = (club) => ([id, name, code, flag, home, away, a, m, d, g]) => ({ id, name, code, club, home, away, a, m, d, g, ovr: Math.round((a + m + d + g) / 4), flagSvg: `<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg" class="fb-flag">${flag}</svg>` });
export const NATIONS = T.map(make(false));
export const CLUB_LIST = CLUBS.map(make(true));
export const TEAMS = new Map([...NATIONS, ...CLUB_LIST].map((t) => [t.id, t]));

// teri ohanglari taqsimoti (kit.js TONES indekslari) - jamoa tarkibi tabiiy ko'rinsin
export const TONE = {
  sn: [4, 4, 3], ng: [4, 4, 3], gh: [4, 3, 4], ma: [1, 2, 2], eg: [1, 2, 2], sa: [2, 2, 3],
  br: [0, 2, 3, 4, 1], fr: [0, 3, 4, 4, 1], co: [1, 2, 3, 4], nl: [0, 0, 3, 4], en: [0, 0, 3, 4], be: [0, 0, 3, 4], pt: [0, 1, 1, 3], us: [0, 0, 2, 4], ca: [0, 3, 4], mx: [1, 2, 2], ch: [0, 0, 1, 3], de: [0, 0, 0, 3], es: [0, 1, 1, 3],
};

let fid = 0;
/** Bayroq (bir sahifada takrorlansa ham ichki id'lar to'qnashmaydi) */
export const flag = (id, cls = '') => {
  const t = TEAMS.get(id);
  return t ? t.flagSvg.replace('fb-flag', `fb-flag ${cls}`).replace('<svg', `<svg data-f="${++fid}"`) : '';
};

const lum = (h) => {
  const r = (h >> 16) & 255,
    g = (h >> 8) & 255,
    b = h & 255;
  return [r, g, b];
};
/** Ikki rang qanchalik farq qiladi (0…441) */
const dist = (a, b) => {
  const p = lum(a),
    q = lum(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};
/** Formalar bir-biriga o'xshab qolsa — mehmon jamoa safar formasida chiqadi */
export function pickKits(home, away) {
  const h = home.home;
  const a = dist(h.c1, away.home.c1) > 150 ? away.home : dist(h.c1, away.away.c1) > 110 ? away.away : { ...away.home, c1: 0x15161a, num: 0xffffff, pattern: 'plain', shorts: 0x15161a, socks: 0x15161a };
  const gk = [0x2fd07a, 0xf28c1c, 0x9a4de0, 0x19b7d6].filter((c) => dist(c, h.c1) > 120 && dist(c, a.c1) > 120);
  const G = (c) => ({ c1: c, c2: 0x15161a, shorts: 0x15161a, socks: c, num: 0xffffff, pattern: 'plain' });
  return [h, a, G(gk[0] ?? 0x2fd07a), G(gk[1] ?? 0xf28c1c)];
}

/** Boshlang'ich tarkib (4-3-3): lavozim, raqam, x — o'z darvozasidan raqibnikigacha (−1…1), z — yon (−1…1) */
export const FORMATION = [
  { pos: 'GK', n: 1, x: -0.97, z: 0 },
  { pos: 'RB', n: 2, x: -0.6, z: 0.72 },
  { pos: 'CB', n: 4, x: -0.68, z: 0.24 },
  { pos: 'CB', n: 5, x: -0.68, z: -0.24 },
  { pos: 'LB', n: 3, x: -0.6, z: -0.72 },
  { pos: 'DM', n: 6, x: -0.36, z: 0 },
  { pos: 'CM', n: 8, x: -0.18, z: 0.34 },
  { pos: 'CM', n: 10, x: -0.14, z: -0.34 },
  { pos: 'RW', n: 7, x: 0.16, z: 0.7 },
  { pos: 'ST', n: 9, x: 0.24, z: 0 },
  { pos: 'LW', n: 11, x: 0.16, z: -0.7 },
];
export const POS_NAME = { GK: 'Darvozabon', RB: "O'ng himoyachi", CB: 'Markaziy himoyachi', LB: 'Chap himoyachi', DM: 'Tayanch yarim himoyachi', CM: 'Yarim himoyachi', RW: "O'ng qanot", ST: 'Hujumchi', LW: 'Chap qanot' };
