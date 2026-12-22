// Kechasi yerga tushadigan nur: ko'cha chiroqlari (tepadan ko'rinishdagi bitta xarita) va eng yaqin mashinalar faralari.
// Yuzlab haqiqiy chiroq videokartani qiynaydi; bu yerda esa yer materialining o'zi "shu nuqtaga qancha nur tushyapti"
// deb bitta xaritaga qaraydi. Nurlar bir-biriga qo'shiladi (ko'paymaydi) — chiroqlar ko'p joyda ham yo'l oqarib ketmaydi.
import * as THREE from 'three';
import { addWeather } from './weather.js';

export const MAX_CARS = 10;
const blank = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat);
blank.needsUpdate = true;

// nightLights.js har kadrda yangilaydi; barcha yer materiallari shu qiymatlarni birga ishlatadi
export const GROUND = {
  nlK: { value: 0 }, // 0 — kunduz, 1 — tun
  nlMap: { value: blank }, // √(nur / NL_MAX)
  nlBox: { value: new THREE.Vector4(0, 0, 1, 1) }, // xarita chap-pastki burchagi va 1/o'lcham
  nlCar: { value: Array.from({ length: MAX_CARS }, () => new THREE.Vector4()) }, // oldi bamper nuqtasi (x, z) va yo'nalishi (sin, cos)
  nlCarN: { value: 0 },
};
export const NL_MAX = 1.8;

const GLSL = `
  uniform float nlK;
  uniform sampler2D nlMap;
  uniform vec4 nlBox;
  uniform vec4 nlCar[${MAX_CARS}];
  uniform int nlCarN;
  vec3 groundLight(vec2 p) {
    float l = texture2D(nlMap, (p - nlBox.xy) * nlBox.zw).r;
    vec3 e = vec3(1.0, 0.8, 0.54) * l * l * ${(NL_MAX * 1.5).toFixed(3)};
    float h = 0.0;
    for (int i = 0; i < ${MAX_CARS}; i++) {
      if (i >= nlCarN) break;
      vec2 d = p - nlCar[i].xy;
      float z = dot(d, nlCar[i].zw), x = d.x * nlCar[i].w - d.y * nlCar[i].z;
      if (z < 0.0 || z > 30.0 || abs(x) > 8.0) continue;
      // ikki fara: mashina oldida torroq, uzoqda kengayib, kuchsizlanib boradi
      float w = 0.75 + z * 0.1, o = 0.62 + z * 0.012;
      float x1 = (x - o) / w, x2 = (x + o) / w, q = 1.0 - z / 30.0;
      h += (exp(-x1 * x1) + exp(-x2 * x2)) * smoothstep(0.0, 2.6, z) * q * q / (1.0 + z * 0.09);
    }
    return (e + vec3(1.0, 0.94, 0.84) * min(h, 1.6) * 2.6) * nlK;
  }`;

/**
 * Yer materiali shaderiga tungi nurni qo'shish. `pos` — dunyo (x, z) nuqtasi bo'lgan varying nomi.
 * Nuqtaviy chiroqlar bu materiallarda hisoblanmaydi (nur ikki marta tushmasin, telefonda yengil).
 * gloss, snow — ho'l yo'l yaltirashi va qor qoplashi (weather.js).
 */
export function addGroundLight(sh, pos = 'mP', k = 1, gloss = 0.5, snow = 1) {
  Object.assign(sh.uniforms, GROUND);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\n' + GLSL)
    .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replaceAll('( NUM_POINT_LIGHTS > 0 )', '( 0 > 1 )'))
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if (nlK > 0.001) reflectedLight.directDiffuse += diffuseColor.rgb * groundLight(${pos}) * ${k.toFixed(2)};`);
  addWeather(sh, pos, gloss, snow);
}

/** Oddiy (naqshsiz) yer materiali: bordyur, yo'l chiziqlari, tosh maydon, qum, qishloq yo'li … */
export function groundLit(m, k = 1, gloss = 0.5, snow = 1) {
  m.userData.ground = [k, gloss, snow];
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 mP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nmP = (modelMatrix * vec4(transformed, 1.0)).xz;');
    addGroundLight(sh, 'mP', k, gloss, snow);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 mP;');
  };
  m.customProgramCacheKey = () => `ground-${k}-${gloss}-${snow}`;
  return m;
}
