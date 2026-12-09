// Hayot simulyatori: qahramonning ehtiyojlari — 🍔 to'qlik va ⚡ energiya (0–100).
// Faqat ko'chada o'ynayotganda kamayadi (o'yindan chiqib turganda emas). Ovqat (oshxona, restoran, uyda),
// dam olish (plyajdagi shezlong) va uyqu (o'z uyingizda) bilan tiklanadi.
//   ⚡ 15% dan kam — yugurib bo'lmaydi; 0% — sekin yuriladi.  🍔 15% dan kam — energiya tezroq tugaydi.
// Holat brauzerda saqlanadi (har bir o'yinchi uchun alohida).

const FOOD_DRAIN = 100 / (32 * 60); // to'la qorin ~32 daqiqa o'yinga yetadi
const ENERGY_DRAIN = 100 / (42 * 60); // to'la energiya ~42 daqiqa piyoda yurishga
const clamp = (v) => Math.max(0, Math.min(100, v));

export class Life {
  constructor(world) {
    this.world = world;
    this.food = 100;
    this.energy = 100;
    this.uid = null;
    this._saveT = 0;
    this._warn = {};
  }

  _key() {
    return `uys-life:${this.uid || 'guest'}`;
  }

  /** Foydalanuvchi almashganda (kirish/chiqish) — uning holatini yuklash */
  load(uid) {
    if (this.uid === uid && this._loaded) return;
    this.uid = uid;
    this._loaded = true;
    try {
      const s = JSON.parse(localStorage.getItem(this._key()) || 'null');
      this.food = clamp(Number(s?.food ?? 100));
      this.energy = clamp(Number(s?.energy ?? 100));
    } catch {
      this.food = this.energy = 100;
    }
    this._warn = {};
  }

  save() {
    try {
      localStorage.setItem(this._key(), JSON.stringify({ food: Math.round(this.food * 10) / 10, energy: Math.round(this.energy * 10) / 10, t: Date.now() }));
    } catch {
      /* xotira to'la — muhim emas */
    }
  }

  /** Yugurish mumkinmi */
  canRun() {
    return this.energy > 15;
  }

  /** Piyoda yurish tezligi koeffitsienti */
  walkFactor() {
    return this.energy <= 0 ? 0.65 : 1;
  }

  eat(amount, energy = 0) {
    this.food = clamp(this.food + amount);
    if (energy) this.energy = clamp(this.energy + energy);
    if (this.food > 30) this._warn.food = false;
    if (this.energy > 30) this._warn.energy = false;
    this.save();
  }

  sleep() {
    this.energy = 100;
    this.food = clamp(this.food - 12); // tunda qorin ochadi
    this._warn.energy = false;
    this.save();
  }

  /** Har kadr (ko'chada). state: { running, driving, resting, working } */
  update(dt, st) {
    this.food = clamp(this.food - FOOD_DRAIN * dt * (st.running ? 1.4 : 1));
    if (st.resting) this.energy = clamp(this.energy + dt * 1.2); // shezlongda dam olish
    else {
      const k = st.running ? 2.2 : st.driving ? 0.6 : st.moving ? 1 : 0.45;
      const hungry = this.food <= 0 ? 3 : this.food < 15 ? 2 : 1;
      this.energy = clamp(this.energy - ENERGY_DRAIN * dt * k * hungry * (st.working ? 1.4 : 1));
    }
    const toast = this.world.hooks.onToast;
    if (this.food < 15 && !this._warn.food) {
      this._warn.food = true;
      toast?.("🍔 Qorningiz och! Sensey Oshxonadan ovqat oling, restoranga kiring yoki uyda ovqatlaning — aks holda tez charchaysiz");
    }
    if (this.energy < 15 && !this._warn.energy) {
      this._warn.energy = true;
      toast?.("⚡ Charchadingiz — endi yugurolmaysiz. Uyingizda uxlang yoki plyajdagi shezlongda dam oling");
    }
    this._saveT += dt;
    if (this._saveT > 5) {
      this._saveT = 0;
      this.save();
    }
  }

  state() {
    return { food: Math.round(this.food), energy: Math.round(this.energy) };
  }
}
