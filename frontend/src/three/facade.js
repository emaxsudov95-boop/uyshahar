// Uylar fasadi uchun shaderlar:
//  • facade — devor va tomda tabiiy dog'lar, yomg'ir izlari, yer yonidagi chang (yangi bo'yalgandek "plastmassa" ko'rinmasin);
//  • roomGlass — deraza ortidagi xona: devor, pol, rasm, divan, parda va kechasi yonadigan chiroq. Hech qanday
//    qo'shimcha geometriya yo'q — har bir piksel uchun nur shu xonaga "kiradi" (interior mapping).
import * as THREE from 'three';

const NOISE = `
  float fHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float fNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0)), f.x), f.y);
  }`;

const KIND = {
  // shtukaturka: yumshoq dog'lar, yomg'ir oqqan izlar, pastda chang
  plaster: `
    float fb = fNoise(fQ * 0.45) * 0.6 + fNoise(fQ * 2.3 + 7.0) * 0.4;
    diffuseColor.rgb *= 1.0 + 0.17 * (fb - 0.5);
    float fs = smoothstep(0.58, 0.95, fNoise(vec2(fQ.x * 4.2, fQ.y * 0.28)));
    diffuseColor.rgb *= 1.0 - 0.11 * fs * smoothstep(0.35, 0.75, fNoise(fQ * 0.3 + 20.0));
    float fd = smoothstep(1.0, 0.15, fP.y + (fNoise(fQ * 2.6) - 0.5) * 0.7);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.74, 0.69, 0.62), fd * 0.6);`,
  // g'isht: har g'isht biroz boshqacha rangda, joy-joyida oqish tuz izi
  brick: `
    vec2 fc = vec2(fQ.x / 0.25, fQ.y / 0.083);
    fc.x += 0.5 * mod(floor(fc.y), 2.0);
    float fh = fHash(floor(fc));
    diffuseColor.rgb *= 0.84 + 0.32 * fh;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 0.95, 0.86), step(0.82, fh));
    float fb = fNoise(fQ * 0.4) * 0.65 + fNoise(fQ * 1.9 + 5.0) * 0.35;
    diffuseColor.rgb *= 1.0 + 0.2 * (fb - 0.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.58, 0.54), 0.2 * smoothstep(0.62, 0.9, fNoise(fQ * 0.8 + 31.0)));
    float fd = smoothstep(0.9, 0.1, fP.y + (fNoise(fQ * 2.6) - 0.5) * 0.6);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.68, 0.62), fd * 0.55);`,
  wood: `
    float fb = fNoise(vec2(fQ.x * 6.5, fQ.y * 0.22)) * 0.5 + fNoise(fQ * 0.5 + 3.0) * 0.5;
    diffuseColor.rgb *= 1.0 + 0.26 * (fb - 0.5);
    float fd = smoothstep(0.8, 0.1, fP.y + (fNoise(fQ * 3.0) - 0.5) * 0.5);
    diffuseColor.rgb *= 1.0 - 0.28 * fd;`,
  // tom: cherepitsa qatorlari turlicha, soya tomonda biroz mox
  roof: `
    float fb = fNoise(fP.xz * 0.5) * 0.55 + fNoise(fP.xz * 2.7 + 9.0) * 0.45;
    diffuseColor.rgb *= 1.0 + 0.34 * (fb - 0.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.86, 0.62), 0.55 * smoothstep(0.62, 0.88, fNoise(fP.xz * 0.33 + 17.0)));`,
};

/** Devor/tom materialiga vaqt izlari. kind: plaster | brick | wood | roof */
export function facade(m, kind) {
  m.userData.facade = kind;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 fP;').replace('#include <project_vertex>', '#include <project_vertex>\nfP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 fP;' + NOISE).replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        vec2 fQ = vec2(fP.x + fP.z, fP.y);
        ${KIND[kind]}
      }`
    );
  };
  m.customProgramCacheKey = () => 'facade-' + kind;
  return m;
}

/**
 * Deraza ortidagi xona. UV: u = deraza raqami · 64 + markazdan masofa (m), v = 8 · (eni · 4) + poldan balandlik (m).
 * Material: emissive oq, kuchi — tun ulushi (0 kunduz … 1 tun, materials.js → night).
 */
export function roomGlass(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 rU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nrU = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 rU;' + NOISE)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = material.specularColorBlended = vec3(0.085);')
      .replace(
        '#include <emissivemap_fragment>',
        `
        float rNight = emissive.r;
        {
          float id = floor(rU.x / 64.0 + 0.5);
          float cc = floor(rU.y / 8.0);
          vec3 ro = vec3(rU.x - id * 64.0, rU.y - cc * 8.0, 0.0);
          float ww = cc * 0.25;
          vec3 h = vec3(fHash(vec2(id, 1.7)), fHash(vec2(id, 5.3)), fHash(vec2(id, 9.1)));
          vec3 g = vec3(fHash(vec2(id, 12.9)), fHash(vec2(id, 17.3)), fHash(vec2(id, 23.7)));
          vec3 Nn = normalize(vNormal), Up = viewMatrix[1].xyz, Tn = normalize(cross(Up, Nn));
          vec3 dv = -normalize(vViewPosition);
          vec3 rd = vec3(dot(dv, Tn), dot(dv, Up), max(0.04, -dot(dv, Nn)));
          float hw = max(1.7, ww * 0.5 + 0.7), D = 3.0 + h.x * 1.4, H = 2.92;
          vec3 T = vec3(((rd.x > 0.0 ? hw : -hw) - ro.x) / (abs(rd.x) < 1e-4 ? 1e-4 : rd.x), ((rd.y > 0.0 ? H : 0.0) - ro.y) / (abs(rd.y) < 1e-4 ? 1e-4 : rd.y), D / rd.z);
          float t = min(T.x, min(T.y, T.z));
          vec3 q = ro + rd * t;
          vec3 wall = h.y < 0.35 ? vec3(0.78, 0.73, 0.65) : h.y < 0.6 ? vec3(0.62, 0.68, 0.7) : h.y < 0.8 ? vec3(0.7, 0.62, 0.55) : vec3(0.5, 0.56, 0.48);
          vec3 c;
          if (t == T.z) {
            c = wall;
            vec2 b = abs(q.xy - vec2((h.z - 0.5) * hw, 1.72));                                     // devordagi rasm
            c = mix(c, vec3(0.07), step(max(b.x - 0.52, b.y - 0.36), 0.0));
            // manzara yoki abstrakt rasm: ikki bosiq rang shovqin bilan aralashadi
            vec3 pa = 0.42 + 0.26 * cos(6.28 * (vec3(0.0, 0.18, 0.36) + g.x)), pb = 0.55 + 0.3 * cos(6.28 * (vec3(0.05, 0.12, 0.25) + g.x + 0.42));
            c = mix(c, mix(pa, pb, smoothstep(0.35, 0.65, fNoise(q.xy * vec2(3.0, 6.0) + id) * 0.6 + (q.y - 1.45) * 0.8)), step(max(b.x - 0.45, b.y - 0.29), 0.0));
            vec3 sofa = g.y < 0.4 ? vec3(0.32, 0.36, 0.42) : g.y < 0.7 ? vec3(0.5, 0.32, 0.22) : vec3(0.55, 0.5, 0.42);
            float sx = abs(q.x + (h.z - 0.5) * hw * 0.8);
            c = mix(c, sofa * (0.75 + 0.35 * step(0.45, q.y)), step(q.y, 0.86) * step(sx, 1.05));
          } else if (t == T.y) {
            c = rd.y > 0.0 ? vec3(0.86) : vec3(0.42, 0.27, 0.16) * (0.85 + 0.25 * step(0.5, fract(q.x * 3.2)));
            if (rd.y < 0.0) c = mix(c, 0.5 + 0.3 * cos(6.28 * (vec3(0.05, 0.4, 0.7) + g.z)), step(length((q.xz - vec2(0.0, D * 0.55)) / vec2(1.2, 0.85)), 1.0) * 0.8);   // gilam
          } else {
            c = wall * 0.82;
            float sh = step(1.3, q.z) * step(q.z, 2.5) * step(q.y, 2.1) * step(0.45, g.z);        // javon va kitoblar
            float row = fract(q.y / 0.36);
            vec3 bk = 0.42 + 0.4 * cos(6.28 * (vec3(0.0, 0.3, 0.65) + fHash(vec2(floor(q.z / 0.07), floor(q.y / 0.36)))));
            c = mix(c, row < 0.12 ? vec3(0.3, 0.2, 0.13) : row < 0.8 ? bk * 0.6 : vec3(0.12), sh);
          }
          float lampOn = step(0.4, g.y * 0.55 + h.x * 0.45);
          vec3 warm = g.x < 0.75 ? vec3(1.0, 0.66, 0.34) : vec3(0.86, 0.9, 1.0);
          vec3 lp = vec3((h.z - 0.5) * 0.8, 2.35, D * 0.5);
          float ld = length(q - lp);
          float day = 1.0 - rNight;
          vec3 rad = c * (day * 0.2 * mix(1.0, 0.3, q.z / D) + rNight * (0.012 + lampOn * warm * 1.25 / (1.0 + ld * ld * 0.42)));
          // shiftdagi chiroqning o'zi
          vec3 oc = ro - lp;
          float bq = dot(oc, normalize(rd)), dc = length(oc - normalize(rd) * bq);
          if (-bq < t * length(rd)) rad += warm * smoothstep(0.17, 0.12, dc) * (day * 0.05 + rNight * lampOn * 1.6);
          // televizor nuri (ba'zi xonalarda)
          rad += c * rNight * step(0.86, h.z) * vec3(0.2, 0.36, 0.7) * 0.5;
          // parda yoki jalyuzi
          vec3 cp = ro + rd * (0.13 / rd.z);
          float open = ww * 0.5 * mix(0.3, 1.25, g.z);
          float cov = smoothstep(open - 0.015, open + 0.015, abs(cp.x));
          float fold = 0.5 + 0.5 * sin(cp.x * 34.0 + sin(cp.y * 1.1 + id) * 0.7);
          vec3 cc3 = h.z < 0.4 ? vec3(0.86, 0.84, 0.8) : h.z < 0.6 ? vec3(0.66, 0.58, 0.48) : h.z < 0.8 ? vec3(0.4, 0.46, 0.55) : vec3(0.5, 0.2, 0.2);
          if (g.x > 0.82) {                                                                        // jalyuzi: tepadan tushirilgan
            cov = step(mix(0.9, 2.3, h.x), cp.y) * 0.95;
            fold = smoothstep(0.1, 0.5, abs(fract(cp.y * 15.0) - 0.5) * 2.0);
            cc3 = vec3(0.82, 0.8, 0.76);
          }
          vec3 cur = cc3 * (0.45 + 0.55 * fold) * (day * 0.42 + rNight * (0.03 + lampOn * warm * 0.55));
          rad = mix(rad, cur, cov * 0.94);
          totalEmissiveRadiance = rad;
          diffuseColor.rgb = vec3(0.0);
        }`
      );
  };
  m.customProgramCacheKey = () => 'room-glass-2';
  return m;
}

/** Deraza oynasi geometriyasi (roomGlass uchun UV bilan). w, h — o'lchami, y0 — poldan balandligi, id — 1 … 60 */
export function windowPane(w, h, y0, id) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv,
    c = Math.max(1, Math.min(40, Math.round(w * 4)));
  for (let i = 0; i < 4; i++) uv.setXY(i, id * 64 + (uv.getX(i) - 0.5) * w, c * 8 + y0 + uv.getY(i) * h);
  return g;
}
