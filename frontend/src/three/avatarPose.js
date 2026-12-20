// Odam modelining holati: o'tirish, oldinga egilish va oyoqlarni aniq nuqtaga qo'yish (ikki suyakli teskari kinematika).
// Oyoq osti har doim haqiqiy sathda turadi — odam o'tirib-turganda ham yerga (yoki trotuarga) botib ketmaydi.
import * as THREE from 'three';

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _z = new THREE.Vector3(0, 0, 1);
const _up = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _o = new THREE.Vector3();
const _k = new THREE.Vector3();
const _t = new THREE.Vector3();

export const smooth = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

// suyaklar lokal Z o'qi atrofida buriladi: son oldinga (+), boldir orqaga (−), yelka oldinga (−), bel oldinga (+)
const BONES = {
  thigh: ['Bip01_L_Thigh', 'Bip01_R_Thigh'],
  calf: ['Bip01_L_Calf', 'Bip01_R_Calf'],
  foot: ['Bip01_L_Foot', 'Bip01_R_Foot'],
  arm: ['Bip01_L_UpperArm', 'Bip01_R_UpperArm'],
  fore: ['Bip01_L_Forearm', 'Bip01_R_Forearm'],
};

// O'tirish holati: son oldinga, boldir pastga, qo'llar rulga, gavda biroz orqaga
const SIT = [
  ['Bip01_L_Thigh', 1.4],
  ['Bip01_R_Thigh', 1.4],
  ['Bip01_L_Calf', -1.25],
  ['Bip01_R_Calf', -1.25],
  ['Bip01_Spine', -0.12],
  ['Bip01_L_UpperArm', -0.75],
  ['Bip01_R_UpperArm', -0.75],
];

/** Modelni tayyorlash: suyaklar, tik turgandagi tos balandligi va tovon burilishi (bir marta o'lchanadi) */
export function rigAvatar(av) {
  if (av.rig) return av.rig;
  const by = new Map();
  av.obj.traverse((o) => by.set(o.name, o));
  const rig = { spine: by.get('Bip01_Spine') };
  av.sit ||= SIT.map(([n, a]) => [by.get(n), a]).filter(([b]) => b);
  for (const k in BONES) rig[k] = BONES[k].map((n) => by.get(n));
  rig.ok = rig.thigh.every(Boolean) && rig.calf.every(Boolean) && rig.foot.every(Boolean);
  if (rig.ok) {
    const { obj, mixer, walk, idle } = av;
    const keep = [obj.position.clone(), obj.quaternion.clone(), obj.parent, idle ? idle.getEffectiveWeight() : 0, walk.getEffectiveWeight(), obj.scale.x];
    obj.parent?.remove(obj);
    obj.position.set(0, 0, 0);
    obj.quaternion.identity();
    obj.scale.setScalar(1);
    walk.setEffectiveWeight(idle ? 0 : 1);
    idle?.setEffectiveWeight(1);
    mixer.update(0);
    obj.updateMatrixWorld(true);
    rig.hipH = (rig.thigh[0].getWorldPosition(_a).y + rig.thigh[1].getWorldPosition(_b).y) / 2;
    rig.hipX = Math.abs(_a.x - _b.x) / 2;
    rig.ankle = rig.foot.map((f) => f.getWorldPosition(_c).y);
    rig.ankleH = Math.min(...rig.ankle);
    rig.footQ = rig.foot.map((f) => f.getWorldQuaternion(new THREE.Quaternion()));
    rig.L1 = rig.thigh[0].getWorldPosition(_a).distanceTo(rig.calf[0].getWorldPosition(_b));
    rig.L2 = _b.distanceTo(rig.foot[0].getWorldPosition(_c));
    obj.position.copy(keep[0]);
    obj.quaternion.copy(keep[1]);
    obj.scale.setScalar(keep[5]);
    idle?.setEffectiveWeight(keep[3]);
    walk.setEffectiveWeight(keep[4]);
    keep[2]?.add(obj);
  }
  av.rig = rig;
  return rig;
}

/** Suyakni dunyo koordinatasida `from` yo'nalishidan `to` ga burish (w — ulushi) */
function aim(bone, from, to, w) {
  _q.setFromUnitVectors(from.normalize(), to.normalize());
  bone.parent.getWorldQuaternion(_q2);
  // lokal: P⁻¹ · Q · P · q
  _q3.copy(_q2).invert().multiply(_q).multiply(_q2).multiply(bone.quaternion);
  if (w >= 1) bone.quaternion.copy(_q3);
  else bone.quaternion.slerp(_q3, w);
  bone.updateMatrixWorld(true);
}

/**
 * Oyoqni nuqtaga qo'yish. i — 0 chap, 1 o'ng; target — to'piq joyi (dunyo); w — ta'sir kuchi 0…1;
 * toe — oyoq uchi qaragan burchak (odatda tana burchagi), pitch — tovon ko'tarilishi.
 * Chaqirishdan oldin obj.updateMatrixWorld(true) bo'lishi kerak.
 */
export function plantFoot(av, i, target, w = 1, toe = av.obj.rotation.y, pitch = 0) {
  const R = rigAvatar(av);
  if (!R.ok || w <= 0.001) return;
  const thigh = R.thigh[i],
    calf = R.calf[i],
    foot = R.foot[i];
  thigh.getWorldPosition(_a);
  calf.getWorldPosition(_b);
  foot.getWorldPosition(_c);
  const L1 = _a.distanceTo(_b),
    L2 = _b.distanceTo(_c);
  _d.subVectors(target, _a);
  const dist = THREE.MathUtils.clamp(_d.length(), Math.abs(L1 - L2) + 0.04, (L1 + L2) * 0.998);
  _d.normalize();
  _t.copy(_a).addScaledVector(_d, dist);
  // tizza oldinga va biroz tepaga qaraydi
  const ry = av.obj.rotation.y;
  _o.set(Math.sin(ry), 0.45, Math.cos(ry));
  _o.addScaledVector(_d, -_o.dot(_d));
  if (_o.lengthSq() < 1e-4) _o.set(Math.sin(ry), 0, Math.cos(ry));
  _o.normalize();
  const cos = THREE.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  _k.copy(_a).addScaledVector(_d, L1 * cos).addScaledVector(_o, L1 * Math.sqrt(1 - cos * cos));
  aim(thigh, _b.sub(_a), _k.sub(_a), w);
  calf.getWorldPosition(_b);
  foot.getWorldPosition(_c);
  aim(calf, _c.sub(_b), _k.subVectors(_t, _b), w);
  // tovon tekis: tik turgandagi burilishi + tana burchagi
  _q.setFromAxisAngle(_up, toe);
  if (pitch) _q.multiply(_q3.setFromAxisAngle(_o.set(1, 0, 0), pitch));
  _q.multiply(R.footQ[i]);
  foot.parent.getWorldQuaternion(_q2).invert();
  _q2.multiply(_q);
  foot.quaternion.slerp(_q2, w);
  foot.updateMatrixWorld(true);
}

/**
 * Animatsiya kadri: yurish/turish aralashmasi + o'tirish (sitW), egilish (lean) va qo'llar (arms: 0 — o'zicha, 1 — rulda/tizzada).
 * Mixer suyaklarni har kadr qayta yozadi — qo'shimcha burilish to'planib qolmaydi.
 */
export function poseAvatar(av, dt, speed, { lean = 0, arms = null, reach = null } = {}) {
  const R = rigAvatar(av);
  const w = smooth((speed - 0.05) / 0.45);
  av.walk.setEffectiveWeight(av.idle ? w : 1);
  av.walk.timeScale = Math.max(speed, 0.35) / av.clipSpeed;
  av.idle?.setEffectiveWeight(1 - w);
  av.mixer.update(dt);
  const s = av.sitW || 0;
  const rot = (b, a) => b && a && b.quaternion.multiply(_q.setFromAxisAngle(_z, a));
  // av.sit — shu odamning holati (plyajda yotish, stolda o'tirish… — modul o'zi almashtirishi mumkin)
  if (s > 0.001) for (const [b, a] of av.sit) rot(b, a * s * (arms !== null && R.arm.includes(b) ? arms : 1));
  rot(R.spine, lean);
  if (reach) {
    rot(R.arm[reach.i], -1.15 * reach.k);
    rot(R.fore[reach.i], -0.35 * reach.k);
  }
}

/** Tosni kerakli balandlikka qo'yish: model ildizi shuncha pastga tushadi (oyoqlar plantFoot bilan joyida qoladi) */
export function setHip(av, x, hipY, z, ry) {
  const R = rigAvatar(av);
  av.obj.position.set(x, hipY - (R.hipH || 0.9) * av.obj.scale.y, z);
  av.obj.rotation.set(0, ry, 0);
  av.obj.updateMatrixWorld(true);
}
