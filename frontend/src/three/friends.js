// Do'stlar xonasidagi boshqa o'yinchilar: shaharda piyoda (odam modeli) yoki mashinada ko'rinadi,
// boshlari ustida ismi yoziladi. Joylashuv serverdan sekundiga ~6 marta keladi — oraliq silliqlanadi.
import * as THREE from 'three';

const TINTS = [0x5b8def, 0xef6b5b, 0x5bd18b, 0xf2c14e, 0xb36bef, 0x4ed1d1, 0xef8fc4, 0xa8e05b];
// bir xil do'st har safar bir xil ko'rinishda chiqsin
const hashId = (id) => [...String(id ?? '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export class Friends {
  constructor(world) {
    this.world = world;
    this.map = new Map(); // id -> friend
    this.group = new THREE.Group();
    this.group.name = 'friends';
    world.scene.add(this.group);
    this.layer = document.createElement('div');
    this.layer.className = 'absolute inset-0 overflow-hidden pointer-events-none';
    this.layer.style.zIndex = '2';
    world.pinLayer.parentElement.appendChild(this.layer);
    this.cars = [];
    world.traffic.remote = this.cars;
  }

  upsert(p) {
    let f = this.map.get(p.id);
    if (!f) {
      f = this._create(p);
      this.map.set(p.id, f);
    }
    // do'st City Mall'da kiyim almashtirsa — modeli ham almashadi
    const look = Number.isInteger(p.look) && p.look >= 0 ? p.look : -1;
    if (f.look !== look && f.mixer) this._reskin(f, p.id, look);
    f.target.set(p.x, p.y, p.z);
    f.ry = p.ry;
    f.mode = p.mode;
    f.color = p.color || 0x2b3f5c;
    f.last = performance.now();
    if (f.first) {
      f.pos.copy(f.target);
      f.curRy = p.ry;
      f.first = false;
    }
  }

  remove(id) {
    const f = this.map.get(id);
    if (!f) return;
    this.group.remove(f.obj);
    if (f.av) this.world.people.dropAvatar(f.av);
    f.tag.remove();
    this.map.delete(id);
  }

  clear() {
    for (const id of [...this.map.keys()]) this.remove(id);
  }

  _create(p) {
    const tint = TINTS[this.map.size % TINTS.length];
    const obj = new THREE.Group();
    // haqiqiy odam modeli (har do'stga o'z ko'rinishi); rangi — ism yorlig'ida va xaritada
    const av = this.world.people.makeAvatar(hashId(p.id));
    let mixer = null,
      walk = null,
      idle = null,
      clipSpeed = 1.1;
    if (av) {
      obj.add(av.obj);
      ({ mixer, walk, idle, clipSpeed } = av);
    } else {
      // model hali yuklanmagan bo'lsa — oddiy kapsula
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.1, 4, 12), new THREE.MeshStandardMaterial({ color: tint, roughness: 0.6 }));
      body.position.y = 0.85;
      body.castShadow = true;
      obj.add(body);
    }
    this.group.add(obj);
    const tag = document.createElement('div');
    tag.className = 'friend-tag';
    tag.innerHTML = `<span style="background:#${tint.toString(16).padStart(6, '0')}"></span>`;
    tag.append(document.createTextNode(String(p.name || "Do'st").split(' ')[0]));
    this.layer.appendChild(tag);
    const name = String(p.name || "Do'st").split(' ')[0];
    const css = '#' + tint.toString(16).padStart(6, '0'); // xaritada shu rangda ko'rinadi
    return { name, css, obj, av, look: -1, mixer, walk, idle, clipSpeed, tag, pos: new THREE.Vector3(), target: new THREE.Vector3(), ry: 0, curRy: 0, first: true, mode: 'walk', last: 0, speed: 0 };
  }

  _reskin(f, id, look) {
    const av = this.world.people.makeAvatar(look >= 0 ? look : hashId(id));
    if (!av) return;
    if (f.av) this.world.people.dropAvatar(f.av);
    f.obj.add(av.obj);
    f.av = av;
    f.look = look;
    ({ mixer: f.mixer, walk: f.walk, idle: f.idle, clipSpeed: f.clipSpeed } = av);
  }

  update(dt) {
    const now = performance.now();
    const cam = this.world.camera;
    const w = innerWidth,
      h = innerHeight;
    const v = new THREE.Vector3();
    this.cars.length = 0;
    const hideTags = !!this.world.tour;
    for (const [id, f] of this.map) {
      if (now - f.last > 15000) {
        this.remove(id);
        continue;
      }
      const prev = f.pos.clone();
      f.pos.lerp(f.target, 1 - Math.exp(-dt * 10));
      let d = f.ry - f.curRy;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      f.curRy += d * Math.min(1, dt * 10);
      f.speed = f.speed * 0.8 + (prev.distanceTo(f.pos) / Math.max(dt, 1e-3)) * 0.2;
      const away = f.mode === 'away';
      const car = f.mode === 'car';
      f.obj.visible = !away && !car;
      if (car) this.cars.push({ x: f.pos.x, y: f.pos.y, z: f.pos.z, ry: f.curRy, color: f.color, spin: (f.spin = (f.spin || 0) - (f.speed * dt) / 0.34) });
      if (f.obj.visible) {
        f.obj.position.copy(f.pos);
        f.obj.rotation.y = f.curRy;
        if (f.mixer) {
          // yurish ↔ turish silliq almashadi, qadam tezligi harakatga mos (yugurganda tezroq)
          const w = THREE.MathUtils.smoothstep(f.speed, 0.1, 0.6);
          f.walk.setEffectiveWeight(f.idle ? w : 1);
          f.walk.paused = !f.idle && f.speed < 0.2;
          f.walk.timeScale = THREE.MathUtils.clamp(Math.max(f.speed, 0.4) / f.clipSpeed, 0, 2.6);
          f.idle?.setEffectiveWeight(1 - w);
          f.mixer.update(dt);
        }
      }
      // ism yorlig'i
      v.set(f.pos.x, f.pos.y + (car ? 2.4 : 2.15), f.pos.z).project(cam);
      const dist = cam.position.distanceTo(f.pos);
      if (hideTags || away || v.z > 1 || dist > 600 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) {
        f.tag.style.display = 'none';
        continue;
      }
      f.tag.style.display = '';
      f.tag.style.transform = `translate3d(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px, 0) translate(-50%, -100%)`;
    }
  }
}
