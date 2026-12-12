import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  applyAlpha,
  applyShadow,
  blurChannel,
  blurRGBA,
  channelOf,
  cleanupAlpha,
  compositeOver,
  coverRect,
  createHistory,
  dabPoints,
  extractRect,
  featherMask,
  finalAlpha,
  fitSide,
  fitWithin,
  hexToRgb,
  maxMegapixels,
  paintDab,
  putRect,
  resizeMask,
  shadowAlpha,
  shadowParams,
  solidRGBA,
  unionRect,
} from '../src/lib/mask.js';

/** Read the ASCII PGM/PPM fixtures in tests/fixtures. */
function readNetpbm(name) {
  const text = readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
  const tokens = text.replace(/#.*$/gm, '').trim().split(/\s+/);
  const [magic, w, h] = [tokens[0], Number(tokens[1]), Number(tokens[2])];
  const values = tokens.slice(4).map(Number);
  if (magic === 'P2') return { width: w, height: h, data: Uint8ClampedArray.from(values) };
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = values[i * 3];
    rgba[i * 4 + 1] = values[i * 3 + 1];
    rgba[i * 4 + 2] = values[i * 3 + 2];
    rgba[i * 4 + 3] = 255;
  }
  return { width: w, height: h, data: rgba };
}

const mask = readNetpbm('disc-mask-32.pgm');
const photo = readNetpbm('disc-photo-32.ppm');
const W = 32;
const at = (x, y) => y * W + x;

describe('fixtures', () => {
  it('load as 32x32 mask and photo', () => {
    expect(mask.width).toBe(32);
    expect(mask.data).toHaveLength(32 * 32);
    expect(photo.data).toHaveLength(32 * 32 * 4);
    expect(mask.data[at(16, 16)]).toBe(255);
    expect(mask.data[at(0, 0)]).toBe(0);
  });
});

describe('cleanupAlpha', () => {
  it('clips faint haze to 0 and near-solid to 255, smooth in between', () => {
    const out = cleanupAlpha(Uint8ClampedArray.from([0, 10, 15, 100, 200, 204, 255]));
    expect(out[0]).toBe(0);
    expect(out[1]).toBe(0); // 10/255 = 0.04 <= 0.06
    expect(out[3]).toBeGreaterThan(0);
    expect(out[3]).toBeLessThan(255);
    expect(out[5]).toBe(255); // 204/255 = 0.8
    expect(out[6]).toBe(255);
  });
  it('is monotonic', () => {
    const ramp = Uint8ClampedArray.from({ length: 256 }, (_, i) => i);
    const out = cleanupAlpha(ramp);
    for (let i = 1; i < 256; i++) expect(out[i]).toBeGreaterThanOrEqual(out[i - 1]);
  });
});

describe('blur / feather', () => {
  it('radius 0 returns an unchanged copy', () => {
    const out = featherMask(mask.data, 32, 32, 0);
    expect(out).toEqual(mask.data);
    expect(out === mask.data).toBe(false);
  });
  it('keeps a flat field flat (no darkening at the borders)', () => {
    const flat = new Uint8ClampedArray(20 * 10).fill(200);
    const out = blurChannel(flat, 20, 10, 4);
    expect(Math.min(...out)).toBe(200);
    expect(Math.max(...out)).toBe(200);
  });
  it('softens a hard edge symmetrically and preserves the mean', () => {
    const w = 40;
    const h = 1;
    const edge = Uint8ClampedArray.from({ length: w }, (_, x) => (x < 20 ? 0 : 255));
    const out = featherMask(edge, w, h, 4);
    expect(out[0]).toBe(0);
    expect(out[w - 1]).toBe(255);
    expect(out[19]).toBeGreaterThan(0);
    expect(out[20]).toBeLessThan(255);
    expect(Math.abs(out[19] + out[20] - 255)).toBeLessThanOrEqual(2);
  });
  it('feathering the disc fixture widens the soft band', () => {
    const soft = featherMask(mask.data, 32, 32, 3);
    const countMid = (m) => m.filter((v) => v > 10 && v < 245).length;
    expect(countMid(soft)).toBeGreaterThan(countMid(mask.data));
    expect(soft[at(16, 16)]).toBeGreaterThan(245);
    expect(soft[at(0, 0)]).toBe(0);
  });
  it('blurRGBA blurs every channel', () => {
    const px = new Uint8ClampedArray(4 * 4 * 4);
    px.set([255, 255, 255, 255], 0);
    const out = blurRGBA(px, 4, 4, 2);
    expect(out[0]).toBeLessThan(255);
    expect(out[3]).toBeLessThan(255);
    expect(out[4 * 5]).toBeGreaterThan(0);
  });
});

describe('finalAlpha', () => {
  it('applies cleanup then feather', () => {
    const raw = Uint8ClampedArray.from([5, 5, 250, 250]);
    expect(Array.from(finalAlpha(raw, 4, 1, { cleanup: true, feather: 0 }))).toEqual([0, 0, 255, 255]);
    expect(Array.from(finalAlpha(raw, 4, 1, { cleanup: false, feather: 0 }))).toEqual([5, 5, 250, 250]);
  });
});

describe('compositing with the fixture mask', () => {
  it('applyAlpha makes the background transparent and keeps the subject', () => {
    const out = applyAlpha(photo.data, mask.data);
    expect(out[at(16, 16) * 4 + 3]).toBe(255);
    expect(out[at(0, 0) * 4 + 3]).toBe(0);
    expect(out[at(16, 16) * 4]).toBe(220); // colour untouched
    expect(out === photo.data).toBe(false);
  });
  it('applyAlpha respects existing transparency in the photo', () => {
    const px = Uint8ClampedArray.from([10, 20, 30, 128]);
    expect(applyAlpha(px, Uint8ClampedArray.from([255]))[3]).toBe(128);
    expect(applyAlpha(px, Uint8ClampedArray.from([128]))[3]).toBe(64);
  });
  it('compositeOver puts the subject on white and the background turns white', () => {
    const bg = solidRGBA(32, 32, '#ffffff');
    compositeOver(bg, photo.data, mask.data);
    expect(Array.from(bg.subarray(at(16, 16) * 4, at(16, 16) * 4 + 4))).toEqual([220, 30, 40, 255]);
    expect(Array.from(bg.subarray(0, 4))).toEqual([255, 255, 255, 255]);
  });
  it('compositeOver blends half-transparent edges linearly', () => {
    const bg = Uint8ClampedArray.from([0, 0, 255, 255]);
    compositeOver(bg, Uint8ClampedArray.from([255, 0, 0, 255]), Uint8ClampedArray.from([128]));
    expect(bg[0]).toBe(128);
    expect(bg[2]).toBe(127);
    expect(bg[3]).toBe(255);
  });
  it('compositeOver onto a transparent background keeps colour (no dark fringe)', () => {
    const bg = new Uint8ClampedArray(4);
    compositeOver(bg, Uint8ClampedArray.from([200, 100, 50, 255]), Uint8ClampedArray.from([64]));
    expect(Array.from(bg)).toEqual([200, 100, 50, 64]);
  });
  it('ID-photo blue preset parses', () => {
    expect(hexToRgb('#438edb')).toEqual([67, 142, 219]);
    expect(hexToRgb('nonsense')).toEqual([255, 255, 255]);
  });
});

describe('resizeMask', () => {
  it('identity copies', () => {
    expect(resizeMask(mask.data, 32, 32, 32, 32)).toEqual(mask.data);
  });
  it('upsamples the model mask to photo size without losing the subject', () => {
    const big = resizeMask(mask.data, 32, 32, 96, 64);
    expect(big).toHaveLength(96 * 64);
    expect(big[32 * 96 + 48]).toBe(255);
    expect(big[0]).toBe(0);
    for (const v of big) expect(v >= 0 && v <= 255).toBe(true);
  });
  it('downsampling a constant mask stays constant', () => {
    const c = new Uint8ClampedArray(50 * 30).fill(77);
    expect(new Set(resizeMask(c, 50, 30, 7, 5))).toEqual(new Set([77]));
  });
  it('channelOf extracts a channel', () => {
    expect(Array.from(channelOf(Uint8ClampedArray.from([1, 2, 3, 4, 5, 6, 7, 8]), 3))).toEqual([4, 8]);
  });
});

describe('refine brush', () => {
  it('erase dab clears the centre, leaves far pixels alone and reports its rectangle', () => {
    const m = Uint8ClampedArray.from(mask.data);
    const r = paintDab(m, 32, 32, 16, 16, 4, 'erase', 1);
    expect(m[at(16, 16)]).toBe(0);
    expect(m[at(16, 5)]).toBe(mask.data[at(16, 5)]);
    expect(r).toEqual({ x: 12, y: 12, w: 9, h: 9 });
  });
  it('restore dab fills the background', () => {
    const m = new Uint8ClampedArray(32 * 32);
    paintDab(m, 32, 32, 3, 3, 3, 'restore', 1);
    expect(m[at(3, 3)]).toBe(255);
    expect(m[at(10, 10)]).toBe(0);
  });
  it('soft brush falls off towards the edge', () => {
    const m = new Uint8ClampedArray(32 * 32);
    paintDab(m, 32, 32, 16, 16, 8, 'restore', 0);
    expect(m[at(16, 16)]).toBeGreaterThan(m[at(21, 16)]);
    expect(m[at(21, 16)]).toBeGreaterThan(0);
  });
  it('clips at image borders', () => {
    const m = new Uint8ClampedArray(10 * 10);
    const r = paintDab(m, 10, 10, 0, 0, 5, 'restore', 1);
    expect(r.x).toBe(0);
    expect(r.y).toBe(0);
    expect(paintDab(m, 10, 10, -50, -50, 3, 'restore')).toEqual({ x: 0, y: 0, w: 0, h: 0 });
  });
  it('dabPoints spaces dabs along a stroke', () => {
    const pts = dabPoints({ x: 0, y: 0 }, { x: 40, y: 0 }, 8);
    expect(pts.length).toBe(20);
    expect(pts[pts.length - 1]).toEqual({ x: 40, y: 0 });
  });
  it('unionRect merges rectangles and ignores empties', () => {
    expect(unionRect({ x: 1, y: 1, w: 2, h: 2 }, { x: 5, y: 0, w: 1, h: 1 })).toEqual({ x: 1, y: 0, w: 5, h: 3 });
    expect(unionRect({ x: 0, y: 0, w: 0, h: 0 }, { x: 2, y: 2, w: 1, h: 1 })).toEqual({ x: 2, y: 2, w: 1, h: 1 });
  });
  it('extractRect/putRect round-trip', () => {
    const m = Uint8ClampedArray.from({ length: 25 }, (_, i) => i);
    const rect = { x: 1, y: 2, w: 3, h: 2 };
    const part = extractRect(m, 5, rect);
    expect(Array.from(part)).toEqual([11, 12, 13, 16, 17, 18]);
    const z = new Uint8ClampedArray(25);
    putRect(z, 5, rect, part);
    expect(z[11]).toBe(11);
    expect(z[0]).toBe(0);
  });
});

describe('undo history', () => {
  it('undoes and redoes a stroke exactly', () => {
    const m = Uint8ClampedArray.from(mask.data);
    const h = createHistory();
    const before = Uint8ClampedArray.from(m);
    const rect = paintDab(m, 32, 32, 16, 16, 5, 'erase', 1);
    const after = Uint8ClampedArray.from(m);
    h.push(before, m, 32, rect);
    expect(h.canUndo).toBe(true);
    h.undo(m, 32);
    expect(m).toEqual(before);
    expect(h.canRedo).toBe(true);
    h.redo(m, 32);
    expect(m).toEqual(after);
  });
  it('a new stroke clears redo; empty strokes are ignored', () => {
    const m = new Uint8ClampedArray(16);
    const h = createHistory();
    h.push(Uint8ClampedArray.from(m), m, 4, { x: 0, y: 0, w: 0, h: 0 });
    expect(h.canUndo).toBe(false);
    const b = Uint8ClampedArray.from(m);
    m[0] = 255;
    h.push(b, m, 4, { x: 0, y: 0, w: 1, h: 1 });
    h.undo(m, 4);
    const b2 = Uint8ClampedArray.from(m);
    m[5] = 9;
    h.push(b2, m, 4, { x: 1, y: 1, w: 1, h: 1 });
    expect(h.canRedo).toBe(false);
    expect(h.undo(new Uint8ClampedArray(16), 4)).toEqual({ x: 1, y: 1, w: 1, h: 1 });
  });
  it('drops the oldest steps beyond the memory cap', () => {
    const m = new Uint8ClampedArray(100);
    const h = createHistory(250); // each 10x10 step costs 200 bytes
    for (let i = 0; i < 5; i++) h.push(Uint8ClampedArray.from(m), m, 10, { x: 0, y: 0, w: 10, h: 10 });
    expect(h.size).toBe(1);
  });
});

describe('sizing', () => {
  it('memory budget by device memory', () => {
    expect(maxMegapixels(undefined)).toBe(16);
    expect(maxMegapixels(0.5)).toBe(6);
    expect(maxMegapixels(2)).toBe(8);
    expect(maxMegapixels(4)).toBe(16);
    expect(maxMegapixels(8)).toBe(24);
  });
  it('fitWithin keeps aspect and only scales down', () => {
    expect(fitWithin(4000, 3000, 24e6)).toEqual({ width: 4000, height: 3000, scaled: false });
    const r = fitWithin(8000, 6000, 12e6);
    expect(r.scaled).toBe(true);
    expect(r.width * r.height).toBeLessThanOrEqual(12e6);
    expect(Math.abs(r.width / r.height - 4 / 3)).toBeLessThan(0.01);
  });
  it('fitSide caps the long side', () => {
    expect(fitSide(4000, 2000, 1000)).toEqual({ width: 1000, height: 500, scale: 0.25 });
    expect(fitSide(800, 600, 1000).scale).toBe(1);
  });
  it('coverRect centres and covers', () => {
    expect(coverRect(100, 100, 200, 100)).toEqual({ x: 0, y: -50, w: 200, h: 200 });
  });
});

describe('paper lift shadow', () => {
  it('shifts the alpha by the offset and scales it by the opacity', () => {
    const w = 8, h = 8;
    const alpha = new Uint8ClampedArray(w * h);
    alpha[2 * w + 2] = 255;
    const s = shadowAlpha(alpha, w, h, { dx: 3, dy: 1, blur: 0, opacity: 0.5 });
    expect(s[3 * w + 5]).toBe(128);
    expect(s[2 * w + 2]).toBe(0);
    expect(s.reduce((n, v) => n + (v > 0 ? 1 : 0), 0)).toBe(1);
  });
  it('drops what is shifted off the picture and never exceeds the opacity', () => {
    const w = 6, h = 6;
    const alpha = new Uint8ClampedArray(w * h).fill(255);
    const s = shadowAlpha(alpha, w, h, { dx: 2, dy: 2, blur: 1.5, opacity: 0.4 });
    expect(Math.max(...s)).toBeLessThanOrEqual(Math.round(255 * 0.4));
    expect(s[0]).toBeLessThan(s[5 * w + 5]);
  });
  it('darkens an opaque backing and leaves a soft shadow on a transparent one', () => {
    const shadow = Uint8ClampedArray.from([0, 128]);
    const opaque = solidRGBA(2, 1, '#f4c430');
    applyShadow(opaque, shadow);
    expect(Array.from(opaque.slice(0, 4))).toEqual([244, 196, 48, 255]);
    expect(opaque[4]).toBeLessThan(244);
    expect(opaque[7]).toBe(255);
    const clear = new Uint8ClampedArray(8);
    applyShadow(clear, shadow);
    expect(Array.from(clear.slice(4))).toEqual([0, 0, 0, 128]);
    expect(clear[3]).toBe(0);
  });
  it('compositing the subject over the shadow keeps the subject unchanged where it is opaque', () => {
    const bg = applyShadow(new Uint8ClampedArray(4), Uint8ClampedArray.from([100]));
    const out = compositeOver(bg, Uint8ClampedArray.from([10, 200, 30, 255]), Uint8ClampedArray.from([255]));
    expect(Array.from(out)).toEqual([10, 200, 30, 255]);
  });
  it('scales the shadow with the picture so preview and download match', () => {
    const a = shadowParams(1000, 500);
    const b = shadowParams(2000, 4000);
    expect(b.dy / a.dy).toBe(4);
    expect(b.blur / a.blur).toBe(4);
    expect(a.opacity).toBe(b.opacity);
  });
});
