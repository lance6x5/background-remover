/**
 * Background-removal models offered in Clearcut. The user's browser downloads
 * the weights once from the Hugging Face Hub (pinned to an exact commit) and
 * Transformers.js caches them in the Cache API. Photos are never uploaded.
 *
 * License review (weights, as published on each model card):
 *  - ORMBG       Apache-2.0  (Maximilian Schirrmacher; ONNX by onnx-community)
 *  - MODNet      Apache-2.0  (Ke et al.; ONNX by Xenova)
 *  - BiRefNet Lite MIT       (Zheng Peng et al.; ONNX by onnx-community)
 * All three are permissive and allow commercial use, so none of them blocks
 * Silverlight DevTech from offering commercial licenses of the app.
 *
 * Deliberately NOT offered: BRIA RMBG-1.4 (bria-rmbg-1.4 license) and
 * RMBG-2.0 (CC BY-NC 4.0). Both are non-commercial only.
 */

/** Models, in the order shown in the UI. Sizes are approximate MB per precision. */
export const MODELS = [
  {
    id: 'general',
    label: 'General',
    name: 'ORMBG',
    repo: 'onnx-community/ormbg-ONNX',
    revision: '33d7cc32d4a8c7a9f9e7654bfc775cf015ae61de',
    license: 'Apache-2.0',
    licenseUrl: 'https://www.apache.org/licenses/LICENSE-2.0',
    commercialUse: true,
    upstream: 'https://github.com/schirrmacher/ormbg',
    arch: 'IS-Net (convolutional)',
    bestFor: 'People and everyday objects. Runs well on any device.',
    sizesMB: { fp16: 88, q8: 44 },
    // fp16 needs the WebGPU "shader-f16" feature; without it we use 8-bit on WASM.
    plans: { webgpu: 'fp16', wasm: 'q8' },
  },
  {
    id: 'portrait',
    label: 'Portrait (fast)',
    name: 'MODNet',
    repo: 'Xenova/modnet',
    revision: 'fa2fa546052fba4c08921230a26cc69a333fca12',
    license: 'Apache-2.0',
    licenseUrl: 'https://www.apache.org/licenses/LICENSE-2.0',
    commercialUse: true,
    upstream: 'https://github.com/ZHKKKe/MODNet',
    arch: 'MobileNetV2 matting network',
    bestFor: 'Head-and-shoulders photos of people: small and fast, soft hair edges. Not for objects.',
    sizesMB: { fp32: 26 },
    plans: { webgpu: 'fp32', wasm: 'fp32', webgpuNoF16: 'fp32' },
  },
  {
    id: 'detail',
    label: 'High detail (experimental)',
    name: 'BiRefNet Lite',
    repo: 'onnx-community/BiRefNet_lite-ONNX',
    revision: 'de15b22ba131738a16dff04aab8bdf8dc32e3ac1',
    license: 'MIT',
    licenseUrl: 'https://github.com/ZhengPeng7/BiRefNet/blob/main/LICENSE',
    commercialUse: true,
    upstream: 'https://github.com/ZhengPeng7/BiRefNet',
    arch: 'Swin transformer (1024 × 1024)',
    bestFor: 'Products, pets and fine detail. Needs WebGPU with fp16 and plenty of graphics memory; it fails on some GPUs.',
    sizesMB: { fp16: 115 },
    // Too memory-hungry for WebAssembly (it runs out of memory in most browsers), so WebGPU only.
    plans: { webgpu: 'fp16' },
  },
];

export const DEFAULT_MODEL = 'general';

export function getModel(id) {
  return MODELS.find((m) => m.id === id) || MODELS.find((m) => m.id === DEFAULT_MODEL);
}

export function modelCardUrl(model) {
  return `https://huggingface.co/${model.repo}`;
}

/**
 * Decide device + precision for a model from what the browser offers.
 * caps: { webgpu: boolean (adapter found), f16: boolean (shader-f16), pref: 'auto'|'wasm' }
 * Returns { device, dtype, reason } or { error } when the model can't run here.
 */
export function resolvePlan(model, caps = {}) {
  const { webgpu = false, f16 = false, pref = 'auto' } = caps;
  const useGpu = pref !== 'wasm' && webgpu;
  const plans = model.plans;
  if (useGpu) {
    if (plans.webgpu === 'fp16' && !f16) {
      if (plans.webgpuNoF16) return { device: 'webgpu', dtype: plans.webgpuNoF16, reason: '' };
      if (plans.wasm) return { device: 'wasm', dtype: plans.wasm, reason: 'Your GPU has no fp16 support, so the CPU is used' };
      return { error: `${model.name} needs a graphics card with WebGPU fp16 support, which this browser doesn't offer. Use the General model instead.` };
    }
    return { device: 'webgpu', dtype: plans.webgpu, reason: '' };
  }
  if (!plans.wasm) {
    const why = pref === 'wasm' ? 'Settings are set to WASM only' : 'WebGPU is not available in this browser';
    return { error: `${model.name} only runs on WebGPU (${why}). Use the General model instead.` };
  }
  const reason = pref === 'wasm' ? 'WASM selected in Settings' : webgpu ? '' : 'WebGPU is not available in this browser';
  return { device: 'wasm', dtype: plans.wasm, reason };
}

/** WASM fallback plan after WebGPU failed at run time, or null if the model has none. */
export function fallbackPlan(model) {
  return model.plans.wasm ? { device: 'wasm', dtype: model.plans.wasm } : null;
}

/** "≈44 MB" for the precision a plan would download. */
export function sizeLabel(model, dtype) {
  const mb = model.sizesMB[dtype] ?? Object.values(model.sizesMB)[0];
  return `≈${mb} MB`;
}

/** All download sizes, e.g. "≈88 MB (WebGPU) / ≈44 MB (CPU)". */
export function sizeSummary(model) {
  const parts = [];
  if (model.plans.webgpu) parts.push(`${sizeLabel(model, model.plans.webgpu)} (WebGPU)`);
  if (model.plans.wasm && model.plans.wasm !== model.plans.webgpu) parts.push(`${sizeLabel(model, model.plans.wasm)} (CPU)`);
  if (model.plans.wasm && model.plans.wasm === model.plans.webgpu) return `${sizeLabel(model, model.plans.wasm)} (WebGPU or CPU)`;
  if (!model.plans.wasm) parts.push('WebGPU only');
  return parts.join(' / ');
}

/**
 * ONNX Runtime WASM files to load (self-hosted under <base>/ort/).
 * Mirrors Transformers.js' own choice: the "asyncify" build (which also
 * powers WebGPU), except Safari < 26 without WebGPU, which needs the plain build.
 * (Same logic as Hushscribe.)
 */
export function ortFiles(userAgent = '', vendor = '', hasWebGpu = false) {
  const isSafari = vendor.includes('Apple') && !/CriOS|FxiOS|EdgiOS|OPiOS|mercury|brave/i.test(userAgent) && !userAgent.includes('Chrome') && !userAgent.includes('Android');
  const m = userAgent.match(/Version\/(\d+)/);
  const below26 = isSafari && (m ? parseInt(m[1], 10) < 26 : false);
  const suffix = below26 && !hasWebGpu ? '' : '.asyncify';
  return { mjs: `ort-wasm-simd-threaded${suffix}.mjs`, wasm: `ort-wasm-simd-threaded${suffix}.wasm` };
}

/** Longest side of the copy sent to the model. All models work at ≤1024 px, so more only costs memory. */
export const INFERENCE_MAX_SIDE = 1280;
