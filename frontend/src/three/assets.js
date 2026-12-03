// 3D modellar (odamlar va avtomobillar) — three.js rasmiy namunalar CDN'idan yuklanadi.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import * as THREE from 'three';

const BASE = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/';
export const MODELS = {
  person: BASE + 'Soldier.glb',
  person2: BASE + 'Michelle.glb',
  car: BASE + 'ferrari.glb',
  carShadow: BASE + 'ferrari_ao.png',
};

const draco = new DRACOLoader();
draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
const loader = new GLTFLoader();
loader.setDRACOLoader(draco);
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
