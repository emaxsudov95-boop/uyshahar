// Render dvigateli: WebGL, fizik osmon, quyosh, soyalar, post-processing (AO, bloom), kun vaqti.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { setAnisotropy } from './textures.js';
import { setNightFactor, setInteriorEnv, animateMaterials, syncTwins } from './materials.js';
import { IS_MOBILE, LOW_SPEC, probeGpu } from '../device.js';
import { Precip, WEATHERS, WX, WetMirror, patchSky } from './weather.js';

// Ekran aniqligi: qurilmaning o'z piksellari (telefonda 2 barobargacha — tiniq), lekin jami piksellar soni cheklangan.
// Yetmasa, o'yin o'zi pasaytiradi (_perf). [eng katta pixelRatio, eng ko'p piksel]
const RES = IS_MOBILE
  ? { low: [2, 1.5e6], medium: [2, 2e6], high: [2, 2.6e6] }
  : { low: [1.25, 2.1e6], medium: [1.5, 2.8e6], high: [2, 4.2e6] };
const MIN_PR = 0.7; // bundan past aniqlikka tushirilmaydi
const MIN_DETAIL = 0.5;

// GTAO pass shaffof obyektlarni (shisha) hisobga olmasin
class CleanGTAOPass extends GTAOPass {
  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    const hidden = [];
    this.scene.traverseVisible((o) => {
      if (o.isMesh && (o.material.transparent || o.material.alphaTest > 0 || o.userData.noAO)) {
        o.visible = false;
        hidden.push(o);
      }
    });
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    for (const o of hidden) o.visible = true;
  }
}

// Ko'rinmaydigan obyektlarning (masalan, uzoqdagi odamlarning 84 tadan suyagi) matritsasi har kadr hisoblanmaydi.
// Faqat sahna chizilayotganda: kod o'zi updateMatrixWorld chaqirsa — odatdagidek ishlaydi.
let skipHidden = false;
const umw = THREE.Object3D.prototype.updateMatrixWorld;
THREE.Object3D.prototype.updateMatrixWorld = function (force) {
  if (skipHidden && !this.visible) {
    if (force) this.matrixWorldNeedsUpdate = true;
    return;
  }
  umw.call(this, force);
};

// Odam qimirlamagan bo'lsa (quyoshda yotgan, uzoqda turgan) — skeleti qayta hisoblanmaydi va videokartaga qayta yuborilmaydi
const skUpdate = THREE.Skeleton.prototype.update;
THREE.Skeleton.prototype.update = function () {
  const B = this.bones,
    L = (this._last ||= new Float32Array(B.length * 5));
  let same = this._ready === true;
  for (let i = 0, j = 0; i < B.length; i++, j += 5) {
    const e = B[i] ? B[i].matrixWorld.elements : null;
    if (!e) continue;
    if (same && L[j] === Math.fround(e[12]) && L[j + 1] === Math.fround(e[13]) && L[j + 2] === Math.fround(e[14]) && L[j + 3] === Math.fround(e[0]) && L[j + 4] === Math.fround(e[9])) continue;
    same = false;
    L[j] = e[12];
    L[j + 1] = e[13];
    L[j + 2] = e[14];
    L[j + 3] = e[0];
    L[j + 4] = e[9];
  }
  if (same) return;
  this._ready = true;
  skUpdate.call(this);
};

const _rt = new THREE.Vector3();
const _up = new THREE.Vector3();
const _lampTop = new THREE.Color(0xfff1de);
const _lampLow = new THREE.Color(0xcfc9be);
const UNDER_DIR = new THREE.Vector3(0.16, 1, 0.22).normalize();

// Yakuniy rang: ACES + kinodagidek yengil "grading" — quyoshda iliqroq, soyada ko'k tus kamroq, ranglar biroz to'yinganroq.
// Telefonda ham (post-processing'siz) ishlashi uchun tone mapping ichida bajariladi.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    vec3 c = ACESFilmicToneMapping( color );
    float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    c = mix( vec3( l ), c, 1.08 );
    c *= mix( vec3( 1.05, 1.0, 0.91 ), vec3( 1.015, 1.0, 0.975 ), smoothstep( 0.0, 0.55, l ) );
    return clamp( c, 0.0, 1.0 );
  }`
);

// Osmon yorug'ligi ikki xil ishlaydi: soyadagi yumshoq yoritish (past bo'lsin — soya quyuq chiqadi) va mashina, oyna,
// suvdagi aks (kuchli bo'lsin — yaltirasin). three.js'da ikkalasi bitta son, shuning uchun 2 dan katta qiymatda
// butun qismi — yoritish ulushi (1/64), kasr qismi — aks kuchi.
THREE.ShaderChunk.envmap_physical_pars_fragment = THREE.ShaderChunk.envmap_physical_pars_fragment
  .replace('vec3 getIBLIrradiance(', `float envSpec() { return envMapIntensity < 2.0 ? envMapIntensity : fract( envMapIntensity ); }
	float envDiff() { return envMapIntensity < 2.0 ? envMapIntensity : fract( envMapIntensity ) * ( floor( envMapIntensity ) - 2.0 ) / 64.0; }
	vec3 getIBLIrradiance(`)
  .replace('return PI * envMapColor.rgb * envMapIntensity;', 'return PI * envMapColor.rgb * envDiff();')
  .replaceAll('return envMapColor.rgb * envMapIntensity;', 'return envMapColor.rgb * envSpec();');
const packEnv = (spec, diff) => {
  const s = Math.min(0.98, Math.max(0.02, spec));
  return 2 + Math.round(Math.min(1, diff / s) * 64) + s;
};

// env — aks, envD — soyadagi yoritish; …In — bino ichidagi qiymatlar (uy turi, do'kon, oshxona): ko'chada quyosh kuchli va soya quyuq, ichkarida esa
// ko'z moslashgandek yumshoq yorug'lik
export const TIMES = {
  day: { elevation: 43, azimuth: 150, turbidity: 3.2, rayleigh: 1.1, mie: 0.004, g: 0.8, exposure: 0.66, sun: 0xffeed6, sunI: 4.8, hemi: 0.5, night: 0, env: 0.62, envD: 0.3, fog: 0xb9cad8, clouds: 0.38, over: 0, overCol: 0x8d99a6, star: 0, glow: 0x000000, sunIn: 3.2, hemiIn: 0.45, envIn: 0.55, expIn: 0.62 },
  golden: { elevation: 9, azimuth: 235, turbidity: 6, rayleigh: 2.2, mie: 0.006, g: 0.86, exposure: 0.6, sun: 0xffbd7e, sunI: 4.2, hemi: 0.85, night: 0.25, env: 0.8, envD: 0.62, fog: 0xc4b4a6, clouds: 0.4, over: 0, overCol: 0x8f8088, star: 0, glow: 0x000000, sunIn: 3.0, hemiIn: 0.35, envIn: 0.65, expIn: 0.5 },
  night: { elevation: -3.5, azimuth: 250, turbidity: 2, rayleigh: 3, mie: 0.004, g: 0.8, exposure: 1.45, sun: 0x9fb4ff, sunI: 0.55, hemi: 0.42, night: 1, env: 0.9, envD: 0.8, fog: 0x141c38, clouds: 0.25, over: 0.72, overCol: 0x0b1230, star: 1, glow: 0x1d1536, sunIn: 0.45, hemiIn: 0.26, envIn: 0.9, expIn: 1.45 },
};

const _ca = new THREE.Color(),
  _cb = new THREE.Color();
const mixHex = (a, b, k) => _ca.setHex(a).lerp(_cb.setHex(b), k).getHex();
const COLORS = new Set(['sun', 'fog', 'overCol', 'glow']);
/** Kun vaqti + ob-havo → bitta yorug'lik sozlamasi */
function mergeWeather(name, weather) {
  const T = TIMES[name],
    W = WEATHERS[weather] || WEATHERS.clear,
    o = W.over || 0,
    n = T.night > 0.6;
  const col = o ? W[name] : T.overCol;
  return {
    ...T,
    over: Math.max(T.over, o),
    overCol: col,
    star: T.star * (1 - o),
    glow: o && n ? 0x181630 : T.glow,
    sunI: T.sunI * (n ? W.sunN : W.sun),
    sun: o ? mixHex(T.sun, 0xdfe6f0, n ? 0 : o * 0.8) : T.sun,
    hemi: T.hemi * W.hemi,
    envD: Math.min(0.92, T.envD * (o && !n ? 1.7 : 1)),
    sunIn: T.sunIn * (n ? 1 : 1 - o * 0.45),
    // bino ichida chiroq yoniq: tashqarida bulut bo'lsa ham xona qorong'i bo'lib qolmaydi
    hemiIn: T.hemiIn * (o && !n ? 1.9 : 1),
    envIn: T.envIn * (o && !n ? 1.55 : 1),
    expIn: T.expIn * (o && !n ? 1.12 : 1),
    exposure: T.exposure * (o && !n ? 1.2 : 1),
    fog: o ? mixHex(T.fog, col, n ? 0.75 : 0.85) : T.fog,
    fogK: W.fogK,
    night: Math.max(T.night, W.lamps),
    wet: W.wet,
    snow: W.snow,
    rain: W.rain,
    flakes: W.flakes,
  };
}

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    // Grafika sifati: foydalanuvchi tanlamagan bo'lsa — qurilmaga qarab avtomatik (telefon va kuchsiz kompyuterda yengilroq)
    const saved = localStorage.getItem('uys-quality');
    const gpu = probeGpu();
    this.gpu = gpu.name;
    this.autoQuality = !saved;
    this.quality = saved || (IS_MOBILE || gpu.tier === 0 ? 'low' : LOW_SPEC || gpu.tier === 1 ? 'medium' : 'high');
    // tez rejimda sahna to'g'ridan-to'g'ri ekranga chiziladi — chekkalarni kanvasning o'zi silliqlaydi
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.quality === 'low', powerPreference: 'high-performance', stencil: false });
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.toneMapping = THREE.CustomToneMapping;
    this.renderer.toneMappingExposure = 0.6;
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV; // saytda shader tekshiruvi kutib turmaydi
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    setAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));

    this.scene = new THREE.Scene();
    this.scene.updateMatrixWorld = function (force) {
      skipHidden = true;
      umw.call(this, force);
      skipHidden = false;
    };
    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 4000);
    this.camera.position.set(-160, 120, 230);

    this.timer = new THREE.Timer();
    this.updaters = new Set();
    this.snapQueue = [];
    this.resScale = IS_MOBILE ? 0.8 : 1; // dinamik aniqlik (1 — to'liq); telefon o'rtachadan boshlab, kuchi yetsa ko'taradi
    this.detail = 1; // ko'rinish masofalariga ko'paytuvchi: protsessor ulgurmasa kamayadi (world.js)
    this._p = { f: [], w: 0, t: 0, good: 0, wait: 4, cap: 0, miss: 0, last: null, base: null };
    this._bootT = performance.now();
    this._fc = 0;
    this.timeOfDay = 'golden';
    this.weather = 'clear';
    this.mirrorY = 0.02; // ho'l yo'ldagi aks tekisligi — o'yinchi turgan yer sathi (world.js)
    this.fogK = 1;
    this.interiorMode = false;

    this._setupSky();
    this._setupLights();
    this._setupComposer();
    this.mirror = new WetMirror(this);
    this.precip = new Precip(this, IS_MOBILE || this.quality === 'low');
    this.setTime('golden', true);

    window.addEventListener('resize', () => this.resize());
    setTimeout(() => dispatchEvent(new CustomEvent('uys-quality', { detail: this.quality })), 0); // menyudagi tugma
    this.renderer.setAnimationLoop(() => this._frame());
  }

  _setupSky() {
    this.sky = new Sky();
    this.sky.scale.setScalar(9000);
    this.sky.material.uniforms.showSunDisc.value = 1;
    this.scene.add(this.sky);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envScene = new THREE.Scene();
    this.envSky = new Sky();
    this.envSky.scale.setScalar(9000);
    this.envSky.material.uniforms.showSunDisc.value = 0;
    this.envScene.add(this.envSky);
    patchSky(this.sky);
    patchSky(this.envSky);
    // yer aksi (atrof-muhit yorug'ligi pastdan ham kelishi uchun)
    const ground = new THREE.Mesh(new THREE.CircleGeometry(4000, 32), new THREE.MeshBasicMaterial({ color: 0x5b5a4e }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -5;
    this.envGround = ground;
    this.envScene.add(ground);
    this.scene.fog = new THREE.FogExp2(0xc4b4a6, 0.00085);
  }

  _setupLights() {
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.radius = 1.6;
    this.sun.shadow.camera.near = 1;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xdde6f0, 0x75654f, 0.4);
    this.scene.add(this.hemi);
    this.shadowFocus = new THREE.Vector3();
    this.shadowExtent = 120;
    this._applyShadowQuality();
  }

  _applyShadowQuality() {
    // tez rejimda soyalar har ikkinchi kadrda yangilanadi (ko'zga sezilmaydi, videokartaga yengil)
    this.renderer.shadowMap.autoUpdate = this.quality !== 'low';
    this.renderer.shadowMap.needsUpdate = true;
    this.lowPower = this.quality === 'low';
    // tez rejimda shisha panellarning orqa fon xiralashuvi (backdrop-filter) o'chadi — telefonda har kadr qimmat
    document.documentElement.classList.toggle('lowfx', this.lowPower);
    const size = this.quality === 'low' ? 1024 : this.quality === 'medium' ? 2048 : 4096;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
  }

  _setupComposer() {
    const w = window.innerWidth,
      h = window.innerHeight;
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.gtao = new CleanGTAOPass(this.scene, this.camera, w, h);
    this.gtao.output = GTAOPass.OUTPUT.Default;
    this.gtao.blendIntensity = 0.9;
    this.gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 12 });
    this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    this.composer.addPass(this.gtao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.32, 0.55, 1.6);
    // juda yorqin nuqtalar (quyoshning suvdagi aksi) butun ekranni oqartirib yubormasin
    this.bloom.materialHighPassFilter.fragmentShader = this.bloom.materialHighPassFilter.fragmentShader.replace(
      'float v = luminance( texel.xyz );',
      // rangli neon va qizil stop-chiroqlar ham porlasin (ularning "yorqinligi" oqnikidan past hisoblanadi)
      'float v = max( luminance( texel.xyz ), 0.8 * max( texel.r, max( texel.g, texel.b ) ) );\n\t\t\ttexel.rgb *= min( 1.0, 7.0 / max( v, 1e-4 ) );'
    );
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.smaa = new SMAAPass();
    this.composer.addPass(this.smaa);
    this._applyPostQuality();
  }

  _applyPostQuality() {
    const q = this.quality;
    this.gtao.enabled = q === 'high' && this.interiorMode;
    this.bloom.enabled = q !== 'low';
    this.smaa.enabled = q !== 'low';
    this.resize();
  }

  /** Shu oyna o'lchami va sifatda eng yuqori aniqlik */
  _maxPR() {
    const [cap, pix] = RES[this.quality];
    return Math.min(window.devicePixelRatio || 1, cap, Math.max(0.8, Math.sqrt(pix / Math.max(1, window.innerWidth * window.innerHeight))));
  }
  get minScale() {
    return Math.min(1, MIN_PR / this.basePR);
  }

  /** save=false — o'yin o'zi pasaytirganda (foydalanuvchi tanlovi sifatida saqlanmaydi) */
  setQuality(q, save = true) {
    const path = (this.quality === 'low') !== (q === 'low'); // chizish yo'li o'zgardi — shaderlar boshqatdan kerak
    this.quality = q;
    if (save) {
      localStorage.setItem('uys-quality', q);
      this.autoQuality = false;
      this.resScale = this.detail = 1;
      this.mirror.off = false;
      this.mirror.scale = 0.5;
      Object.assign(this._p, { good: 0, wait: 4, cap: 0, miss: 0, last: null });
    }
    if (path) this.rewarm?.();
    this._applyShadowQuality();
    this._applyPostQuality();
    dispatchEvent(new CustomEvent('uys-quality', { detail: q }));
  }

  _setScale(s) {
    const v = Math.round(THREE.MathUtils.clamp(s, this.minScale, 1) * 100) / 100;
    if (v === this.resScale) return;
    this.resScale = v;
    this.resize();
  }

  /**
   * O'yin qotmasin: 60 kadrga yetmasa, nimaga yetmayotganiga qarab yuk kamayadi — videokarta ulgurmasa ekran aniqligi,
   * protsessor ulgurmasa ko'rinish masofalari (detail). Kuch ortib qolsa — asta qaytadi. raw — kadrlar oralig'i,
   * work — shundan protsessor ishlagani (s).
   */
  _perf(raw, work) {
    const P = this._p;
    if (raw > 0.25 || document.hidden) {
      P.f.length = P.w = P.t = 0; // oyna yashirin edi yoki bir martalik to'xtash
      return;
    }
    P.f.push(raw);
    P.w += work;
    P.t += raw;
    if (P.t < 1.5) return;
    const n = P.f.length,
      m = Math.ceil(n * 0.92); // yakka tutilishlar hisobga olinmaydi
    P.f.sort((a, b) => a - b);
    let ft = 0;
    for (let i = 0; i < m; i++) ft += P.f[i] / m;
    const cpu = P.w / n;
    P.f.length = P.w = P.t = 0;
    this.fps = 1 / ft;
    this.cpu = cpu;
    if (performance.now() - this._bootT < 9000 || this.warming) return;
    const goal = P.cap ? P.cap * 1.12 : 1 / 51;
    if (ft > goal) {
      P.good = 0;
      // avval ho'l yo'ldagi aks yengillashadi: past aniqlik, keyin umuman o'chadi
      if (WX.wxMirrorOn.value && !this.mirror.off) {
        if (this.mirror.scale > 0.3) this.mirror.scale = 0.3;
        else this.mirror.off = true;
        return;
      }
      if (P.up) P.wait = Math.min(120, P.wait * 2); // ko'targan edik — ulgurmadi, endi kamroq urinamiz
      P.up = false;
      if (P.last) P.miss = ft > P.last * 0.94 ? P.miss + 1 : 0;
      else P.base = [this.resScale, this.detail];
      // yuk kamaydi-yu, tezlik o'zgarmadi va protsessor bo'sh: ekranning o'zi sekin yangilanadi (batareya tejash, 30 Hz)
      if (P.miss >= 2 && cpu < ft * 0.45) {
        P.cap = ft;
        P.miss = 0;
        P.last = null;
        this.detail = P.base[1];
        this._setScale(P.base[0]);
        return;
      }
      P.last = ft;
      if (cpu > ft * 0.6 && this.detail > MIN_DETAIL) this.detail = Math.max(MIN_DETAIL, this.detail - 0.17);
      else if (this.resScale > this.minScale + 0.01) this._setScale(this.resScale - (ft > 1 / 32 ? 0.16 : 0.1));
      else if (this.detail > MIN_DETAIL) this.detail = Math.max(MIN_DETAIL, this.detail - 0.17);
      else if (this.autoQuality && this.quality !== 'low') {
        this.resScale = this.detail = 1;
        this.setQuality(this.quality === 'high' ? 'medium' : 'low', false);
      }
      return;
    }
    P.last = null;
    P.miss = 0;
    if (P.cap && ft < P.cap * 0.8) P.cap = 0; // ekran yana tezlashdi
    if (ft > (P.cap ? P.cap * 1.05 : 1 / 56)) return;
    P.good += 1.5;
    if (P.good < P.wait || (this.detail >= 1 && this.resScale >= 1)) return;
    P.good = 0;
    P.up = true;
    if (this.detail < 1 && cpu < ft * 0.6) this.detail = Math.min(1, this.detail + 0.17);
    else this._setScale(this.resScale + 0.1);
  }

  /**
   * Shaderlarni oldindan tayyorlash: aks holda yangi narsa (avtobus, metro, do'kon) birinchi marta ko'ringanda o'yin
   * bir lahza qotadi. Guruhma-guruh va kadrlar orasida bajariladi. calm() — hozir ishlasa bo'ladigan payt (va'da)
   */
  async precompile(calm) {
    const R = this.renderer,
      seen = new Set(),
      maps = new Set();
    for (const o of [...this.scene.children]) {
      if (o.isLight || !o.parent) continue;
      let fresh = false;
      o.traverse((m) => {
        for (const q of m.material ? [].concat(m.material) : []) {
          const key = q.uuid + (m.isInstancedMesh ? 'i' : '') + (m.isSkinnedMesh ? 's' : '');
          if (seen.has(key)) continue;
          seen.add(key);
          fresh = true;
          for (const k of ['map', 'normalMap', 'bumpMap', 'roughnessMap', 'emissiveMap', 'alphaMap']) if (q[k]?.image) maps.add(q[k]);
        }
      });
      if (!fresh) continue;
      await calm();
      const old = R.getRenderTarget();
      R.setRenderTarget(this.quality === 'low' ? null : this.composer.renderTarget1); // shader qayerga chizilishiga ham bog'liq
      const job = R.compileAsync(o, this.camera, this.scene);
      R.setRenderTarget(old);
      await job.catch(() => {});
    }
    for (const m of maps) {
      await calm();
      R.initTexture(m); // rasmlar ham oldindan videoxotiraga
    }
  }

  setInteriorMode(on) {
    this.interiorMode = on;
    this.camera.near = on ? 0.05 : 0.5;
    this.camera.far = on ? 2500 : 4000;
    this.camera.updateProjectionMatrix();
    this._applyPostQuality();
    this.bloom.threshold = on ? 2.6 : 1.6;
    this.bloom.strength = on ? 0.16 : 0.32;
    if (this._curTime) this._applyLight();
  }

  /** Yorug'lik kuchi: ko'cha va bino ichi (uy turi yoki `indoor` 0…1 — do'kon/oshxonaga kirib-chiqishda silliq) orasida */
  _applyLight() {
    const t = this._curTime;
    const k = this.interiorMode ? 1 : this.indoor || 0;
    const mix = (a, b) => a + (b - a) * k;
    this.sun.intensity = mix(t.sunI, t.sunIn);
    this.hemi.intensity = mix(t.hemi, t.hemiIn);
    this.scene.environmentIntensity = packEnv(mix(t.env, t.envIn), mix(t.envD, t.envIn));
    this.renderer.toneMappingExposure = mix(t.exposure, t.expIn) * (this.interiorMode ? 0.78 : 1);
    this.sun.color.setHex(t.sun);
    this.hemi.color.setHex(0xdde6f0);
    this.hemi.groundColor.setHex(0x75654f);
    // metro: zinadan tushgan sari kun yorug'i so'nadi, pastda esa shift chiroqlari (tepadan tushadigan nur) yonadi
    const u = this.under || 0;
    if (u) {
      const L = this.lampK || 0;
      const to = (a, b) => a + (b - a) * u;
      this.sun.intensity = L > 0 ? 1.05 * L : this.sun.intensity * (1 - u);
      if (L > 0) this.sun.color.setHex(0xfff0da);
      this.hemi.intensity = to(this.hemi.intensity, 1.1);
      this.hemi.color.lerp(_lampTop, u); // lampalar iliq, pol esa yorug'likni shiftga qaytaradi
      this.hemi.groundColor.lerp(_lampLow, u);
      this.scene.environmentIntensity = packEnv(to(mix(t.env, t.envIn), 0.34), to(mix(t.envD, t.envIn), 0.16));
      this.renderer.toneMappingExposure = to(this.renderer.toneMappingExposure, 0.68);
    }
  }

  /** Metro: k — chuqurlik (0 ko'cha … 1 yer osti), deep — osmon ko'rinmaydigan joy (faqat metro chizilsin: keep ro'yxati) */
  setUnder(k, deep, keep, dt) {
    const L = Math.max(0, Math.min(1, (this.lampK || 0) + (deep ? dt : -dt) / 0.5));
    if (deep !== !!this.only) {
      this.only = deep ? keep : null;
      this.scene.environment = deep ? this._hallEnv() : this._envRT.texture;
    }
    if (k === (this.under || 0) && L === (this.lampK || 0)) return;
    this.under = k;
    this.lampK = k > 0 ? L : 0;
    if (this._curTime) this._applyLight();
  }

  /** Yer osti zalining aksi: iliq devorlar va shiftdagi chiroq chiziqlari (kun vaqtiga bog'liq emas) */
  _hallEnv() {
    if (this._hallRT) return this._hallRT.texture;
    const s = new THREE.Scene();
    const box = (w, h, d, x, y, z, c, k = 1, side = THREE.FrontSide) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side }));
      m.position.set(x, y, z);
      s.add(m);
    };
    box(60, 10, 22, 0, 2, 0, 0xcfc8bc, 0.55, THREE.BackSide);
    box(60, 0.1, 22, 0, -2.9, 0, 0x8d8880, 0.5);
    for (const z of [-6, 0, 6]) for (let x = -24; x <= 24; x += 8) box(4.5, 0.2, 0.9, x, 6.6, z, 0xfff0da, 9);
    this._hallRT = this.pmrem.fromScene(s, 0.02);
    return this._hallRT.texture;
  }

  /** Kadrni chizish: metroda shahar (daraxtlar, binolar, osmon) umuman chizilmaydi */
  _draw(dt) {
    const hid = [];
    const only = this.only || this.focus; // metro yoki futbol stadioni
    if (only)
      for (const o of this.scene.children)
        if (o.visible && !o.isLight && !only.has(o)) {
          o.visible = false;
          hid.push(o);
        }
    this.mirror.render();
    if (this.quality === 'low') this.renderer.render(this.scene, this.camera);
    else this.composer.render(dt);
    for (const o of hid) o.visible = true;
  }

  /** Ko'chadagi o'yinchi bino ichiga kirdi/chiqdi — ko'z moslashgandek asta o'zgaradi */
  setIndoor(on, dt) {
    const v = this.indoor || 0,
      to = on ? 1 : 0;
    if (v === to) return;
    this.indoor = Math.abs(to - v) < 0.01 ? to : v + (to - v) * Math.min(1, dt * 2.2);
    if (this._curTime) this._applyLight();
  }

  setTime(name, immediate = false) {
    this.timeOfDay = TIMES[name] ? name : 'golden';
    this._go(immediate);
  }

  /** clear | cloudy | rain | snow */
  setWeather(name, immediate = false) {
    this.weather = WEATHERS[name] ? name : 'clear';
    this._go(immediate);
  }

  /** Tanlangan kun vaqti va ob-havoga silliq o'tish */
  _go(immediate) {
    if (this.focus) return; // futbol stadionida yorug'lik boshqa - o'yindan keyin qo'llanadi
    const to = mergeWeather(this.timeOfDay, this.weather);
    const from = { ...(this._curTime || to) };
    const id = (this._goId = (this._goId || 0) + 1);
    if (immediate) {
      this._applyTime(to);
      return;
    }
    const start = performance.now(),
      dur = 1900;
    const step = () => {
      if (id !== this._goId) return; // yangi tanlov — eskisi to'xtaydi
      const k = Math.min(1, (performance.now() - start) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const mixT = {};
      for (const key of Object.keys(to)) {
        if (COLORS.has(key)) mixT[key] = new THREE.Color(from[key]).lerp(new THREE.Color(to[key]), e).getHex();
        else mixT[key] = from[key] + (to[key] - from[key]) * e;
      }
      this._applyTime(mixT);
      if (k < 1) requestAnimationFrame(step);
    };
    step();
  }

  _applyTime(t) {
    this._curTime = t;
    const phi = THREE.MathUtils.degToRad(90 - t.elevation);
    const theta = THREE.MathUtils.degToRad(t.azimuth);
    this.sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
    for (const s of [this.sky, this.envSky]) {
      const u = s.material.uniforms;
      u.turbidity.value = t.turbidity;
      u.rayleigh.value = t.rayleigh;
      u.mieCoefficient.value = t.mie;
      u.mieDirectionalG.value = t.g;
      u.sunPosition.value.copy(this.sunDir);
      u.cloudCoverage.value = t.clouds;
      u.wxOver.value = t.over;
      u.wxOverCol.value.setHex(t.overCol);
      u.wxHor.value.setHex(t.fog);
      u.wxStar.value = t.star;
      u.wxGlow.value.setHex(t.glow);
    }
    // Kechasi oy yorug'ligi: yo'nalishni yuqoriga ko'taramiz
    const lightDir = this.sunDir.clone();
    if (lightDir.y < 0.25) lightDir.y = 0.25 + (0.25 - lightDir.y) * 1.5;
    this.lightDir = lightDir.normalize();
    this._applyLight();
    this.scene.fog.color.setHex(t.fog);
    this.fogK = t.fogK;
    WX.wxWet.value = t.wet;
    WX.wxSnow.value = t.snow;
    WX.wxRain.value = t.rain;
    this.envGround.material.color.setHex(t.night > 0.6 ? 0x111318 : 0x5b5a4e);
    setNightFactor(t.night);
    this.nightFactor = t.night;
    this.envIntensity = t.envIn;
    setInteriorEnv(t.envIn * (this.interiorMode ? 1.1 : 1));
    // atrof-muhit xaritasini yangilash (PMREM)
    if (this._envRT) this._envRT.dispose();
    this._envRT = this.pmrem.fromScene(this.envScene, 0.02);
    if (!this.only) this.scene.environment = this._envRT.texture;
    for (const fn of this.updaters) fn.onTime?.(t);
  }

  /** Soya kamerasini kerakli joyga markazlashtirish */
  focusShadows(point, extent) {
    this.shadowFocus.copy(point);
    this.shadowExtent = extent;
  }

  _updateShadowCamera() {
    const e = this.shadowExtent;
    const cam = this.sun.shadow.camera;
    const f = this.shadowFocus;
    // texel bo'yicha "snap" — soyalar titramasligi uchun
    // (yorug'lik kamerasining o'ng/tepa o'qlari bo'yicha — yer o'qlari bo'yicha yaxlitlansa, soya cheti qimirlab turadi)
    const texel = (e * 2) / this.sun.shadow.mapSize.x;
    const dir = this.lampK > 0 ? UNDER_DIR : this.lightDir; // metroda nur shiftdan tushadi
    const rt = _rt.set(0, 1, 0).cross(dir).normalize();
    const up = _up.crossVectors(dir, rt);
    const a = f.dot(rt),
      b = f.dot(up);
    const t = this.sun.target.position.copy(f);
    t.addScaledVector(rt, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b);
    this.sun.position.copy(t).addScaledVector(dir, 400);
    if (cam.right !== e || this._shTexel !== texel) {
      this._shTexel = texel;
      // siljish (bias) metrda hisoblanadi: ilgari u 36 sm edi — soya oyoqdan uzilib, narsalar havoda turgandek ko'rinardi
      cam.far = 440 + e * 1.3;
      this.sun.shadow.bias = -(0.012 + texel * 0.6) / cam.far;
      this.sun.shadow.normalBias = 0.012 + texel * 0.7;
      cam.left = -e;
      cam.right = e;
      cam.top = e;
      cam.bottom = -e;
      cam.updateProjectionMatrix();
    }
  }

  /** Sahnadan surat olish (kartochkalar uchun). setup(camera) kamerani joylashtiradi. */
  snapshot(setup, w = 480, h = 320) {
    return new Promise((resolve) => this.snapQueue.push({ setup, w, h, resolve }));
  }

  _snap(job) {
    const cam = this.snapCam || (this.snapCam = new THREE.PerspectiveCamera(38, 1, 0.5, 3000));
    const canvas = this.renderer.domElement;
    cam.aspect = canvas.width / canvas.height;
    job.setup(cam);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    WX.wxMirrorOn.value = 0; // boshqa kameradan olingan suratda aks rasmi mos kelmaydi
    if (this.quality === 'low') this.renderer.render(this.scene, cam);
    else {
      // o'yin bilan bir xil yo'ldan: shaderlar ikkinchi marta tayyorlanmaydi
      const g = this.gtao.enabled;
      this.gtao.enabled = false;
      this.renderPass.camera = cam;
      this.composer.render(0);
      this.renderPass.camera = this.camera;
      this.gtao.enabled = g;
    }
    const out = document.createElement('canvas');
    out.width = job.w;
    out.height = job.h;
    // markazdan kerakli nisbatda kesib olamiz
    const ar = job.w / job.h;
    let sw = canvas.width,
      sh = canvas.width / ar;
    if (sh > canvas.height) {
      sh = canvas.height;
      sw = sh * ar;
    }
    out.getContext('2d').drawImage(canvas, (canvas.width - sw) / 2, (canvas.height - sh) / 2, sw, sh, 0, 0, job.w, job.h);
    job.resolve(out.toDataURL('image/jpeg', 0.82));
  }

  add(fn) {
    this.updaters.add(fn);
    return () => this.updaters.delete(fn);
  }

  resize() {
    const w = window.innerWidth,
      h = window.innerHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.basePR = this._maxPR();
    const pr = this.basePR * this.resScale;
    this.renderer.setDrawingBufferSize(w, h, pr);
    if (this.quality === 'low') return; // tez rejimda post-processing yo'q — xotirasi ham kerak emas
    this.composer._pixelRatio = pr;
    this.composer.setSize(w, h);
  }

  _frame() {
    this.timer.update();
    const raw = this.timer.getDelta();
    const dt = Math.min(raw, 0.05);
    const t = this.timer.getElapsed();
    this._perf(raw, this._work || 0);
    const t0 = performance.now();
    if (this.lowPower) this.renderer.shadowMap.needsUpdate = (this._fc++ & 1) === 0;
    this.sky.material.uniforms.time.value = t;
    animateMaterials(t);
    syncTwins();
    for (const fn of this.updaters) (fn.update || fn)(dt, t);
    this._updateShadowCamera();
    if (!window.innerWidth || !window.innerHeight) return;
    // uy kartochkalari uchun suratlar: har biri — ortiqcha bitta kadr. Menyuda siyrakroq, o'yin ichida esa (ro'yxat
    // ko'rinmaydi) umuman olinmaydi — menyuga qaytganda davom etadi
    if (this.snapQueue.length && !this.under && !this.snapBusy && (this._sc = (this._sc || 0) + 1) % (this.lowPower ? 6 : 3) === 0) this._snap(this.snapQueue.shift());
    this._draw(dt);
    this._work = (performance.now() - t0) / 1000;
  }
}
