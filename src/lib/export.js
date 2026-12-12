import { composeRGBA, encode } from './imaging.js';
import { buildZip, outputName, zipName } from './files.js';
import { nextFrame } from './browser.js';

/** Options that affect the rendered picture. */
export function renderOptions(settings, bgImage) {
  return { mode: settings.mode, color: settings.color, blur: settings.blur, feather: settings.feather, cleanup: settings.cleanup, shadow: settings.shadow, bgImage };
}

/** Render one photo at full resolution and encode it. Returns { blob, name, fellBack }. */
export async function exportPhoto(photo, name, settings, bgImage) {
  const img = composeRGBA(photo, renderOptions(settings, bgImage), Infinity);
  const { blob, format } = await encode(img, settings.format, settings.quality);
  return { blob, name: outputName(name, format), fellBack: format !== settings.format };
}

/** Render every finished photo and pack them into one ZIP. onProgress(done, total). */
export async function exportZip(photos, settings, bgImage, onProgress = () => {}) {
  const entries = [];
  let fellBack = false;
  for (let i = 0; i < photos.length; i++) {
    onProgress(i, photos.length);
    await nextFrame();
    const r = await exportPhoto(photos[i].photo, photos[i].name, settings, bgImage);
    fellBack ||= r.fellBack;
    entries.push({ name: r.name, blob: r.blob });
  }
  onProgress(photos.length, photos.length);
  const blob = await buildZip(entries);
  return { blob, name: zipName(), count: entries.length, fellBack };
}
