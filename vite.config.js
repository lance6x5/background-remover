import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync, readdirSync, existsSync, createReadStream } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { buildCsp } from './src/lib/csp.js';
import { faqJsonLd } from './src/lib/faq.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
// base must match the GitHub repo name so assets resolve on GitHub Pages.
const BASE = '/background-remover/';

/** CSP <meta>, production only (the dev server needs inline scripts for HMR). See src/lib/csp.js. */
function cspPlugin() {
  return {
    name: 'clearcut-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const marker = '<meta charset="UTF-8" />';
      if (!html.includes(marker)) throw new Error('index.html is missing <meta charset="UTF-8" />');
      return html.replace(marker, `${marker}\n    <meta http-equiv="Content-Security-Policy" content="${buildCsp()}" />`);
    },
  };
}

/** FAQPage JSON-LD generated from the same list the page shows (src/lib/faq.js). */
function faqPlugin() {
  return {
    name: 'clearcut-faq-jsonld',
    transformIndexHtml(html) {
      const json = JSON.stringify(faqJsonLd()).replace(/</g, '\\u003c');
      return html.replace('<!-- FAQ_JSON_LD -->', `<script type="application/ld+json">${json}</script>`);
    },
  };
}

/**
 * Self-host ONNX Runtime's WebAssembly files under <base>/ort/ so nothing is
 * loaded from a CDN (Transformers.js would otherwise use cdn.jsdelivr.net).
 */
const ORT_DIR = resolve(root, 'node_modules/onnxruntime-web/dist');
const ORT_FILE = /^ort-wasm-simd-threaded(\.asyncify)?\.(mjs|wasm)$/;
// Versioned folder, so a cached runtime never mixes with a newer one.
const ORT_VERSION = (() => {
  try {
    return JSON.parse(readFileSync(resolve(root, 'node_modules/onnxruntime-web/package.json'), 'utf8')).version;
  } catch {
    return 'dev';
  }
})();
/**
 * Vite also copies ONNX Runtime's default .wasm into assets/ (it follows a
 * new URL(..., import.meta.url) inside the library). ONNX Runtime is always
 * pointed at ort/<version>/ instead, so drop that unused 27 MB duplicate.
 */
function dropDuplicateOrtWasm() {
  return {
    name: 'clearcut-drop-duplicate-ort-wasm',
    apply: 'build',
    generateBundle(_opts, bundle) {
      for (const name of Object.keys(bundle)) if (/^assets\/ort-wasm[^/]*\.wasm$/.test(name)) delete bundle[name];
    },
  };
}

function ortAssetsPlugin() {
  return {
    name: 'clearcut-ort-assets',
    generateBundle() {
      if (!existsSync(ORT_DIR)) throw new Error(`onnxruntime-web not found at ${ORT_DIR}`);
      const files = readdirSync(ORT_DIR).filter((f) => ORT_FILE.test(f));
      if (files.length < 4) throw new Error(`Expected 4 ONNX Runtime files, found: ${files.join(', ')}`);
      for (const f of files) this.emitFile({ type: 'asset', fileName: `ort/${ORT_VERSION}/${f}`, source: readFileSync(join(ORT_DIR, f)) });
    },
    configureServer(server) {
      server.middlewares.use(`${BASE}ort/`, (req, res, next) => {
        const name = decodeURIComponent((req.url || '').split('?')[0]).split('/').pop();
        if (!ORT_FILE.test(name) || !existsSync(join(ORT_DIR, name))) return next();
        res.setHeader('Content-Type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
        createReadStream(join(ORT_DIR, name)).pipe(res);
      });
    },
  };
}

export default defineConfig({
  base: BASE,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __ORT_VERSION__: JSON.stringify(ORT_VERSION),
  },
  build: { target: 'es2022' },
  worker: {
    format: 'es',
    plugins: () => [dropDuplicateOrtWasm()],
    rollupOptions: {
      output: {
        entryFileNames: 'assets/worker-[name]-[hash].js',
        chunkFileNames: 'assets/worker-chunk-[name]-[hash].js',
      },
    },
  },
  optimizeDeps: { exclude: ['@huggingface/transformers', 'onnxruntime-web'] },
  plugins: [
    react(),
    cspPlugin(),
    faqPlugin(),
    ortAssetsPlugin(),
    dropDuplicateOrtWasm(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'logo.svg', 'mark.svg', 'apple-touch-icon.png', 'silverlight-mark.svg'],
      manifest: {
        id: BASE,
        name: 'Clearcut – Private Background Remover',
        short_name: 'Clearcut',
        description: 'Remove photo backgrounds on your device with open-source AI. No uploads, works offline.',
        theme_color: '#0f3a2d',
        background_color: '#0f3a2d',
        display: 'standalone',
        start_url: BASE,
        scope: BASE,
        categories: ['photo', 'utilities', 'productivity'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'mark.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        // App shell incl. the segmentation worker bundle (large: it contains Transformers.js).
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,woff2}'],
        globIgnores: ['**/og-image.png', 'ort/**'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        // ONNX Runtime WASM (self-hosted, ~20 MB) is cached on first use, not precached.
        // Cross-origin requests (Hugging Face model files) are never
        // touched by the service worker: Transformers.js caches model files itself.
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/ort/'),
            handler: 'CacheFirst',
            options: { cacheName: 'clearcut-ort', expiration: { maxEntries: 8 } },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js', 'src/**/*.test.js'],
  },
});
