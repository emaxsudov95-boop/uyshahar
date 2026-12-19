// Odamlarning yuzi va boshi: ko'z pirpiratish, gapirganda lab qimirlashi, yaqinlashgan o'yinchiga boshini burib qarashi.
// Suyaklar (jag', qovoq, bo'yin) modelda bor, lekin yurish/turish kliplarida qimirlamaydi — haykaldek ko'rinmasligi uchun
// yaqindagi odamlarda animatsiyadan keyin shu yerda buriladi.
import * as THREE from 'three';

const NEAR = 9; // m: yuz shu masofagacha jonlanadi
const LOOK = 4.6; // m: shundan yaqin kelganga qaraydi
const _q = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _oq = new THREE.Quaternion();
const _ax = new THREE.Vector3();
const _v = new THREE.Vector3();
const _h = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

function rig(av) {
  const get = (n) => {
    const o = av.obj.getObjectByName(n);
    return o ? { o, base: o.quaternion.clone(), out: new THREE.Quaternion(9, 9, 9, 9), pos: o.position.clone() } : null;
  };
  // boshning "oldinga" o'qi suyak koordinatalarida (harakatsiz modeldan): model +z ga qarab turadi
  const root = av.type.scene;
  const h = root.getObjectByName('Bip01_Head');
  root.updateMatrixWorld(true);
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(_oq)).applyQuaternion(h ? h.getWorldQuaternion(_pq).invert() : _pq.identity());
  return {
    fwd,
    neck: get('Bip01_Neck'),
    head: get('Bip01_Head'),
    jaw: get('Bip01_MJaw'),
    lids: ['Bip01_LEyeBlinkTop', 'Bip01_REyeBlinkTop'].map(get).filter(Boolean),
    w: 0, // qarash kuchi 0..1
    yaw: 0,
    pitch: 0,
    blink: 1 + Math.random() * 4,
    open: 0,
  };
}

/** Suyakni klip bergan holatiga qaytarish (klip bu kadrda yozmagan bo'lsa — oldingi asosiga) */
function restore(b) {
  const q = b.o.quaternion;
  if (!q.equals(b.out)) b.base.copy(q);
  else q.copy(b.base);
}
/** Suyakni dunyo o'qi atrofida klip holati ustiga burish */
function turn(b, axis, a) {
  const q = b.o.quaternion;
  b.o.parent.getWorldQuaternion(_pq);
  _q.setFromAxisAngle(axis, a);
  // mahalliy burilish = P⁻¹ · R · P · asos
  q.copy(_pq).invert().multiply(_q).multiply(_pq).multiply(b.base);
  b.out.copy(q);
}

export class Faces {
  /** talk — hozir gapirayotgan odam { obj, amp }; eye — o'yinchi ko'zi (yoki null — hech kimga qaramaydi) */
  update(dt, avatars, cam, eye, talk, self) {
    for (const av of avatars) {
      if (av === self) continue;
      const o = av.obj;
      if (!o.visible || !o.parent) continue;
      const e = o.matrixWorld.elements;
      const dx = cam.x - e[12],
        dz = cam.z - e[14];
      const d = Math.hypot(dx, dz);
      if (d > NEAR || Math.abs(cam.y - e[13] - 1.6) > 3) {
        if (av.face) av.face.w = 0;
        continue;
      }
      const f = (av.face ||= rig(av));
      const speaking = talk && talk.obj === o;
      // ── boshini o'yinchiga burish ── (turish klipi boshni yon tomonga burib turgan bo'lsa ham ko'ziga qaraydi)
      const body = Math.atan2(e[8], e[10]);
      const rel = angDiff(Math.atan2(dx, dz), body);
      const look = !!eye && !!f.neck && !!f.head && !(speaking && talk.phone) && (d < LOOK || speaking) && Math.abs(rel) < 1.9;
      f.w += ((look ? 1 : 0) - f.w) * (1 - Math.exp(-dt * 4));
      const active = f.w > 0.01;
      if (active || (speaking && f.head)) {
        restore(f.neck);
        restore(f.head);
        f.neck.o.updateWorldMatrix(true, false);
        f.head.o.updateWorldMatrix(false, false);
        _h.setFromMatrixPosition(f.head.o.matrixWorld);
        _v.copy(f.fwd).applyQuaternion(f.head.o.getWorldQuaternion(_oq));
        const cy = Math.atan2(_v.x, _v.z),
          cp = Math.asin(THREE.MathUtils.clamp(_v.y, -1, 1));
        if (look) {
          const ty = THREE.MathUtils.clamp(rel, -1.15, 1.15);
          const tp = THREE.MathUtils.clamp(Math.atan2(eye.y - _h.y - 0.08, Math.max(0.5, d)), -0.4, 0.4);
          const k = f.w < 0.1 ? 1 : 1 - Math.exp(-dt * 7);
          f.yaw += (ty - f.yaw) * k;
          f.pitch += (tp - f.pitch) * k;
        }
        let face = cy;
        if (active) {
          const a = angDiff(body + f.yaw, cy) * f.w;
          face = cy + a;
          turn(f.neck, UP, a * 0.45);
          f.neck.o.updateWorldMatrix(false, false);
          turn(f.head, UP, a * 0.55);
          f.head.o.updateWorldMatrix(false, false);
          // tepaga/pastga: boshning o'ng o'qi atrofida
          _ax.set(Math.cos(face), 0, -Math.sin(face));
          f.head.o.parent.getWorldQuaternion(_pq);
          _q.setFromAxisAngle(_ax, (cp - f.pitch) * f.w);
          f.head.o.quaternion.premultiply(_pq).premultiply(_q).premultiply(_pq.invert());
          f.head.out.copy(f.head.o.quaternion);
          f.head.o.updateWorldMatrix(false, false);
        }
        _ax.set(Math.cos(face), 0, -Math.sin(face));
      } else if (f.was) {
        restore(f.neck);
        restore(f.head);
      }
      f.was = active;
      // ── lab: ovoz kuchiga qarab jag' ochilib-yopiladi ──
      if (f.jaw) {
        const want = speaking ? Math.min(0.13, talk.amp * 0.85) : 0;
        f.open += (want - f.open) * (1 - Math.exp(-dt * 22));
        if (f.open > 0.004 || f.jawOn) {
          restore(f.jaw);
          f.jawOn = f.open > 0.004;
          if (f.jawOn && (active || speaking)) turn(f.jaw, _ax, f.open);
        }
      }
      // ── ko'z pirpiratish (har 2–6 s da, 0.16 s) ──
      f.blink -= dt;
      const b = f.blink < 0 ? Math.sin(Math.min(1, -f.blink / 0.16) * Math.PI) : 0;
      if (f.blink < -0.16) f.blink = 2 + Math.random() * 4;
      if (f.lids.length && (b || f.lidOn)) {
        f.lidOn = b > 0;
        for (const l of f.lids) this._lid(l, b);
      }
    }
  }

  _lid(l, b) {
    l.o.position.copy(l.pos);
    if (!b) return;
    // qovoqni yuz bo'ylab pastga 1 sm suramiz (dunyo "past" yo'nalishi suyak ota-onasi koordinatalarida)
    l.o.parent.getWorldQuaternion(_pq).invert();
    _v.set(0, -0.012 * b, 0).applyQuaternion(_pq);
    l.o.position.add(_v);
  }
}
