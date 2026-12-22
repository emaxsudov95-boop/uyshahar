// Ob-havo: ochiq, bulutli, yomg'ir, qor.
//  • WX — barcha yer materiallari birga ishlatadigan qiymatlar (ho'llik, qor, tomchi, aks rasmi);
//  • addWeather — yo'l/trotuar/maysa shaderiga ho'l plyonka, ko'lmaklar, tomchi halqalari, qor va aks qo'shadi;
//  • WetMirror — ho'l yo'ldagi haqiqiy aks: neon, derazalar va mashina chiroqlari (o'rtacha va yuqori sifatda);
//  • Precip — yomg'ir tomchilari va qor uchqunlari (kamera atrofidagi quti, harakati videokartada hisoblanadi) va ovozi.
import * as THREE from 'three';

const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
blank.needsUpdate = true;

export const WX = {
  wxWet: { value: 0 }, // 0 — quruq, 1 — ho'l
  wxSnow: { value: 0 }, // 0 — yo'q, 1 — qor qoplagan
  wxRain: { value: 0 }, // yog'ayotgan yomg'ir (ko'lmakdagi halqalar)
  wxT: { value: 0 },
  wxMirror: { value: blank },
  wxMirrorOn: { value: 0 },
  wxPlane: { value: 0.02 }, // aks tekisligi balandligi
  wxRes: { value: new THREE.Vector2(1, 1) }, // 1 / kadr o'lchami
};

/** Kun vaqtiga qo'shiladigan ob-havo sozlamalari (engine.js → mergeWeather) */
export const WEATHERS = {
  clear: { over: null, sun: 1, sunN: 1, hemi: 1, fogK: 1, wet: 0, snow: 0, rain: 0, flakes: 0, lamps: 0 },
  cloudy: { over: 0.975, sun: 0.34, sunN: 0.7, hemi: 1.5, fogK: 1.45, wet: 0, snow: 0, rain: 0, flakes: 0, lamps: 0, day: 0x97a3b0, golden: 0x8f8088, night: 0x111a33 },
  rain: { over: 0.985, sun: 0.2, sunN: 0.45, hemi: 1.9, fogK: 2.3, wet: 1, snow: 0, rain: 1, flakes: 0, lamps: 0.42, day: 0x5f6c7a, golden: 0x574f66, night: 0x1a2342 },
  snow: { over: 0.985, sun: 0.3, sunN: 0.8, hemi: 1.5, fogK: 2.9, wet: 0.12, snow: 1, rain: 0, flakes: 1, lamps: 0.2, day: 0xa7b2bf, golden: 0x9a92a3, night: 0x25305a },
};

const GLSL = `
  uniform float wxWet, wxSnow, wxRain, wxT, wxMirrorOn, wxPlane;
  uniform sampler2D wxMirror;
  uniform vec2 wxRes;
  float wxHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float wxNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wxHash(i), wxHash(i + vec2(1.0, 0.0)), f.x), mix(wxHash(i + vec2(0.0, 1.0)), wxHash(i + vec2(1.0)), f.x), f.y);
  }
  // tomchi tushgan joydan tarqaladigan halqalar
  vec2 wxRipple(vec2 p) {
    vec2 n = vec2(0.0);
    for (int k = 0; k < 2; k++) {
      vec2 q = p * (k == 0 ? 1.7 : 2.9) + float(k) * 13.7, c = floor(q);
      float h = wxHash(c + float(k) * 5.0), a = fract(wxT * (0.9 + h * 0.5) + h * 7.0);
      vec2 d = fract(q) - 0.5 - (vec2(wxHash(c + 3.1), wxHash(c + 7.7)) - 0.5) * 0.4;
      float r = length(d), w = r - a * 0.42;
      n += d / max(r, 1e-3) * sin(w * 60.0) * smoothstep(0.07, 0.0, abs(w)) * (1.0 - a);
    }
    return n;
  }`;

/**
 * Yer materialiga ob-havo. gloss — ho'l bo'lganda qanchalik yaltiraydi (asfalt 1, maysa 0),
 * snow — qor qanchalik yopadi (yo'lda kam: g'ildiraklar eritadi).
 */
export function addWeather(sh, pos = 'mP', gloss = 1, snow = 1) {
  Object.assign(sh.uniforms, WX);
  const G = gloss.toFixed(2),
    S = snow.toFixed(2);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\n' + GLSL)
    .replace(
      '#include <alphamap_fragment>',
      `float wxFilm = wxWet * ${G}, wxPud = 0.0, wxSn = 0.0;
      if (wxWet > 0.01) {
        wxPud = smoothstep(0.5, 0.66, wxNoise(${pos} * 0.21) * 0.62 + wxNoise(${pos} * 0.83 + 4.0) * 0.38) * ${gloss > 0.5 ? '1.0' : '0.0'};
        diffuseColor.rgb *= 1.0 - wxWet * ${(0.28 + gloss * 0.3).toFixed(2)} - wxFilm * wxPud * 0.14;
      }
      if (wxSnow > 0.01) {
        float sN = wxNoise(${pos} * 0.35 + 9.0) * 0.6 + wxNoise(${pos} * 2.1) * 0.4;
        wxSn = wxSnow * smoothstep(1.0 - ${S}, 1.12 - ${S} * 0.72, sN * 0.75 + 0.25);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.78, 0.85) * (0.93 + 0.1 * sN), wxSn);
      }
      #include <alphamap_fragment>`
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, mix(0.36, 0.05, wxPud), wxFilm);
      roughnessFactor = mix(roughnessFactor, 0.82, wxSn);`
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      vec2 wxD = vec2(0.0);
      if (wxFilm > 0.01) {
        normal = normalize(mix(normal, nonPerturbedNormal, wxFilm * (0.45 + 0.55 * wxPud)));
        wxD = (normal - nonPerturbedNormal).xy * 0.055;
        if (wxRain > 0.01 && length(vViewPosition) < 34.0) wxD += wxRipple(${pos}) * wxRain * (0.004 + 0.011 * wxPud);
        normal = normalize(normal + (viewMatrix * vec4(wxD.x, 0.0, wxD.y, 0.0)).xyz * 5.0);
      }`
    )
    .replace(
      '#include <aomap_fragment>',
      `#include <aomap_fragment>
      if (wxFilm > 0.01) {
        vec3 wV = vec3(dot(viewMatrix[0].xyz, -vViewPosition), dot(viewMatrix[1].xyz, -vViewPosition), dot(viewMatrix[2].xyz, -vViewPosition));
        float wF = 0.045 + 0.955 * pow(1.0 - clamp(-wV.y / max(length(wV), 1e-3), 0.0, 1.0), 3.4);
        if (wxMirrorOn > 0.5) {
          float wFit = 1.0 - smoothstep(0.35, 1.6, abs(cameraPosition.y + wV.y - wxPlane));
          vec2 wU = gl_FragCoord.xy * wxRes;
          wU.x = 1.0 - wU.x;
          wU += vec2(wxD.x, wxD.y * 1.6);
          float wJ = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
          float wB = mix(0.034, 0.0035, wxPud);
          vec3 wC = vec3(0.0);
          for (int i = 0; i < 6; i++) {
            float o = (float(i) - 2.5 + wJ) / 2.5;
            wC += texture2D(wxMirror, clamp(wU + vec2(wJ * wB * 0.12, o * wB), 0.002, 0.998)).rgb * (1.0 - 0.45 * abs(o));
          }
          totalEmissiveRadiance += min(wC / 4.38, vec3(2.6)) * wF * wxFilm * mix(0.72, 1.0, wxPud) * wFit;
          reflectedLight.indirectSpecular *= 1.0 - 0.9 * wxFilm * wFit;
        }
        #ifdef WX_LAMPS
        else if (nlK > 0.01 && wV.y < -0.05) {
          // telefon: ko'cha chirog'ining aksi — qaytgan nur chiroq balandligida qayerga borsa, o'sha yerdagi nur xaritasidan
          vec2 wS = wV.xz / -wV.y;
          float wL = 0.0;
          for (int i = 0; i < 3; i++) {
            vec2 o = wS * (4.6 + 1.9 * float(i));
            if (dot(o, o) < 22000.0) wL += smoothstep(0.62, 1.0, texture2D(nlMap, (${pos} + o - nlBox.xy) * nlBox.zw).r);
          }
          totalEmissiveRadiance += vec3(1.0, 0.86, 0.64) * wL * wF * wxFilm * nlK * 1.5;
        }
        #endif
      }`
    );
}

/** Tom, barg, devor usti kabi joylarda faqat yuqoriga qaragan yuzaga qor tushadi */
export function snowTop(m, amount = 1, key = 'snow') {
  const prev = m.onBeforeCompile;
  const own = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null;
  m.onBeforeCompile = function (sh, r) {
    prev?.call(this, sh, r);
    sh.uniforms.wxSnow = WX.wxSnow;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float wxSnow;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (wxSnow > 0.01) {
          float sUp = dot(viewMatrix[1].xyz, nonPerturbedNormal);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.86, 0.92), wxSnow * ${amount.toFixed(2)} * smoothstep(0.25, 0.7, sUp));
        }`
      );
  };
  m.customProgramCacheKey = () => `${own ? own() : ''}|${key}-${amount}`;
  return m;
}

// ───────────────────────── Ho'l yo'ldagi aks ─────────────────────────
const _flip = new THREE.Matrix4().makeScale(-1, 1, 1);
const _refl = new THREE.Matrix4();
const _plane = new THREE.Plane();
const _n = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _q = new THREE.Vector4();
const _c4 = new THREE.Vector4();
const _size = new THREE.Vector2();
const GROUND = /(^|:)(asphalt|lawn|lawnDark|sidewalk|pavers|stoneSlabs|curb|roadLine|sand|soil|seaWater|terrain)$/;

export class WetMirror {
  constructor(engine) {
    this.e = engine;
    this.cam = new THREE.PerspectiveCamera();
    this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false;
    this.scale = 0.5;
    this.off = false; // kuchi yetmasa — engine._perf o'chiradi
    this.skip = [];
    this.scanT = 0;
  }

  /** Aksda ko'rinmaydiganlar: yerning o'zi, mayda shaffof narsalar; o'rtacha sifatda daraxt va odamlar ham */
  _scan() {
    const light = this.e.quality !== 'high';
    this.skip.length = 0;
    for (const o of this.e.scene.children) {
      if (o.isLight) continue;
      if (o.userData.noMirror || (light && /^(trees|people|crowd)$/.test(o.name))) {
        this.skip.push(o);
        continue;
      }
      o.traverse((m) => {
        if (m.isMesh && (GROUND.test(m.material?.name || '') || GROUND.test(m.name) || m.userData.noMirror)) this.skip.push(m);
      });
    }
  }

  get wanted() {
    const e = this.e;
    return !this.off && e.quality !== 'low' && WX.wxWet.value > 0.3 && !e.interiorMode && !e.only && !e.focus && !(e.indoor > 0.6) && e.camera.position.y - e.mirrorY < 24;
  }

  render() {
    const e = this.e;
    if (!this.wanted) {
      WX.wxMirrorOn.value = 0;
      return;
    }
    const R = e.renderer,
      cam = e.camera,
      v = this.cam,
      y = e.mirrorY + 0.012;
    if (performance.now() - this.scanT > 2500) {
      this.scanT = performance.now();
      this._scan();
    }
    R.getDrawingBufferSize(_size);
    const k = this.scale * (e.quality === 'high' ? 1 : 0.7);
    const w = Math.max(64, Math.round(_size.x * k)),
      h = Math.max(64, Math.round(_size.y * k));
    if (!this.rt) this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: false });
    else if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    // kamera tekislikka nisbatan aks ettiriladi (x ham ag'dariladi — uchburchaklar teskari bo'lib qolmasin)
    _refl.set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1);
    cam.updateMatrixWorld();
    v.matrixWorld.copy(_refl).multiply(cam.matrixWorld).multiply(_flip);
    v.matrixWorldInverse.copy(v.matrixWorld).invert();
    v.projectionMatrix.copy(cam.projectionMatrix);
    v.projectionMatrix.elements[8] *= -1; // kadr markazi yonga surilgan bo'lsa (ochiq panel) — aksda ham mos tushsin
    v.near = cam.near;
    v.far = cam.far;
    v.layers.mask = cam.layers.mask;
    // yer ostidagi narsalar aksga tushmasin: yaqin kesish tekisligi — yerning o'zi (Lengyel usuli)
    _plane.setFromNormalAndCoplanarPoint(_n, _p.set(0, y, 0)).applyMatrix4(v.matrixWorldInverse);
    _c4.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const P = v.projectionMatrix.elements;
    _q.set((Math.sign(_c4.x) + P[8]) / P[0], (Math.sign(_c4.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    _c4.multiplyScalar(2 / _c4.dot(_q));
    P[2] = _c4.x;
    P[6] = _c4.y;
    P[10] = _c4.z + 1 - 0.002;
    P[14] = _c4.w;
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert();

    WX.wxMirror.value = blank;
    WX.wxMirrorOn.value = 0;
    const hid = [];
    for (const o of this.skip)
      if (o.visible) {
        o.visible = false;
        hid.push(o);
      }
    const sm = R.shadowMap,
      auto = sm.autoUpdate,
      need = sm.needsUpdate,
      old = R.getRenderTarget();
    sm.autoUpdate = sm.needsUpdate = false;
    R.setRenderTarget(this.rt);
    R.clear();
    R.render(e.scene, v);
    R.setRenderTarget(old);
    sm.autoUpdate = auto;
    sm.needsUpdate = need;
    for (const o of hid) o.visible = true;
    WX.wxMirror.value = this.rt.texture;
    WX.wxMirrorOn.value = 1;
    WX.wxPlane.value = e.mirrorY;
    WX.wxRes.value.set(1 / _size.x, 1 / _size.y);
  }
}

// ───────────────────────── Yomg'ir va qor ─────────────────────────
const BOX = new THREE.Vector3(44, 26, 44);
const SNOW_BOX = new THREE.Vector3(34, 20, 34);

function precipMesh(count, snow) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = count;
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, k: { value: 0 }, box: { value: snow ? SNOW_BOX : BOX }, col: { value: new THREE.Color(1, 1, 1) }, clear: { value: 0 }, wind: { value: new THREE.Vector2(1.6, 0.7) } },
    vertexShader: `
      attribute vec4 seed;
      uniform float t, clear;
      uniform vec3 box;
      uniform vec2 wind;
      varying vec2 vU;
      varying float vA;
      void main() {
        vec3 p = seed.xyz * box;
        ${
          snow
            ? `float sp = 1.1 + seed.w * 0.9;
        p.y -= t * sp;
        p.xz += wind * 0.45 * t + vec2(sin(t * 0.9 + seed.w * 40.0), cos(t * 0.7 + seed.x * 40.0)) * 0.55;`
            : `float sp = 17.0 + seed.w * 6.0;
        p.y -= t * sp;
        p.xz += wind * t;`
        }
        p = mod(p - cameraPosition + box * 0.5, box) - box * 0.5;     // quti kamera bilan birga yuradi
        float d = length(p);
        vec3 c = p + cameraPosition;
        ${
          snow
            ? `float s = 0.018 + seed.w * seed.w * 0.034;
        vec3 rt = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), up = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y);
        c += rt * position.x * s + up * (position.y * 2.0 - 1.0) * s;
        vA = smoothstep(17.0, 9.0, d);`
            : `vec3 dir = normalize(vec3(-wind.x, sp, -wind.y));
        vec3 side = normalize(cross(dir, p + vec3(0.0, 0.001, 0.0)));
        c += dir * position.y * (0.5 + seed.w * 0.5) + side * position.x * (0.0035 + d * 0.0005);
        vA = smoothstep(22.0, 6.0, d) * (0.45 + 0.55 * seed.w);`
        }
        vA *= smoothstep(0.5 + clear, 1.4 + clear * 1.3, d) * step(0.0, c.y + 0.6);
        vU = vec2(position.x, position.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 col;
      uniform float k;
      varying vec2 vU;
      varying float vA;
      void main() {
        float a = ${snow ? 'smoothstep(1.0, 0.25, length(vec2(vU.x, vU.y * 2.0 - 1.0)))' : '(1.0 - abs(vU.x)) * smoothstep(0.0, 0.25, vU.y) * smoothstep(1.0, 0.55, vU.y)'};
        a *= vA * k;
        if (a < 0.004) discard;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 20;
  mesh.userData.noMirror = mesh.userData.noAO = true;
  mesh.name = snow ? 'snowfall' : 'rainfall';
  return mesh;
}

export class Precip {
  constructor(engine, mobile) {
    this.e = engine;
    this.rain = precipMesh(mobile ? 1500 : 5200, false);
    this.snow = precipMesh(mobile ? 1700 : 5600, true);
    engine.scene.add(this.rain, this.snow);
    this.t = 0;
    this.show = 0;
  }

  /** hidden — bino ichi, metro, 3D tur; ride — avtobus/taksi salonida (yaqin tomchilar chizilmaydi) */
  update(dt, hidden, ride, ac, sound) {
    this.t += dt;
    WX.wxT.value = this.t;
    this.show += ((hidden ? 0 : 1) - this.show) * Math.min(1, dt * 5);
    const c = this.e._curTime || {},
      night = this.e.nightFactor || 0;
    for (const [m, k, a, col] of [
      [this.rain, c.rain || 0, 0.5, [0.62, 0.7, 0.86]],
      [this.snow, c.flakes || 0, 0.95, [0.95, 0.97, 1.05]],
    ]) {
      const v = k * this.show;
      m.visible = v > 0.02;
      if (!m.visible) continue;
      const u = m.material.uniforms,
        b = 0.95 - 0.7 * night; // kechasi tomchi va uchqunlar faqat chiroq nurida ko'rinadi — xiraroq
      u.t.value = this.t;
      u.k.value = v * a;
      u.col.value.setRGB(col[0] * b, col[1] * b, col[2] * b);
      u.clear.value = ride ? 5 : 0;
      m.position.copy(this.e.camera.position); // saralash uchun (joyi shaderda hisoblanadi)
    }
    this._sound(ac, sound ? (c.rain || 0) * (hidden ? 0.28 : ride ? 0.5 : 1) : 0);
  }

  /** Yomg'ir shovqini: oq shovqindan ikki qatlam — uzoqdagi past gurullash va yaqindagi mayda shitirlash */
  _sound(ac, v) {
    if (!this.snd) {
      if (v < 0.05 || !ac || ac.state !== 'running') return;
      const len = ac.sampleRate * 3,
        buf = ac.createBuffer(1, len, ac.sampleRate),
        d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      for (let i = 0, n = ac.sampleRate / 4; i < n; i++) d[len - 1 - i] = d[len - 1 - i] * (i / n) + d[Math.floor(n) - i] * (1 - i / n); // halqa choki bilinmasin
      const out = ac.createGain();
      out.gain.value = 0;
      out.connect(ac.destination);
      for (const [type, f, q, g] of [
        ['bandpass', 520, 0.4, 0.5],
        ['highpass', 3800, 0.3, 0.13],
      ]) {
        const s = ac.createBufferSource(),
          flt = ac.createBiquadFilter(),
          gn = ac.createGain();
        s.buffer = buf;
        s.loop = true;
        s.playbackRate.value = type === 'bandpass' ? 0.8 : 1.1;
        flt.type = type;
        flt.frequency.value = f;
        flt.Q.value = q;
        gn.gain.value = g;
        s.connect(flt).connect(gn).connect(out);
        s.start(0, Math.random());
      }
      this.snd = { ac, out };
    }
    if (Math.abs(v - (this.vol ?? -1)) < 0.01) return;
    this.vol = v;
    this.snd.out.gain.setTargetAtTime(v * 0.17, this.snd.ac.currentTime, 0.5);
  }
}

/** Osmon shaderi: bulut qoplami, tungi yulduzlar va shahar ustidagi yog'du */
export function patchSky(sky) {
  const m = sky.material;
  Object.assign(m.uniforms, { wxOver: { value: 0 }, wxOverCol: { value: new THREE.Color() }, wxHor: { value: new THREE.Color() }, wxStar: { value: 0 }, wxGlow: { value: new THREE.Color(0) } });
  m.fragmentShader = m.fragmentShader
    .replace('void main() {', 'uniform float wxOver, wxStar;\nuniform vec3 wxOverCol, wxHor, wxGlow;\nvoid main() {')
    .replace(
      'gl_FragColor = vec4( texColor, 1.0 );',
      `float wy = max( direction.y, 0.0 );
      if ( wxStar > 0.01 && direction.y > 0.02 ) {
        vec3 sp = direction * 210.0, sc = floor( sp );
        float sh = fract( sin( dot( sc, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 );
        texColor += vec3( 0.8, 0.88, 1.0 ) * step( 0.9965, sh ) * smoothstep( 0.42, 0.05, length( fract( sp ) - 0.5 ) ) * wxStar * smoothstep( 0.02, 0.3, direction.y ) * ( 0.5 + 0.5 * sin( time * 1.7 + sh * 900.0 ) );
      }
      if ( wxOver > 0.005 ) {
        float cl = fbm( direction.xz / ( wy + 0.16 ) * 1.25 + time * 0.011, 0.0 );
        vec3 oc = wxOverCol * ( 1.0 + 0.46 * cl );
        oc = mix( wxHor, oc, smoothstep( 0.0, 0.3, wy ) );
        texColor = mix( texColor, max( oc, vec3( 0.0 ) ), wxOver );
      }
      texColor += wxGlow * exp( -wy * 6.5 );
      gl_FragColor = vec4( texColor, 1.0 );`
    );
}
