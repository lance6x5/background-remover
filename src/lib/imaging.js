/**
 * Browser imaging layer (canvas + ImageBitmap). Pixel maths lives in mask.js;
 * this file only moves pixels in and out of canvases and encodes files.
 */
import { applyAlpha, applyShadow, blurRGBA, compositeOver, coverRect, finalAlpha, fitSide, fitWithin, resizeMask, shadowAlpha, shadowParams, solidRGBA } from './mask.js';
import { FORMATS } from './files.js';
import { INFERENCE_MAX_SIDE } from './models.js';

function canvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Draw an image (bitmap/canvas) at w×h and return its RGBA pixels. */
export function drawToRGBA(source, w, h) {
  const c = canvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

/**
 * Decode a photo file locally. Photos above the device's memory budget are
 * scaled down (EXIF orientation is applied by the browser).
 */
export async function decodeImage(file, maxPixels) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('This file could not be read as an image.');
  }
  const origWidth = bitmap.width;
  const origHeight = bitmap.height;
  const fit = fitWithin(origWidth, origHeight, maxPixels);
  if (fit.scaled) {
    const big = bitmap;
    try {
      bitmap = await createImageBitmap(big, { resizeWidth: fit.width, resizeHeight: fit.height, resizeQuality: 'high' });
    } finally {
      big.close?.();
    }
  }
  return { bitmap, width: bitmap.width, height: bitmap.height, origWidth, origHeight, scaled: fit.scaled };
}

/** The small copy sent to the model (longest side ≤ INFERENCE_MAX_SIDE). */
export function inferenceInput(bitmap, width, height) {
  const { width: w, height: h } = fitSide(width, height, INFERENCE_MAX_SIDE);
  const rgba = drawToRGBA(bitmap, w, h);
  return { rgba, width: w, height: h };
}

/** Upsample the model's mask to the working resolution of the photo. */
export function maskToPhoto(mask, mw, mh, width, height) {
  return resizeMask(mask, mw, mh, width, height);
}

/**
 * Per-photo render cache, so dragging a slider or painting doesn't re-read
 * the photo or re-blur the background every frame.
 */
export function createRenderCache() {
  const store = new Map();
  return {
    get(key, make) {
      if (!store.has(key)) store.set(key, make());
      return store.get(key);
    },
    clear() {
      store.clear();
    },
  };
}

/**
 * Compose the final picture into RGBA.
 * photo: { bitmap, width, height, mask, cache }; opts: settings subset + bgImage.
 * maxSide limits the output size (preview); Infinity = full resolution.
 * Slider values (feather, blur) are in px relative to a 1000 px long side, so
 * the preview and the full-size export look the same.
 */
export function composeRGBA(photo, opts, maxSide = Infinity) {
  const { width: w, height: h } = fitSide(photo.width, photo.height, maxSide);
  // Full-size renders (downloads) are not cached: they can be ~100 MB each.
  const cache = photo.cache && Number.isFinite(maxSide) ? photo.cache : createRenderCache();
  const src = cache.get(`src:${w}x${h}`, () => drawToRGBA(photo.bitmap, w, h));
  const m = w === photo.width && h === photo.height ? photo.mask : resizeMask(photo.mask, photo.width, photo.height, w, h);
  const ref = Math.max(w, h) / 1000;
  const alpha = finalAlpha(m, w, h, { cleanup: opts.cleanup, feather: opts.feather * ref });
  const mode = opts.mode === 'image' && !opts.bgImage ? 'transparent' : opts.mode;

  // Optional "paper lift": a soft shadow under the subject, laid on the background first.
  const lift = opts.shadow ? shadowAlpha(alpha, w, h, shadowParams(w, h)) : null;

  if (mode === 'transparent') {
    if (!lift) return { data: applyAlpha(src, alpha), width: w, height: h, opaque: false };
    const layer = applyShadow(new Uint8ClampedArray(w * h * 4), lift);
    return { data: compositeOver(layer, src, alpha), width: w, height: h, opaque: false };
  }

  let bg;
  if (mode === 'color') {
    bg = solidRGBA(w, h, opts.color);
  } else if (mode === 'blur') {
    const small = fitSide(w, h, 480);
    const blurred = cache.get(`blur:${small.width}x${small.height}:${opts.blur}`, () => {
      const px = drawToRGBA(photo.bitmap, small.width, small.height);
      return blurRGBA(px, small.width, small.height, (opts.blur * Math.max(small.width, small.height)) / 1000);
    });
    const c = canvas(small.width, small.height);
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(blurred), small.width, small.height), 0, 0);
    bg = Uint8ClampedArray.from(drawToRGBA(c, w, h));
  } else {
    const c = canvas(w, h);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    const r = coverRect(opts.bgImage.width, opts.bgImage.height, w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(opts.bgImage, r.x, r.y, r.w, r.h);
    bg = ctx.getImageData(0, 0, w, h).data;
  }
  if (lift) applyShadow(bg, lift);
  return { data: compositeOver(bg, src, alpha), width: w, height: h, opaque: true };
}

/** Paint composed RGBA onto a visible <canvas>. */
export function paint(target, img) {
  if (target.width !== img.width) target.width = img.width;
  if (target.height !== img.height) target.height = img.height;
  target.getContext('2d').putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
}

/**
 * Encode composed RGBA as PNG or WebP. Returns { blob, format } - format is
 * 'png' if the browser can't encode WebP (Safari falls back silently).
 */
export async function encode(img, format = 'png', quality = 0.92) {
  const c = canvas(img.width, img.height);
  c.getContext('2d').putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
  const mime = (FORMATS[format] || FORMATS.png).mime;
  let blob;
  if (c.convertToBlob) blob = await c.convertToBlob({ type: mime, quality });
  else blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Encoding failed'))), mime, quality));
  const actual = blob.type === 'image/webp' ? 'webp' : 'png';
  return { blob, format: actual };
}

/** Load a background image chosen by the user (stays on the device). */
export async function loadBackgroundImage(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('That background file could not be read as an image.');
  }
}
