/**
 * Pure mask and pixel maths for Clearcut. No DOM, no canvas: everything works
 * on typed arrays so it runs (and is unit-tested) in plain Node, and the app
 * ships exactly the code the tests cover.
 *
 * Conventions
 *  - A mask is a Uint8Array/Uint8ClampedArray of width*height values,
 *    0 = background (transparent), 255 = subject (opaque).
 *  - RGBA buffers are straight (non-premultiplied) alpha, 4 bytes per pixel.
 */

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

/**
 * Levels curve that removes faint haze in the background and makes the inside
 * of the subject fully solid. Values <= low become 0, >= high become 255, with
 * a smoothstep in between so edges stay soft. low/high are 0..1.
 * Returns a new Uint8ClampedArray.
 */
export function cleanupAlpha(mask, low = 0.06, high = 0.8) {
  const out = new Uint8ClampedArray(mask.length);
  const lo = low * 255;
  const hi = Math.max(lo + 1, high * 255);
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    if (v <= lo) lut[v] = 0;
    else if (v >= hi) lut[v] = 255;
    else {
      const t = (v - lo) / (hi - lo);
      lut[v] = Math.round(t * t * (3 - 2 * t) * 255);
    }
  }
  for (let i = 0; i < mask.length; i++) out[i] = lut[mask[i]];
  return out;
}

/** One horizontal + vertical box-blur pass of radius r on a single channel (in place via scratch). */
function boxBlurPass(src, dst, w, h, r) {
  const size = 2 * r + 1;
  // Horizontal: src -> dst
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += src[row + Math.min(w - 1, Math.max(0, k))];
    for (let x = 0; x < w; x++) {
      dst[row + x] = acc / size;
      const add = Math.min(w - 1, x + r + 1);
      const sub = Math.max(0, x - r);
      acc += src[row + add] - src[row + sub];
    }
  }
  // Vertical: dst -> src
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += dst[Math.min(h - 1, Math.max(0, k)) * w + x];
    for (let y = 0; y < h; y++) {
      src[y * w + x] = acc / size;
      const add = Math.min(h - 1, y + r + 1);
      const sub = Math.max(0, y - r);
      acc += dst[add * w + x] - dst[sub * w + x];
    }
  }
}

/**
 * Approximate Gaussian blur of one channel (three box passes).
 * `radius` is in pixels (fractional allowed). Returns a new Uint8ClampedArray.
 */
export function blurChannel(channel, w, h, radius) {
  const out = new Uint8ClampedArray(channel.length);
  if (!(radius > 0) || w === 0 || h === 0) {
    out.set(channel);
    return out;
  }
  // Three box passes of radius r ≈ Gaussian with sigma ≈ radius.
  const r = Math.max(1, Math.round(radius / 1.7));
  const a = Float32Array.from(channel);
  const b = new Float32Array(channel.length);
  for (let pass = 0; pass < 3; pass++) boxBlurPass(a, b, w, h, r);
  for (let i = 0; i < a.length; i++) out[i] = Math.round(a[i]);
  return out;
}

/** Edge feathering: soften the mask edge by `radius` px. 0 = unchanged copy. */
export function featherMask(mask, w, h, radius) {
  return blurChannel(mask, w, h, radius);
}

/** Cleanup + feather in the order the app applies them. */
export function finalAlpha(mask, w, h, { cleanup = true, feather = 0 } = {}) {
  const cleaned = cleanup ? cleanupAlpha(mask) : Uint8ClampedArray.from(mask);
  return feather > 0 ? featherMask(cleaned, w, h, feather) : cleaned;
}

/** Blur every channel of an RGBA buffer (used for the "blurred background" option on a small copy). */
export function blurRGBA(rgba, w, h, radius) {
  const n = w * h;
  const out = new Uint8ClampedArray(rgba.length);
  const ch = new Uint8ClampedArray(n);
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < n; i++) ch[i] = rgba[i * 4 + c];
    const blurred = blurChannel(ch, w, h, radius);
    for (let i = 0; i < n; i++) out[i * 4 + c] = blurred[i];
  }
  return out;
}

/**
 * Cut-out: the photo with its alpha multiplied by the mask (a photo that is
 * already partly transparent stays so). Returns a new Uint8ClampedArray.
 */
export function applyAlpha(rgba, alpha) {
  const out = new Uint8ClampedArray(rgba.length);
  out.set(rgba);
  for (let i = 0, p = 3; i < alpha.length; i++, p += 4) out[p] = Math.round((rgba[p] * alpha[i]) / 255);
  return out;
}

/**
 * Composite the photo over a background using the mask, in place on `bg`
 * (RGBA). Straight-alpha "over": out = fg*a + bg*(1-a); out alpha = a + bgA*(1-a).
 */
export function compositeOver(bg, fg, alpha) {
  for (let i = 0, p = 0; i < alpha.length; i++, p += 4) {
    const a = (alpha[i] * fg[p + 3]) / 65025; // 0..1
    if (a === 0) continue;
    const ia = 1 - a;
    const bgA = bg[p + 3] / 255;
    const outA = a + bgA * ia;
    // Weighted by alpha so a transparent background never darkens edges.
    bg[p] = clamp255(Math.round((fg[p] * a + bg[p] * bgA * ia) / outA));
    bg[p + 1] = clamp255(Math.round((fg[p + 1] * a + bg[p + 1] * bgA * ia) / outA));
    bg[p + 2] = clamp255(Math.round((fg[p + 2] * a + bg[p + 2] * bgA * ia) / outA));
    bg[p + 3] = clamp255(Math.round(outA * 255));
  }
  return bg;
}

/**
 * "Paper lift" shadow: the subject's alpha shifted by (dx, dy) px, blurred by
 * `blur` px and scaled by `opacity` (0..1), so the cut-out looks like a paper
 * layer lifted off its backing. Returns a new Uint8ClampedArray (an alpha map).
 */
export function shadowAlpha(alpha, w, h, { dx = 0, dy = 0, blur = 0, opacity = 0.35 } = {}) {
  const ox = Math.round(dx);
  const oy = Math.round(dy);
  const shifted = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    const sy = y - oy;
    if (sy < 0 || sy >= h) continue;
    for (let x = 0; x < w; x++) {
      const sx = x - ox;
      if (sx >= 0 && sx < w) shifted[y * w + x] = alpha[sy * w + sx];
    }
  }
  const soft = blur > 0 ? blurChannel(shifted, w, h, blur) : shifted;
  const k = Math.min(1, Math.max(0, opacity));
  for (let i = 0; i < soft.length; i++) soft[i] = Math.round(soft[i] * k);
  return soft;
}

/**
 * Lay a black shadow (alpha map from shadowAlpha) onto an RGBA background in
 * place. Works on opaque backgrounds (darkens them) and on transparent ones
 * (leaves a soft semi-transparent shadow in the PNG). Returns `bg`.
 */
export function applyShadow(bg, shadow) {
  for (let i = 0, p = 0; i < shadow.length; i++, p += 4) {
    const a = shadow[i] / 255;
    if (a === 0) continue;
    const bgA = bg[p + 3] / 255;
    const outA = a + bgA * (1 - a);
    const keep = (bgA * (1 - a)) / outA;
    bg[p] = clamp255(Math.round(bg[p] * keep));
    bg[p + 1] = clamp255(Math.round(bg[p + 1] * keep));
    bg[p + 2] = clamp255(Math.round(bg[p + 2] * keep));
    bg[p + 3] = clamp255(Math.round(outA * 255));
  }
  return bg;
}

/** Shadow geometry relative to the picture's long side (same look in preview and download). */
export function shadowParams(w, h) {
  const ref = Math.max(w, h) / 1000;
  return { dx: 6 * ref, dy: 12 * ref, blur: 14 * ref, opacity: 0.38 };
}

/** RGBA buffer filled with one opaque colour ("#rrggbb"). */
export function solidRGBA(w, h, hex) {
  const [r, g, b] = hexToRgb(hex);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < out.length; p += 4) {
    out[p] = r;
    out[p + 1] = g;
    out[p + 2] = b;
    out[p + 3] = 255;
  }
  return out;
}

export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return [255, 255, 255];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function isHexColor(v) {
  return /^#[0-9a-f]{6}$/i.test(String(v || ''));
}

/**
 * Resize a mask with bilinear interpolation (upsampling the model output to
 * the photo, or downsampling for the on-screen preview).
 */
export function resizeMask(mask, w, h, nw, nh) {
  if (w === nw && h === nh) return Uint8ClampedArray.from(mask);
  const out = new Uint8ClampedArray(nw * nh);
  const sx = w / nw;
  const sy = h / nh;
  for (let y = 0; y < nh; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(h - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < nw; x++) {
      const fx = Math.min(w - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(w - 1, x0 + 1);
      const tx = fx - x0;
      const top = mask[y0 * w + x0] * (1 - tx) + mask[y0 * w + x1] * tx;
      const bot = mask[y1 * w + x0] * (1 - tx) + mask[y1 * w + x1] * tx;
      out[y * nw + x] = Math.round(top * (1 - ty) + bot * ty);
    }
  }
  return out;
}

/** Extract one channel (0..3) from RGBA. */
export function channelOf(rgba, c = 0) {
  const out = new Uint8ClampedArray(rgba.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = rgba[i * 4 + c];
  return out;
}

// ---------------------------------------------------------------- refine brush

/**
 * Paint one soft round dab into the mask, in place.
 * mode 'restore' pushes values toward 255 (keep), 'erase' toward 0 (remove).
 * hardness 0..1: fraction of the radius painted at full strength.
 * Returns the touched rectangle { x, y, w, h } (empty w/h = nothing touched).
 */
export function paintDab(mask, w, h, cx, cy, radius, mode = 'restore', hardness = 0.6, strength = 1) {
  const r = Math.max(0.5, radius);
  const x0 = Math.max(0, Math.floor(cx - r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y1 = Math.min(h - 1, Math.ceil(cy + r));
  if (x1 < x0 || y1 < y0) return { x: 0, y: 0, w: 0, h: 0 };
  const hard = Math.min(0.999, Math.max(0, hardness));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
      if (d >= 1) continue;
      const wgt = (d <= hard ? 1 : (1 - d) / (1 - hard)) * strength;
      const i = y * w + x;
      const v = mask[i];
      mask[i] = mode === 'erase' ? Math.round(v * (1 - wgt)) : Math.round(v + (255 - v) * wgt);
    }
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Points along a segment, spaced so dabs overlap (spacing in px, default radius/4). */
export function dabPoints(from, to, radius) {
  const spacing = Math.max(1, radius / 4);
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const n = Math.max(1, Math.ceil(dist / spacing));
  const pts = [];
  for (let i = 1; i <= n; i++) pts.push({ x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n });
  return pts;
}

/** Union of two rectangles ({x,y,w,h}; w/h 0 = empty). */
export function unionRect(a, b) {
  if (!a || !a.w || !a.h) return b && b.w && b.h ? { ...b } : { x: 0, y: 0, w: 0, h: 0 };
  if (!b || !b.w || !b.h) return { ...a };
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** Copy a rectangle out of a mask. */
export function extractRect(mask, w, rect) {
  const out = new Uint8ClampedArray(rect.w * rect.h);
  for (let y = 0; y < rect.h; y++) {
    const s = (rect.y + y) * w + rect.x;
    out.set(mask.subarray(s, s + rect.w), y * rect.w);
  }
  return out;
}

/** Write a rectangle back into a mask. */
export function putRect(mask, w, rect, data) {
  for (let y = 0; y < rect.h; y++) mask.set(data.subarray(y * rect.w, (y + 1) * rect.w), (rect.y + y) * w + rect.x);
}

/**
 * Undo/redo history for one mask, storing only the changed rectangle of each
 * stroke (before + after), capped by total bytes so big photos can't exhaust memory.
 */
export function createHistory(maxBytes = 64 * 1024 * 1024) {
  let undo = [];
  let redo = [];
  const bytes = (list) => list.reduce((n, e) => n + e.before.length * 2, 0);
  return {
    /** Record a finished stroke: `before` is the mask before it started, `mask` after. */
    push(beforeMask, mask, w, rect) {
      if (!rect.w || !rect.h) return;
      undo.push({ rect: { ...rect }, before: extractRect(beforeMask, w, rect), after: extractRect(mask, w, rect) });
      redo = [];
      while (undo.length > 1 && bytes(undo) > maxBytes) undo.shift();
    },
    undo(mask, w) {
      const e = undo.pop();
      if (!e) return null;
      putRect(mask, w, e.rect, e.before);
      redo.push(e);
      return e.rect;
    },
    redo(mask, w) {
      const e = redo.pop();
      if (!e) return null;
      putRect(mask, w, e.rect, e.after);
      undo.push(e);
      return e.rect;
    },
    clear() {
      undo = [];
      redo = [];
    },
    get canUndo() {
      return undo.length > 0;
    },
    get canRedo() {
      return redo.length > 0;
    },
    get size() {
      return undo.length;
    },
  };
}

// ---------------------------------------------------------------- sizing

/**
 * Largest photo (in megapixels) we process at full resolution, from
 * navigator.deviceMemory (GB; Chrome caps the reported value at 8, Safari and
 * Firefox don't report it). Each megapixel needs roughly 4 MB per RGBA copy and
 * several copies exist while compositing.
 */
export function maxMegapixels(deviceMemory) {
  const gb = Number(deviceMemory);
  if (!gb) return 16; // unknown: a safe middle ground
  if (gb <= 1) return 6;
  if (gb <= 2) return 8;
  if (gb <= 4) return 16;
  return 24;
}

/** Scale (w,h) down to fit maxPixels, keeping the aspect ratio. */
export function fitWithin(w, h, maxPixels) {
  if (w * h <= maxPixels) return { width: w, height: h, scaled: false };
  const s = Math.sqrt(maxPixels / (w * h));
  return { width: Math.max(1, Math.floor(w * s)), height: Math.max(1, Math.floor(h * s)), scaled: true };
}

/** Scale (w,h) so the longest side is at most maxSide. */
export function fitSide(w, h, maxSide) {
  const s = Math.min(1, maxSide / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)), scale: s };
}

/** Rectangle that covers (w,h) with an image of (iw,ih), centred (CSS object-fit: cover). */
export function coverRect(iw, ih, w, h) {
  const s = Math.max(w / iw, h / ih);
  const dw = iw * s;
  const dh = ih * s;
  return { x: (w - dw) / 2, y: (h - dh) / 2, w: dw, h: dh };
}
