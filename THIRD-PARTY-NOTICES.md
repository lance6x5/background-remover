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

## Fonts

No font files are bundled or downloaded; the UI uses system font stacks.
