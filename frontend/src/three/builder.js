// Geometriya yig'uvchi: minglab kichik detallarni material bo'yicha bitta mesh'ga birlashtiradi.
// Bu draw call'lar sonini keskin kamaytiradi va katta sahnani tez ishlatadi.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat } from './materials.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

// Dunyo koordinatalari bo'yicha UV (1 birlik = 1 metr): har bir uchburchak o'z normaliga qarab proyeksiyalanadi
function worldUV(geo) {
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 3) {
    _a.fromBufferAttribute(pos, i);
    _b.fromBufferAttribute(pos, i + 1);
    _c.fromBufferAttribute(pos, i + 2);
    const n = _b.clone().sub(_a).cross(_c.clone().sub(_a));
    const ax = Math.abs(n.x),
      ay = Math.abs(n.y),
      az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? _a : k === 1 ? _b : _c;
      let u, w;
      if (ax >= ay && ax >= az) {
        u = n.x > 0 ? -v.z : v.z;
        w = v.y;
      } else if (ay >= az) {
        u = v.x;
        w = n.y > 0 ? -v.z : v.z;
      } else {
        u = n.z > 0 ? v.x : -v.x;
        w = v.y;
      }
      uv[(i + k) * 2] = u;
      uv[(i + k) * 2 + 1] = w;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export class Builder {
  constructor() {
    this.buckets = new Map();
    this.stack = [new THREE.Matrix4()];
  }

  get top() {
    return this.stack[this.stack.length - 1];
  }

  /** Lokal koordinatalar tizimini kiritish (siljish + Y bo'yicha burilish) */
  push(x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = 1, sz = 1) {
    _q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, ry);
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    this.stack.push(this.top.clone().multiply(m));
    return this;
  }

  pop() {
    if (this.stack.length > 1) this.stack.pop();
    return this;
  }

  /**
   * @param {THREE.BufferGeometry} geo
   * @param {string|THREE.Material} key
   * @param {object} o { x,y,z, rx,ry,rz, sx,sy,sz, ownUV }
   */
  add(geo, key, o = {}) {
    const material = mat(key);
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ');
    _q.setFromEuler(_e);
    _m.compose(_p.set(o.x || 0, o.y || 0, o.z || 0), _q, _s.set(o.sx || 1, o.sy || 1, o.sz || 1));
    geo.applyMatrix4(_m);
    geo.applyMatrix4(this.top);
    let g = geo.index ? geo.toNonIndexed() : geo;
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    const ownUV = o.ownUV || material.userData.ownUV;
    if (!ownUV || !g.attributes.uv) worldUV(g);
    g.morphAttributes = {};
    g.clearGroups();
    let bucket = this.buckets.get(material.uuid);
    if (!bucket) {
      bucket = { material, geos: [] };
      this.buckets.set(material.uuid, bucket);
    }
    bucket.geos.push(g);
    if (g !== geo) geo.dispose();
    return this;
  }

  box(key, w, h, d, x = 0, y = 0, z = 0, ry = 0, o = {}) {
    return this.add(new THREE.BoxGeometry(w, h, d), key, { x, y, z, ry, ...o });
  }

  /** Pastki markazdan joylashtiriladigan quti (y — pol sathi) */
  boxB(key, w, h, d, x = 0, y = 0, z = 0, ry = 0, o = {}) {
    return this.box(key, w, h, d, x, y + h / 2, z, ry, o);
  }

  rbox(key, w, h, d, r, x = 0, y = 0, z = 0, ry = 0, o = {}) {
    const rr = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    return this.add(new RoundedBoxGeometry(w, h, d, 3, Math.max(rr, 0.002)), key, { x, y, z, ry, ...o });
  }

  cyl(key, rt, rb, h, x = 0, y = 0, z = 0, seg = 16, o = {}) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), key, { x, y, z, ...o });
  }

  sphere(key, r, x = 0, y = 0, z = 0, o = {}) {
    return this.add(new THREE.SphereGeometry(r, o.seg || 16, o.segY || 12), key, { x, y, z, ...o });
  }

  plane(key, w, h, x = 0, y = 0, z = 0, o = {}) {
    return this.add(new THREE.PlaneGeometry(w, h), key, { x, y, z, ...o });
  }

  /** Gorizontal tekislik (pol, gilam) */
  flat(key, w, d, x = 0, y = 0, z = 0, o = {}) {
    return this.add(new THREE.PlaneGeometry(w, d), key, { x, y, z, rx: -Math.PI / 2, ...o });
  }

  get empty() {
    return this.buckets.size === 0;
  }

  build({ shadows = true, name = '' } = {}) {
    const group = new THREE.Group();
    group.name = name;
    for (const { material, geos } of this.buckets.values()) {
      const geo = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      for (const g of geos) if (g !== geo) g.dispose();
      if (!geo) continue;
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = material.name;
      mesh.castShadow = shadows && !material.userData.noCast && !material.transparent;
      mesh.receiveShadow = !material.transparent;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      group.add(mesh);
    }
    this.buckets.clear();
    return group;
  }
}
