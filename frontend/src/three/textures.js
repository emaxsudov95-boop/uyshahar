// Protsedura (kod bilan chiziladigan) va masofaviy teksturalar.
// Barcha UV'lar metrda hisoblanadi: tex('brick', 2) => 1 ta tekstura plitkasi 2 metrni qoplaydi.
import * as THREE from 'three';
import { IS_MOBILE } from '../device.js';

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

// relief — 2-canvas: balandlik (oq — baland, qora — past), undan normal xarita yasaladi (texN)
function makeCanvas(size, draw, relief = false) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true });
  let h = null;
  if (relief) {
    const hc = document.createElement('canvas');
    hc.width = hc.height = size;
    h = hc.getContext('2d', { willReadFrequently: true });
    h.fillStyle = '#808080';
    h.fillRect(0, 0, size, size);
    c.relief = hc;
  }
  draw(g, size, h);
  return c;
}

/** Tekstura chetidan oshgan shakl narigi chetida davom etsin (choksiz takrorlanish) */
function wrap(s, x, y, rad, fn) {
  for (const ox of x < rad ? [0, s] : x > s - rad ? [0, -s] : [0]) for (const oy of y < rad ? [0, s] : y > s - rad ? [0, -s] : [0]) fn(x + ox, y + oy);
}

/** Balandlik xaritasidan normal xarita (Sobel) */
function normalFrom(hc, strength) {
  const s = hc.width;
  const src = hc.getContext('2d').getImageData(0, 0, s, s).data;
  const H = new Float32Array(s * s);
  for (let i = 0; i < H.length; i++) H[i] = src[i * 4] / 255;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  const out = g.createImageData(s, s);
  const d = out.data;
  const k = strength * (s / 1024);
  for (let y = 0; y < s; y++) {
    const u = ((y + s - 1) % s) * s,
      m = y * s,
      b = ((y + 1) % s) * s;
    for (let x = 0; x < s; x++) {
      const l = (x + s - 1) % s,
        r = (x + 1) % s;
      const nx = (H[u + l] + 2 * H[m + l] + H[b + l] - H[u + r] - 2 * H[m + r] - H[b + r]) * k;
      const ny = (H[b + l] + 2 * H[b + x] + H[b + r] - H[u + l] - 2 * H[u + x] - H[u + r]) * k;
      const q = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const i = (m + x) * 4;
      d[i] = (nx * q * 0.5 + 0.5) * 255;
      d[i + 1] = (ny * q * 0.5 + 0.5) * 255;
      d[i + 2] = (q * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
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
  asphalt: (g, s, h) => {
    // 1 tekstura = 4 m: mayda shag'al toshchalari (2–8 mm) qora bitum ichida
    const r = rng(11);
    const px = s / 1024;
    g.fillStyle = '#47474a';
    g.fillRect(0, 0, s, s);
    blotches(g, s, 26, '28,28,30', 0.3, r);
    blotches(g, s, 18, '110,108,104', 0.12, r);
    h.fillStyle = '#5a5a5a';
    h.fillRect(0, 0, s, s);
    for (let i = 0; i < 24000; i++) {
      const x = r() * s,
        y = r() * s,
        rad = (0.6 + r() * r() * 1.9) * px;
      const v = 66 + r() * 62;
      const warm = (r() - 0.5) * 8;
      g.fillStyle = `rgba(${v + warm},${v},${v - warm},${0.35 + r() * 0.4})`;
      g.beginPath();
      g.ellipse(x, y, rad, rad * (0.6 + r() * 0.4), r() * 3.14, 0, 6.283);
      g.fill();
      const q = 120 + r() * 120;
      h.fillStyle = `rgba(${q},${q},${q},0.8)`;
      h.beginPath();
      h.ellipse(x, y, rad, rad * 0.8, 0, 0, 6.283);
      h.fill();
    }
    for (let i = 0; i < 2600; i++) {
      const x = r() * s,
        y = r() * s,
        rad = (0.8 + r() * 1.6) * px;
      g.fillStyle = 'rgba(22,22,24,0.45)';
      g.fillRect(x, y, rad, rad);
      h.fillStyle = 'rgba(0,0,0,0.7)';
      h.fillRect(x, y, rad, rad);
    }
    grain(g, s, 12, r);
  },
  concrete: (g, s) => {
    const r = rng(21);
    g.fillStyle = '#bdbab3';
    g.fillRect(0, 0, s, s);
    blotches(g, s, 40, '120,115,105', 0.18, r);
    blotches(g, s, 30, '230,228,222', 0.2, r);
    grain(g, s, 16, r);
  },
  pavers: (g, s, h) => {
    // 8x8 beton plita (50 sm), 1 tekstura = 4 m: ingichka chok, chetlari yeyilgan, har plita biroz qiya yotadi
    const r = rng(31);
    const px = s / 1024;
    g.fillStyle = '#5f5b54';
    g.fillRect(0, 0, s, s);
    h.fillStyle = '#202020';
    h.fillRect(0, 0, s, s);
    const n = 8,
      cs = s / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const l = 60 + r() * 8 - (r() < 0.12 ? 6 : 0);
        const j = 1.4 * px;
        const X = x * cs + j,
          Y = y * cs + j,
          W = cs - 2 * j;
        g.fillStyle = hsl(34 + r() * 8, 4 + r() * 4, l);
        g.fillRect(X, Y, W, W);
        // qiyalik — har bir plita yorug'likni sal boshqacha qaytaradi
        const a = r() * 6.283,
          t = 14 + r() * 14;
        const c = 205;
        const gr = h.createLinearGradient(X + W / 2 - Math.cos(a) * W * 0.7, Y + W / 2 - Math.sin(a) * W * 0.7, X + W / 2 + Math.cos(a) * W * 0.7, Y + W / 2 + Math.sin(a) * W * 0.7);
        gr.addColorStop(0, `rgb(${c - t},${c - t},${c - t})`);
        gr.addColorStop(1, `rgb(${c + t},${c + t},${c + t})`);
        h.fillStyle = gr;
        h.fillRect(X, Y, W, W);
        h.strokeStyle = 'rgba(110,110,110,0.75)'; // yumaloqlangan cheti
        h.lineWidth = 2.2 * px;
        h.strokeRect(X + px, Y + px, W - 2 * px, W - 2 * px);
        g.strokeStyle = 'rgba(70,66,58,0.28)';
        g.lineWidth = 3 * px;
        g.strokeRect(X + px, Y + px, W - 2 * px, W - 2 * px);
      }
    // beton yuzasi: mayda qumtoshlar va g'ovaklar
    for (let i = 0; i < 15000; i++) {
      const x = r() * s,
        y = r() * s,
        v = r();
      g.fillStyle = v < 0.55 ? `rgba(70,66,60,${0.1 + r() * 0.2})` : `rgba(232,228,220,${0.1 + r() * 0.2})`;
      const w = (0.7 + r() * 1.5) * px;
      g.fillRect(x, y, w, w);
    }
    blotches(g, s, 34, '70,66,58', 0.16, r);
    blotches(g, s, 14, '235,230,220', 0.12, r);
    // saqich va yog' dog'lari
    for (let i = 0; i < 16; i++) {
      const rad = (2 + r() * 4) * px;
      g.fillStyle = `rgba(52,50,48,${0.2 + r() * 0.25})`;
      g.beginPath();
      g.ellipse(r() * s, r() * s, rad, rad * 0.8, r() * 3, 0, 6.283);
      g.fill();
    }
    grain(g, s, 9, r);
  },
  stoneSlabs: (g, s, h) => {
    const r = rng(41);
    const px = s / 512;
    g.fillStyle = '#5d5953';
    g.fillRect(0, 0, s, s);
    h.fillStyle = '#303030';
    h.fillRect(0, 0, s, s);
    const rows = 6,
      rh = s / rows;
    for (let y = 0; y < rows; y++) {
      let x = -r() * s * 0.3;
      while (x < s) {
        const w = s * (0.18 + r() * 0.22);
        const l = 70 + r() * 12;
        g.fillStyle = hsl(32 + r() * 8, 10, l - 4);
        g.fillRect(x + px, y * rh + px, w - 2 * px, rh - 2 * px);
        const q = 180 + r() * 50;
        h.fillStyle = `rgb(${q},${q},${q})`;
        h.fillRect(x + px, y * rh + px, w - 2 * px, rh - 2 * px);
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
  hedge: (g, s, h) => {
    // qirqilgan buta: ichkaridagi qorong'i barglardan tashqaridagi yorug'lariga qatlam-qatlam
    const r = rng(111);
    const px = s / 1024;
    g.fillStyle = '#1d2712';
    g.fillRect(0, 0, s, s);
    h.fillStyle = '#000';
    h.fillRect(0, 0, s, s);
    const N = 7500;
    for (let i = 0; i < N; i++) {
      const k = i / N; // 0 — ichkarida, 1 — yuzada
      const x = r() * s,
        y = r() * s,
        a = r() * 6.283,
        L = (6 + r() * 6) * px,
        W = L * (1.0 + r() * 0.35);
      const l = 14 + k * 24 + r() * 9;
      const c1 = hsl(72 + r() * 20, 28 + r() * 14, l),
        c2 = hsl(72 + r() * 20, 26 + r() * 12, l * 0.82);
      const q = 30 + k * 190 + r() * 30;
      wrap(s, x, y, L, (X, Y) => {
        g.save();
        g.translate(X, Y);
        g.rotate(a);
        // barg ikki yarmi — o'rtasidagi tomiri bo'yicha yorug'/soya
        g.fillStyle = c1;
        g.beginPath();
        g.moveTo(-L, 0);
        g.quadraticCurveTo(0, -W, L, 0);
        g.fill();
        g.fillStyle = c2;
        g.beginPath();
        g.moveTo(-L, 0);
        g.quadraticCurveTo(0, W, L, 0);
        g.fill();
        g.restore();
        h.save();
        h.translate(X, Y);
        h.rotate(a);
        const gr = h.createLinearGradient(0, -W / 2, 0, W / 2);
        gr.addColorStop(0, `rgb(${q},${q},${q})`);
        gr.addColorStop(1, `rgb(${q * 0.72},${q * 0.72},${q * 0.72})`);
        h.fillStyle = gr;
        h.beginPath();
        h.moveTo(-L, 0);
        h.quadraticCurveTo(0, -W, L, 0);
        h.quadraticCurveTo(0, W, -L, 0);
        h.fill();
        h.restore();
      });
    }
  },
  // Maysa relyefi (rangi — foto teksturadan, bu yerda faqat tolalar balandligi)
  turf: (g, s, h) => {
    const r = rng(113);
    g.fillRect(0, 0, s, s);
    h.fillStyle = '#404040';
    h.fillRect(0, 0, s, s);
    h.lineWidth = Math.max(1, s / 512);
    for (let i = 0; i < 26000; i++) {
      const x = r() * s,
        y = r() * s,
        q = 60 + r() * 195;
      h.strokeStyle = `rgba(${q},${q},${q},0.6)`;
      h.beginPath();
      h.moveTo(x, y);
      h.lineTo(x + (r() - 0.5) * s * 0.012, y + (r() - 0.5) * s * 0.03);
      h.stroke();
    }
  },
  // Daraxt po'stlog'i (och rangda — material rangi bilan ko'paytiriladi): vertikal yoriqlar
  bark: (g, s, h) => {
    const r = rng(117);
    g.fillStyle = '#b9b1a6';
    g.fillRect(0, 0, s, s);
    blotches(g, s, 26, '120,110,96', 0.4, r, 0.04, 0.16);
    blotches(g, s, 14, '214,212,200', 0.35, r, 0.03, 0.12);
    h.fillStyle = '#b0b0b0';
    h.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      const x = r() * s,
        y = r() * s,
        len = s * (0.12 + r() * 0.35),
        w = s * (0.006 + r() * 0.016);
      const bend = (r() - 0.5) * s * 0.06;
      wrap(s, x, y, len, (X, Y) => {
        for (const [c, col, lw] of [[g, `rgba(52,42,33,${0.35 + r() * 0.3})`, w], [h, 'rgba(10,10,10,0.75)', w], [h, 'rgba(240,240,240,0.35)', w * 0.5]]) {
          c.strokeStyle = col;
          c.lineWidth = lw;
          c.lineCap = 'round';
          c.beginPath();
          const off = lw === w * 0.5 ? w : 0;
          c.moveTo(X + off, Y);
          c.bezierCurveTo(X + bend + off, Y + len * 0.35, X - bend + off, Y + len * 0.65, X + off, Y + len);
          c.stroke();
        }
      });
    }
    grain(g, s, 22, r);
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
        if (r() < 0.36) {
          const c = r();
          // haqiqiy shahardagidek aralash: iliq, sovuq oq, ko'kish va kamdan-kam rangli derazalar
          g.fillStyle = c < 0.42 ? hsl(34 + r() * 10, 72, 50 + r() * 22) : c < 0.965 ? hsl(208 + r() * 12, 42 + r() * 25, 52 + r() * 26) : c < 0.985 ? hsl(318, 80, 58) : hsl(186, 80, 58);
          g.fillRect(x * cw + 1.5, y * rh + 2, cw - 3, rh - 5);
        }
      }
  },
  // Ko'p qavatli uy fasadi: 12×12 m (4 deraza × 4 qavat), suvoq rangi materialdan olinadi
  panel: (g, s) => {
    const r = rng(173);
    const m = s / 12; // 1 metr
    g.fillStyle = '#e9e5de';
    g.fillRect(0, 0, s, s);
    blotches(g, s, 14, '120,110,95', 0.1, r, 0.08, 0.25);
    for (let f = 0; f < 4; f++) {
      const y0 = f * 3 * m;
      g.fillStyle = 'rgba(70,64,56,0.32)'; // qavatlar orasidagi chok
      g.fillRect(0, y0, s, 0.07 * m);
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.fillRect(0, y0 + 0.07 * m, s, 0.05 * m);
      for (let c = 0; c < 4; c++) {
        const x0 = c * 3 * m;
        g.fillStyle = 'rgba(70,64,56,0.2)';
        g.fillRect(x0, y0, 0.04 * m, 3 * m);
        const wide = (c + f * 0) % 2 === 0;
        const w = (wide ? 1.7 : 1.35) * m,
          h = (wide ? 1.55 : 1.45) * m;
        const x = x0 + (3 * m - w) / 2,
          y = y0 + 0.62 * m;
        // deraza chuqurchasi soyasi, oq rom, shisha
        g.fillStyle = 'rgba(40,36,30,0.45)';
        g.fillRect(x - 0.07 * m, y - 0.09 * m, w + 0.14 * m, h + 0.14 * m);
        g.fillStyle = '#f5f4f0';
        g.fillRect(x - 0.03 * m, y - 0.03 * m, w + 0.06 * m, h + 0.06 * m);
        const pw = (w - 0.16 * m) / 2;
        for (let k = 0; k < 2; k++) {
          const gx = x + 0.05 * m + k * (pw + 0.06 * m);
          const grd = g.createLinearGradient(0, y, 0, y + h);
          const l = 22 + r() * 16;
          grd.addColorStop(0, hsl(207, 26, l + 16));
          grd.addColorStop(1, hsl(207, 22, l));
          g.fillStyle = grd;
          g.fillRect(gx, y + 0.05 * m, pw, h - 0.1 * m);
          if (r() < 0.55) {
            g.fillStyle = `rgba(${r() < 0.5 ? '246,240,226' : '214,196,168'},${0.35 + r() * 0.35})`; // parda
            g.fillRect(gx, y + 0.05 * m, pw * (0.35 + r() * 0.5), h - 0.1 * m);
          }
        }
        g.fillStyle = '#d7d2c8';
        g.fillRect(x - 0.12 * m, y + h + 0.05 * m, w + 0.24 * m, 0.08 * m); // deraza tokchasi
      }
    }
    grain(g, s, 9, r);
  },
  panelLit: (g, s) => {
    const r = rng(174);
    const m = s / 12;
    g.fillStyle = '#000';
    g.fillRect(0, 0, s, s);
    for (let f = 0; f < 4; f++)
      for (let c = 0; c < 4; c++) {
        if (r() > 0.5) continue;
        const wide = c % 2 === 0;
        const w = (wide ? 1.7 : 1.35) * m,
          h = (wide ? 1.55 : 1.45) * m;
        g.fillStyle = r() < 0.55 ? hsl(34 + r() * 10, 75, 48 + r() * 22) : hsl(208 + r() * 12, 50, 58 + r() * 22);
        g.fillRect(c * 3 * m + (3 * m - w) / 2 + 0.05 * m, f * 3 * m + 0.67 * m, w - 0.1 * m, h - 0.1 * m);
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
      if (r() < 0.46) {
        const c = r();
        g.fillStyle = c < 0.42 ? hsl(35, 74, 36 + r() * 30) : hsl(212 + r() * 10, 45 + r() * 25, 36 + r() * 38);
        g.fillRect((x * s) / cols + 4, 40, s / cols - 8, s - 92);
        // parda yoki mebel soyasi — derazalar bir xil "chiroq" bo'lib ko'rinmasin
        g.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.35})`;
        if (r() < 0.6) g.fillRect((x * s) / cols + 4, 40, s / cols - 8, (s - 92) * (0.2 + r() * 0.35));
      }
    }
  },
  // binolarning birinchi qavati (vitrina, lobbi) kechasi: ichkaridagi iliq yorug'lik, ustunlar va odamlar soyasi
  lobbyLit: (g, s) => {
    const r = rng(183);
    const m = s / 6;
    const grd = g.createLinearGradient(0, 0, 0, s);
    grd.addColorStop(0, '#6d4a26');
    grd.addColorStop(0.35, '#a9763c');
    grd.addColorStop(1, '#5a3a1c');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = r() < 0.5 ? `rgba(255,214,150,${0.1 + r() * 0.35})` : `rgba(12,8,4,${0.2 + r() * 0.4})`;
      const w = m * (0.15 + r() * 0.9);
      g.fillRect(r() * s, r() * s, w, m * (0.2 + r() * 1.2));
    }
    g.fillStyle = 'rgba(255,236,200,0.95)';
    for (let i = 0; i < 6; i++) g.fillRect((i + 0.3) * m, m * 0.35, m * 0.4, m * 0.09); // shift chiroqlari
    g.fillStyle = '#0a0705';
    for (let i = 0; i < 4; i++) g.fillRect(i * 1.5 * m, 0, m * 0.08, s);
    g.fillRect(0, 3 * m, s, m * 0.07);
  },
  flatNormal: (g, s) => {
    g.fillStyle = 'rgb(128,128,255)';
    g.fillRect(0, 0, s, s);
  },
  leaves: (g, s) => {
    // Daraxt barglari (alfa kanal bilan)
    // novdalar markazdan tarqaladi, barglar ular bo'ylab; ichkaridagilari qorong'iroq
    const r = rng(191);
    g.clearRect(0, 0, s, s);
    const leaf = (x, y, a, L, k) => {
      const W = L * (0.5 + r() * 0.15);
      const l = 17 + k * 21 + r() * 8;
      const hue = 72 + r() * 26,
        sat = 30 + r() * 18;
      g.save();
      g.translate(x, y);
      g.rotate(a);
      for (const sg of [-1, 1]) {
        g.fillStyle = hsl(hue, sat, sg < 0 ? l : l * 0.8);
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(L * 0.45, sg * W, L, 0);
        g.fill();
      }
      g.restore();
    };
    const twigs = 22;
    for (let pass = 0; pass < 2; pass++)
      for (let t = 0; t < twigs; t++) {
        let a = (t / twigs) * 6.283 + (r() - 0.5) * 0.5;
        let x = s / 2 + (r() - 0.5) * s * 0.12,
          y = s / 2 + (r() - 0.5) * s * 0.12;
        const len = s * (0.26 + r() * 0.16),
          n = 13;
        for (let i = 0; i < n; i++) {
          const nx = x + Math.cos(a) * (len / n),
            ny = y + Math.sin(a) * (len / n);
          if (!pass) {
            g.strokeStyle = 'rgb(58,46,34)';
            g.lineWidth = s * 0.0045 * (1 - i / n) + 0.6;
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(nx, ny);
            g.stroke();
          }
          x = nx;
          y = ny;
          a += (r() - 0.5) * 0.35;
          const k = (i / n) * 0.7 + pass * 0.3;
          for (const sg of [-1, 1]) if (r() < 0.86) leaf(x, y, a + sg * (0.6 + r() * 0.7), s * (0.034 + r() * 0.022), k);
        }
        leaf(x, y, a, s * 0.05, 1);
      }
  },
};

const DEFS = {
  asphalt: { size: 1024, relief: 1.1 },
  concrete: { size: 512 },
  pavers: { size: 1024, relief: 1.1 },
  stoneSlabs: { size: 512, relief: 1.6 },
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
  hedge: { size: 1024, relief: 1.1 },
  turf: { size: 512, relief: 1.5 },
  bark: { size: 512, relief: 3.2 },
  marble: { size: 1024 },
  tiles: { size: 512 },
  tilesDark: { size: 512 },
  fabric: { size: 256 },
  rug: { size: 512 },
  garageDoor: { size: 256 },
  facade: { size: 512 },
  facadeLit: { size: 512 },
  panel: { size: 512 },
  panelLit: { size: 256 },
  curtainWall: { size: 256 },
  curtainWallLit: { size: 256 },
  lobbyLit: { size: 512 },
  leaves: { size: 512 },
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
    // telefonda relyefli (1024) teksturalar yarim o'lchamda — xotira va yuklanish vaqti uchun
    canvases.set(name, makeCanvas(IS_MOBILE && def.size > 512 && def.relief ? def.size / 2 : def.size, gen, !!def.relief));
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

/** Shu teksturaning normal xaritasi (relyefi): toshchalar, choklar, barglar yorug'likda bo'rtib ko'rinadi */
export function texN(name, meters = 1, metersY = meters) {
  const key = `${name}#n|${meters}|${metersY}`;
  if (textures.has(key)) return textures.get(key);
  const t = new THREE.CanvasTexture(normalCanvas(name));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = anisotropy;
  t.repeat.set(1 / meters, 1 / metersY);
  textures.set(key, t);
  return t;
}

function normalCanvas(name) {
  const key = name + '#n';
  if (!canvases.has(key)) canvases.set(key, normalFrom(baseCanvas(name).relief, DEFS[name].relief * 4));
  return canvases.get(key);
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
