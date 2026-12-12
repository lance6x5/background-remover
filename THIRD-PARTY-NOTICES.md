# Third-party notices

Clearcut's own code, logo and icons are original works of Silverlight DevTech (see [LICENSE.md](LICENSE.md)).
Some infrastructure (worker start-up, model cache UI, CSP layout, feedback and install helpers) is reused from
Hushscribe and Fileward (same owner, same license).

## Runtime dependencies (bundled into the built app)

| Package | License |
| --- | --- |
| [@huggingface/transformers](https://github.com/huggingface/transformers.js) (Transformers.js) | Apache-2.0 |
| [onnxruntime-web](https://github.com/microsoft/onnxruntime) (incl. the self-hosted `ort-wasm-*` files) | MIT |
| [jszip](https://github.com/Stuk/jszip) | MIT (dual MIT / GPL-3.0; used under MIT) |
| [react](https://github.com/facebook/react), [react-dom](https://github.com/facebook/react) | MIT |
| [workbox](https://github.com/GoogleChrome/workbox) (service worker, via vite-plugin-pwa) | MIT |

## Models (downloaded by the user's browser at runtime, not distributed with this repo)

| Model | Source | License |
| --- | --- | --- |
| ORMBG ("General") | [schirrmacher/ormbg](https://github.com/schirrmacher/ormbg); ONNX by [onnx-community](https://huggingface.co/onnx-community/ormbg-ONNX) | Apache-2.0 |
| MODNet ("Portrait") | [ZHKKKe/MODNet](https://github.com/ZHKKKe/MODNet); ONNX by [Xenova](https://huggingface.co/Xenova/modnet) | Apache-2.0 |
| BiRefNet Lite ("High detail") | [ZhengPeng7/BiRefNet](https://github.com/ZhengPeng7/BiRefNet); ONNX by [onnx-community](https://huggingface.co/onnx-community/BiRefNet_lite-ONNX) | MIT |

## Build-time tools (not shipped)

vite (MIT), @vitejs/plugin-react (MIT), vite-plugin-pwa (MIT), vitest (MIT).

## Fonts (bundled in `src/fonts/`, latin subset, served with the app; nothing is fetched from a font CDN)

Both families are licensed under the [SIL Open Font License 1.1](https://openfontlicense.org). Files taken from the `@fontsource` packages (version 5.3.1) via jsDelivr.

| File | Family, weight | License | SHA-256 |
| --- | --- | --- | --- |
| `bricolage-grotesque-latin-700-normal.woff2` | [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) 700 | OFL-1.1 | `4c373ce3c1cca41c864eb3e27c059a59fc6310547ab9c9b6cd780d387ba24206` |
| `bricolage-grotesque-latin-800-normal.woff2` | Bricolage Grotesque 800 | OFL-1.1 | `3e1b5f0a56ee995b7c1445bc54e6ec98c5dffb585ef5c4baf86731cf68e27c61` |
| `schibsted-grotesk-latin-400-normal.woff2` | [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk) 400 | OFL-1.1 | `437cd97c802be9f10f60b4db8a723261e5c35dfe1529de0562981871028bd670` |
| `schibsted-grotesk-latin-500-normal.woff2` | Schibsted Grotesk 500 | OFL-1.1 | `83c497a1c028bfc2ae231f88c49ec7da542e1e4bbdfe23ad207a6dbb91d4f15d` |
