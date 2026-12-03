# Changelog

All notable changes to Clearcut (repo: `background-remover`) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.1] - 2026-12-02

### Security
- Fixed GHSA-g3hv-75wg-m249 (minimatch, build tooling only): the precache glob used by vite-plugin-pwa / workbox-build now resolves to glob 14.0.7 with minimatch 11.0.10 via npm `overrides` (glob 11 does not work with minimatch 11, so glob itself is lifted).
- The glob upgrade also clears GHSA-3g3m-2fjr-6pw4 (glob) and GHSA-ghv9-86vm-4v8m (cross-spawn, no longer installed); `npm audit` reports 0 vulnerabilities.
- Build tooling floors raised to vite ^7.3.8 and vite-plugin-pwa ^1.3.0. No runtime dependency changes; nothing in the shipped app changes apart from the version number.

## [1.0.0] - 2026-11-27

### Added
- Clearcut, "Cut out the background. Keep the photo to yourself.": private background removal running in the browser via Transformers.js 4 and ONNX Runtime Web. No uploads, no account, no watermark.
- Three permissively licensed models, pinned to exact Hugging Face commits: General (ORMBG, Apache-2.0, default), Portrait (MODNet, Apache-2.0) and High detail (BiRefNet Lite, MIT, experimental, WebGPU only). Non-commercial BRIA RMBG models are deliberately not used.
- WebGPU when available (fp16 where supported), WASM fallback at load and at run time, the active backend and precision shown on screen, and a "WASM only" setting. Inference runs in a Web Worker.
- Weights downloaded once and cached in the Cache API, with a download progress bar; Settings lists downloaded models with sizes, Remove per model and Clear downloaded models.
- Drag-and-drop, file picker and clipboard paste; batch queue with per-photo status, retry and remove; HEIC detection with a pointer to Fileward's converter.
- Before/after slider; transparent, solid colour (picker, White and ID-photo blue presets, recent colours), blurred original or custom image backgrounds.
- Refine brush (erase/restore, size, hardness, faint original, undo/redo with keyboard shortcuts, reset edits); edge feathering; haze cleanup.
- Download PNG or WebP (with Safari PNG fallback); batch ZIP via JSZip loaded on demand.
- Original resolution kept up to a device-memory budget, with a warning when a photo is scaled down.
- Settings export/import (JSON) and Reset all data; photos are never stored.
- About & models page with model names, sizes, licenses, pinned commits and model-card links, and every network request the app can make.
- Privacy: strict CSP allowing only the app and Hugging Face model hosts; the worker inherits it via a blob: start; self-hosted ONNX Runtime WASM; no analytics and no visit counter.
- Installable offline PWA with an "Install app" button; SEO title, FAQ with FAQPage JSON-LD, Open Graph image, sitemap.xml and robots.txt.
- Branding: Clearcut logo (a figure on a rose tile whose background is half "removed" into a transparency checkerboard), rose and ink palette for light and dark mode, favicon and PWA icons.
- Version in the footer; in-app Feedback menu with GitHub issue forms; CONTRIBUTING.md; footer link to Fileward.
- Studio credit in the footer (Silverlight DevTech mark, copyright, license link, "More apps"); LICENSE.md (PolyForm Noncommercial 1.0.0); README License and Trademarks sections; THIRD-PARTY-NOTICES.md.
- Models are loaded with AutoConfig/AutoProcessor/AutoModel at the pinned commit for every file (not pipeline(), which fetches config files from main in Transformers.js 4.3).
- Unit tests for mask compositing (with fixture masks), feathering, cleanup, the refine brush and undo history, model plans, the pinned-revision loader and the segmenter with mocked Transformers.js classes, ZIP naming/building, settings, queue, CSP, FAQ JSON-LD, routing and feedback URLs.

### Known limitations
- Real model inference was not tested before release: the build machine's network blocks huggingface.co (HTTP 403). The UI pipeline was tested on the live site with a fake worker returning a synthetic mask.

[Unreleased]: https://github.com/lance6x5/background-remover/compare/v1.0.1...HEAD
[1.0.1]: https://github.com/lance6x5/background-remover/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/lance6x5/background-remover/releases/tag/v1.0.0
