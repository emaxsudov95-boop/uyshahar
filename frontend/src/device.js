// Qurilma turi: telefon/planshet (sensorli ekran) yoki kompyuter, kuchsiz yoki kuchli.
// Grafika sifatini avtomatik tanlash (engine.js) va telefon boshqaruvini ko'rsatish (ui/touch.js) uchun.
const ua = navigator.userAgent || '';
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const iPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;

/** Sensorli ekranli telefon yoki planshet */
export const IS_MOBILE = /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua) || iPadOS || (coarse && Math.min(screen.width, screen.height) < 900);

/** Barmoq bilan boshqariladi (sichqoncha yo'q) — ekranda joystik va tugmalar ko'rsatiladi */
export const IS_TOUCH = IS_MOBILE || (coarse && navigator.maxTouchPoints > 0);

/** Kam xotira yoki kam yadroli protsessor */
export const LOW_SPEC = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;

/** Videokarta nomi bo'yicha: dasturiy (GPU yo'q) yoki eski/kuchsiz integratsiyalashgan */
export function gpuTier(gl) {
  let name = '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  } catch {
    /* ba'zi brauzerlar nomini bermaydi */
  }
  if (/SwiftShader|llvmpipe|Software|Basic Render|Microsoft Basic/i.test(name)) return { name, tier: 0 };
  if (/Intel\(R\) (HD|UHD) Graphics( [1-6]\d{2,3})?\b|Intel.*(GMA|HD Graphics)|Mali-[GT]?[1-7]\d?\b|Adreno \(TM\) [1-5]\d\d|PowerVR|Vivante|VideoCore/i.test(name)) return { name, tier: 1 };
  return { name, tier: 2 };
}

/** Videokarta turini asosiy kanvas yaratilmasdan oldin bilish (silliq chekkalar — antialias — faqat yaratishda tanlanadi) */
export function probeGpu() {
  const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
  if (!gl) return { name: '', tier: 1 };
  const r = gpuTier(gl);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return r;
}
