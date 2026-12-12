<p align="center"><img src="public/logo.svg" alt="Clearcut logo" width="380"></p>

# Clearcut

**Cut out the background. Keep the photo to yourself.**

A **Silverlight DevTech** project · © 2026 Silverlight DevTech. Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md).

More apps: https://lance6x5.github.io/

Clearcut (repo: `background-remover`) is a free, private background remover. It cuts the subject out of your photos with open-source segmentation models running **inside your browser** via [Transformers.js](https://github.com/huggingface/transformers.js) and ONNX Runtime Web. Your photos are never uploaded, there is no account and no watermark, and it works offline once a model has downloaded. React + Vite, hosted on GitHub Pages.

**Live app:** https://lance6x5.github.io/background-remover/

## Features

- **Add photos any way you like:** drag and drop, file picker, or paste from the clipboard (Ctrl/Cmd+V). JPG, PNG, WebP, GIF, BMP and AVIF. HEIC files are detected and you're pointed to [Fileward's private HEIC converter](https://lance6x5.github.io/private-file-toolkit/heic-to-jpg/).
- **Batch queue.** Photos are processed one after another in a Web Worker, with per-photo status, retry, remove and "Clear all".
- **Three models** (all permissively licensed, see below): General (default), Portrait (fast) and High detail (experimental, WebGPU only). Download size and license are shown before anything downloads.
- **WebGPU or WASM.** WebGPU is used automatically when the browser has a usable GPU adapter, with a WebAssembly fallback (also used if WebGPU fails to load or run a model). The active backend and precision are shown on screen; you can force WASM in Settings.
- **Downloads once.** Model files are cached by Transformers.js in the Cache API, with a download progress bar. Settings lists the downloaded models and their size, with **Remove** per model and **Clear downloaded models**.
- **Before/after**: drag across the picture (or use the slider) to compare.
- **Output backgrounds:** transparent, solid colour (colour picker, presets White, ID-photo blue `#438edb`, Light grey and Black, six bold cut-paper colours, plus your recent colours), a blurred copy of the original photo (adjustable strength), or your own background image (scaled to cover; kept in memory only).
- **Paper lift:** an optional soft drop shadow under the subject, baked into the download (also on transparent PNGs).
- **Copy image** puts the cut-out on the clipboard as a PNG, where the browser allows it.
- **Refine brush:** Erase / Restore with adjustable size and hardness, a faint view of the original underneath, undo/redo (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y), `[`/`]` for size, `E`/`R` for the tool, and "Reset all edits". Works with mouse, pen and touch.
- **Edges:** edge feathering slider and an optional cleanup that removes faint haze in the background and makes the subject fully solid (on by default).
- **Download PNG or WebP** (quality slider for WebP), or everything as a **ZIP** (JSZip, loaded only when you use it). Browsers that can't encode WebP (Safari) save PNG and tell you.
- **Original resolution** is kept up to a limit based on `navigator.deviceMemory` (6 MP at ≤1 GB, 8 MP at 2 GB, 16 MP at 4 GB or unknown, 24 MP at 8 GB+). Bigger photos are scaled down with a visible warning. The model always sees a ≤1280 px copy; its mask is upsampled to the photo.
- **Your data.** Only settings are stored (localStorage). Export / import settings as JSON and **Reset all data** (photos in the tab, settings and downloaded models) with a typed confirmation. Photos and edits are never stored.
- **Installable PWA** with an "Install app" button when the browser supports it (Add-to-Home-Screen steps on iPhone/iPad), works offline, light and dark mode (a green cutting mat in dark mode, a white craft mat in light mode; Bricolage Grotesque and Schibsted Grotesk bundled locally), mobile-first (375 px and up), keyboard accessible with visible focus.
- **SEO:** title "Free Background Remover – No Upload, Private, Works Offline", FAQ with FAQPage JSON-LD generated from the same list the page shows, Open Graph image, `sitemap.xml`, `robots.txt`.
- **Footer** links to [Fileward](https://lance6x5.github.io/private-file-toolkit/), the private file toolkit, for cross-promotion.

## Models

| In the app | Model | Hugging Face repo (pinned commit) | Approx. download | License |
| --- | --- | --- | --- | --- |
| **General** (default) | ORMBG (IS-Net, convolutional) | [onnx-community/ormbg-ONNX](https://huggingface.co/onnx-community/ormbg-ONNX) @ `33d7cc32d4a8c7a9f9e7654bfc775cf015ae61de` | ≈88 MB fp16 (WebGPU) / ≈44 MB 8-bit (CPU) | Apache-2.0 |
| **Portrait (fast)** | MODNet | [Xenova/modnet](https://huggingface.co/Xenova/modnet) @ `fa2fa546052fba4c08921230a26cc69a333fca12` | ≈26 MB fp32 | Apache-2.0 |
| **High detail (experimental)** | BiRefNet Lite (Swin, 1024×1024) | [onnx-community/BiRefNet_lite-ONNX](https://huggingface.co/onnx-community/BiRefNet_lite-ONNX) @ `de15b22ba131738a16dff04aab8bdf8dc32e3ac1` | ≈115 MB fp16, WebGPU only | MIT |

- **All three licenses are permissive and allow commercial use**, so none of them blocks Silverlight DevTech from selling commercial licenses of the app. Upstream projects: [ORMBG](https://github.com/schirrmacher/ormbg), [MODNet](https://github.com/ZHKKKe/MODNet), [BiRefNet](https://github.com/ZhengPeng7/BiRefNet). The licenses cover the published weights; the training datasets have their own terms, which were not reviewed.
- **Non-commercial models are deliberately not used.** BRIA's [RMBG-1.4](https://huggingface.co/briaai/RMBG-1.4) (bria-rmbg-1.4 license) and RMBG-2.0 (CC BY-NC 4.0) are popular and arguably the best-quality browser models, but they're licensed for non-commercial use only. BiRefNet Lite (MIT) is offered instead as the high-detail option.
- **Why ORMBG is the default:** it's a convolutional network, so it runs reliably on WebAssembly in any browser, and its 8-bit build is small (≈44 MB). It's strongest on people and does well on many everyday objects. MODNet is a portrait-matting network: tiny and fast, soft hair, but not meant for objects.
- **BiRefNet Lite is experimental:** it gives the best detail on products and pets, but at 1024×1024 it runs out of memory on WebAssembly in most browsers, so Clearcut offers it on WebGPU with fp16 only. Some GPUs still fail with it (e.g. "Too many storage buffers"); Clearcut then shows the error and you can switch back to General.
- **Precision per backend:** ORMBG fp16 on WebGPU when the adapter supports `shader-f16`, otherwise 8-bit (`q8`) on WASM; MODNet fp32 everywhere; BiRefNet Lite fp16 on WebGPU.
- **Pinned revisions:** the commit hashes above are passed to Transformers.js as `revision` for the config, the image processor and the weights, so the files can't change under the app. Clearcut loads these three itself (`src/lib/loader.js`) instead of calling `pipeline()`, because in Transformers.js 4.3 `pipeline()` first fetches `config.json` and `preprocessor_config.json` from the `main` branch regardless of `revision`. They were taken from Hugging Face pages and other projects' pinned registries because the Hub itself is unreachable from the build machine (see Testing).
- Sizes are estimates; the progress bar and Settings show the exact bytes.
- The in-app **About & models** page lists the same information with links to the model cards.

## Privacy

- Your photos, cut-outs, background images and edits **never leave your device** and are **never stored**: they live in memory for the tab only.
- **No analytics, no visit counter, no cookies, no AI provider and no backend.** This is a no-upload privacy app like [Fileward](https://lance6x5.github.io/private-file-toolkit/).
- The **only outside requests are the model-weight downloads**, once per model, from the Hugging Face Hub (`huggingface.co`, which redirects large files to its storage CDNs). Downloads only; nothing about your photos is sent.
- The ONNX Runtime WebAssembly files are **self-hosted** (copied from `onnxruntime-web` at build time into `ort/<version>/`), so no CDN is used.
- A strict production **Content-Security-Policy** (`src/lib/csp.js`) lists exactly what the page may connect to: `'self' blob: data:`, `https://huggingface.co`, `https://cas-bridge.xethub.hf.co`, `https://cdn-lfs.hf.co`, `https://cdn-lfs-us-1.hf.co`, `https://cdn-lfs-eu-1.hf.co`, `https://cdn-lfs.huggingface.co`. No wildcards. `script-src` adds only `'wasm-unsafe-eval'` (compiling WebAssembly, not JS eval). `scripts/check-dist.mjs` fails the build if the CSP or analytics drift.
- The segmentation worker is started from a `blob:` URL so it **inherits the page's CSP** (same pattern as Fileward and Hushscribe).
- Verify it: open DevTools → Network while removing a background, or turn off Wi-Fi after the model has downloaded.

The Hugging Face redirect hosts are the same list Hushscribe uses, taken from Transformers.js' hub code and Hugging Face's current storage setup (Xet bridge plus the older LFS CDNs). If Hugging Face adds a new storage host, downloads will be blocked by the CSP until it's added to `MODEL_HOSTS`.

## Feedback & issues

Found a bug or have an idea? Use the **Feedback** menu in the app footer, or go to the [Issues page](https://github.com/lance6x5/background-remover/issues):

- [Report a bug](https://github.com/lance6x5/background-remover/issues/new?template=bug_report.yml)
- [Request a feature](https://github.com/lance6x5/background-remover/issues/new?template=feature_request.yml)

The in-app links open a pre-filled GitHub issue form with only the app version and your browser, never your photos or file names. A free GitHub account is required. See [CONTRIBUTING.md](CONTRIBUTING.md) for how issues are triaged.

## Versioning

Clearcut follows [Semantic Versioning](https://semver.org/):

- **MAJOR**: a breaking data or schema change (e.g. the settings backup format changes incompatibly).
- **MINOR**: new features.
- **PATCH**: bug fixes.

The current version is shown in the app footer. All changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Local development

Requires Node 22+.

```bash
npm install
npm run dev      # http://localhost:5173/background-remover/
npm test         # Vitest unit tests
npm run build    # production build into dist/ (+ post-build checks in scripts/check-dist.mjs)
npm run preview  # serve the production build
```

`scripts/make-images.ps1` (Windows PowerShell) regenerates the PNG icons and the Open Graph image.

## Deployment (GitHub Pages)

`.github/workflows/deploy.yml` runs on every push to `main` (and by hand via workflow_dispatch): `npm ci`, tests, build, then `actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages`.

**One-time setup:** Repo Settings → Pages → Source: **"GitHub Actions"**.

If you fork under a different name, change `BASE` in `vite.config.js`.

## Testing

Unit tests (Vitest) cover everything around the model with plain data, fixtures and mocks:

- **Mask compositing** with fixture files (`tests/fixtures/disc-mask-32.pgm`, `disc-photo-32.ppm`): alpha application, compositing over colours and transparent backgrounds (no dark fringes), linear edge blending, mask upsampling.
- **Feathering and cleanup:** blur symmetry and mean preservation, flat fields stay flat, levels curve monotonic.
- **Refine brush:** erase/restore dabs, soft falloff, border clipping, stroke spacing, dirty rectangles, undo/redo round-trips and the history memory cap.
- **Model plumbing with mocked Transformers.js classes:** the pinned revision on every request (config, processor, weights), model-class selection, input-name mapping, logits vs probabilities, device/precision plans, WebGPU → WASM fallback at load and at run time, download errors not retried, BiRefNet refused without WebGPU, progress events.
- **Output and batch:** file naming, unique ZIP names, ZIP building (fake JSZip, plus a real JSZip round-trip in CI), memory-based size limits, settings sanitising and backup round-trip, queue order and failure handling, CSP host list, FAQ JSON-LD, routing, feedback URLs.

**Not tested on the build machine:** real model inference. Its network returns HTTP 403 for huggingface.co, so no model could be downloaded. Real cut-out quality, actual download sizes, WebGPU/WASM speed and BiRefNet Lite's behaviour on real GPUs are therefore unverified. The live site's UI flow (decode, queue, compositing, feathering, brush, undo, downloads, ZIP) was exercised in headless Chrome with the worker replaced by a fake that returns a synthetic mask; see CHANGELOG.

## Project structure

```
src/
  lib/          pure logic: mask (compositing, feather, cleanup, brush, history, sizing), models (registry + plans),
                segmenter (load/fallback/inference, injectable), loader (pinned-revision model loading), queue, files (names, ZIP), settings, export,
                imaging (canvas glue), modelCache, progress, router, csp, faq, feedback, worker-client
  worker/       segment.worker.js — wires Transformers.js into the segmenter
  components/   React views: HomePage, Dropzone, ModelBar, Queue, Editor, OutputOptions, Icons (inline SVG set), SettingsPage,
                AboutPage, Header, Footer, FeedbackMenu, StudioCredit, ...
  fonts/        bundled woff2 files (Bricolage Grotesque, Schibsted Grotesk)
  install.js    "Install app" button
tests/          Vitest unit tests + fixtures
scripts/        check-dist.mjs (post-build checks), make-images.ps1
```

## License

Clearcut is **source-available**, not open source in the OSI sense. It is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md) (SPDX: `PolyForm-Noncommercial-1.0.0`).

- **Free for noncommercial use:** personal, educational, research, nonprofit and other noncommercial use is allowed under the license terms.
- **Commercial use needs a separate license:** this includes selling it, hosting it as a paid service, or using it inside a business product. Commercial licenses are available from Silverlight DevTech; to ask, open a [GitHub issue on this repo](https://github.com/lance6x5/background-remover/issues).
- **Redistribution:** anyone who shares a copy must keep [LICENSE.md](LICENSE.md) and its `Required Notice:` line.
- Third-party dependencies and the models keep their own licenses; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Trademarks

Clearcut and its logo are trademarks of Silverlight DevTech. The license covers the code only, not the names or logos, so forks must use a different name and logo.
