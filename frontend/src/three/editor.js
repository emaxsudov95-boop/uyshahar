// Mebel muharriri ("o'yindagidek"): katalogdan buyum tanlab polga qo'yish, sudrab ko'chirish,
// R — burish, Delete — o'chirish. 3D reja (yuqoridan) va xona ichidan ham ishlaydi.
import * as THREE from 'three';
import { buildItem } from './catalog.js';

const STEP = Math.PI / 4;

export class FurnitureEditor {
  constructor(world) {
    this.world = world;
    this.active = false;
    this.items = []; // { type, group, floor }
    this.ghost = null;
    this.selected = null;
    this.drag = null;
    this.hideDefault = false;
    this.dirty = false;
    this.raycaster = new THREE.Raycaster();
    this.marker = this._makeMarker();
  }

  _makeMarker() {
    const g = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.7, 40),
      new THREE.MeshBasicMaterial({ color: 0xf1dfbf, transparent: true, opacity: 0.9, depthTest: false, toneMapped: false })
    );
    g.rotation.x = -Math.PI / 2;
    g.renderOrder = 10;
    g.visible = false;
    return g;
  }

  get tour() {
    return this.world.tour;
  }

  emit() {
    this.world.hooks.onEditor?.({
      active: this.active,
      placing: this.ghost?.userData.type || null,
      selected: this.selected ? this.selected.type : null,
      count: this.items.length,
      hideDefault: this.hideDefault,
      dirty: this.dirty,
    });
  }

  /** Uyga kirganda: saqlangan dizaynni yuklash */
  load(design) {
    this.clearAll(false);
    for (const it of design?.items || []) this._add(it.type, it.x, it.z, it.ry, it.floor);
    this.setHideDefault(!!design?.hideDefault, false);
    this.dirty = false;
    this.emit();
  }

  start() {
    if (!this.tour) return;
    this.active = true;
    this.world.setGameMode(false);
    this.emit();
  }

  stop() {
    this.active = false;
    this.cancelGhost();
    this.select(null);
    this.emit();
  }

  /** Uydan chiqqanda */
  detach() {
    this.stop();
    this.items = [];
    this.marker.removeFromParent();
  }

  _floorGroup(floor) {
    return this.tour.interior.floors[floor] || this.tour.interior.floors[0];
  }

  _add(type, x, z, ry = 0, floor = 0) {
    const group = buildItem(type);
    if (!group) return null;
    const room = this.tour.interior.rooms.find((r) => (r.type === 'garage' ? floor === 0 : r.floor === floor) && x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2);
    const y = room ? room.fy : this.tour.walker.heightAt(x, z, floor ? 99 : 0);
    group.position.set(x, y, z);
    group.rotation.y = ry;
    this._floorGroup(floor).add(group);
    const item = { type, group, floor };
    group.userData.item = item;
    this.items.push(item);
    return item;
  }

  pick(type) {
    if (!this.tour) return;
    if (!this.active) this.start();
    this.cancelGhost();
    this.select(null);
    const g = buildItem(type);
    if (!g) return;
    g.visible = false;
    this.tour.root.add(g);
    this.ghost = g;
    this.emit();
  }

  cancelGhost() {
    if (this.ghost) {
      this.ghost.removeFromParent();
      this.ghost.traverse((o) => o.geometry?.dispose());
      this.ghost = null;
    }
  }

  /** Sichqoncha ostidagi pol nuqtasi (uy koordinatalarida) */
  _floorHit() {
    const w = this.world;
    const t = this.tour;
    this.raycaster.setFromCamera(w.pointer, w.camera);
    const hit = this.raycaster.intersectObjects(w._visibleProxies(), false)[0];
    if (!hit) return null;
    const room = hit.object.userData.room;
    const p = t.root.worldToLocal(hit.point.clone());
    return { x: p.x, z: p.z, y: room.fy, floor: room.type === 'garage' ? 0 : room.floor, room };
  }

  _itemHit() {
    const w = this.world;
    this.raycaster.setFromCamera(w.pointer, w.camera);
    const groups = this.items.filter((i) => i.group.visible && i.group.parent?.visible).map((i) => i.group);
    const hit = this.raycaster.intersectObjects(groups, true)[0];
    if (!hit) return null;
    let o = hit.object;
    while (o && !o.userData.item) o = o.parent;
    return o?.userData.item || null;
  }

  select(item) {
    this.selected = item;
    if (item) {
      const s = item.group.userData.size;
      const r = Math.max(s.x, s.z) / 2 + 0.15;
      this.marker.scale.setScalar(r / 0.7);
      item.group.parent.add(this.marker);
      this.marker.position.set(item.group.position.x, item.group.position.y + 0.03, item.group.position.z);
      this.marker.visible = true;
    } else this.marker.visible = false;
    this.emit();
  }

  /** true qaytarsa — hodisa muharrirda ishlatildi (kamera aylanmaydi) */
  pointerDown() {
    if (!this.active || !this.tour) return false;
    if (this.ghost) {
      const h = this._floorHit();
      if (!h) return true;
      const item = this._add(this.ghost.userData.type, h.x, h.z, this.ghost.rotation.y, h.floor);
      this.dirty = true;
      this.cancelGhost();
      this.select(item);
      return true;
    }
    const item = this._itemHit();
    if (item) {
      this.select(item);
      const h = this._floorHit();
      this.drag = { item, dx: h ? item.group.position.x - h.x : 0, dz: h ? item.group.position.z - h.z : 0 };
      return true;
    }
    this.select(null);
    return false;
  }

  pointerMove() {
    if (!this.active || !this.tour) return;
    if (this.ghost) {
      const h = this._floorHit();
      this.ghost.visible = !!h;
      if (h) this.ghost.position.set(h.x, h.y, h.z);
      return;
    }
    if (this.drag) {
      const h = this._floorHit();
      if (!h || h.floor !== this.drag.item.floor) return;
      const g = this.drag.item.group;
      g.position.set(h.x + this.drag.dx, h.y, h.z + this.drag.dz);
      this.marker.position.set(g.position.x, g.position.y + 0.03, g.position.z);
      this.dirty = true;
    }
  }

  pointerUp() {
    if (this.drag) {
      this.drag = null;
      this.emit();
    }
  }

  rotate(dir = 1) {
    const target = this.ghost || this.selected?.group;
    if (!target) return;
    target.rotation.y += STEP * dir;
    if (!this.ghost) this.dirty = true;
    this.emit();
  }

  remove() {
    const it = this.selected;
    if (!it) return;
    it.group.removeFromParent();
    it.group.traverse((o) => o.geometry?.dispose());
    this.items = this.items.filter((x) => x !== it);
    this.dirty = true;
    this.select(null);
  }

  clearAll(mark = true) {
    for (const it of this.items) {
      it.group.removeFromParent();
      it.group.traverse((o) => o.geometry?.dispose());
    }
    this.items = [];
    this.select(null);
    if (mark) this.dirty = true;
    this.emit();
  }

  setHideDefault(on, mark = true) {
    this.hideDefault = on;
    if (this.tour) for (const g of this.tour.interior.floors) for (const c of g.children) if (c.name?.startsWith('furniture')) c.visible = !on;
    if (mark) this.dirty = true;
    this.emit();
  }

  keyDown(e) {
    if (!this.active) return false;
    const k = e.key.toLowerCase();
    if (k === 'r' || e.code === 'KeyR') {
      this.rotate(e.shiftKey ? -1 : 1);
      return true;
    }
    if (k === 'delete' || k === 'backspace') {
      this.remove();
      return true;
    }
    if (k === 'escape' && (this.ghost || this.selected)) {
      this.cancelGhost();
      this.select(null);
      return true;
    }
    return false;
  }

  serialize() {
    return {
      hideDefault: this.hideDefault,
      items: this.items.map((it) => ({
        type: it.type,
        x: +it.group.position.x.toFixed(3),
        z: +it.group.position.z.toFixed(3),
        y: +it.group.position.y.toFixed(3),
        ry: +it.group.rotation.y.toFixed(4),
        floor: it.floor,
      })),
    };
  }
}
