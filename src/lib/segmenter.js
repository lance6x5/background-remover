/**
 * Model loading + inference logic used by the worker, written against an
 * injected `pipelineFn` so it can be unit-tested with a fake model (the real
 * one is createModelLoader() from loader.js, wired up in src/worker/segment.worker.js).
 */
import { getModel, resolvePlan, fallbackPlan } from './models.js';
import { createProgressTracker } from './progress.js';

const DOWNLOAD_RE = /fetch|network|Failed to load|NetworkError|Forbidden|Unauthorized|Could not locate|not found|\b40[134]\b|\b5\d\d\b/i;

export function shortError(err) {
  return String(err?.message || err || 'unknown error').slice(0, 180);
}

export function isDownloadError(err) {
  return DOWNLOAD_RE.test(shortError(err));
}

export function friendlyError(err, modelName = 'the model') {
  const m = shortError(err);
  if (isDownloadError(err)) {
    return `Couldn't download ${modelName} (${m}). Check your connection; if a firewall or content filter blocks huggingface.co, model downloads won't work on this network.`;
  }
  if (/memory|allocation|bad_alloc|OOM|out of bounds|storage buffers/i.test(m)) {
    return `Your device ran out of memory or graphics resources (${m}). Try the General model, or a smaller photo.`;
  }
  return `Background removal failed: ${m}`;
}

/** Take the first channel of a 1-, 3- or 4-channel mask image as a Uint8ClampedArray. */
export function maskFromOutput(img) {
  const ch = img.channels || Math.round(img.data.length / (img.width * img.height)) || 1;
  if (ch === 1) return Uint8ClampedArray.from(img.data);
  const out = new Uint8ClampedArray(img.width * img.height);
  for (let i = 0; i < out.length; i++) out[i] = img.data[i * ch];
  return out;
}

/**
 * @param {{
 *   pipelineFn: (task: string, repo: string, opts: object) => Promise<Function & { dispose?: Function }>,
 *   getCaps: () => Promise<{ webgpu: boolean, f16: boolean }>,
 *   makeImage: (data: Uint8ClampedArray, w: number, h: number) => any,
 *   post: (msg: object, transfer?: Transferable[]) => void,
 *   now?: () => number,
 * }} deps
 */
export function createSegmenter({ pipelineFn, getCaps, makeImage, post, now = () => Date.now() }) {
  let current = null; // { key, model, device, dtype, run }
  let chain = Promise.resolve();

  async function create(model, plan) {
    const tracker = createProgressTracker();
    return pipelineFn('image-segmentation', model.repo, {
      revision: model.revision,
      device: plan.device,
      dtype: plan.dtype,
      progress_callback: (ev) => {
        if (ev?.status === 'progress' || ev?.status === 'done') post({ type: 'download', model: model.id, ...tracker.update(ev) });
      },
    });
  }

  async function dispose() {
    if (!current) return;
    try {
      await current.run.dispose?.();
    } catch {
      /* ignore */
    }
    current = null;
  }

  async function load(modelId, pref = 'auto') {
    const model = getModel(modelId);
    const caps = await getCaps();
    const plan = resolvePlan(model, { ...caps, pref });
    if (plan.error) throw Object.assign(new Error(plan.error), { friendly: true });
    const key = `${model.id}|${pref}`;
    if (current?.key === key) return current;
    await dispose();
    post({ type: 'status', phase: 'loading', model: model.id, device: plan.device, dtype: plan.dtype, reason: plan.reason });
    let run;
    let used = plan;
    try {
      run = await create(model, plan);
    } catch (err) {
      const fb = fallbackPlan(model);
      // Download problems are not GPU problems: report them instead of retrying on WASM.
      if (plan.device !== 'webgpu' || isDownloadError(err) || !fb) throw err;
      used = { ...fb, reason: `WebGPU failed (${shortError(err)}), using WASM` };
      post({ type: 'status', phase: 'loading', model: model.id, device: used.device, dtype: used.dtype, reason: used.reason });
      run = await create(model, used);
    }
    current = { key, model, device: used.device, dtype: used.dtype, reason: used.reason || '', run };
    post({ type: 'status', phase: 'ready', model: model.id, device: used.device, dtype: used.dtype, reason: used.reason || '' });
    return current;
  }

  async function segment({ id, rgba, width, height, model: modelId, backend }) {
    const loaded = await load(modelId, backend);
    const t0 = now();
    const image = makeImage(new Uint8ClampedArray(rgba), width, height);
    let out;
    try {
      out = await loaded.run(image);
    } catch (err) {
      const fb = fallbackPlan(loaded.model);
      if (loaded.device !== 'webgpu' || !fb) throw err;
      // WebGPU failed at run time (missing kernel, buffer limits): retry once on WASM.
      await dispose();
      post({ type: 'status', phase: 'loading', model: loaded.model.id, device: fb.device, dtype: fb.dtype, reason: `WebGPU failed (${shortError(err)}), using WASM` });
      const run = await create(loaded.model, fb);
      current = { key: loaded.key, model: loaded.model, device: fb.device, dtype: fb.dtype, reason: 'WebGPU failed, using WASM', run };
      post({ type: 'status', phase: 'ready', model: loaded.model.id, device: fb.device, dtype: fb.dtype, reason: current.reason });
      out = await run(image);
    }
    const first = Array.isArray(out) ? out[0] : out;
    const img = first?.mask || first;
    if (!img?.data || !img.width || !img.height) throw new Error('The model returned no mask.');
    const mask = maskFromOutput(img);
    post({ type: 'mask', id, mask: mask.buffer, width: img.width, height: img.height, ms: Math.round(now() - t0), device: current.device, model: current.model.id }, [mask.buffer]);
  }

  /** Handle one incoming message; calls are serialised so loads never overlap. */
  function handle(msg) {
    const run = async () => {
      try {
        if (msg.type === 'load') await load(msg.model, msg.backend);
        else if (msg.type === 'segment') await segment(msg);
      } catch (err) {
        const name = getModel(msg.model).name;
        post({ type: 'error', id: msg.id ?? null, message: err?.friendly ? err.message : friendlyError(err, name) });
      }
    };
    chain = chain.then(run, run);
    return chain;
  }

  return { handle, load, segment, get current() { return current; } };
}
