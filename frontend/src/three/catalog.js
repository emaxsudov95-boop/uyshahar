// Mebel katalogi (muharrir uchun). Har bir buyum alohida obyekt bo'lib quriladi va markazga keltiriladi.
import * as THREE from 'three';
import { Builder } from './builder.js';
import * as F from './furniture.js';

export const CATALOG = [
  { type: 'sofa', name: 'Divan', cat: 'Mehmonxona', icon: '🛋️', build: (b) => F.sofa(b, 2.3, 'fabricSand', false) },
  { type: 'sofaL', name: 'Burchak divan', cat: 'Mehmonxona', icon: '🛋️', build: (b) => F.sofa(b, 2.8, 'fabricGrey', true) },
  { type: 'armchair', name: 'Kreslo', cat: 'Mehmonxona', icon: '💺', build: (b) => F.armchair(b) },
  { type: 'coffee', name: 'Kofe stoli', cat: 'Mehmonxona', icon: '☕', build: (b) => F.coffeeTable(b, true) },
  { type: 'tv', name: 'TV va tumba', cat: 'Mehmonxona', icon: '📺', build: (b) => F.tvWall(b, 2.0) },
  { type: 'bookshelf', name: 'Kitob javoni', cat: 'Mehmonxona', icon: '📚', build: (b) => F.bookshelf(b, 1.2, 2.0) },
  { type: 'lamp', name: 'Torshyer', cat: 'Mehmonxona', icon: '💡', build: (b) => F.floorLamp(b) },
  { type: 'plant', name: "O'simlik", cat: 'Mehmonxona', icon: '🪴', build: (b) => F.plant(b, 1.0) },
  { type: 'rug', name: 'Gilam', cat: 'Mehmonxona', icon: '🟫', build: (b) => F.rug(b, 2.4, 1.7) },
  { type: 'dining', name: 'Ovqat stoli', cat: 'Oshxona', icon: '🍽️', build: (b) => F.diningTable(b, 1.8) },
  { type: 'chair', name: 'Stul', cat: 'Oshxona', icon: '🪑', build: (b) => F.chair(b) },
  { type: 'island', name: 'Oshxona oroli', cat: 'Oshxona', icon: '🧊', build: (b) => F.island(b, 2.0) },
  { type: 'stool', name: 'Bar stuli', cat: 'Oshxona', icon: '🪑', build: (b) => F.stool(b) },
  { type: 'bed', name: 'Ikki kishilik karavot', cat: 'Yotoqxona', icon: '🛏️', build: (b) => F.bed(b, 1.8, true) },
  { type: 'bedSmall', name: 'Bir kishilik karavot', cat: 'Yotoqxona', icon: '🛏️', build: (b) => F.bed(b, 1.2, false) },
  { type: 'nightstand', name: 'Tumbochka', cat: 'Yotoqxona', icon: '🗄️', build: (b) => F.nightstand(b) },
  { type: 'wardrobe', name: 'Shkaf', cat: 'Yotoqxona', icon: '🚪', build: (b) => F.wardrobe(b, 1.6) },
  { type: 'dresser', name: 'Komod va oyna', cat: 'Yotoqxona', icon: '🪞', build: (b) => F.dresser(b, 1.2) },
  { type: 'bench', name: 'Skameyka', cat: 'Yotoqxona', icon: '🪵', build: (b) => F.bench(b, 1.3) },
  { type: 'desk', name: 'Ish stoli', cat: 'Ish xonasi', icon: '🖥️', build: (b) => F.desk(b, 1.4) },
  { type: 'officeChair', name: 'Ofis stuli', cat: 'Ish xonasi', icon: '🪑', build: (b) => F.officeChair(b) },
  { type: 'bathtub', name: 'Vanna', cat: 'Hammom', icon: '🛁', build: (b) => F.bathtub(b) },
  { type: 'vanity', name: 'Rakovina va oyna', cat: 'Hammom', icon: '🚰', build: (b) => F.vanity(b, 1.2) },
  { type: 'toilet', name: 'Unitaz', cat: 'Hammom', icon: '🚽', build: (b) => F.toilet(b) },
];

const byType = new Map(CATALOG.map((c) => [c.type, c]));

/** Buyumni qurish: markazi (0,0), pastki qismi y=0 bo'ladi. Qaytaradi: { group, size } */
export function buildItem(type) {
  const def = byType.get(type);
  if (!def) return null;
  const b = new Builder();
  def.build(b);
  const inner = b.build({ name: 'item-' + type });
  const box = new THREE.Box3().setFromObject(inner);
  const cx = (box.min.x + box.max.x) / 2,
    cz = (box.min.z + box.max.z) / 2;
  for (const m of inner.children) {
    m.geometry.translate(-cx, -Math.min(0, box.min.y), -cz);
    m.geometry.computeBoundingSphere();
  }
  const group = new THREE.Group();
  group.add(inner);
  group.userData.type = type;
  const size = new THREE.Vector3();
  box.getSize(size);
  group.userData.size = size;
  return group;
}
