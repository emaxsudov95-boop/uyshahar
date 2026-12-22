// PBR materiallar kutubxonasi. Kalit bo'yicha bir marta yaratiladi va qayta ishlatiladi.
import * as THREE from 'three';
import { tex, texN } from './textures.js';
import { addGroundLight, groundLit } from './groundLight.js';
import { snowTop } from './weather.js';
import { facade, roomGlass } from './facade.js';
import { FAR_SHORE, SHORE_Z } from './layout.js';

const lib = new Map();
const std = (o) => new THREE.MeshStandardMaterial(o);
const phys = (o) => new THREE.MeshPhysicalMaterial(o);

// Kechasi yonadigan materiallar ro'yxati (emissive kuchi kun vaqtiga qarab o'zgaradi)
const nightMats = [];
const interiorMats = [];

function night(m, max) {
  m.userData.nightMax = max;
  nightMats.push(m);
  return m;
}

const vec2 = (v) => new THREE.Vector2(v, v);

/**
 * Katta yuzalar (yo'l, trotuar, maysa) takrorlanuvchi naqsh bo'lib ko'rinmasligi uchun dunyo koordinatasi bo'yicha
 * shovqin: och-to'q dog'lar; yo'lda — yoriqlar va yamoqlar; maysada — ikki xil o'lchamdagi tekstura aralashmasi.
 */
const MACRO = {
  road: { amp: 0.17, gloss: 1, snow: 0.55, code: `
    float cn = mNoise(mP * 0.55 + 7.0) + 0.28 * mNoise(mP * 2.6) + 0.1 * mNoise(mP * 9.0);
    float cw = fwidth(cn) + 1e-5;
    float crack = (1.0 - smoothstep(0.0, max(0.007, cw * 1.3), abs(cn - 0.69))) * min(1.0, 0.01 / cw);
    crack *= smoothstep(0.52, 0.66, mNoise(mP * 0.07 + 3.0)) * smoothstep(0.42, 0.6, mNoise(mP * 0.8 + 21.0));
    diffuseColor.rgb *= 1.0 - 0.42 * crack;
    float patch1 = smoothstep(0.63, 0.65, mNoise(floor(mP * 0.4) * 0.7 + 1.0)) * smoothstep(0.66, 0.7, mNoise(mP * 0.05 + 9.0));
    diffuseColor.rgb *= 1.0 - 0.22 * patch1;` },
  walk: { amp: 0.13, gloss: 0.8, snow: 0.8, code: '' },
  lawn: { amp: 0.24, gloss: 0, snow: 1, code: `
    vec3 g2 = texture2D(map, vMapUv * 0.37 + 0.31).rgb * mTint;
    diffuseColor.rgb = mix(diffuseColor.rgb, g2, 0.55 * smoothstep(0.3, 0.7, mNoise(mP * 0.19 + 5.0)));
    float dry = smoothstep(0.55, 0.85, mNoise(mP * 0.05 + 2.0) * 0.7 + mNoise(mP * 0.6) * 0.3);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.35, 1.12, 0.72), dry * 0.6);` },
};

function macro(m, kind) {
  const D = MACRO[kind];
  m.userData.macro = kind;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 mP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nmP = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 mP;
        float mHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float mNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mHash(i), mHash(i + vec2(1.0, 0.0)), f.x), mix(mHash(i + vec2(0.0, 1.0)), mHash(i + vec2(1.0)), f.x), f.y);
        }`)
      .replace('#include <map_fragment>', `vec3 mTint = diffuseColor.rgb;
        #include <map_fragment>
        ${D.code}
        float mv = mNoise(mP * 0.09) * 0.55 + mNoise(mP * 0.37 + 11.0) * 0.3 + mNoise(mP * 1.7) * 0.15;
        diffuseColor.rgb *= 1.0 + ${D.amp.toFixed(2)} * 2.0 * (mv - 0.5);`);
    addGroundLight(sh, 'mP', 1, D.gloss, D.snow); // kechasi: ko'cha chiroqlari va faralar nuri
  };
  m.customProgramCacheKey = () => 'macro-' + kind;
  return m;
}

/**
 * Ko'l suvi: to'lqinlar ikki qavat (katta sekin to'lqin + mayda tez jimirlash, turli yo'nalishda) — tekstura takrori
 * ko'rinmaydi va suv "tirik" ko'rinadi. Qirg'oq yonida suv sayoz: tiniq feruza, chuqurlashgan sari to'q ko'k.
 * Qirg'oqda — mayin ko'pik chizig'i. Hammasi bitta shader ichida, qo'shimcha chizishsiz (telefonda ham yengil).
 */
const WAVE_T = { value: 0 };
function lake(m) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWaveT = WAVE_T;
    sh.uniforms.uShores = { value: new THREE.Vector2(SHORE_Z, FAR_SHORE) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 wP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nwP = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 wP;\nuniform float uWaveT;\nuniform vec2 uShores;')
      .replace(
        '#include <normal_fragment_maps>',
        THREE.ShaderChunk.normal_fragment_maps.replace(
          'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
          `vec3 mapN = texture2D( normalMap, wP * 0.031 + vec2( uWaveT * 0.011, uWaveT * 0.006 ) ).xyz * 2.0 - 1.0;
          vec3 mapN2 = texture2D( normalMap, wP * 0.083 + vec2( uWaveT * -0.019, uWaveT * 0.024 ) ).xyz * 2.0 - 1.0;
          vec3 mapN3 = texture2D( normalMap, wP * 0.0067 + vec2( uWaveT * 0.0021, uWaveT * -0.0013 ) ).xyz * 2.0 - 1.0;
          mapN = normalize( vec3( mapN.xy + mapN2.xy * 0.75 + mapN3.xy * 0.9, mapN.z * mapN2.z * mapN3.z ) );`
        )
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float shoreD = min( abs( wP.y - uShores.x ), abs( wP.y - uShores.y ) );
        float shallow = 1.0 - smoothstep( 2.0, 34.0, shoreD );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.16, 0.5, 0.52 ), shallow * 0.75 );
        float foam = ( 1.0 - smoothstep( 0.0, 1.6 + 0.6 * sin( wP.x * 0.21 + uWaveT * 1.3 ), shoreD ) ) * ( 0.55 + 0.45 * sin( wP.x * 0.9 - uWaveT * 2.1 ) );`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix( roughnessFactor, 0.6, foam );`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor *= 1.0 - shallow * 0.55 - foam;
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.85, 0.9, 0.9 ), foam * 0.7 );`
      );
  };
  m.customProgramCacheKey = () => 'lake-v1';
  return m;
}

const DEFS = {
  // ───── Fasad ─────
  stuccoWhite: () => facade(std({ color: 0xe6e2da, map: tex('stucco', 3), bumpMap: tex('stucco', 3), bumpScale: 2.2, roughness: 0.93 }), 'plaster'),
  stuccoCream: () => facade(std({ color: 0xecdcbf, map: tex('stucco', 3), bumpMap: tex('stucco', 3), bumpScale: 2.2, roughness: 0.93 }), 'plaster'),
  stuccoGrey: () => facade(std({ color: 0xc9c6c0, map: tex('stucco', 3), bumpMap: tex('stucco', 3), bumpScale: 2.2, roughness: 0.93 }), 'plaster'),
  brick: () => facade(std({ map: tex('brick', 1.3), bumpMap: tex('brickBump', 1.3), bumpScale: 2, roughness: 0.92 }), 'brick'),
  woodClad: () => facade(std({ color: 0xd9b48c, map: tex('woodVertical', 1.6), bumpMap: tex('woodVertical', 1.6), bumpScale: 1.6, roughness: 0.78 }), 'wood'),
  darkClad: () => facade(std({ map: tex('woodDarkVertical', 1.8), bumpMap: tex('woodDarkVertical', 1.8), bumpScale: 1.8, roughness: 0.7, metalness: 0.15 }), 'wood'),
  concrete: () => std({ color: 0xd2cfca, map: tex('concrete', 3), roughness: 0.95 }),
  concreteDark: () => std({ color: 0x8e8b86, map: tex('concrete', 3), roughness: 0.95 }),
  roofTiles: () => facade(std({ map: tex('roofTiles', 2.4), bumpMap: tex('roofTiles', 2.4), bumpScale: 4, roughness: 0.82 }), 'roof'),
  roofSlate: () => facade(std({ map: tex('slate', 2.2), bumpMap: tex('slate', 2.2), bumpScale: 2.5, roughness: 0.65, metalness: 0.1 }), 'roof'),
  roofFlat: () => std({ color: 0x7c7a76, map: tex('concrete', 4), roughness: 1 }),
  trimWhite: () => std({ color: 0xf4f2ee, roughness: 0.5 }),
  frameBlack: () => std({ color: 0x1c1d1f, roughness: 0.42, metalness: 0.6 }),
  frameWhite: () => std({ color: 0xf2f1ed, roughness: 0.4 }),
  frameBronze: () => std({ color: 0x4a3b2c, roughness: 0.4, metalness: 0.6 }),
  glassCity: () =>
    std({ color: 0x1e2a35, roughness: 0.03, metalness: 0.95, envMapIntensity: 1.3, userData: { noCast: true } }),
  glassCityLit: () =>
    night(
      std({
        color: 0x1e2a35,
        roughness: 0.03,
        metalness: 0.9,
        envMapIntensity: 1.2,
        emissive: 0xffffff,
        emissiveMap: tex('lobbyLit', 6),
        emissiveIntensity: 0,
        userData: { noCast: true },
      }),
      1.5
    ),
  // uylar derazasi: ortida xona, parda va kechqurun chiroq ko'rinadi (facade.js)
  winRoom: () => night(roomGlass(std({ color: 0x05070a, roughness: 0.05, metalness: 0, envMapIntensity: 1.3, emissive: 0xffffff, emissiveIntensity: 0, userData: { noCast: true, ownUV: true } })), 1),
  glassInterior: () =>
    std({
      color: 0xdbe6ee,
      roughness: 0.02,
      metalness: 0.2,
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
      envMapIntensity: 1.5,
      userData: { noCast: true },
    }),
  doorWood: () => std({ color: 0x9c6b45, map: tex('woodVertical', 1.2), roughness: 0.6 }),
  doorDark: () => std({ color: 0x2b2b2d, roughness: 0.5, metalness: 0.3 }),
  garageWhite: () => std({ map: tex('garageDoor', 2.6), roughness: 0.55 }),
  garageWood: () => std({ color: 0xc89a6c, map: tex('woodVertical', 1.6), roughness: 0.7 }),
  garageDark: () => std({ color: 0x45474b, map: tex('garageDoor', 2.6), roughness: 0.5, metalness: 0.3 }),
  metalRail: () => std({ color: 0x232426, roughness: 0.4, metalness: 0.75 }),
  glassRail: () =>
    std({ color: 0xcfe0e8, roughness: 0.02, metalness: 0.3, transparent: true, opacity: 0.25, depthWrite: false, userData: { noCast: true } }),
  // ───── Hovli va ko'cha ─────
  lawn: () => macro(std({ map: tex('grass', 5), normalMap: texN('turf', 1.3), normalScale: vec2(0.5), roughness: 1, color: 0xf2ecc8 }), 'lawn'),
  lawnDark: () => macro(std({ map: tex('grass', 6.5), normalMap: texN('turf', 1.7), normalScale: vec2(0.5), roughness: 1, color: 0xdcd8b0 }), 'lawn'),
  hedge: () => groundLit(std({ map: tex('hedge', 1.4), normalMap: texN('hedge', 1.4), normalScale: vec2(0.9), roughness: 1, color: 0xf6f4dc }), 0.55, 0, 0.7),
  pavers: () => macro(std({ map: tex('pavers', 4), normalMap: texN('pavers', 4), roughness: 0.86 }), 'walk'),
  deckWood: () => std({ color: 0xb08460, map: tex('floorPlanks', 2.4), roughness: 0.75 }),
  poolWater: () =>
    phys({
      color: 0x4fc3d8,
      roughness: 0.04,
      metalness: 0,
      transparent: true,
      opacity: 0.82,
      normalMap: tex('waterNormals', 3),
      normalScale: new THREE.Vector2(0.35, 0.35),
      envMapIntensity: 1.4,
      userData: { noCast: true, scroll: 0.03 },
    }),
  poolTile: () => std({ color: 0xbfe6f0, map: tex('tiles', 1.2), roughness: 0.3 }),
  asphalt: () => macro(std({ map: tex('asphalt', 4), normalMap: texN('asphalt', 4), roughness: 0.88 }), 'road'),
  sidewalk: () => macro(std({ map: tex('pavers', 4), normalMap: texN('pavers', 4), roughness: 0.86, color: 0xe4e0d8 }), 'walk'),
  curb: () => groundLit(std({ color: 0xbab6ae, map: tex('concrete', 2), roughness: 0.9 }), 1, 0.6, 0.8),
  roadLine: () => groundLit(std({ color: 0xefede6, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 0.8, 0.85, 0.5),
  stoneSlabs: () => groundLit(std({ map: tex('stoneSlabs', 6), normalMap: texN('stoneSlabs', 6), roughness: 0.8 }), 1, 0.9, 0.8),
  lampPole: () => std({ color: 0x25272a, roughness: 0.45, metalness: 0.7 }),
  lampHead: () => night(std({ color: 0xf6efe2, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.3 }), 6),
  // binolardagi neon chiziqlar (kechasi va yomg'irda yonadi, ho'l yo'lda aks etadi)
  neonPink: () => night(std({ color: 0x6a1648, emissive: 0xff0f8c, emissiveIntensity: 0, roughness: 0.3, userData: { noCast: true } }), 2.7),
  neonCyan: () => night(std({ color: 0x12566a, emissive: 0x00b4ff, emissiveIntensity: 0, roughness: 0.3, userData: { noCast: true } }), 2.3),
  neonViolet: () => night(std({ color: 0x3a2276, emissive: 0x7a35ff, emissiveIntensity: 0, roughness: 0.3, userData: { noCast: true } }), 4),
  neonAmber: () => night(std({ color: 0x6e4312, emissive: 0xff8a1c, emissiveIntensity: 0, roughness: 0.3, userData: { noCast: true } }), 2.8),
  carLight: () => night(std({ color: 0xfff6e6, emissive: 0xfff1d6, emissiveIntensity: 0, roughness: 0.2 }), 8),
  carTail: () => night(std({ color: 0x7a0c0a, emissive: 0xff0030, emissiveIntensity: 0, roughness: 0.22 }), 2.2),
  seaWater: () =>
    lake(
      std({
        color: 0x24546a,
        roughness: 0.035,
        metalness: 0.55,
        normalMap: tex('waterNormals', 18),
        normalScale: new THREE.Vector2(0.42, 0.42),
        envMapIntensity: 1.3,
        userData: { noCast: true },
      })
    ),
  sand: () => groundLit(std({ color: 0xd7c7a6, map: tex('concrete', 5), roughness: 1 }), 1, 0.15, 0.9),
  trunk: () => std({ color: 0x7d6c5b, map: tex('bark', 0.55, 0.8), normalMap: texN('bark', 0.55, 0.8), roughness: 0.95 }),
  leaves: () =>
    std({ map: tex('leaves', 1), alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.72, color: 0xf2f0cc }),
  skyline: () =>
    night(
      std({
        map: tex('facade', 1),
        emissiveMap: tex('facadeLit', 1),
        emissive: 0xffffff,
        emissiveIntensity: 0.05,
        roughness: 0.25,
        metalness: 0.6,
        userData: { ownUV: true },
      }),
      1.4
    ),
  // ko'p qavatli uylar devori (yangi shahar): UV metrda, 12 m — bitta tekstura
  panelWall: () =>
    night(
      std({ map: tex('panel', 12), emissiveMap: tex('panelLit', 12), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.82, userData: { ownUV: true } }),
      1.1
    ),
  towerGlass: () =>
    night(
      std({
        map: tex('curtainWall', 1),
        emissiveMap: tex('curtainWallLit', 1),
        emissive: 0xffffff,
        emissiveIntensity: 0,
        roughness: 0.06,
        metalness: 0.85,
        envMapIntensity: 1.25,
        userData: { ownUV: true },
      }),
      1.2
    ),
  towerFrame: () => std({ color: 0xd9dbdd, roughness: 0.35, metalness: 0.7 }),
  benchWood: () => std({ color: 0x9a6b44, map: tex('floorPlanks', 1.5), roughness: 0.7 }),
  fountainStone: () => std({ color: 0xd9d3c7, map: tex('concrete', 2), roughness: 0.7 }),
  flowerRed: () => std({ color: 0xc23b3b, roughness: 0.8 }),
  flowerYellow: () => std({ color: 0xe0b23a, roughness: 0.8 }),
  flowerWhite: () => std({ color: 0xf2efe6, roughness: 0.8 }),
  soil: () => std({ color: 0x4a3b2e, roughness: 1 }),

  // ───── Interyer ─────
  wall: () => std({ color: 0xf2eee7, map: tex('plaster', 2), roughness: 0.95 }),
  wallWarm: () => std({ color: 0xe9ddcb, map: tex('plaster', 2), roughness: 0.95 }),
  wallGreen: () => std({ color: 0xb9bfae, map: tex('plaster', 2), roughness: 0.95 }),
  ceiling: () => std({ color: 0xf7f5f1, roughness: 0.97 }),
  floorWood: () =>
    std({ map: tex('floorPlanks', 2.4), roughnessMap: tex('floorRough', 2.4), roughness: 0.9, color: 0xf0e2d0 }),
  floorTile: () => std({ map: tex('tiles', 2.4), roughness: 0.22 }),
  floorStone: () => std({ map: tex('tilesDark', 1.8), roughness: 0.3 }),
  floorGarage: () => std({ color: 0xa9a59d, map: tex('concrete', 3), roughness: 0.75 }),
  marble: () => std({ map: tex('marble', 2), roughness: 0.22 }),
  wallTile: () => std({ map: tex('tiles', 1.8), roughness: 0.18, color: 0xf6f1ea }),
  fabricSand: () => std({ color: 0xcfc0a8, map: tex('fabric', 0.4), roughness: 1 }),
  fabricGrey: () => std({ color: 0x8a8681, map: tex('fabric', 0.4), roughness: 1 }),
  fabricWhite: () => std({ color: 0xf3efe8, map: tex('fabric', 0.4), roughness: 1 }),
  fabricOlive: () => std({ color: 0x777a5c, map: tex('fabric', 0.4), roughness: 1 }),
  fabricRust: () => std({ color: 0xb06a45, map: tex('fabric', 0.4), roughness: 1 }),
  fabricBlue: () => std({ color: 0x4b5a6b, map: tex('fabric', 0.4), roughness: 1 }),
  leather: () => std({ color: 0x7a4e33, roughness: 0.55 }),
  oak: () => std({ color: 0xe8c9a2, map: tex('floorPlanks', 1.3), roughness: 0.6 }),
  walnut: () => std({ color: 0x9b7357, map: tex('floorPlanks', 1.3), roughness: 0.55 }),
  cabinetWhite: () => std({ color: 0xeeeae3, roughness: 0.42 }),
  cabinetDark: () => std({ color: 0x2c2d30, roughness: 0.5 }),
  cabinetSage: () => std({ color: 0x9da38f, roughness: 0.5 }),
  metalBlack: () => std({ color: 0x18191b, roughness: 0.35, metalness: 0.75 }),
  brass: () => std({ color: 0xc19a5b, roughness: 0.28, metalness: 1 }),
  steel: () => std({ color: 0xd2d5d9, roughness: 0.22, metalness: 1 }),
  ceramic: () => std({ color: 0xf8f8f6, roughness: 0.08 }),
  mirror: () => std({ color: 0xffffff, roughness: 0.0, metalness: 1, envMapIntensity: 1 }),
  screen: () => std({ color: 0x060708, roughness: 0.1, metalness: 0.4 }),
  blackGlass: () => std({ color: 0x0c0c0e, roughness: 0.06, metalness: 0.6 }),
  potConcrete: () => std({ color: 0x9a968f, map: tex('concrete', 1), roughness: 0.95 }),
  potWhite: () => std({ color: 0xefece6, roughness: 0.6 }),
  plantLeaves: () =>
    std({ map: tex('leaves', 0.6), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, color: 0xc4dcb0 }),
  lampShade: () => std({ color: 0xf5ead8, emissive: 0xffdcae, emissiveIntensity: 0.9, roughness: 0.9, side: THREE.DoubleSide }),
  bulb: () => std({ color: 0xffffff, emissive: 0xffe2bd, emissiveIntensity: 4, userData: { noCast: true } }),
  led: () => new THREE.MeshBasicMaterial({ color: 0xffe0b8, userData: { noCast: true } }),
  rug: () =>
    std({ map: tex('rug', 1), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, userData: { ownUV: true } }),
  rugGrey: () => std({ color: 0x8f8a83, map: tex('fabric', 0.3), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }),
  showerGlass: () =>
    std({ color: 0xe6f0f2, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.18, depthWrite: false, userData: { noCast: true } }),
  book1: () => std({ color: 0x7d3b2f, roughness: 0.8 }),
  book2: () => std({ color: 0x2f4a5c, roughness: 0.8 }),
  book3: () => std({ color: 0xd8cbb3, roughness: 0.8 }),
  carbon: () => std({ color: 0x222326, roughness: 0.6 }),
  rubber: () => std({ color: 0x111111, roughness: 0.9 }),
  tool: () => std({ color: 0xb13a2b, roughness: 0.5, metalness: 0.3 }),
  fire: () => new THREE.MeshBasicMaterial({ color: 0xffa040, userData: { noCast: true } }),
};

// qor yog'ganda ustini qor bosadigan yuzalar (tom, taxta, panjara usti …)
const SNOW_TOP = { roofTiles: 1, roofSlate: 1, roofFlat: 1, benchWood: 0.85, potConcrete: 0.6, deckWood: 0.8, lampPole: 0.7, fountainStone: 0.6 };

const INTERIOR = new Set([
  'wall', 'wallWarm', 'wallGreen', 'ceiling', 'floorWood', 'floorTile', 'floorStone', 'floorGarage', 'marble',
  'wallTile', 'fabricSand', 'fabricGrey', 'fabricWhite', 'fabricOlive', 'fabricRust', 'fabricBlue', 'leather',
  'oak', 'walnut', 'cabinetWhite', 'cabinetDark', 'cabinetSage', 'potConcrete', 'potWhite', 'rug', 'rugGrey',
  'book1', 'book2', 'book3', 'carbon',
]);

export function mat(key) {
  if (typeof key !== 'string') return key;
  let m = lib.get(key);
  if (!m) {
    const def = DEFS[key];
    if (!def) throw new Error('Nomaʼlum material: ' + key);
    m = def();
    m.name = key;
    if (SNOW_TOP[key]) snowTop(m, (m.userData.snowTop = SNOW_TOP[key]));
    if (INTERIOR.has(key)) interiorMats.push(m);
    lib.set(key, m);
  }
  return m;
}

const variants = new Map();
/**
 * Materialning rangli varianti (masalan, har xil rangdagi shtukaturka yoki tom).
 * Teksturalar umumiy qoladi, faqat rang (va kerak bo'lsa boshqa xossalar) o'zgaradi.
 */
export function matVariant(key, color, extra = {}) {
  const k = `${key}|${color}|${JSON.stringify(extra)}`;
  let m = variants.get(k);
  if (!m) {
    const base = mat(key);
    m = base.clone();
    m.color = new THREE.Color(color);
    Object.assign(m, extra);
    m.name = key;
    m.userData = { ...base.userData };
    if (base.userData.macro) macro(m, base.userData.macro);
    else if (base.userData.ground) groundLit(m, ...base.userData.ground);
    else {
      if (base.userData.facade) facade(m, base.userData.facade);
      if (base.userData.snowTop) snowTop(m, base.userData.snowTop);
    }
    if (interiorMats.includes(base)) interiorMats.push(m);
    if (nightMats.includes(base)) nightMats.push(m); // tunda derazalari yonsin (minoralar)
    variants.set(k, m);
  }
  return m;
}

/** Istalgan material kechasi yonsin: max — tundagi emissive kuchi, base — kunduzgisi (avtobus saloni, bekat tablolari) */
export function nightGlow(m, max, base = 0) {
  m.userData.nightMax = max;
  m.userData.nightBase = base;
  if (!nightMats.includes(m)) nightMats.push(m);
  return m;
}

const twins = new Map();
/**
 * Materialning egizagi: bitta material ham oddiy mesh, ham paket yoki instancing'da ishlatilsa, three.js har kadr shaderni
 * almashtirib turadi (sekin). Egizak alohida shader bilan qoladi, yorug'ligi esa asl material bilan bir xil yuradi.
 */
export function twin(m, kind = 'inst') {
  const key = kind + m.uuid;
  let c = twins.get(key)?.c;
  if (!c) {
    c = m.clone();
    c.userData = { ...m.userData };
    c.onBeforeCompile = m.onBeforeCompile;
    if (Object.hasOwn(m, 'customProgramCacheKey')) c.customProgramCacheKey = m.customProgramCacheKey;
    twins.set(key, { m, c });
  }
  return c;
}
/** Har kadr: tungi yorug'lik, aks kuchi va shaffoflik aslidan olinadi */
export function syncTwins() {
  for (const { m, c } of twins.values()) {
    if (m.emissiveIntensity !== undefined) c.emissiveIntensity = m.emissiveIntensity;
    if (m.envMapIntensity !== undefined) c.envMapIntensity = m.envMapIntensity;
    c.opacity = m.opacity;
  }
}

/** Kun vaqtini qo'llash: 0 = kunduz, 1 = to'liq tun */
export function setNightFactor(f) {
  for (const m of nightMats) m.emissiveIntensity = (m.userData.nightBase || 0) + m.userData.nightMax * f;
}

/** Interyer uchun atrof-muhit yorug'ligi kuchi */
export function setInteriorEnv(v) {
  for (const m of interiorMats) m.envMapIntensity = v;
}

/** Suv materiallarining normal xaritasini harakatlantirish */
export function animateMaterials(t) {
  WAVE_T.value = t; // ko'l to'lqinlari (lake)
  const m = lib.get('poolWater');
  if (m?.normalMap) m.normalMap.offset.set(t * m.userData.scroll, t * m.userData.scroll * 0.6);
}

export function hasMat(key) {
  return lib.has(key);
}
