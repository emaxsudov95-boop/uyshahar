// Futbolchi harakatlari: suyaklar kod bilan harakatlantiriladi (yugurish, sprint, zarba, pas, bosh bilan urish,
// podkat, yiqilish, darvozabon sakrashi, xursandchilik). Holat faqat sonlardan iborat — takroriy ko'rish (replay)
// uchun o'sha sonlarni qayta berish kifoya.
import * as THREE from 'three';
import { rigAvatar } from '../avatarPose.js';

const _q = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0),
  Y = new THREE.Vector3(0, 1, 0),
  Z = new THREE.Vector3(0, 0, 1);
const { clamp, smoothstep: ss, lerp } = THREE.MathUtils;
const rot = (b, axis, a) => b && a && b.quaternion.multiply(_q.setFromAxisAngle(axis, a));
const TAU = Math.PI * 2;
/** 0→1→0 to'lqin: boshlanish, cho'qqi, tugash */
const bump = (t, a, b, c) => (t <= a || t >= c ? 0 : t < b ? ss(t, a, b) : 1 - ss(t, b, c));

function rigOf(av) {
  if (av.fr) return av.fr;
  const r = rigAvatar(av),
    by = new Map();
  av.obj.traverse((o) => by.set(o.name, o));
  av.fr = { ...r, sp1: by.get('Bip01_Spine1'), sp2: by.get('Bip01_Spine2'), head: by.get('Bip01_Head'), neck: by.get('Bip01_Neck'), clav: [by.get('Bip01_L_Clavicle'), by.get('Bip01_R_Clavicle')] };
  av.walk.stop();
  if (av.idle) {
    av.idle.play();
    av.idle.setEffectiveWeight(1);
    av.idle.time = Math.random() * 3;
  }
  return av.fr;
}

/** Harakatlar davomiyligi (s) */
export const ACT = { kick: 0.62, pass: 0.42, lob: 0.58, header: 0.6, slide: 1.15, fall: 1.7, dive: 1.35, catch: 0.9, throw: 0.8, joy: 4, tackle: 0.45 };

/**
 * s: { x, y, z, ry, sp — tezlik (m/s), ph — qadam fazasi, act, at — harakat boshlangandan beri (s), side — ±1 yoki 0/1, look }
 */
export function pose(av, s, dt) {
  const R = rigOf(av),
    o = av.obj;
  // asos — tik turgan holat (nafas olish), ustiga yugurish va harakatlar qo'shiladi
  av.idle?.setEffectiveWeight(1);
  av.mixer.update(Math.min(dt, 0.05));
  const v = s.sp,
    run = ss(v, 0.4, 2.2),
    spr = ss(v, 4.5, 8.2);
  const A = lerp(0.42, 0.98, spr) * run, // son qulochi
    K = lerp(0.85, 1.95, spr) * run, // tizza bukilishi
    arm = lerp(0.45, 1.05, spr) * run;
  let y = s.y,
    pitch = 0,
    roll = 0,
    lean = lerp(0.05, 0.26, spr) * run;
  const thigh = [0, 0],
    calf = [0, 0],
    foot = [0, 0],
    ua = [0, 0],
    fa = [0, 0],
    out = [0, 0]; // qo'lni yonga ochish
  for (let i = 0; i < 2; i++) {
    const th = s.ph + i * Math.PI,
      c = Math.cos(th),
      sw = Math.max(0, -Math.sin(th));
    thigh[i] = A * (c * 0.9 + 0.22);
    calf[i] = -(0.16 * run + K * Math.pow(sw, 1.3) + 0.12 * run * Math.max(0, c));
    foot[i] = run * (0.25 * Math.max(0, -c) - 0.1 * c);
    ua[i] = arm * c * 0.95 + 0.1 * run; // qo'l qarama-qarshi oyoq bilan
    fa[i] = -lerp(0.7, 1.45, spr) * run;
    out[i] = 0.12 * run;
  }
  y += run * lerp(0.02, 0.055, spr) * Math.abs(Math.sin(s.ph)) - run * 0.035;
  rot(R.sp1, Y, 0);
  let twist = arm * 0.22 * Math.cos(s.ph),
    headUp = 0;

  const a = s.act,
    t = s.at;
  if (a) {
    const T = ACT[a] || 0.6,
      k = clamp(t / T, 0, 1);
    const L = s.side > 0 ? 1 : 0, // tepadigan oyoq (0 chap, 1 o'ng)
      S = 1 - L;
    if (a === 'kick' || a === 'pass' || a === 'lob') {
      const P = a === 'kick' ? 1 : a === 'lob' ? 0.92 : 0.6;
      const back = bump(k, 0, 0.26, 0.46),
        fwd = bump(k, 0.3, 0.52, 1);
      const w = bump(k, -0.01, 0.12, 1.02);
      thigh[L] = lerp(thigh[L], -0.75 * back * P + 1.35 * fwd * P, w);
      calf[L] = lerp(calf[L], -1.5 * back * P - 0.12, w);
      foot[L] = lerp(foot[L], 0.5 * fwd, w);
      thigh[S] = lerp(thigh[S], 0.16, w);
      calf[S] = lerp(calf[S], -0.32, w);
      ua[S] = lerp(ua[S], 0.9 * back - 0.95 * fwd, w);
      ua[L] = lerp(ua[L], -0.6 * back + 0.75 * fwd, w);
      out[S] += 0.75 * w * P;
      out[L] += 0.35 * w * P;
      lean += (0.14 - 0.36 * fwd) * w * P;
      twist += (back - fwd) * 0.35 * (L ? 1 : -1) * P;
      y -= 0.035 * w;
    } else if (a === 'header') {
      const up = Math.sin(Math.PI * clamp(k / 0.9, 0, 1));
      y += 0.62 * up;
      lean += -0.32 * bump(k, 0, 0.3, 0.55) + 0.42 * bump(k, 0.4, 0.58, 1);
      headUp = 0.3 * bump(k, 0.42, 0.56, 0.9);
      for (const i of [0, 1]) {
        thigh[i] = lerp(thigh[i], 0.25 - i * 0.3, up);
        calf[i] = lerp(calf[i], -0.95, up);
        ua[i] = lerp(ua[i], -0.7, up);
        fa[i] = lerp(fa[i], -1.1, up);
        out[i] += 0.65 * up;
      }
    } else if (a === 'slide') {
      const w = ss(k, 0, 0.16) * (1 - ss(k, 0.78, 1));
      pitch = -1.12 * w;
      y -= 0.2 * w;
      thigh[L] = lerp(thigh[L], 0.42, w);
      calf[L] = lerp(calf[L], -0.06, w);
      thigh[S] = lerp(thigh[S], 0.62, w);
      calf[S] = lerp(calf[S], -1.95, w);
      for (const i of [0, 1]) {
        ua[i] = lerp(ua[i], 0.75, w);
        fa[i] = lerp(fa[i], -0.25, w);
        out[i] += 0.55 * w;
      }
      lean = lerp(lean, 0.45, w);
    } else if (a === 'fall') {
      const w = ss(k, 0, 0.2) * (1 - ss(k, 0.72, 1));
      pitch = 1.42 * w;
      y += 0.03 * w;
      for (const i of [0, 1]) {
        thigh[i] = lerp(thigh[i], 0.25 + i * 0.35, w);
        calf[i] = lerp(calf[i], -0.6 - i * 0.7, w);
        ua[i] = lerp(ua[i], -1.7, w);
        fa[i] = lerp(fa[i], -0.6, w);
      }
    } else if (a === 'dive' || a === 'catch') {
      // darvozabon: side — sakrash tomoni (−1 … 1, model lokal o'ngga musbat), up — balandlik
      const w = ss(k, 0, 0.22) * (1 - ss(k, 0.8, 1)),
        sd = a === 'dive' ? s.side || 0 : 0;
      const hi = s.up ?? 0.5;
      roll = -sd * 1.42 * w;
      y += (a === 'dive' ? Math.sin(Math.PI * clamp(k / 0.55, 0, 1)) * (0.1 + hi * 0.85) + 0.07 * w : hi * 0.5 * Math.sin(Math.PI * clamp(k / 0.7, 0, 1)));
      for (const i of [0, 1]) {
        ua[i] = lerp(ua[i], a === 'dive' ? -2.75 : -1.25 - hi * 1.4, w);
        fa[i] = lerp(fa[i], a === 'dive' ? -0.12 : -0.45, w);
        out[i] = lerp(out[i], a === 'dive' ? 0.05 : -0.1, w);
        const near = (sd > 0 ? 0 : 1) === i; // pastdagi oyoq
        thigh[i] = lerp(thigh[i], near ? 0.15 : 0.75, w * Math.abs(sd));
        calf[i] = lerp(calf[i], near ? -0.25 : -1.15, w * Math.abs(sd));
      }
      lean = lerp(lean, 0, w);
    } else if (a === 'throw') {
      const w = bump(k, 0, 0.35, 1);
      for (const i of [0, 1]) {
        ua[i] = lerp(ua[i], -2.9 + 1.2 * ss(k, 0.45, 0.7), w);
        fa[i] = lerp(fa[i], -1.1 + 0.9 * ss(k, 0.45, 0.7), w);
      }
      lean += -0.25 * bump(k, 0, 0.35, 0.6) + 0.3 * bump(k, 0.5, 0.7, 1);
    } else if (a === 'tackle') {
      const w = bump(k, 0, 0.45, 1);
      thigh[L] = lerp(thigh[L], 0.95, w);
      calf[L] = lerp(calf[L], -0.3, w);
      thigh[S] = lerp(thigh[S], -0.15, w);
      calf[S] = lerp(calf[S], -0.7, w);
      y -= 0.12 * w;
      out[0] += 0.6 * w;
      out[1] += 0.6 * w;
    } else if (a === 'joy') {
      // qo'llar osmonda, sakrab yugurish
      const w = ss(t, 0, 0.35);
      for (const i of [0, 1]) {
        ua[i] = lerp(ua[i], -2.55 + 0.25 * Math.sin(t * 9 + i), w);
        fa[i] = lerp(fa[i], -0.35, w);
        out[i] = lerp(out[i], 0.35, w);
      }
      y += Math.max(0, Math.sin(t * 7)) * 0.22 * (1 - run);
      lean = -0.08;
      headUp = -0.25;
    }
  } else if (s.carry) {
    // darvozabon to'pni qo'lida ushlab turibdi
    for (const i of [0, 1]) {
      ua[i] = -0.62;
      fa[i] = -1.15;
      out[i] = -0.12;
    }
  } else if (v < 0.4 && s.gk) {
    // darvozabon kutish holati: tizzalar bukik, qo'llar tayyor
    for (const i of [0, 1]) {
      thigh[i] = 0.42;
      calf[i] = -0.72;
      ua[i] = -0.55;
      fa[i] = -0.85;
      out[i] = 0.45;
    }
    lean = 0.22;
    y -= 0.09;
  } else if (v < 0.4) {
    for (const i of [0, 1]) {
      thigh[i] += 0.12;
      calf[i] += -0.2;
      fa[i] += -0.35;
      out[i] += 0.12;
    }
    y -= 0.012;
  }

  for (let i = 0; i < 2; i++) {
    const sg = i ? 1 : -1;
    rot(R.thigh[i], Z, thigh[i]);
    rot(R.calf[i], Z, calf[i]);
    rot(R.foot[i], Z, foot[i]);
    rot(R.arm[i], Z, ua[i]);
    if (out[i]) rot(R.arm[i], Y, sg * out[i] * (av.outSign ?? 1));
    rot(R.fore[i], Z, fa[i]);
  }
  rot(R.spine, Z, lean * 0.5);
  rot(R.sp1, Z, lean * 0.3);
  rot(R.sp2, Z, lean * 0.2);
  if (twist) rot(R.sp1, X, twist);
  if (headUp || lean > 0.1) rot(R.neck, Z, headUp - lean * 0.6);
  o.rotation.set(0, 0, 0, 'YXZ');
  o.rotation.order = 'YXZ';
  // yotish/sakrash tana markazi atrofida: ildiz oyoqda bo'lgani uchun balandlik yuqorida hisobga olingan
  o.rotation.set(pitch, s.ry, roll);
  o.position.set(s.x, y, s.z);
  // aylanish oyoq ostidagi ildiz atrofida — tos esa o'z joyida qolishi kerak
  if (pitch || roll) {
    const h = 0.9 * o.scale.y,
      f = -Math.sin(pitch) * h,
      q = Math.sin(roll) * h;
    o.position.x += Math.sin(s.ry) * f + Math.cos(s.ry) * q;
    o.position.z += Math.cos(s.ry) * f - Math.sin(s.ry) * q;
  }
}

/** Qadam fazasi: tezlikka qarab qadam uzunligi 1.5 → 2.3 m (bir oyoq uchun) */
export function advance(ph, sp, dt) {
  const stride = lerp(1.25, 2.35, ss(sp, 1.5, 8));
  return (ph + (sp / stride) * Math.PI * dt) % TAU;
}
