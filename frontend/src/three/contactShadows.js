// Odamlar oyog'i ostidagi yumshoq "kontakt" soya. Quyosh soyasi uzun va yo'nalishli bo'ladi, lekin odam yerda
// turganini ko'zga aynan oyoq tagidagi qorong'i dog' bildiradi (usiz odam havoda suzayotgandek ko'rinadi).
// Har bir odamga 3 ta dog': tanasi ostida keng va xira, har bir oyog'i ostida kichik va quyuq — oyoq ko'tarilsa,
// uning dog'i xiralashadi. Hammasi bitta InstancedMesh (bitta chizish) — telefonda ham yengil.
import * as THREE from 'three';

const MAX = 420;
const R_NEAR = 26; // shu masofagacha oyoqlar alohida, undan uzoqda faqat umumiy dog'
const R_FAR = 75;
const FOOT_H = 0.1; // tik turganda to'piq suyagining yerdan balandligi
const _l = new THREE.Vector3();
const _r = new THREE.Vector3();
const _up = new THREE.Vector3();
const _m = new THREE.Matrix4();

const visibleUp = (o) => {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
};

export class ContactShadows {
  constructor() {
    const geo = new THREE.PlaneGeometry(2, 2);
    geo.rotateX(-Math.PI / 2);
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
    this.k.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aK', this.k);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader: `
        attribute float aK;
        varying vec2 vP;
        varying float vK;
        void main() {
          vP = position.xz;
          vK = aK;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec2 vP;
        varying float vK;
        void main() {
          float f = max(0.0, 1.0 - dot(vP, vP));
          gl_FragColor = vec4(0.0, 0.0, 0.0, vK * f * f);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.name = 'contact-shadows';
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    this.n = 0;
  }

  _put(x, y, z, rx, rz, ry, k) {
    if (this.n >= MAX || k < 0.02) return;
    const c = Math.cos(ry),
      s = Math.sin(ry);
    _m.set(rx * c, 0, rz * s, x, 0, 1, 0, y, -rx * s, 0, rz * c, z, 0, 0, 0, 1);
    this.mesh.setMatrixAt(this.n, _m);
    this.k.setX(this.n++, k);
  }

  /** avatars — makeAvatar() yaratgan hamma odamlar (piyodalar, do'stlar, ishchilar, plyajdagilar, o'yinchi) */
  update(avatars, cam) {
    this.n = 0;
    for (const av of avatars) {
      const o = av.obj;
      const e = o.matrixWorld.elements;
      let d = Math.hypot(e[12] - cam.x, e[14] - cam.z);
      if (d > R_FAR + 6 || Math.abs(e[13] - cam.y) > 40) continue;
      if (!o.parent || !visibleUp(o)) continue;
      // matrixWorld odatda faqat chizishda yangilanadi, ya'ni bu yerda u o'tgan kadrniki. Tez ketayotgan
      // metro/avtobusdagi odamning dog'i shu sabab ~0.3 m orqada qolib, odam "suzib" turgandek ko'rinardi.
      // Shuning uchun ko'rinadigan odamning (va oyoq suyaklarining) joyini hozir yangilab olamiz.
      if (d < R_NEAR + 2 && av.footL && av.footR) {
        av.footL.updateWorldMatrix(true, false);
        av.footR.updateWorldMatrix(true, false);
      } else o.updateWorldMatrix(true, false);
      d = Math.hypot(e[12] - cam.x, e[14] - cam.z);
      if (d > R_FAR) continue;
      if (_up.setFromMatrixColumn(o.matrixWorld, 1).normalize().y < 0.8) continue; // yotgan odam
      const fade = Math.min(1, (R_FAR - d) / 25);
      const ry = Math.atan2(e[8], e[10]);
      let y = e[13];
      if (d < R_NEAR && av.footL && av.footR) {
        _l.setFromMatrixPosition(av.footL.matrixWorld);
        _r.setFromMatrixPosition(av.footR.matrixWorld);
        const low = Math.min(_l.y, _r.y) - FOOT_H;
        if (low > y + 0.12) y = low; // zinapoya, o'rindiq
        // o'tirgan odam: model ildizi yer ostida — yer sathi oyoq ostidan olinadi
        else if (av.sitW > 0.5) y = low;
        for (const f of [_l, _r]) {
          const lift = Math.max(0, f.y - y - FOOT_H);
          // to'piqdan sal oldinda — tovon va barmoqlar o'rtasi
          this._put(f.x + Math.sin(ry) * 0.06, y + 0.016, f.z + Math.cos(ry) * 0.06, 0.12, 0.21, ry, 0.72 * Math.max(0, 1 - lift * 5));
        }
        this._put((_l.x + _r.x) / 2, y + 0.014, (_l.z + _r.z) / 2, 0.42, 0.5, ry, 0.42);
      } else this._put(e[12], y + 0.016, e[14], 0.42, 0.5, ry, 0.55 * fade);
    }
    this.mesh.count = this.n;
    if (this.n) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.k.needsUpdate = true;
    }
  }
}
