/**
 * Production Content-Security-Policy (injected as a <meta> tag by vite.config.js;
 * the dev server skips it because HMR needs inline scripts and websockets).
 *
 * connect-src lists EXACTLY what the app may talk to - no wildcards:
 *  - 'self' (the app and its self-hosted ONNX Runtime WASM files) plus blob:/data:
 *    for local-only object URLs.
 *  - MODEL_HOSTS: where Transformers.js downloads model weights. Files are
 *    requested from huggingface.co/<repo>/resolve/<revision>/<file>, and large
 *    files answer with a redirect to Hugging Face's storage CDNs (the Xet bridge
 *    or the older LFS CDNs). A redirect target must be allowed too, or the
 *    browser blocks it. Only model files travel over these connections - photos
 *    never leave the device. (Same list as Hushscribe, verified against
 *    Transformers.js 4.x's hub code.)
 * No analytics, no visit counter, no AI providers: nothing else is allowed.
 *
 * The segmentation worker is started from a blob: URL (src/lib/worker-client.js),
 * so it inherits this same policy.
 */
export const MODEL_HOSTS = [
  'https://huggingface.co',
  'https://cas-bridge.xethub.hf.co',
  'https://cdn-lfs.hf.co',
  'https://cdn-lfs-us-1.hf.co',
  'https://cdn-lfs-eu-1.hf.co',
  'https://cdn-lfs.huggingface.co',
];

export const CONNECT_SRC = ["'self'", 'blob:', 'data:', ...MODEL_HOSTS];

/** The full policy string. 'wasm-unsafe-eval' lets ONNX Runtime compile its WebAssembly (it does not allow JS eval). */
export function buildCsp() {
  return [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${CONNECT_SRC.join(' ')}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "media-src 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');
}
