/**
 * Segmentation worker: loads a background-removal model with Transformers.js
 * and turns a (downscaled) RGBA photo into a mask. Runs off the main thread
 * so the UI never freezes.
 *
 * Network: the only requests made here are model-weight downloads from the
 * Hugging Face Hub (cached afterwards by Transformers.js in the Cache API)
 * and the self-hosted ONNX Runtime WASM files from this site. Pixels never
 * leave this worker except back to the page. The page's CSP applies here too
 * (see worker-client.js).
 */
import {
  env,
  RawImage,
  AutoConfig,
  AutoProcessor,
  AutoModelForImageSegmentation,
  AutoModelForSemanticSegmentation,
  AutoModelForUniversalSegmentation,
} from '@huggingface/transformers';
import { ortFiles } from '../lib/models.js';
import { createSegmenter } from '../lib/segmenter.js';
import { createModelLoader } from '../lib/loader.js';

env.allowLocalModels = false; // only the Hub (no probing of /models/ on this site)
env.useBrowserCache = true; // cache weights in the Cache API ("transformers-cache")
// Load ONNX Runtime's .mjs/.wasm straight from this site instead of a blob: URL,
// so script-src can stay 'self' and the service worker can cache them for offline use.
env.useWasmCache = false;

const post = (msg, transfer) => self.postMessage(msg, transfer || []);

function configureOrt(ortBase) {
  const files = ortFiles(self.navigator?.userAgent || '', self.navigator?.vendor || '', 'gpu' in (self.navigator || {}));
  const wasm = env.backends?.onnx?.wasm;
  if (wasm) {
    wasm.wasmPaths = { mjs: new URL(files.mjs, ortBase).href, wasm: new URL(files.wasm, ortBase).href };
    // No cross-origin isolation on GitHub Pages, so no SharedArrayBuffer threads.
    wasm.numThreads = 1;
  }
}

let capsPromise = null;
/** WebGPU adapter + fp16 shader support, detected once. */
function getCaps() {
  capsPromise ??= (async () => {
    if (!self.navigator?.gpu) return { webgpu: false, f16: false };
    try {
      const adapter = await self.navigator.gpu.requestAdapter();
      if (!adapter) return { webgpu: false, f16: false };
      return { webgpu: true, f16: adapter.features?.has?.('shader-f16') === true };
    } catch {
      return { webgpu: false, f16: false };
    }
  })();
  return capsPromise;
}

const segmenter = createSegmenter({
  // Loads config, processor and model at the pinned revision (see loader.js for why not pipeline()).
  pipelineFn: createModelLoader({ RawImage, AutoConfig, AutoProcessor, AutoModelForImageSegmentation, AutoModelForSemanticSegmentation, AutoModelForUniversalSegmentation }),
  getCaps,
  makeImage: (data, w, h) => new RawImage(data, w, h, 4),
  post,
  now: () => performance.now(),
});

self.onmessage = (e) => {
  const msg = e.data || {};
  if (msg.type === 'init') configureOrt(msg.ortBase);
  else if (msg.type === 'caps') getCaps().then((caps) => post({ type: 'caps', ...caps }));
  else segmenter.handle(msg);
};
