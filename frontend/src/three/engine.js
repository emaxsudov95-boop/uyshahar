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
import { setNightFactor, setInteriorEnv, animateMaterials } from './materials.js';
import { IS_MOBILE, LOW_SPEC, gpuTier } from '../device.js';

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

const _rt = new THREE.Vector3();
const _up = new THREE.Vector3();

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
  day: { elevation: 43, azimuth: 150, turbidity: 3.2, rayleigh: 1.1, mie: 0.004, g: 0.8, exposure: 0.66, sun: 0xffeed6, sunI: 4.8, hemi: 0.5, night: 0, env: 0.62, envD: 0.3, fog: 0xb9cad8, clouds: 0.38, sunIn: 3.2, hemiIn: 0.45, envIn: 0.55, expIn: 0.62 },
  golden: { elevation: 9, azimuth: 235, turbidity: 6, rayleigh: 2.2, mie: 0.006, g: 0.86, exposure: 0.6, sun: 0xffbd7e, sunI: 4.2, hemi: 0.85, night: 0.25, env: 0.8, envD: 0.62, fog: 0xc4b4a6, clouds: 0.4, sunIn: 3.0, hemiIn: 0.35, envIn: 0.65, expIn: 0.5 },
  night: { elevation: -3.5, azimuth: 250, turbidity: 2, rayleigh: 3, mie: 0.004, g: 0.8, exposure: 1.45, sun: 0x9fb4ff, sunI: 0.5, hemi: 0.3, night: 1, env: 0.8, envD: 0.8, fog: 0x1b2433, clouds: 0.25, sunIn: 0.45, hemiIn: 0.26, envIn: 0.9, expIn: 1.45 },
};

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.toneMapping = THREE.CustomToneMapping;
    this.renderer.toneMappingExposure = 0.6;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    setAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 4000);
    this.camera.position.set(-160, 120, 230);

    this.timer = new THREE.Timer();
    this.updaters = new Set();
    this.snapQueue = [];
    // Grafika sifati: foydalanuvchi tanlamagan bo'lsa — qurilmaga qarab avtomatik (telefon va kuchsiz
    // kompyuterda yengilroq). Kadr tezligi tushib ketsa, o'yin o'zi ekran aniqligini pasaytiradi (_perf).
    const saved = localStorage.getItem('uys-quality');
    const gpu = gpuTier(this.renderer.getContext());
    this.gpu = gpu.name;
    this.autoQuality = !saved;
    this.quality = saved || (IS_MOBILE || gpu.tier === 0 ? 'low' : LOW_SPEC || gpu.tier === 1 ? 'medium' : 'high');
    this.resScale = 1; // dinamik aniqlik (1 — to'liq)
    this.minScale = IS_MOBILE ? 0.5 : 0.6;
    this._bootT = performance.now();
    this._fc = 0;
    this.timeOfDay = 'golden';
    this.interiorMode = false;

    this._setupSky();
    this._setupLights();
    this._setupComposer();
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
      'float v = luminance( texel.xyz );\n\t\t\ttexel.rgb *= min( 1.0, 7.0 / max( v, 1e-4 ) );'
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
    const pr = q === 'low' ? Math.min(window.devicePixelRatio, 1) : Math.min(window.devicePixelRatio, q === 'high' ? 1.5 : 1.25);
    this.basePR = pr;
    this.renderer.setPixelRatio(pr * (this.resScale || 1));
    this.resize();
  }

  /** save=false — o'yin o'zi pasaytirganda (foydalanuvchi tanlovi sifatida saqlanmaydi) */
  setQuality(q, save = true) {
    this.quality = q;
    if (save) {
      localStorage.setItem('uys-quality', q);
      this.autoQuality = false;
      this.resScale = 1;
    }
    this._applyShadowQuality();
    this._applyPostQuality();
    dispatchEvent(new CustomEvent('uys-quality', { detail: q }));
  }

  _setScale(s) {
    const v = Math.round(THREE.MathUtils.clamp(s, this.minScale, 1) * 100) / 100;
    if (v === this.resScale) return;
    this.resScale = v;
    this.renderer.setPixelRatio(this.basePR * v);
    this.resize();
  }

  /** Kadr tezligini kuzatish: sekinlashsa — aniqlik (keyin kerak bo'lsa sifat) pasayadi, tezlashsa — qaytadi */
  _perf(raw) {
    if (raw > 0.25 || document.hidden) return; // oyna yashirin edi yoki bir martalik to'xtash
    this._ft = this._ft ? this._ft * 0.94 + raw * 0.06 : raw;
    this._perfT = (this._perfT || 0) + raw;
    if (this._perfT < 1.5 || performance.now() - this._bootT < 8000) return;
    this._perfT = 0;
    const ft = this._ft;
    if (ft > 1 / 27) {
      if (this.resScale > this.minScale) this._setScale(this.resScale - 0.1);
      else if (this.autoQuality && this.quality !== 'low') this.setQuality(this.quality === 'high' ? 'medium' : 'low', false);
    } else if (ft < 1 / 52 && this.resScale < 1) this._setScale(this.resScale + 0.05);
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
    const from = { ...(this._curTime || TIMES[name]) };
    const to = TIMES[name];
    this.timeOfDay = name;
    if (immediate) {
      this._applyTime(to);
      return;
    }
    const start = performance.now(),
      dur = 1600;
    const step = () => {
      const k = Math.min(1, (performance.now() - start) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const mixT = {};
      for (const key of Object.keys(to)) {
        if (['sun', 'fog'].includes(key)) mixT[key] = new THREE.Color(from[key]).lerp(new THREE.Color(to[key]), e).getHex();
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
    }
    // Kechasi oy yorug'ligi: yo'nalishni yuqoriga ko'taramiz
    const lightDir = this.sunDir.clone();
    if (lightDir.y < 0.25) lightDir.y = 0.25 + (0.25 - lightDir.y) * 1.5;
    this.lightDir = lightDir.normalize();
    this.sun.color.setHex(t.sun);
    this._applyLight();
    this.scene.fog.color.setHex(t.fog);
    this.envGround.material.color.setHex(t.night > 0.6 ? 0x111318 : 0x5b5a4e);
    setNightFactor(t.night);
    this.nightFactor = t.night;
    this.envIntensity = t.envIn;
    setInteriorEnv(t.envIn * (this.interiorMode ? 1.1 : 1));
    // atrof-muhit xaritasini yangilash (PMREM)
    if (this._envRT) this._envRT.dispose();
    this._envRT = this.pmrem.fromScene(this.envScene, 0.02);
    this.scene.environment = this._envRT.texture;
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
    const rt = _rt.set(0, 1, 0).cross(this.lightDir).normalize();
    const up = _up.crossVectors(this.lightDir, rt);
    const a = f.dot(rt),
      b = f.dot(up);
    const t = this.sun.target.position.copy(f);
    t.addScaledVector(rt, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b);
    this.sun.position.copy(t).addScaledVector(this.lightDir, 400);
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
    this.renderer.render(this.scene, cam);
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
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
  }

  _frame() {
    this.timer.update();
    const raw = this.timer.getDelta();
    const dt = Math.min(raw, 0.05);
    const t = this.timer.getElapsed();
    this._perf(raw);
    if (this.lowPower) this.renderer.shadowMap.needsUpdate = (this._fc++ & 1) === 0;
    this.sky.material.uniforms.time.value = t;
    animateMaterials(t);
    for (const fn of this.updaters) (fn.update || fn)(dt, t);
    this._updateShadowCamera();
    if (!window.innerWidth || !window.innerHeight) return;
    // uy kartochkalari uchun suratlar: odatda har kadrda bittadan; tez rejimda va ko'cha/uy ichida
    // (ro'yxat ko'rinmaydi) siyrakroq — o'yin silliq qolsin
    if (this.snapQueue.length && (this._sc = (this._sc || 0) + 1) % ((this.lowPower ? 5 : 1) * (this.snapBusy ? 8 : 1)) === 0) this._snap(this.snapQueue.shift());
    if (this.quality === 'low') this.renderer.render(this.scene, this.camera);
    else this.composer.render(dt);
  }
}
