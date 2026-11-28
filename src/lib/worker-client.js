/**
 * Starts the segmentation Web Worker and talks to it.
 *
 * Privacy: a worker loaded from a normal URL gets its CSP from the HTTP
 * response (GitHub Pages sends none), not from the page's <meta> CSP. So the
 * worker is started from a tiny blob: module that imports the real script.
 * Workers created from blob: URLs inherit the page's policy, which means the
 * page's connect-src list also applies inside the worker
 * (same pattern as Fileward's src/common/worker-client.js).
 */
import workerUrl from '../worker/segment.worker.js?worker&url';

/** Start a module worker that inherits this page's Content-Security-Policy. */
export function createGuardedWorker(scriptUrl, name) {
  const abs = new URL(scriptUrl, location.href).href;
  const shim = new Blob([`import ${JSON.stringify(abs)};\n`], { type: 'text/javascript' });
  const blobUrl = URL.createObjectURL(shim);
  try {
    return new Worker(blobUrl, { type: 'module', name });
  } finally {
    setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
  }
}

/**
 * Thin event wrapper. Messages from the worker are { type, ...data }.
 * `onEvent(msg)` receives every message; `post(msg, transfer)` sends one.
 */
export class SegmenterClient {
  constructor(onEvent) {
    this.onEvent = onEvent;
    this.worker = null;
  }

  ensure() {
    if (this.worker) return this.worker;
    const w = createGuardedWorker(workerUrl, 'clearcut-segmenter');
    w.onmessage = (e) => this.onEvent?.(e.data || {});
    w.onerror = (e) => {
      e.preventDefault?.();
      this.onEvent?.({ type: 'error', message: 'The background-removal engine could not start. Reload the page and try again.' });
      this.terminate();
    };
    // Tell the worker where the self-hosted ONNX Runtime files live.
    w.postMessage({ type: 'init', ortBase: new URL(`${import.meta.env.BASE_URL}ort/${__ORT_VERSION__}/`, location.href).href });
    this.worker = w;
    return w;
  }

  post(msg, transfer = []) {
    this.ensure().postMessage(msg, transfer);
  }

  terminate() {
    this.worker?.terminate();
    this.worker = null;
  }
}
