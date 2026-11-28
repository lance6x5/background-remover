import { describe, it, expect } from 'vitest';
import { MODELS, DEFAULT_MODEL, getModel, resolvePlan, fallbackPlan, sizeSummary, ortFiles, modelCardUrl } from '../src/lib/models.js';
import { createSegmenter, friendlyError, isDownloadError, maskFromOutput } from '../src/lib/segmenter.js';

describe('model registry', () => {
  it('pins every model to an exact commit and a permissive license', () => {
    for (const m of MODELS) {
      expect(m.revision).toMatch(/^[0-9a-f]{40}$/);
      expect(['Apache-2.0', 'MIT']).toContain(m.license);
      expect(m.commercialUse).toBe(true);
      expect(modelCardUrl(m)).toBe(`https://huggingface.co/${m.repo}`);
    }
  });
  it('never offers the non-commercial BRIA models', () => {
    expect(MODELS.some((m) => /briaai|RMBG-[12]/i.test(m.repo))).toBe(false);
  });
  it('default is the General model and works without WebGPU', () => {
    expect(DEFAULT_MODEL).toBe('general');
    expect(getModel('nope').id).toBe('general');
    expect(resolvePlan(getModel('general'), { webgpu: false })).toEqual({ device: 'wasm', dtype: 'q8', reason: 'WebGPU is not available in this browser' });
  });
});

describe('resolvePlan', () => {
  const general = getModel('general');
  const portrait = getModel('portrait');
  const detail = getModel('detail');
  it('uses fp16 on WebGPU with shader-f16', () => {
    expect(resolvePlan(general, { webgpu: true, f16: true })).toEqual({ device: 'webgpu', dtype: 'fp16', reason: '' });
  });
  it('falls back to WASM q8 when the GPU has no fp16', () => {
    const p = resolvePlan(general, { webgpu: true, f16: false });
    expect(p.device).toBe('wasm');
    expect(p.dtype).toBe('q8');
  });
  it('MODNet runs fp32 on WebGPU even without fp16', () => {
    expect(resolvePlan(portrait, { webgpu: true, f16: false })).toEqual({ device: 'webgpu', dtype: 'fp32', reason: '' });
  });
  it('respects "WASM only"', () => {
    expect(resolvePlan(general, { webgpu: true, f16: true, pref: 'wasm' })).toEqual({ device: 'wasm', dtype: 'q8', reason: 'WASM selected in Settings' });
  });
  it('BiRefNet Lite needs WebGPU + fp16, otherwise explains why', () => {
    expect(resolvePlan(detail, { webgpu: true, f16: true })).toEqual({ device: 'webgpu', dtype: 'fp16', reason: '' });
    expect(resolvePlan(detail, { webgpu: false }).error).toMatch(/only runs on WebGPU/);
    expect(resolvePlan(detail, { webgpu: true, f16: false }).error).toMatch(/fp16/);
    expect(resolvePlan(detail, { webgpu: true, f16: true, pref: 'wasm' }).error).toMatch(/WASM only/);
    expect(fallbackPlan(detail)).toBeNull();
    expect(fallbackPlan(general)).toEqual({ device: 'wasm', dtype: 'q8' });
  });
  it('size summaries', () => {
    expect(sizeSummary(general)).toBe('≈88 MB (WebGPU) / ≈44 MB (CPU)');
    expect(sizeSummary(portrait)).toBe('≈26 MB (WebGPU or CPU)');
    expect(sizeSummary(detail)).toBe('≈115 MB (WebGPU) / WebGPU only');
  });
});

describe('ortFiles', () => {
  it('uses the asyncify build normally and the plain build on old Safari without WebGPU', () => {
    expect(ortFiles('Mozilla/5.0 Chrome/140', 'Google Inc.', true).mjs).toBe('ort-wasm-simd-threaded.asyncify.mjs');
    expect(ortFiles('Mozilla/5.0 Version/17.4 Safari/605', 'Apple Computer, Inc.', false).wasm).toBe('ort-wasm-simd-threaded.wasm');
  });
});

// ---------------------------------------------------------------- segmenter with a fake model

function fakeImage(data, w, h) {
  return { data, width: w, height: h, channels: 4 };
}

function harness({ caps = { webgpu: true, f16: true }, failOn = {}, maskValue = 200 } = {}) {
  const posts = [];
  const calls = [];
  const pipelineFn = async (task, repo, opts) => {
    calls.push({ task, repo, ...opts, progress_callback: undefined });
    opts.progress_callback?.({ status: 'progress', file: 'onnx/model.onnx', loaded: 50, total: 100 });
    opts.progress_callback?.({ status: 'done', file: 'onnx/model.onnx' });
    if (failOn.load?.(opts)) throw new Error(failOn.loadMessage || 'WebGPU device lost');
    const run = async (img) => {
      if (failOn.run?.(opts)) throw new Error('Too many storage buffers in shader');
      return [{ label: null, score: null, mask: { data: new Uint8ClampedArray(img.width * img.height).fill(maskValue), width: img.width, height: img.height, channels: 1 } }];
    };
    run.dispose = async () => {};
    return run;
  };
  const seg = createSegmenter({ pipelineFn, getCaps: async () => caps, makeImage: fakeImage, post: (m) => posts.push(m), now: () => 0 });
  return { seg, posts, calls };
}

const job = (extra = {}) => ({ type: 'segment', id: '1', rgba: new Uint8ClampedArray(4 * 6 * 4).buffer, width: 4, height: 6, model: 'general', backend: 'auto', ...extra });

describe('segmenter (mocked Transformers.js)', () => {
  it('loads the pinned revision with the planned device/dtype and returns a mask', async () => {
    const { seg, posts, calls } = harness();
    await seg.handle(job());
    expect(calls[0]).toMatchObject({ task: 'image-segmentation', repo: 'onnx-community/ormbg-ONNX', revision: getModel('general').revision, device: 'webgpu', dtype: 'fp16' });
    const types = posts.map((p) => p.type);
    expect(types).toEqual(['status', 'download', 'download', 'status', 'mask']);
    const mask = posts.find((p) => p.type === 'mask');
    expect(mask.width).toBe(4);
    expect(mask.height).toBe(6);
    expect(new Uint8ClampedArray(mask.mask)[0]).toBe(200);
    expect(posts[2].percent).toBe(100);
  });
  it('reuses the loaded model for the next photo', async () => {
    const { seg, calls } = harness();
    await seg.handle(job());
    await seg.handle(job({ id: '2' }));
    expect(calls).toHaveLength(1);
  });
  it('falls back to WASM when WebGPU fails to load (not a download error)', async () => {
    const { seg, posts, calls } = harness({ failOn: { load: (o) => o.device === 'webgpu' } });
    await seg.handle(job());
    expect(calls.map((c) => c.device)).toEqual(['webgpu', 'wasm']);
    expect(posts.find((p) => p.type === 'mask').device).toBe('wasm');
    expect(posts.filter((p) => p.type === 'status').some((p) => /WebGPU failed/.test(p.reason))).toBe(true);
  });
  it('falls back to WASM when WebGPU fails while running', async () => {
    const { seg, posts, calls } = harness({ failOn: { run: (o) => o.device === 'webgpu' } });
    await seg.handle(job());
    expect(calls.map((c) => c.device)).toEqual(['webgpu', 'wasm']);
    expect(posts.at(-1).type).toBe('mask');
  });
  it('reports download errors without retrying on WASM', async () => {
    const { seg, posts, calls } = harness({ failOn: { load: () => true, loadMessage: 'Forbidden access to file: "https://huggingface.co/x/config.json"' } });
    await seg.handle(job());
    expect(calls).toHaveLength(1);
    const err = posts.at(-1);
    expect(err.type).toBe('error');
    expect(err.id).toBe('1');
    expect(err.message).toMatch(/Couldn't download ORMBG/);
  });
  it('refuses BiRefNet without WebGPU with a clear message and no download', async () => {
    const { seg, posts, calls } = harness({ caps: { webgpu: false, f16: false } });
    await seg.handle(job({ model: 'detail' }));
    expect(calls).toHaveLength(0);
    expect(posts.at(-1).message).toMatch(/only runs on WebGPU/);
  });
  it('maskFromOutput takes the first channel of multi-channel masks', () => {
    const m = maskFromOutput({ data: Uint8ClampedArray.from([9, 1, 1, 255, 7, 2, 2, 255]), width: 2, height: 1, channels: 4 });
    expect(Array.from(m)).toEqual([9, 7]);
  });
  it('error classification', () => {
    expect(isDownloadError(new Error('Failed to fetch'))).toBe(true);
    expect(isDownloadError(new Error('bad_alloc'))).toBe(false);
    expect(friendlyError(new Error('std::bad_alloc'))).toMatch(/ran out of memory/);
  });
});
