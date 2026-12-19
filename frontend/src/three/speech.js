// Ko'chadagi odamlar gapiradi: yaqinlashsangiz salom beradi, E bossangiz suhbatlashadi, telefonda gaplashayotgani
// eshitiladi, mashina yonidan shitob bilan o'tsa — cho'chib ketadi. Ovoz — o'zbekcha yozuvlar (public/sounds/v_*),
// masofa va tomonga qarab eshitiladi; har bir gap ekranda subtitr bo'lib chiqadi (ovoz o'chiq bo'lsa ham).
import { Faces } from './faces.js';

const NAMES = { sodiq: 'Sodiqjon', rustam: 'Rustamjon', farruh: 'Farruh aka', dilzoda: 'Dilzoda', laylo: 'Laylo' };
// k: hi — salom, chat — suhbat, night — kechki gap, tel — telefonda, scared — cho'chiganda; d — davomiyligi (s)
const LINES = [
  ['sodiq_hi', 'hi', 2.2, 'Assalomu alaykum! Yaxshimisiz?'],
  ['sodiq_havo', 'chat', 3.0, "Bugun havo zo'r-a! Sayr qilgani chiqdim.", 'day'],
  ['sodiq_ferrari', 'chat', 3.8, "Anavi qizil Ferrarini ko'rdingizmi? Zo'r mashina ekan!"],
  ['sodiq_tel', 'tel', 4.9, "Alo? Ha, eshityapman. Hozir yo'ldaman, besh daqiqada yetib boraman."],
  ['sodiq_qorq', 'scared', 1.6, "Hoy! Ehtiyot bo'ling!"],
  ['rustam_hi', 'hi', 2.6, "Salom! Sensey City'ga xush kelibsiz."],
  ['rustam_market', 'chat', 3.3, 'Kechirasiz, Sensey Market qaysi tomonda edi?'],
  ['rustam_qalay', 'chat', 2.4, 'Qalaysiz, birodar? Ishlar joyidami?'],
  ['rustam_tel', 'tel', 5.2, "Yo'q, yo'q, o'sha uyni olmoqchimiz. Hovuzi ham bor ekan, narxi ham yaxshi."],
  ['rustam_qorq', 'scared', 1.9, 'Hoy, sekinroq haydang!'],
  ['farruh_hi', 'hi', 2.8, "Vaalaykum assalom, bo'tam. Omon bo'ling."],
  ['farruh_yol', 'chat', 3.8, "Yo'ldan o'tayotganda ehtiyot bo'ling, mashinalar tez yuradi."],
  ['farruh_kech', 'night', 3.5, "Kech bo'lib qoldi. Uydagilar xavotir olmasin, bo'tam."],
  ['farruh_qorq', 'scared', 2.4, "Iya! Sekinroq yuring, bo'tam."],
  ['dilzoda_hi', 'hi', 2.4, 'Assalomu alaykum! Yaxshi yuribsizmi?'],
  ['dilzoda_kun', 'chat', 3.0, 'Voy, bugun qanday chiroyli kun-a!', 'day'],
  ['dilzoda_tel', 'tel', 4.9, "Alo, oyijon? Ha, non olaman. Xo'p, xo'p, tez boraman."],
  ['dilzoda_qorq', 'scared', 2.4, "Voy! Qo'rqitib yubordingiz-ku!"],
  ['laylo_hi', 'hi', 2.3, 'Salom! Bu yerda yangimisiz?'],
  ['laylo_sohil', 'chat', 4.1, "Sohilda quyosh botishi juda chiroyli bo'ladi, albatta boring."],
  ['laylo_osh', 'chat', 3.8, "Sensey Oshxonaning oshi juda mazali, tatib ko'ring!"],
  ['laylo_kech', 'night', 3.4, 'Kechasi shahar chiroqlari boshqacha chiroyli-da.'],
  ['laylo_qorq', 'scared', 3.7, 'Voy, sal qolsa urib yubordi-ya! Sekinroq haydang!'],
].map(([f, k, d, t, when]) => ({ f: 'v_' + f, who: f.split('_')[0], k, d, t, when }));
// odam modeli (assets.js → HUMANS tartibi) → ovoz egasi
const VOICE_OF = ['dilzoda', 'sodiq', 'laylo', 'farruh', 'dilzoda', 'rustam', 'laylo', 'sodiq', 'dilzoda', 'rustam'];
export const TALK = 'E — gaplashish';

export class Speech {
  constructor(world) {
    this.world = world;
    this.faces = new Faces();
    this.cur = null; // hozir gapirayotgan: { p, line, t, dur, … }
    this.cool = 3;
    this.near = null;
    this.talk = { obj: null, amp: 0, phone: false };
  }

  _who(p) {
    return (p.who ||= VOICE_OF[this.world.people.types.indexOf(p.type)] || (p.type.gender === 'f' ? 'laylo' : 'sodiq'));
  }

  _pick(p, kinds) {
    const who = this._who(p);
    const night = (this.world.engine.nightFactor || 0) > 0.6;
    const list = LINES.filter((l) => l.who === who && kinds.includes(l.k) && !(l.k === 'night' && !night) && !(l.when === 'day' && night) && !(l.f === 'v_sodiq_ferrari' && !this._sportNear(p.pos)));
    // oxirgi aytganlarini takrorlamasin
    const fresh = list.filter((l) => !p.said?.includes(l.f));
    if (!fresh.length) {
      p.said = [];
      return list[Math.floor(Math.random() * list.length)] || null;
    }
    return fresh[Math.floor(Math.random() * fresh.length)];
  }

  _sportNear(pos) {
    const T = this.world.traffic;
    const red = (c) => {
      const h = c.color?.isColor ? c.color.getHex() : c.color ?? 0;
      return ((h >> 16) & 255) > 120 && ((h >> 8) & 255) < 70;
    };
    const ok = (c) => c.kind === 'sport' && red(c) && Math.hypot((c.pos || c).x - pos.x, (c.pos || c).z - pos.z) < 60;
    return T.moving.some(ok) || (T._static || []).some(ok);
  }

  say(p, line) {
    if (!line || this.cur) return false;
    const audio = this.world.street.audio;
    const c = (this.cur = { p, line, t: 0, dur: line.d + 0.5, phone: line.k === 'tel', wait: 0 });
    (p.said ||= []).push(line.f);
    if (p.mode === 'stop') p.timer = Math.max(p.timer, line.d + 2); // gapini tugatmay ketib qolmasin
    if (audio?.enabled && audio.active) {
      c.wait = 1.6; // yozuv yuklanguncha shuncha kutamiz, keyin ovozsiz subtitr chiqadi
      audio.bank.load(line.f).then((buf) => {
        if (this.cur !== c || !c.wait) return;
        c.wait = 0;
        if (buf) this._play(c, audio);
        this._show(c);
      });
    } else this._show(c);
    return true;
  }

  _play(c, audio) {
    const n = audio.bank.play(c.line.f, audio.master, { gain: 0 });
    if (!n) return;
    const ac = audio.ac;
    // masofa va tomon har kadrda yangilanadi; lab harakati uchun ovoz kuchini o'lchaymiz
    c.n = n;
    c.an = ac.createAnalyser();
    c.an.fftSize = 512;
    c.buf = new Float32Array(512);
    n.src.connect(c.an);
    n.g.disconnect();
    c.pan = ac.createStereoPanner();
    n.g.connect(c.pan).connect(audio.master);
    c.audio = audio;
    c.dur = n.src.buffer.duration + 0.35;
  }

  _show(c) {
    c.shown = true;
    this.world.hooks.onSubtitle?.({ name: NAMES[c.line.who], text: c.line.t, phone: c.phone, scared: c.line.k === 'scared' });
  }

  stop() {
    const c = this.cur;
    if (!c) return;
    this.cur = null;
    this.talk.obj = null;
    if (c.n) {
      const t = c.audio.ac.currentTime;
      c.n.g.gain.setTargetAtTime(0, t, 0.05);
      c.n.src.stop(t + 0.3);
      setTimeout(() => c.pan.disconnect(), 500);
    }
    if (c.shown) this.world.hooks.onSubtitle?.(null);
  }

  /** Yoniga kelingan odam bo'lsa: "E — gaplashish" */
  prompt() {
    return this.near && this.cur?.p !== this.near ? TALK : null;
  }

  interact() {
    const p = this.near;
    if (!p || this.cur?.p === p) return false;
    this.stop();
    const first = !p.greetT || performance.now() - p.greetT > 120000;
    const line = this._pick(p, first ? ['hi'] : ['chat', 'night']);
    if (!this.say(p, line)) return false;
    p.greetT = performance.now();
    // to'xtab, o'girilib gaplashadi
    p.mode = 'stop';
    p.faceOffset = 0;
    p.timer = line.d + 3.5;
    this.cool = 6;
    return true;
  }

  update(dt) {
    const w = this.world;
    const st = w.street;
    const cam = w.camera.position;
    const ppl = w.people;
    if (!ppl.ready) return;
    if (!st.active) {
      if (this.cur) this.stop();
      this.near = null;
      this.talk.obj = null;
      return;
    }
    this.cool -= dt;
    const car = st.driving;
    const me = car || st.pos;
    const now = performance.now();

    // ── gapirayotgan odam: ovoz joyi, lab, tugashi ──
    const c = this.cur;
    if (c) {
      if (c.wait > 0) {
        c.wait -= dt;
        if (c.wait <= 0) {
          c.wait = 0;
          this._show(c);
        }
      } else c.t += dt;
      const dx = c.p.pos.x - cam.x,
        dz = c.p.pos.z - cam.z;
      const d = Math.hypot(dx, dz);
      this.talk.obj = c.p.obj;
      this.talk.phone = c.phone;
      this.talk.amp = 0;
      if (c.n) {
        const t = c.audio.ac.currentTime;
        const g = (c.phone ? 0.85 : 1.15) * Math.pow(1 + Math.max(0, d - 1.5) / 3.2, -1.5) * (car ? 0.75 : 1);
        c.n.g.gain.setTargetAtTime(g, t, 0.04);
        c.pan.pan.setTargetAtTime(c.audio._pan(dx, dz, d) * 0.8, t, 0.05);
        c.an.getFloatTimeDomainData(c.buf);
        let s = 0;
        for (const v of c.buf) s += v * v;
        this.talk.amp = Math.sqrt(s / c.buf.length);
      } else if (c.shown) this.talk.amp = 0.07 + 0.07 * Math.sin(c.t * 17) * Math.sin(c.t * 5.3); // ovoz o'chiq — lab baribir qimirlaydi
      if (c.t > c.dur || d > 24) this.stop();
    }

    // ── atrofdagilar ──
    this.near = null;
    if (car) this._scare(car, now);
    else if (!st.anim && !st.resting) {
      const e = w.camera.matrixWorld.elements;
      const fl = Math.hypot(e[8], e[10]) || 1;
      const fx = -e[8] / fl,
        fz = -e[10] / fl;
      let best = 2.5;
      for (const p of ppl.list) {
        const dx = p.pos.x - me.x,
          dz = p.pos.z - me.z;
        const d = Math.hypot(dx, dz);
        if (d > 9 || !p.obj.visible) continue;
        const ahead = (dx * fx + dz * fz) / (d || 1);
        if (d < best && ahead > 0.55) {
          best = d;
          this.near = p;
        }
        if (this.cur || this.cool > 0) continue;
        const idle = p.idle?.getClip().name || '';
        if (p.speed < 0.1 && /cell_phone/.test(idle) && d < 8 && now - (p.telT || -1e9) > 40000) {
          // telefonda gaplashayotgan odam yonidan o'tyapmiz
          p.telT = now;
          if (this.say(p, this._pick(p, ['tel']))) this.cool = 9 + Math.random() * 6;
        } else if (d < 3.4 && ahead > 0.35 && now - (p.greetT || -1e9) > 100000) {
          // ro'para kelganda salom
          p.greetT = now;
          if (this.say(p, this._pick(p, this._who(p) === 'farruh' ? ['chat', 'night'] : ['hi']))) this.cool = 10 + Math.random() * 10;
        }
      }
    }
    this.faces.update(dt, ppl.avatars, cam, car ? null : cam, this.cur?.shown ? this.talk : null, st.body?.av);
  }

  /** Mashina yonidan tez o'tsa yoki signal chalinsa — cho'chigan odam gapiradi */
  _scare(car, now) {
    if (this.cur && this.cur.line.k === 'scared') return;
    const v = Math.abs(car.speed);
    const horn = !!this.world.street.audio?.hornNodes;
    if (v < 5 && !horn) return;
    if (now - (this.scareT || -1e9) < 6000) return;
    const fx = Math.sin(car.ry) * Math.sign(car.speed || 1),
      fz = Math.cos(car.ry) * Math.sign(car.speed || 1);
    for (const p of this.world.people.list) {
      const dx = p.pos.x - car.x,
        dz = p.pos.z - car.z;
      const along = dx * fx + dz * fz,
        side = Math.abs(dx * fz - dz * fx);
      const close = v >= 5 && side < 2.9 && along > -3 && along < 2 + v * 0.35;
      const honked = horn && side < 4 && along > 0 && along < 9;
      if (!close && !honked) continue;
      if (now - (p.scareT || -1e9) < 25000) continue;
      p.scareT = this.scareT = now;
      this.stop();
      this.say(p, this._pick(p, ['scared']));
      return;
    }
  }
}
