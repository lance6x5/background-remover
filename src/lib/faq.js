/**
 * FAQ shown on the home page. The same list is turned into FAQPage JSON-LD
 * at build time (vite.config.js), so the structured data always matches the
 * visible text.
 */
export const FAQ = [
  {
    q: 'Are my photos uploaded anywhere?',
    a: 'No. Clearcut runs an open-source segmentation model inside your browser. Your photos, cut-outs and edits never leave your device and are not saved anywhere: close the tab and they are gone. The only downloads are the app itself and, the first time you use a model, its weights from the Hugging Face Hub.',
  },
  {
    q: 'Is it really free? Is there a watermark or size limit?',
    a: 'It is free, with no account, no watermark and no credits, because your own device does the work. Photos keep their original resolution up to a limit based on your device memory (16 to 24 megapixels on most computers). Larger photos are scaled down and Clearcut tells you when it does.',
  },
  {
    q: 'Does it work offline?',
    a: 'Yes, after the first visit. Clearcut is an installable app and the model files are cached in your browser, so once a model has downloaded you can remove backgrounds with Wi-Fi turned off.',
  },
  {
    q: 'Which model should I use?',
    a: 'General (ORMBG, about 44 MB) is the default and works on any device; it is best with people and does well on many objects. Portrait (MODNet, about 26 MB) is the fastest for head-and-shoulders photos. High detail (BiRefNet Lite, about 115 MB) is best for products, pets and fine detail but needs a graphics card with WebGPU and does not run on every device.',
  },
  {
    q: 'What is WebGPU and do I need it?',
    a: 'WebGPU lets the browser use your graphics card, which makes processing much faster. Clearcut uses it automatically when it is available and otherwise falls back to WebAssembly (WASM) on the CPU, which works in every modern browser. The active backend is shown on screen.',
  },
  {
    q: 'Can I fix mistakes in the cut-out?',
    a: 'Yes. Use the refine brush to restore parts of the subject the model missed or erase leftover background, with an adjustable brush size and undo/redo. The edge feather slider softens hard edges.',
  },
  {
    q: 'What backgrounds can I put behind the subject?',
    a: 'Transparent (PNG or WebP), a solid colour with presets such as white and ID-photo blue, a blurred version of the original photo, or any image of your own. The background image also stays on your device.',
  },
  {
    q: 'Can I process many photos at once?',
    a: 'Yes. Drop or paste several photos and they are processed one after another in a queue. Download each one as PNG or WebP, or everything at once as a ZIP file.',
  },
  {
    q: 'Can I use the results commercially?',
    a: 'Your photos stay yours. The models Clearcut uses are published under permissive licenses (Apache-2.0 and MIT) that allow commercial use; none of them is a non-commercial model. Clearcut itself is source-available under the PolyForm Noncommercial License 1.0.0, so business use of the app needs a commercial license from Silverlight DevTech. The About page has the details.',
  },
];

/** schema.org FAQPage object for JSON-LD. */
export function faqJsonLd(items = FAQ) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };
}
