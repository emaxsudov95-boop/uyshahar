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

export function loadGLTF(url) {
  if (!cache.has(url)) {
    progress.total++;
    emit();
    cache.set(
      url,
      new Promise((resolve, reject) => {
        loader.load(
          url,
          (g) => {
            progress.loaded++;
            emit();
            resolve(g);
          },
          undefined,
          (e) => {
            progress.loaded++;
            emit();
            console.warn('Model yuklanmadi:', url, e);
            reject(e);
          }
        );
      })
    );
  }
  return cache.get(url);
}

export function loadTexture(url) {
  return new Promise((resolve) => {
    new THREE.TextureLoader().load(url, resolve, undefined, () => resolve(null));
  });
}
