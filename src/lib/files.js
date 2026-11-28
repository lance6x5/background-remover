/**
 * File helpers: accepted types, output names, ZIP naming. Pure, unit-tested.
 */

export const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif';

/** True if the browser is likely to decode this file as an image. HEIC is not decodable in most browsers. */
export function isSupportedImage(file) {
  const type = String(file?.type || '').toLowerCase();
  const name = String(file?.name || '').toLowerCase();
  if (/heic|heif/.test(type) || /\.(heic|heif)$/.test(name)) return false;
  if (type.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|gif|bmp|avif)$/.test(name);
}

/** Is this an iPhone HEIC photo (so we can point to Fileward's converter)? */
export function isHeic(file) {
  const type = String(file?.type || '').toLowerCase();
  return /heic|heif/.test(type) || /\.(heic|heif)$/i.test(String(file?.name || ''));
}

export const FORMATS = {
  png: { mime: 'image/png', ext: 'png', label: 'PNG' },
  webp: { mime: 'image/webp', ext: 'webp', label: 'WebP' },
};

/** "Holiday photo.JPG" + "png" -> "Holiday photo-clearcut.png" */
export function outputName(name, format = 'png') {
  const ext = FORMATS[format]?.ext || 'png';
  const base = String(name || 'image')
    .replace(/\.[^./\\]+$/, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_')
    .trim()
    .slice(0, 120) || 'image';
  return `${base}-clearcut.${ext}`;
}

/** Make names unique for a ZIP: "a.png", "a (2).png", ... */
export function uniqueNames(names) {
  const seen = new Map();
  return names.map((n) => {
    const key = n.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, 1);
      return n;
    }
    let i = seen.get(key) + 1;
    const dot = n.lastIndexOf('.');
    const stem = dot > 0 ? n.slice(0, dot) : n;
    const ext = dot > 0 ? n.slice(dot) : '';
    let candidate = `${stem} (${i})${ext}`;
    while (seen.has(candidate.toLowerCase())) candidate = `${stem} (${++i})${ext}`;
    seen.set(key, i);
    seen.set(candidate.toLowerCase(), 1);
    return candidate;
  });
}

/** Name of the batch ZIP, dated. */
export function zipName(date = new Date()) {
  return `clearcut-${date.toISOString().slice(0, 10)}.zip`;
}

/**
 * Build a ZIP Blob from [{ name, blob }] with JSZip (loaded on demand, so the
 * ~100 KB library is only downloaded when someone batch-downloads).
 * Images are already compressed, so entries are stored without deflate.
 */
export async function buildZip(entries, loadJSZip = () => import('jszip').then((m) => m.default || m)) {
  const JSZip = await loadJSZip();
  const zip = new JSZip();
  const names = uniqueNames(entries.map((e) => e.name));
  entries.forEach((e, i) => zip.file(names[i], e.blob, { binary: true }));
  return zip.generateAsync({ type: 'blob', compression: 'STORE', mimeType: 'application/zip' });
}
