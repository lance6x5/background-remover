import { describe, it, expect } from 'vitest';
import { createModelLoader } from '../src/lib/loader.js';

/** Minimal fakes of the Transformers.js pieces the loader touches. */
function fakeTensor(values) {
  return {
    data: Float32Array.from(values),
    sigmoided: false,
    sigmoid_() {
      this.sigmoided = true;
      this.data = this.data.map((x) => 1 / (1 + Math.exp(-x)));
      return this;
    },
    mul_(k) {
      this.data = this.data.map((x) => x * k);
      return this;
    },
    to(type) {
      return { type, data: Uint8ClampedArray.from(this.data), source: this };
    },
  };
}

function fakeT({ modelType = 'isnet', inputNames = ['pixel_values'], output = [0.2, 0.9] } = {}) {
  const calls = [];
  const tensor = fakeTensor(output);
  const makeCls = (name, types) => ({
    supports: (t) => types.includes(t),
    from_pretrained: async (repo, opts) => {
      calls.push({ what: name, repo, ...opts, progress_callback: typeof opts.progress_callback });
      const model = async (inputs) => {
        calls.push({ what: 'run', feeds: Object.keys(inputs) });
        return { out0: [tensor] };
      };
      model.sessions = { model: { inputNames, outputNames: ['out0'] } };
      model.dispose = async () => calls.push({ what: 'dispose' });
      return model;
    },
  });
  const T = {
    AutoConfig: { from_pretrained: async (repo, opts) => (calls.push({ what: 'config', repo, revision: opts.revision }), { model_type: modelType }) },
    AutoProcessor: {
      from_pretrained: async (repo, opts) => {
        calls.push({ what: 'processor', repo, revision: opts.revision });
        return async () => ({ pixel_values: 'PV' });
      },
    },
    AutoModelForImageSegmentation: makeCls('imageseg', ['isnet', 'birefnet']),
    AutoModelForSemanticSegmentation: makeCls('semantic', ['modnet']),
    AutoModelForUniversalSegmentation: makeCls('universal', []),
    RawImage: {
      fromTensor: (t) => ({
        resize: async (w, h) => ({ data: t.data, width: w, height: h, channels: 1, from: t }),
      }),
    },
  };
  return { T, calls, tensor };
}

describe('model loader (no pipeline, pinned revision everywhere)', () => {
  it('passes the revision to config, processor and model, with device and dtype', async () => {
    const { T, calls } = fakeT();
    const load = createModelLoader(T);
    await load('image-segmentation', 'org/repo', { revision: 'abc123', device: 'wasm', dtype: 'q8', progress_callback: () => {} });
    expect(calls.find((c) => c.what === 'config').revision).toBe('abc123');
    expect(calls.find((c) => c.what === 'processor').revision).toBe('abc123');
    expect(calls.find((c) => c.what === 'imageseg')).toMatchObject({ repo: 'org/repo', revision: 'abc123', device: 'wasm', dtype: 'q8', progress_callback: 'function' });
  });
  it('picks the model class that supports the config type', async () => {
    const { T, calls } = fakeT({ modelType: 'modnet' });
    await createModelLoader(T)('x', 'Xenova/modnet', { revision: 'r' });
    expect(calls.some((c) => c.what === 'semantic')).toBe(true);
  });
  it('rejects unsupported model types', async () => {
    const { T } = fakeT({ modelType: 'llama' });
    let err;
    try {
      await createModelLoader(T)('x', 'y', {});
    } catch (e) {
      err = e;
    }
    expect(err?.message).toMatch(/Unsupported model type "llama"/);
  });
  it('keeps probabilities as they are and resizes the mask to the image', async () => {
    const { T, tensor } = fakeT({ output: [0, 0.5, 1] });
    const run = await createModelLoader(T)('x', 'y', {});
    const [{ mask }] = await run({ width: 3, height: 1 });
    expect(tensor.sigmoided).toBe(false);
    expect(Array.from(mask.data)).toEqual([0, 128, 255]);
    expect(mask.width).toBe(3);
    expect(mask.from.type).toBe('uint8');
  });
  it('applies a sigmoid to logits', async () => {
    const { T, tensor } = fakeT({ output: [-6, 0, 6] });
    const run = await createModelLoader(T)('x', 'y', {});
    const [{ mask }] = await run({ width: 3, height: 1 });
    expect(tensor.sigmoided).toBe(true);
    expect(mask.data[0]).toBeLessThan(2);
    expect(mask.data[1]).toBe(128);
    expect(mask.data[2]).toBeGreaterThan(253);
  });
  it('feeds pixel_values under the session input name (e.g. MODNet "input")', async () => {
    const { T, calls } = fakeT({ inputNames: ['input'] });
    const run = await createModelLoader(T)('x', 'y', {});
    await run({ width: 2, height: 1 });
    expect(calls.find((c) => c.what === 'run').feeds).toContain('input');
    await run.dispose();
    expect(calls.at(-1).what).toBe('dispose');
  });
});
