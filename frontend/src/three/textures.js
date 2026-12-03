// Protsedura (kod bilan chiziladigan) va masofaviy teksturalar.
// Barcha UV'lar metrda hisoblanadi: tex('brick', 2) => 1 ta tekstura plitkasi 2 metrni qoplaydi.
import * as THREE from 'three';

// three.js rasmiy namunalaridagi teksturalar (jsDelivr CDN — threejs.org'dan tezroq)
const TJS = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/textures/';
let anisotropy = 8;
export const setAnisotropy = (a) => (anisotropy = a);

export function rng(seed = 1) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function makeCanvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  return c;
}

// Har bir pikselga shovqin qo'shish (tabiiy notekislik uchun)
function grain(g, size, amp, r, mono = true) {
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amp;
    if (mono) {
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n;
    } else {
      d[i] += (r() - 0.5) * amp;
      d[i + 1] += (r() - 0.5) * amp;
      d[i + 2] += (r() - 0.5) * amp;
    }
  }
  g.putImageData(img, 0, 0);
}

// Katta, yumshoq dog'lar (ifloslik, eskirish)
function blotches(g, size, count, color, alpha, r, minR = 0.05, maxR = 0.25) {
  for (let i = 0; i < count; i++) {
    const x = r() * size,
      y = r() * size,
      rad = (minR + r() * (maxR - minR)) * size;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, `rgba(${color},${alpha * r()})`);
    grd.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = grd;
    // tekstura chocklarida uzilish bo'lmasligi uchun 9 marta chizamiz
    for (const ox of [-size, 0, size])
      for (const oy of [-size, 0, size]) {
        g.save();
        g.translate(ox, oy);
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        g.restore();
      }
  }
}

const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;

// ───────────────────────── Generatorlar ─────────────────────────
const GEN = {
  asphalt: (g, s) => {
    const r = rng(11);
    g.fillStyle = '#3d3e40';
    g.fillRect(0, 0, s, s);
    blotches(g, s, 30, '20,20,22', 0.35, r);
    blotches(g, s, 20, '90,90,88', 0.12, r);
    for (let i = 0; i < 9000; i++) {
      const v = 60 + r() * 90;
      g.fillStyle = `rgba(${v},${v},${v - 4},${0.25 + r() * 0.4})`;
      g.fillRect(r() * s, r() * s, 1 + r() * 2, 1 + r() * 2);
    }
    grain(g, s, 22, r);
  },
  concrete: (g, s) => {
    const r = rng(21);
    g.fillStyle = '#bdbab3';
    g.fillRect(0, 0, s, s);
    blotches(g, s, 40, '120,115,105', 0.18, r);
    blotches(g, s, 30, '230,228,222', 0.2, r);
    grain(g, s, 16, r);
  },
  pavers: (g, s) => {
    // 4x4 plita, 1 tekstura = 4 m
    const r = rng(31);
    g.fillStyle = '#8f8b83';
    g.fillRect(0, 0, s, s);
    const n = 8,
      cs = s / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const l = 62 + r() * 12;
        g.fillStyle = hsl(36, 6, l);
        g.fillRect(x * cs + 2, y * cs + 2, cs - 4, cs - 4);
      }
    blotches(g, s, 30, '60,58,52', 0.15, r);
    grain(g, s, 14, r);
  },
  stoneSlabs: (g, s) => {
    const r = rng(41);
    g.fillStyle = '#6f6b64';
    g.fillRect(0, 0, s, s);
    const rows = 6,
      rh = s / rows;
    for (let y = 0; y < rows; y++) {
      let x = -r() * s * 0.3;
      while (x < s) {
        const w = s * (0.18 + r() * 0.22);
        const l = 70 + r() * 12;
        g.fillStyle = hsl(32 + r() * 8, 10, l);
        g.fillRect(x + 2, y * rh + 2, w - 4, rh - 4);
        x += w;
      }
    }
    blotches(g, s, 20, '80,76,70', 0.15, r);
    grain(g, s, 12, r);
  },
  plaster: (g, s) => {
    const r = rng(51);
    g.fillStyle = '#f4f2ee';
    g.fillRect(0, 0, s, s);
    blotches(g, s, 50, '200,196,188', 0.12, r, 0.02, 0.12);
    grain(g, s, 7, r);
  },
  stucco: (g, s) => {
    const r = rng(52);
    g.fillStyle = '#f1eee8';
    g.fillRect(0, 0, s, s);
    blotches(g, s, 60, '180,172,160', 0.14, r, 0.02, 0.15);
    for (let i = 0; i < 14000; i++) {
      const v = 200 + r() * 55;
      g.fillStyle = `rgba(${v},${v},${v},0.35)`;
      g.fillRect(r() * s, r() * s, 1.5, 1.5);
    }
    grain(g, s, 12, r);
  },
  woodVertical: (g, s) => {
    // Vertikal yog'och taxtalar (fasad qoplamasi). 1 tekstura = 1.6 m
    const r = rng(61);
    const n = 10,
      pw = s / n;
    for (let i = 0; i < n; i++) {
      const l = 40 + r() * 14;
      g.fillStyle = hsl(28 + r() * 6, 42, l);
      g.fillRect(i * pw, 0, pw, s);
      for (let k = 0; k < 26; k++) {
        g.strokeStyle = `rgba(60,35,18,${0.08 + r() * 0.15})`;
        g.lineWidth = 0.6 + r() * 1.4;
        const x0 = i * pw + r() * pw;
        g.beginPath();
        g.moveTo(x0, 0);
        for (let y = 0; y <= s; y += 32) g.lineTo(x0 + Math.sin(y * 0.02 + k) * 2, y);
        g.stroke();
      }
      g.fillStyle = 'rgba(20,12,6,0.65)';
      g.fillRect(i * pw, 0, 2, s);
    }
    grain(g, s, 10, r);
  },
  woodDarkVertical: (g, s) => {
    const r = rng(62);
    const n = 12,
      pw = s / n;
    for (let i = 0; i < n; i++) {
      const l = 13 + r() * 5;
      g.fillStyle = hsl(220, 4, l);
      g.fillRect(i * pw, 0, pw, s);
      for (let k = 0; k < 14; k++) {
        g.strokeStyle = `rgba(255,255,255,${0.015 + r() * 0.03})`;
        g.lineWidth = 1;
        const x0 = i * pw + r() * pw;
        g.beginPath();
        g.moveTo(x0, 0);
        g.lineTo(x0 + (r() - 0.5) * 4, s);
        g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,0.7)';
      g.fillRect(i * pw, 0, 3, s);
    }
    grain(g, s, 8, r);
  },
  floorPlanks: (g, s) => {
    // Pol taxtalari (masofaviy tekstura yuklanmasa)
    const r = rng(71);
    const rows = 8,
      rh = s / rows;
    for (let y = 0; y < rows; y++) {
      let x = -r() * s * 0.5;
      while (x < s) {
        const w = s * (0.35 + r() * 0.4);
        g.fillStyle = hsl(30 + r() * 6, 38 + r() * 10, 52 + r() * 12);
        g.fillRect(x, y * rh, w, rh);
        for (let k = 0; k < 10; k++) {
          g.strokeStyle = `rgba(90,55,25,${0.06 + r() * 0.1})`;
          g.beginPath();
          const yy = y * rh + r() * rh;
          g.moveTo(x, yy);
          g.bezierCurveTo(x + w * 0.3, yy + (r() - 0.5) * 6, x + w * 0.6, yy + (r() - 0.5) * 6, x + w, yy);
          g.stroke();
        }
        g.fillStyle = 'rgba(40,25,10,0.5)';
        g.fillRect(x, y * rh, 1.5, rh);
        x += w;
      }
      g.fillStyle = 'rgba(40,25,10,0.45)';
      g.fillRect(0, y * rh, s, 1.5);
    }
    grain(g, s, 8, r);
  },
  roofTiles: (g, s) => {
    // Terrakota cherepitsa. 1 tekstura = 2.4 m
    const r = rng(81);
    const rows = 10,
      cols = 8,
      rh = s / rows,
      cw = s / cols;
    g.fillStyle = '#5a2a1a';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const ox = (y % 2) * cw * 0.5;
        const px = x * cw + ox;
        const grd = g.createLinearGradient(px, 0, px + cw, 0);
        const l = 38 + r() * 10;
        grd.addColorStop(0, hsl(14 + r() * 6, 55, l - 10));
        grd.addColorStop(0.5, hsl(16 + r() * 6, 58, l + 6));
        grd.addColorStop(1, hsl(14, 55, l - 12));
        g.fillStyle = grd;
        for (const off of [0, -s]) g.fillRect(px + off + 1, y * rh, cw - 2, rh - 3);
        g.fillStyle = 'rgba(30,10,5,0.5)';
        for (const off of [0, -s]) g.fillRect(px + off, y * rh + rh - 4, cw, 4);
      }
    blotches(g, s, 25, '40,30,20', 0.2, r);
    grain(g, s, 12, r);
  },
  slate: (g, s) => {
    const r = rng(82);
    const rows = 12,
      cols = 9,
      rh = s / rows,
      cw = s / cols;
    g.fillStyle = '#1d1f22';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols + 1; x++) {
        const px = x * cw + (y % 2) * cw * 0.5;
        g.fillStyle = hsl(215, 6, 20 + r() * 8);
        g.fillRect(px - s * (px > s ? 1 : 0) + 1, y * rh, cw - 2, rh - 2);
      }
    grain(g, s, 10, r);
  },
  brick: (g, s) => {
    const r = rng(91);
    g.fillStyle = '#b8ada0';
    g.fillRect(0, 0, s, s);
    const rows = 16,
      rh = s / rows,
      bw = s / 4;
    for (let y = 0; y < rows; y++)
      for (let x = -1; x < 5; x++) {
        const px = x * bw + (y % 2) * bw * 0.5;
        g.fillStyle = hsl(10 + r() * 10, 45 + r() * 15, 32 + r() * 12);
        g.fillRect(px + 2, y * rh + 2, bw - 4, rh - 4);
      }
    blotches(g, s, 30, '50,30,20', 0.18, r);
    grain(g, s, 18, r);
  },
  grass: (g, s) => {
    const r = rng(101);
    g.fillStyle = '#4a6a2c';
    g.fillRect(0, 0, s, s);
    blotches(g, s, 50, '90,120,50', 0.35, r);
    blotches(g, s, 40, '40,60,25', 0.35, r);
    for (let i = 0; i < 26000; i++) {
      g.strokeStyle = hsl(80 + r() * 30, 35 + r() * 25, 22 + r() * 25);
      g.lineWidth = 1;
      const x = r() * s,
        y = r() * s;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 3, y - 3 - r() * 5);
      g.stroke();
    }
  },
  hedge: (g, s) => {
    const r = rng(111);
    g.fillStyle = '#1f3517';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = hsl(95 + r() * 25, 35 + r() * 20, 14 + r() * 22);
      const x = r() * s,
        y = r() * s;
      g.beginPath();
      g.ellipse(x, y, 2 + r() * 4, 1 + r() * 2.5, r() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
  },
  marble: (g, s) => {
    const r = rng(121);
    g.fillStyle = '#efede9';
    g.fillRect(0, 0, s, s);
    blotches(g, s, 30, '210,205,198', 0.25, r);
    for (let v = 0; v < 14; v++) {
      g.strokeStyle = `rgba(120,115,110,${0.05 + r() * 0.18})`;
      g.lineWidth = 0.5 + r() * 2.5;
      g.beginPath();
      let x = r() * s,
        y = 0;
      g.moveTo(x, y);
      while (y < s) {
        x += (r() - 0.45) * 40;
        y += 10 + r() * 30;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    grain(g, s, 5, r);
  },
  tiles: (g, s) => {
    // Hammom plitkasi: 4x4 plitka, 1 tekstura = 2.4 m
    const r = rng(131);
    g.fillStyle = '#c9c4bc';
    g.fillRect(0, 0, s, s);
    const n = 4,
      cs = s / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const l = 82 + r() * 5;
        g.fillStyle = hsl(36, 10, l);
        g.fillRect(x * cs + 1.5, y * cs + 1.5, cs - 3, cs - 3);
      }
    blotches(g, s, 25, '170,160,150', 0.12, r);
    grain(g, s, 6, r);
  },
  tilesDark: (g, s) => {
    const r = rng(132);
    g.fillStyle = '#2a2a2a';
    g.fillRect(0, 0, s, s);
    const n = 2,
      cs = s / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        g.fillStyle = hsl(30, 5, 30 + r() * 4);
        g.fillRect(x * cs + 1, y * cs + 1, cs - 2, cs - 2);
      }
    blotches(g, s, 30, '90,85,80', 0.2, r);
    grain(g, s, 8, r);
  },
  fabric: (g, s) => {
    const r = rng(141);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.04})`;
      g.fillRect(0, y, s, 1);
    }
    for (let x = 0; x < s; x += 2) {
      g.fillStyle = `rgba(0,0,0,${0.02 + r() * 0.04})`;
      g.fillRect(x, 0, 1, s);
    }
    grain(g, s, 14, r);
  },
  rug: (g, s) => {
    const r = rng(151);
    g.fillStyle = '#d8cdbb';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = '#8a7a62';
    g.lineWidth = s * 0.02;
    g.strokeRect(s * 0.06, s * 0.06, s * 0.88, s * 0.88);
    g.lineWidth = s * 0.006;
    g.strokeRect(s * 0.1, s * 0.1, s * 0.8, s * 0.8);
    g.fillStyle = 'rgba(138,122,98,0.25)';
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 6; j++) {
        g.beginPath();
        g.arc(s * (0.2 + i * 0.12), s * (0.2 + j * 0.12), s * 0.025, 0, Math.PI * 2);
        g.fill();
      }
    grain(g, s, 20, r);
  },
  garageDoor: (g, s) => {
    const r = rng(161);
    g.fillStyle = '#e9e6e0';
    g.fillRect(0, 0, s, s);
    const n = 8,
      ph = s / n;
    for (let i = 0; i < n; i++) {
      const grd = g.createLinearGradient(0, i * ph, 0, (i + 1) * ph);
      grd.addColorStop(0, 'rgba(255,255,255,0.4)');
      grd.addColorStop(0.85, 'rgba(0,0,0,0.04)');
      grd.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = grd;
      g.fillRect(0, i * ph, s, ph);
    }
    grain(g, s, 6, r);
  },
  // Uzoq osmono'par binolar uchun: kunduzgi oyna fasadi
  facade: (g, s) => {
    const r = rng(171);
    g.fillStyle = '#1b222b';
    g.fillRect(0, 0, s, s);
    const cols = 16,
      rows = 32,
      cw = s / cols,
      rh = s / rows;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const l = 18 + r() * 14 + (rows - y) * 0.4;
        g.fillStyle = hsl(210, 18, l);
        g.fillRect(x * cw + 1.5, y * rh + 2, cw - 3, rh - 5);
      }
  },
  // Kechasi yonadigan derazalar (emissive maska)
  facadeLit: (g, s) => {
    const r = rng(172);
    g.fillStyle = '#000';
    g.fillRect(0, 0, s, s);
    const cols = 16,
      rows = 32,
      cw = s / cols,
      rh = s / rows;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        if (r() < 0.42) {
          const warm = r();
          g.fillStyle = warm > 0.25 ? hsl(36 + r() * 8, 80, 55 + r() * 20) : hsl(200, 40, 70);
          g.fillRect(x * cw + 1.5, y * rh + 2, cw - 3, rh - 5);
        }
      }
  },
  // Minora shisha fasadi: vertikal ustunlar va qavat chiziqlari
  curtainWall: (g, s) => {
    const r = rng(181);
    const grd = g.createLinearGradient(0, 0, 0, s);
    grd.addColorStop(0, '#2c3844');
    grd.addColorStop(1, '#3d4b58');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
    const cols = 8;
    for (let x = 0; x < cols; x++) {
      g.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.05})`;
      g.fillRect((x * s) / cols, 0, s / cols, s);
    }
    g.fillStyle = '#11161b';
    for (let x = 0; x < cols; x++) g.fillRect((x * s) / cols, 0, 3, s);
    g.fillStyle = '#c9ccd0';
    g.fillRect(0, s - 14, s, 14);
    g.fillStyle = '#5d6670';
    g.fillRect(0, s - 18, s, 4);
  },
  curtainWallLit: (g, s) => {
    const r = rng(182);
    g.fillStyle = '#000';
    g.fillRect(0, 0, s, s);
    const cols = 8;
    for (let x = 0; x < cols; x++) {
      if (r() < 0.55) {
        g.fillStyle = hsl(36, 70, 45 + r() * 25);
        g.fillRect((x * s) / cols + 3, 8, s / cols - 6, s - 30);
      }
    }
  },
  flatNormal: (g, s) => {
    g.fillStyle = 'rgb(128,128,255)';
    g.fillRect(0, 0, s, s);
  },
  leaves: (g, s) => {
    // Daraxt barglari (alfa kanal bilan)
    const r = rng(191);
    g.clearRect(0, 0, s, s);
    for (let i = 0; i < 320; i++) {
      const x = s * 0.5 + (r() - 0.5) * s * 0.85,
        y = s * 0.5 + (r() - 0.5) * s * 0.85;
      if (Math.hypot(x - s / 2, y - s / 2) > s * 0.45) continue;
      g.fillStyle = hsl(85 + r() * 35, 35 + r() * 25, 18 + r() * 26);
      g.save();
      g.translate(x, y);
      g.rotate(r() * Math.PI * 2);
      g.beginPath();
      g.ellipse(0, 0, s * 0.035, s * 0.016, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  },
};

const DEFS = {
  asphalt: { size: 512 },
  concrete: { size: 512 },
  pavers: { size: 512 },
  stoneSlabs: { size: 512 },
  plaster: { size: 512 },
  stucco: { size: 512 },
  woodVertical: { size: 512 },
  woodDarkVertical: { size: 512 },
  floorPlanks: { size: 1024, remote: TJS + 'hardwood2_diffuse.jpg' },
  floorRough: { size: 256, srgb: false, gen: 'concrete', remote: TJS + 'hardwood2_roughness.jpg' },
  roofTiles: { size: 512 },
  slate: { size: 512 },
  brick: { size: 512, remote: TJS + 'brick_diffuse.jpg' },
  brickBump: { size: 256, srgb: false, gen: 'concrete', remote: TJS + 'brick_bump.jpg' },
  grass: { size: 1024, remote: TJS + 'terrain/grasslight-big.jpg' },
  hedge: { size: 512 },
  marble: { size: 1024 },
  tiles: { size: 512 },
  tilesDark: { size: 512 },
  fabric: { size: 256 },
  rug: { size: 512 },
  garageDoor: { size: 256 },
  facade: { size: 512 },
  facadeLit: { size: 512 },
  curtainWall: { size: 256 },
  curtainWallLit: { size: 256 },
  leaves: { size: 256 },
  waterNormals: { size: 64, srgb: false, gen: 'flatNormal', remote: TJS + 'waternormals.jpg' },
};

const canvases = new Map();
const textures = new Map();
const remoteState = new Map(); // name -> { img?: HTMLImageElement, list: Texture[] }
const loader = new THREE.ImageLoader();
loader.setCrossOrigin('anonymous');

function baseCanvas(name) {
  if (!canvases.has(name)) {
    const def = DEFS[name];
    const gen = GEN[def.gen || name];
    canvases.set(name, makeCanvas(def.size, gen));
  }
  return canvases.get(name);
}

function attachRemote(name, t) {
  const def = DEFS[name];
  if (!def.remote) return;
  let st = remoteState.get(name);
  if (!st) {
    st = { img: null, list: [] };
    remoteState.set(name, st);
    const attempt = (n) =>
      loader.load(
        def.remote + (n ? `?r=${n}` : ''),
        (img) => {
          st.img = img;
          for (const tt of st.list) {
            tt.image = img;
            tt.needsUpdate = true;
          }
        },
        undefined,
        () => {
          // sekin tarmoqda bir necha marta qayta urinamiz
          if (n < 3) setTimeout(() => attempt(n + 1), 2500 * (n + 1));
          else console.warn('Tekstura yuklanmadi, protsedura varianti ishlatiladi:', def.remote);
        }
      );
    attempt(0);
  }
  if (st.img) t.image = st.img;
  st.list.push(t);
}

/**
 * @param {string} name tekstura nomi
 * @param {number} meters bitta tekstura nusxasi necha metrni qoplaydi
 * @param {number} [metersY] vertikal o'lcham (agar boshqa bo'lsa)
 */
export function tex(name, meters = 1, metersY = meters) {
  const key = `${name}|${meters}|${metersY}`;
  if (textures.has(key)) return textures.get(key);
  const def = DEFS[name];
  if (!def) throw new Error('Nomaʼlum tekstura: ' + name);
  const t = new THREE.CanvasTexture(baseCanvas(name));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = def.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  t.repeat.set(1 / meters, 1 / metersY);
  attachRemote(name, t);
  textures.set(key, t);
  return t;
}

// Devorlarga osiladigan abstrakt rasm
export function paintingTexture(seed) {
  const r = rng(seed * 97 + 3);
  const c = makeCanvas(512, (g, s) => {
    const palettes = [
      ['#e9e1d3', '#c4a27a', '#7b5b3a', '#2f2a26', '#d7c6a8'],
      ['#f1ece4', '#9fb0a6', '#5f7469', '#d8b98f', '#2d3330'],
      ['#efe8dd', '#c86f4f', '#e2b48a', '#3b3a3a', '#a9a196'],
      ['#e6e2da', '#2f3d4c', '#8b9aa8', '#d9c09b', '#b65e43'],
    ];
    const p = palettes[Math.floor(r() * palettes.length)];
    g.fillStyle = p[0];
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 7; i++) {
      g.fillStyle = p[1 + Math.floor(r() * 4)];
      g.globalAlpha = 0.65 + r() * 0.35;
      g.beginPath();
      if (r() < 0.5) g.arc(r() * s, r() * s, s * (0.08 + r() * 0.3), 0, Math.PI * 2);
      else {
        const x = r() * s,
          y = r() * s;
        g.ellipse(x, y, s * (0.1 + r() * 0.35), s * (0.03 + r() * 0.12), r() * Math.PI, 0, Math.PI * 2);
      }
      g.fill();
    }
    g.globalAlpha = 1;
    grain(g, s, 18, r);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
