// Joystik (gamepad): Xbox, PlayStation, Logitech va boshqa USB/Bluetooth joystiklar — brauzerning Gamepad API'si orqali.
// Kompyuterda ham, telefonda ham (Bluetooth joystik) ishlaydi. Har kadr holati o'qiladi (world._update).
//
//   Chap stik / D-pad — yurish; mashinada: rul (va gaz/tormoz, agar tetiklar bo'lmasa)
//   O'ng stik         — atrofga qarash (mashinada — kamerani burish)
//   RT / LT           — gaz / tormoz va orqaga (bosish kuchiga qarab)
//   Y yoki B          — amal (E): mashinaga o'tirish/tushish, eshik, buyurtma, AZS…
//   A                 — sakrash          X — mashina chaqirish (C)
//   RB yoki L3        — yugurish / nitro LB — signal
//   Back (Select)     — poyga (R)        Start — ko'chaga chiqish / shaharga qaytish
//
// Eslatma: brauzerlar xavfsizlik uchun joystikni sahifa ochilgandan keyin biror tugma bosilgandagina "ko'radi".

const DZ = 0.17; // o'lik zona — stik markazida ozgina qiyshaygani hisobga olinmaydi
const dz = (v) => (Math.abs(v) < DZ ? 0 : (v - Math.sign(v) * DZ) / (1 - DZ));
const curve = (v) => v * Math.abs(v); // qarash: markaz atrofida aniqroq, chetida tezroq
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

export class GamepadInput {
  constructor(world) {
    this.world = world;
    this.index = null;
    this.name = '';
    this.connected = false;
    this.standard = true;
    this.prev = [];
    this.ownKeys = new Set(); // joystik "bosib turgan" klaviatura tugmalari (faqat o'zinikini qo'yib yuboradi)
    this.stickOwned = false;
    this.horn = false;
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    addEventListener('gamepadconnected', (e) => this._found(e.gamepad));
    addEventListener('gamepaddisconnected', (e) => e.gamepad.index === this.index && this._lost());
  }

  _found(gp) {
    if (this.index !== null && this.index !== gp.index) return;
    const fresh = !this.connected;
    this.index = gp.index;
    this.standard = gp.mapping === 'standard';
    this.name = String(gp.id || 'Joystik')
      .replace(/\s*\(.*?\)\s*/g, ' ')
      .trim()
      .slice(0, 40);
    this.connected = true;
    this.prev = gp.buttons.map((b) => b.pressed); // ulangan paytdagi bosilgan tugma — amal bajarmasin
    if (fresh) this.world.hooks.onPad?.(true, this.name);
  }

  _lost() {
    this._releaseAll();
    this.index = null;
    this.connected = false;
    this.world.hooks.onPad?.(false, this.name);
  }

  _pad() {
    const list = navigator.getGamepads?.() || [];
    if (this.index !== null) {
      const g = list[this.index];
      if (g && g.connected) return g;
      this._lost();
    }
    // ba'zi brauzerlar "gamepadconnected" hodisasini bermaydi — o'zimiz qidiramiz
    for (const g of list) {
      if (g && g.connected && g.buttons.length) {
        this._found(g);
        return g;
      }
    }
    return null;
  }

  _key(k, on) {
    const keys = this.world.keys;
    if (on) {
      if (!keys.has(k)) {
        keys.add(k);
        this.ownKeys.add(k);
      }
    } else if (this.ownKeys.has(k)) {
      keys.delete(k);
      this.ownKeys.delete(k);
    }
  }

  _releaseAll() {
    for (const k of [...this.ownKeys]) this._key(k, false);
    const w = this.world;
    if (this.stickOwned && w.stick) w.stick.x = w.stick.y = 0;
    this.stickOwned = false;
    if (w.pedals) w.pedals.gas = w.pedals.brake = 0;
    if (this.horn) w.street.horn(false);
    this.horn = false;
  }

  update(dt) {
    if (!navigator.getGamepads) return;
    const gp = this._pad();
    if (!gp) return;
    const w = this.world;
    const st = w.street;
    const btn = gp.buttons;
    const down = (i) => !!btn[i]?.pressed;
    const hit = (i) => down(i) && !this.prev[i]; // shu kadrda bosildi
    const val = (i) => btn[i]?.value || 0;
    let lx = dz(gp.axes[0] || 0);
    let ly = dz(gp.axes[1] || 0);
    const rx = dz(gp.axes[2] || 0);
    const ry = dz(gp.axes[3] || 0);
    if (this.standard && !lx && !ly) {
      lx = (down(B.RIGHT) ? 1 : 0) - (down(B.LEFT) ? 1 : 0);
      ly = (down(B.DOWN) ? 1 : 0) - (down(B.UP) ? 1 : 0);
    }
    const save = () => (this.prev = btn.map((b) => b.pressed));

    // oyna (do'kon, AZS…) ochiq — klaviatura kabi joystik ham o'yinni boshqarmaydi
    if (+document.body.dataset.modals > 0) {
      this._releaseAll();
      return save();
    }
    if (w.football?.active) {
      w.football.pad(lx, ly, down, hit, (i) => this.prev[i]);
      return save();
    }
    this._key('shift', down(B.RB) || down(B.L3));

    if (st.active) {
      for (const k of ['w', 'a', 's', 'd']) this._key(k, false);
      // chap stik — analog (qancha surilsa, shuncha tez / keskin)
      w.stick ||= { x: 0, y: 0 };
      if (lx || ly) {
        w.stick.x = lx;
        w.stick.y = ly;
        this.stickOwned = true;
      } else if (this.stickOwned) {
        w.stick.x = w.stick.y = 0;
        this.stickOwned = false;
      }
      // tetiklar: gaz va tormoz (standart joystiklarda)
      w.pedals ||= { gas: 0, brake: 0 };
      w.pedals.gas = this.standard ? val(B.RT) : 0;
      w.pedals.brake = this.standard ? val(B.LT) : 0;
      if (rx || ry) st.look(-curve(rx) * 2.6 * dt, -curve(ry) * 1.7 * dt);
      if (hit(B.Y) || hit(B.B)) st.interact();
      if (hit(B.A)) w.jump();
      // X: supermarketda aravacha bilan — oxirgi mahsulotni qaytarish, aks holda mashina chaqirish
      if (hit(B.X) && !st.driving) w.market?.cart ? w.market.removeLast() : st.summonCar();
      if (hit(B.BACK) && (st.race.mode !== 'idle' || st.race.nearStart())) st.race.toggle();
      if (hit(B.START)) {
        this._releaseAll();
        save();
        return w.hooks.onPadStart?.(); // ko'chadan shaharga qaytish
      }
      const horn = down(B.LB);
      if (horn !== this.horn) {
        this.horn = horn;
        st.horn(horn);
      }
      return save();
    }

    // uy ichida yoki shahar ko'rinishida: yurish klaviatura tugmalari orqali
    if (this.stickOwned && w.stick) w.stick.x = w.stick.y = 0;
    this.stickOwned = false;
    this._key('w', ly < -0.4);
    this._key('s', ly > 0.4);
    this._key('a', lx < -0.4);
    this._key('d', lx > 0.4);
    const t = w.tour;
    if (t?.mode === 'room' && (rx || ry)) w._look(-curve(rx) * 2.2 * dt, -curve(ry) * 1.5 * dt);
    if (hit(B.A)) w.jump();
    if (t && (hit(B.Y) || hit(B.B))) w.liftCall() || w.openKitchen();
    if (!t && hit(B.START)) w.hooks.onPadStart?.();
    save();
  }
}
