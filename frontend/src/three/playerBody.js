// O'yinchining o'z tanasi (birinchi shaxs ko'rinishida): pastga qaraganda oyoqlari va kiyimi ko'rinadi, yerda esa
// to'liq odam soyasi yuradi. Bosh qismi ekranda chizilmaydi (kamera o'sha yerda), lekin soyada bor.
import * as THREE from 'three';
import { makePlayerAvatar } from './carDoor.js';

const BACK = 0.2; // tana kameradan shuncha orqada — ko'kragi ko'zni to'smaydi
const NECK = 1.36; // shu balandlikdan yuqorisi faqat soyada
const smooth01 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export class PlayerBody {
  constructor(people, seed) {
    this.people = people;
    this.av = makePlayerAvatar(people, seed);
    this.cut = { value: 0 };
    const done = new Map();
    const headless = (m) => {
      if (!done.has(m)) {
        const c = m.clone();
        c.onBeforeCompile = (sh) => {
          sh.uniforms.uNeck = this.cut;
          sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying float vBodyY;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvBodyY = (modelMatrix * vec4(transformed, 1.0)).y;');
          sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vBodyY;\nuniform float uNeck;')
            .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vBodyY > uNeck) discard;');
        };
        c.customProgramCacheKey = () => 'player-body';
        done.set(m, c);
      }
      return done.get(m);
    };
    this.av.obj.traverse((o) => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map(headless) : headless(o.material);
      o.raycast = () => {};
    });
    this.mats = [...done.values()];
    (people.actors || people.group).add(this.av.obj);
    this.speed = 0;
  }

  hide() {
    this.av.obj.visible = false;
  }

  /** pos — oyoq osti; yaw — kamera burchagi; v — tezlik (orqaga yurganda manfiy) */
  update(dt, pos, yaw, v) {
    const { av } = this;
    av.obj.visible = true;
    const ry = Math.atan2(-Math.sin(yaw), -Math.cos(yaw));
    av.obj.position.set(pos.x - Math.sin(ry) * BACK, pos.y, pos.z - Math.cos(ry) * BACK);
    av.obj.rotation.set(0, ry, 0);
    this.cut.value = pos.y + NECK;
    this.speed += (v - this.speed) * Math.min(1, dt * 9);
    const s = Math.abs(this.speed);
    const w = smooth01((s - 0.05) / 0.45);
    av.walk.setEffectiveWeight(av.idle ? w : 1);
    av.walk.timeScale = (Math.sign(this.speed) || 1) * Math.min(2.6, Math.max(s, 0.35) / av.clipSpeed);
    av.idle?.setEffectiveWeight(1 - w);
    av.mixer.update(dt);
  }

  dispose() {
    this.people.dropAvatar(this.av);
    for (const m of this.mats) m.dispose();
  }
}
