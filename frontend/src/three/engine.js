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

export const TIMES = {
  day: { elevation: 52, azimuth: 150, turbidity: 3.5, rayleigh: 1.2, mie: 0.004, g: 0.8, exposure: 0.62, sun: 0xfff3e2, sunI: 3.2, hemi: 0.45, night: 0, env: 0.55, fog: 0xb9cad8, clouds: 0.35 },
  golden: { elevation: 9, azimuth: 235, turbidity: 6, rayleigh: 2.2, mie: 0.006, g: 0.86, exposure: 0.5, sun: 0xffc48a, sunI: 3.0, hemi: 0.35, night: 0.25, env: 0.65, fog: 0xc4b4a6, clouds: 0.4 },
  night: { elevation: -3.5, azimuth: 250, turbidity: 2, rayleigh: 3, mie: 0.004, g: 0.8, exposure: 1.45, sun: 0x9fb4ff, sunI: 0.45, hemi: 0.26, night: 1, env: 0.9, fog: 0x1b2433, clouds: 0.25 },
};

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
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
    this.quality = localStorage.getItem('uys-quality') || 'high';
    this.timeOfDay = 'golden';
    this.interiorMode = false;

    this._setupSky();
    this._setupLights();
    this._setupComposer();
    this.setTime('golden', true);

    window.addEventListener('resize', () => this.resize());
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
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 900;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xcfe0ff, 0x6b5a45, 0.4);
    this.scene.add(this.hemi);
    this.shadowFocus = new THREE.Vector3();
    this.shadowExtent = 120;
    this._applyShadowQuality();
  }

  _applyShadowQuality() {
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
    this.renderer.setPixelRatio(pr);
    this.resize();
  }

  setQuality(q) {
    this.quality = q;
    localStorage.setItem('uys-quality', q);
    this._applyShadowQuality();
    this._applyPostQuality();
  }

  setInteriorMode(on) {
    this.interiorMode = on;
    this.camera.near = on ? 0.05 : 0.5;
    this.camera.far = on ? 2500 : 4000;
    this.camera.updateProjectionMatrix();
    this._applyPostQuality();
    this.bloom.threshold = on ? 2.6 : 1.6;
    this.bloom.strength = on ? 0.16 : 0.32;
    if (this._curTime) {
      this.scene.environmentIntensity = this._curTime.env * (on ? 1.0 : 1);
      this.renderer.toneMappingExposure = this._curTime.exposure * (on ? 0.78 : 1);
    }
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
    this.renderer.toneMappingExposure = t.exposure * (this.interiorMode ? 0.78 : 1);
    // Kechasi oy yorug'ligi: yo'nalishni yuqoriga ko'taramiz
    const lightDir = this.sunDir.clone();
    if (lightDir.y < 0.25) lightDir.y = 0.25 + (0.25 - lightDir.y) * 1.5;
    this.lightDir = lightDir.normalize();
    this.sun.color.setHex(t.sun);
    this.sun.intensity = t.sunI;
    this.hemi.intensity = t.hemi;
    this.scene.fog.color.setHex(t.fog);
    this.envGround.material.color.setHex(t.night > 0.6 ? 0x111318 : 0x5b5a4e);
    setNightFactor(t.night);
    this.nightFactor = t.night;
    this.envIntensity = t.env;
    setInteriorEnv(t.env * (this.interiorMode ? 1.1 : 1));
    // atrof-muhit xaritasini yangilash (PMREM)
    if (this._envRT) this._envRT.dispose();
    this._envRT = this.pmrem.fromScene(this.envScene, 0.02);
    this.scene.environment = this._envRT.texture;
    this.scene.environmentIntensity = t.env;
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
    const texel = (e * 2) / this.sun.shadow.mapSize.x;
    const fx = Math.round(f.x / texel) * texel,
      fz = Math.round(f.z / texel) * texel;
    this.sun.target.position.set(fx, f.y, fz);
    this.sun.position.set(fx, f.y, fz).addScaledVector(this.lightDir, 400);
    if (cam.right !== e) {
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
    const dt = Math.min(this.timer.getDelta(), 0.05);
    const t = this.timer.getElapsed();
    this.sky.material.uniforms.time.value = t;
    animateMaterials(t);
    for (const fn of this.updaters) (fn.update || fn)(dt, t);
    this._updateShadowCamera();
    if (!window.innerWidth || !window.innerHeight) return;
    if (this.snapQueue.length) this._snap(this.snapQueue.shift());
    if (this.quality === 'low') this.renderer.render(this.scene, this.camera);
    else this.composer.render(dt);
  }
}
