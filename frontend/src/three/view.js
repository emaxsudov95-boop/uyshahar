// Kamera nimani ko'ryapti: minglab daraxt, mashina va detallardan faqat ekranga tushadiganlari chizilishi uchun.
import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _d = new THREE.Vector3();

export class View {
  constructor() {
    this.frustum = new THREE.Frustum();
    this.pos = new THREE.Vector3();
    this.dir = new THREE.Vector3(0, 0, -1);
    this.planes = this.frustum.planes;
    this.k = 1; // ko'rinish masofasiga ko'paytuvchi (engine.detail)
  }

  /** Har kadr boshida (kamera joylashgach) */
  update(camera) {
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.pos.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(this.dir);
    this.key = camera.projectionMatrix.elements[0] * 1000 + camera.projectionMatrix.elements[5] + camera.projectionMatrix.elements[8] * 77;
  }

  /** Markazi (x, y, z), radiusi r bo'lgan narsa ekranga tushadimi */
  sees(x, y, z, r) {
    for (let i = 0; i < 6; i++) {
      const p = this.planes[i];
      if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < -r) return false;
    }
    return true;
  }

  /** Odam (oyog'i x, y, z) chiziladimi: yonidagisi har doim (soyasi ko'rinib turadi), uzoqdagisi — faqat ekranda bo'lsa */
  person(x, y, z, far) {
    const d = Math.hypot(x - this.pos.x, y - this.pos.y, z - this.pos.z);
    if (d > far * this.k) return false;
    return d < 12 || this.sees(x, y + 1, z, 1.6 + d * 0.05);
  }

  /** Oxirgi saralashdan beri kamera sezilarli siljidi yoki burildimi (st — oldingi holat, shu yerda yangilanadi) */
  moved(st, dist = 3, cos = 0.9976) {
    if (st.key === this.key && st.pos && st.pos.distanceToSquared(this.pos) < dist * dist && st.dir.dot(this.dir) > cos) return false;
    st.key = this.key;
    (st.pos ||= new THREE.Vector3()).copy(this.pos);
    (st.dir ||= new THREE.Vector3()).copy(this.dir);
    return true;
  }
}

/** InstancedMesh'ning faqat ishlatilgan qismini videokartaga yuborish (butun bufer emas) */
export function flushInstances(im, n) {
  im.count = Math.min(n, im.instanceMatrix.count);
  im.visible = im.count > 0;
  if (!im.count) return;
  for (const [a, k] of [[im.instanceMatrix, 16], [im.instanceColor, 3]]) {
    if (!a) continue;
    a.clearUpdateRanges();
    a.addUpdateRange(0, im.count * k);
    a.needsUpdate = true;
  }
}

/** Do'kon ichidagi narsalar (butunlay devorlar ichida turgan mesh'lar) ko'chadan far metrdan narida chizilmaydi */
export function innerFar(shop, far) {
  for (const o of shop.group.children) {
    if (!o.isMesh || !o.userData.b) continue;
    o.geometry.computeBoundingBox();
    const { min: a, max: b } = o.geometry.boundingBox;
    if ([[a.x, a.z], [b.x, a.z], [a.x, b.z], [b.x, b.z]].every((p) => shop.inside(p[0], p[1]))) o.userData.far = Math.min(o.userData.far || 1e9, far);
  }
}

// ─────────── mayda detallar: uzoqda chizilmaydi ───────────
/** Guruhlardagi masofaga bog'liq mesh'lar (Builder ularga userData.far qo'yadi) */
export class DetailLod {
  constructor() {
    this.list = [];
    this.i = 0;
    this.seen = new WeakSet();
  }

  add(...groups) {
    for (const g of groups) {
      g?.traverse((o) => {
        if (!o.isMesh || !o.userData.far || this.seen.has(o)) return;
        this.seen.add(o);
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        this.list.push({ o, c: o.geometry.boundingSphere.center, r: o.geometry.boundingSphere.radius, far: o.userData.far, mask: o.layers.mask || 1, on: true });
      });
    }
  }

  /** O'chirilgan (sahnadan olib tashlangan) mesh'larni ro'yxatdan chiqarish */
  prune(scene) {
    this.list = this.list.filter((it) => {
      let p = it.o;
      while (p.parent) p = p.parent;
      return p === scene;
    });
  }

  /** visible emas, layers ishlatiladi: boshqa kodlar visible'ni o'zi boshqaradi. Har kadr ro'yxatning choragi ko'riladi */
  update(cam, k, all = false) {
    const L = this.list,
      n = all ? L.length : Math.ceil(L.length / 4);
    for (let j = 0; j < n; j++) {
      const it = L[(this.i = (this.i + 1) % L.length)];
      const e = it.o.matrixWorld.elements,
        c = it.c;
      _d.set(e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12], e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13], e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14]);
      const d = it.far * k + it.r;
      const on = _d.distanceToSquared(cam) < (it.on ? d * d * 1.06 : d * d); // chegarada miltillamasin
      if (on !== it.on) {
        it.on = on;
        it.o.layers.mask = on ? it.mask : 0;
      }
    }
  }
}
