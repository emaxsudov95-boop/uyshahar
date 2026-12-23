// 3D modellar: avtomobil — three.js namunalar CDN'idan; odamlar — loyihaning o'zida (public/models/people).
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as THREE from 'three';

const BASE = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/';
export const MODELS = {
  car: BASE + 'ferrari.glb',
  carShadow: BASE + 'ferrari_ao.png',
};

// Haqiqiy odam modellari — Microsoft Rocketbox (MIT litsenziya), siqilgan GLB
const PEOPLE = import.meta.env.BASE_URL + 'models/people/';
export const HUMANS = ['female-01', 'male-02', 'female-02', 'male-03', 'female-04', 'male-06', 'female-09', 'male-08', 'female-15', 'male-14'].map(
  (n) => PEOPLE + n + '.glb'
);
export const HUMAN_ANIMS = PEOPLE + 'anims.glb';
export const PEOPLE_BYTES = 4352880; // hammasi birga — yuklanish foizi uchun

const draco = new DRACOLoader();
draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
const loader = new GLTFLoader();
loader.setDRACOLoader(draco);
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();

export const progress = { loaded: 0, total: 0, listeners: new Set() };
function emit() {
  for (const fn of progress.listeners) fn(progress);
}

// ─────────── sekin yoki uziladigan internet ───────────
const STALL = 20000; // shuncha vaqt bitta ham bayt kelmasa — ulanish uzilgan, qaytadan so'raymiz
const PAUSE = [1000, 2000, 4000, 8000, 15000]; // urinishlar orasidagi tanaffus
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Internet umuman yo'q bo'lsa — qaytishini kutamiz (behuda urinmaymiz) */
function online() {
  if (navigator.onLine !== false) return Promise.resolve();
  return new Promise((r) => {
    const done = () => {
      clearTimeout(t);
      removeEventListener('online', done);
      r();
    };
    const t = setTimeout(done, 30000);
    addEventListener('online', done);
  });
}

/** Faylni yuklash. Uzilib qolsa — qayta urinadi va (o'z serverimizda) kelgan joyidan davom ettiradi. onBytes(kelgan) */
export async function download(url, { tries = 6, onBytes } = {}) {
  const own = new URL(url, location.href).origin === location.origin;
  let parts = [],
    got = 0,
    tag = '';
  for (let k = 1; ; k++) {
    await online();
    const ac = new AbortController(),
      from = got;
    let timer;
    const alive = () => {
      clearTimeout(timer);
      // protsessor band bo'lgani uchun kechikkan bo'lsa — kelgan baytlarni o'qib olishga yana 3 soniya
      timer = setTimeout(() => (timer = setTimeout(() => ac.abort(), 3000)), STALL);
    };
    try {
      alive();
      const r = await fetch(url, { signal: ac.signal, headers: got && tag ? { Range: `bytes=${got}-`, 'If-Range': tag } : {} });
      alive();
      const html = /text\/html/.test(r.headers.get('content-type') || ''); // fayl yo'q — o'rniga sahifa qaytgan
      // boshidan keldi (yoki davomi yo'q). Vaqtinchalik xatoda (502…) kelgan qism saqlanib qoladi
      if (r.status === 200 || r.status === 416) {
        parts = [];
        got = 0;
      }
      if (!r.ok || html) throw Object.assign(new Error(`${r.status} ${url}`), { fatal: html || [400, 401, 403, 404, 410].includes(r.status) });
      const plain = own && !r.headers.get('content-encoding'); // siqilmagan bo'lsa — hajmini tekshirsa va davom ettirsa bo'ladi
      tag = (plain && r.headers.get('etag')) || '';
      const need = plain ? got + (+r.headers.get('content-length') || 0) : 0;
      const rd = r.body.getReader();
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        alive();
        parts.push(value);
        got += value.length;
        onBytes?.(got);
      }
      if (got < need) throw new Error('uzildi: ' + url);
      clearTimeout(timer);
      return await new Blob(parts).arrayBuffer();
    } catch (e) {
      clearTimeout(timer);
      const moved = got > from;
      if (moved) k = 1; // oldinga siljiyapti — urinishlar qaytadan sanaladi
      if (e.fatal || k >= tries) throw e;
      await sleep(moved ? 300 : PAUSE[Math.min(k, PAUSE.length) - 1]);
    }
  }
}

let left = 0, // hali kelmagan muhim modellar (odamlar): ovozlar ularni kutadi (sounds.js)
  idle = [];
function important(job) {
  left++;
  return job.finally(() => {
    if (!--left) for (const f of idle.splice(0)) f();
  });
}
export const modelsBusy = () => left > 0;
/** Odam modellari kelib bo'lishini kutish (ko'pi bilan max ms) */
export const modelsIdle = (max) => (left ? Promise.race([new Promise((r) => idle.push(r)), sleep(max)]) : Promise.resolve());

/** GLB model. first — muhim model (ovozlardan oldin). Xato bo'lsa keshdan chiqadi: keyin yana so'rasa bo'ladi */
export function loadGLTF(url, { first = false, ...opts } = {}) {
  if (!cache.has(url)) {
    progress.total++;
    emit();
    const get = () => download(url, opts);
    const p = (first ? important(get()) : get()).then((buf) => loader.parseAsync(buf, THREE.LoaderUtils.extractUrlBase(url)));
    const end = () => {
      progress.loaded++;
      emit();
    };
    p.then(end, (e) => {
      console.warn('Model yuklanmadi:', url, e);
      cache.delete(url);
      end();
    });
    cache.set(url, p);
  }
  return cache.get(url);
}

export function loadTexture(url) {
  return new Promise((resolve) => {
    new THREE.TextureLoader().load(url, resolve, undefined, () => resolve(null));
  });
}
