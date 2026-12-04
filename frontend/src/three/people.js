// Piyodalar: trotuarlar, bog' va sohil bo'ylab yuradigan odamlar (skelet animatsiyasi bilan).
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF, MODELS } from './assets.js';
import { PARK, sidewalkLoops, EDGE, SHORE_Z, TOWER } from './layout.js';
import { rng } from './textures.js';

const TINTS = [0xffffff, 0xe8ddd0, 0xd0dbe6, 0xe6d0d0, 0xd8e0cc, 0xcfcfcf, 0xf0e6d6, 0xc8d0e0];

function routes() {
  const list = sidewalkLoops().map((pts) => ({ pts, y: 0.15, width: 1.6 }));
  const p = PARK;
  // bog' ichidagi yo'laklar
  list.push({ pts: [[p.x - 9.6, p.z - 9.6], [p.x + 9.6, p.z - 9.6], [p.x + 9.6, p.z + 9.6], [p.x - 9.6, p.z + 9.6]], y: 0.08, width: 0.6, circle: 9.4 });
  // to'g'ri yo'laklar fontan maydonchasi chetida tugaydi (suv ichidan o'tmasin)
  for (const s of [-1, 1]) {
    list.push({ pts: [[p.x + s * 26, p.z + 0.8], [p.x + s * 10.6, p.z + 0.8]], y: 0.07, width: 0.8, line: true });
    list.push({ pts: [[p.x - 0.8, p.z + s * 26], [p.x - 0.8, p.z + s * 10.6]], y: 0.07, width: 0.8, line: true });
  }
  // sohil bo'yi
  const z1 = EDGE + 6,
    z2 = SHORE_Z - 6;
  list.push({ pts: [[-160, z1], [TOWER.x - TOWER.w / 2 - 9, z1], [TOWER.x - TOWER.w / 2 - 9, z2], [-160, z2]], y: 0.15, width: 2.5 });
  list.push({ pts: [[TOWER.x + TOWER.w / 2 + 9, z1], [160, z1], [160, z2], [TOWER.x + TOWER.w / 2 + 9, z2]], y: 0.15, width: 2.5 });
  list.push({ pts: [[-150, z2 + 2], [150, z2 + 2]], y: 0.15, width: 1.5, line: true });
  return list.map((rt) => {
    let pts = rt.pts.map(([x, z]) => new THREE.Vector3(x, rt.y, z));
    if (rt.circle) {
      pts = [];
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        pts.push(new THREE.Vector3(p.x + Math.cos(a) * rt.circle, rt.y, p.z + Math.sin(a) * rt.circle));
      }
    }
    if (rt.line) pts = [...pts, ...[...pts].reverse().slice(1, -1)];
    const segs = [];
    let total = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length];
      const len = a.distanceTo(b);
      segs.push({ a, b, s: total, len });
      total += len;
    }
    return { segs, total, width: rt.width };
  });
}

export class People {
  constructor(count = 34) {
    this.count = count;
    this.group = new THREE.Group();
    this.group.name = 'people';
    this.list = [];
    this.routes = routes();
    this.facing = 0;
  }

  async load() {
    let gltf;
    try {
      gltf = await loadGLTF(MODELS.person);
    } catch {
      return;
    }
    const clips = gltf.animations;
    const walk = clips.find((c) => /walk/i.test(c.name)) || clips[0];
    const idle = clips.find((c) => /idle/i.test(c.name));
    this._spawn(gltf.scene, walk, idle, this.count, 0, 1);
    this.avatarSource = { scene: gltf.scene, walk, idle }; // do'stlar avatarlari uchun
    this.ready = true;
    // Ikkinchi model (oddiy kiyimdagi ayol) — o'sha Mixamo skeleti, shuning uchun yurish animatsiyasi mos keladi
    try {
      const g2 = await loadGLTF(MODELS.person2);
      const box = new THREE.Box3().setFromObject(g2.scene);
      const h = box.max.y - box.min.y;
      const inPlace = (clip) => {
        const c = clip.clone();
        // ildiz (Hips) aylanishi ikki modelda farq qiladi — uni o'z holicha qoldiramiz
        c.tracks = c.tracks.filter((t) => !t.name.endsWith('.position') && !/Hips\.quaternion$/.test(t.name));
        return c;
      };
      const half = Math.floor(this.count * 0.55);
      // askarlarning yarmini olib tashlab, o'rniga ayol modelini qo'yamiz
      for (const p of this.list.splice(0, half)) this.group.remove(p.obj);
      this._spawn(g2.scene, inPlace(walk), idle ? inPlace(idle) : null, half, 1000, h > 0.1 ? 1.68 / h : 1);
    } catch {
      /* ikkinchi model ixtiyoriy */
    }
  }

  _spawn(source, walk, idle, count, seed, baseScale) {
    const r = rng(99 + seed);
    for (let i = 0; i < count; i++) {
      const m = SkeletonUtils.clone(source);
      const tint = seed ? 0xffffff : TINTS[i % TINTS.length];
      m.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          o.frustumCulled = false;
          o.material = o.material.clone();
          o.material.color.setHex(tint);
        }
      });
      m.scale.setScalar(baseScale * (0.94 + r() * 0.12));
      const mixer = new THREE.AnimationMixer(m);
      const standing = idle && i % 9 === 8;
      const action = mixer.clipAction(standing ? idle : walk);
      action.play();
      action.time = r() * action.getClip().duration;
      const route = this.routes[(i + seed) % this.routes.length];
      const speed = standing ? 0 : 1.15 + r() * 0.45;
      action.timeScale = standing ? 1 : speed / 1.35;
      const p = {
        obj: m,
        mixer,
        route,
        s: r() * route.total,
        dir: r() < 0.5 ? 1 : -1,
        speed,
        lat: (r() - 0.5) * route.width,
        acc: 0,
      };
      this.group.add(m);
      this.list.push(p);
    }
  }

  update(dt, camPos) {
    if (!this.ready) return;
    const v = new THREE.Vector3();
    for (const p of this.list) {
      p.s += p.speed * p.dir * dt;
      const rt = p.route;
      let s = ((p.s % rt.total) + rt.total) % rt.total;
      let seg = rt.segs[0];
      for (const sg of rt.segs) if (sg.s <= s) seg = sg;
      const t = seg.len ? (s - seg.s) / seg.len : 0;
      v.lerpVectors(seg.a, seg.b, t);
      const dx = (seg.b.x - seg.a.x) * p.dir,
        dz = (seg.b.z - seg.a.z) * p.dir;
      const len = Math.hypot(dx, dz) || 1;
      // yo'lak ichida yon tomonga siljish
      v.x += (-dz / len) * p.lat;
      v.z += (dx / len) * p.lat;
      p.obj.position.copy(v);
      const target = Math.atan2(dx, dz) + this.facing;
      let diff = target - p.obj.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      p.obj.rotation.y += diff * Math.min(1, dt * 8);
      // uzoqdagi odamlarning animatsiyasini kamroq yangilaymiz
      const dist = camPos ? camPos.distanceTo(v) : 0;
      p.obj.visible = dist < 450;
      if (!p.obj.visible) continue;
      p.acc += dt;
      if (dist < 140 || p.acc > 0.1) {
        p.mixer.update(p.acc);
        p.acc = 0;
      }
    }
  }
}
