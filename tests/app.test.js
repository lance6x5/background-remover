import { describe, it, expect } from 'vitest';
import { buildZip, isHeic, isSupportedImage, outputName, uniqueNames, zipName } from '../src/lib/files.js';
import { buildBackup, COLOR_PRESETS, DEFAULT_SETTINGS, migrateSettings, parseBackup, rememberColor } from '../src/lib/settings.js';
import { createQueueState, failQueued, progressLabel } from '../src/lib/queue.js';
import { buildCsp, CONNECT_SRC, MODEL_HOSTS } from '../src/lib/csp.js';
import { FAQ, faqJsonLd } from '../src/lib/faq.js';
import { parseHash, href } from '../src/lib/router.js';
import { groupCacheEntries, repoFromCacheUrl } from '../src/lib/modelCache.js';

describe('files', () => {
  it('accepts common image types and rejects HEIC and non-images', () => {
    expect(isSupportedImage({ type: 'image/jpeg', name: 'a.jpg' })).toBe(true);
    expect(isSupportedImage({ type: '', name: 'b.WEBP' })).toBe(true);
    expect(isSupportedImage({ type: 'image/heic', name: 'c.heic' })).toBe(false);
    expect(isSupportedImage({ type: 'application/pdf', name: 'd.pdf' })).toBe(false);
    expect(isHeic({ type: '', name: 'IMG_0001.HEIC' })).toBe(true);
  });
  it('builds safe output names', () => {
    expect(outputName('Holiday photo.JPG', 'png')).toBe('Holiday photo-clearcut.png');
    expect(outputName('a/b:c?.jpeg', 'webp')).toBe('a_b_c_-clearcut.webp');
    expect(outputName('', 'png')).toBe('image-clearcut.png');
    expect(outputName('x.png', 'tiff')).toBe('x-clearcut.png');
  });
  it('makes ZIP entry names unique (case-insensitive)', () => {
    expect(uniqueNames(['a.png', 'b.png', 'A.png', 'a.png', 'a (2).png'])).toEqual(['a.png', 'b.png', 'A (2).png', 'a (3).png', 'a (2) (2).png']);
  });
  it('dated zip name', () => {
    expect(zipName(new Date('2026-11-27T10:00:00Z'))).toBe('clearcut-2026-11-27.zip');
  });
  it('buildZip stores every entry under a unique name (fake JSZip)', async () => {
    const files = [];
    let opts = null;
    class FakeZip {
      file(name, blob, o) {
        files.push({ name, blob, o });
      }
      async generateAsync(o) {
        opts = o;
        return 'zip-blob';
      }
    }
    const out = await buildZip([{ name: 'a.png', blob: 1 }, { name: 'a.png', blob: 2 }], async () => FakeZip);
    expect(out).toBe('zip-blob');
    expect(files.map((f) => f.name)).toEqual(['a.png', 'a (2).png']);
    expect(opts).toMatchObject({ type: 'blob', compression: 'STORE' });
  });
  it('buildZip produces a real ZIP with JSZip (when installed)', async () => {
    let JSZip;
    try {
      JSZip = (await import('jszip')).default;
    } catch {
      console.log('    (jszip not installed locally - skipped; runs in CI)');
      return;
    }
    const blob = await buildZip([{ name: 'x.png', blob: new Blob(['abc']) }]);
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    expect(Object.keys(zip.files)).toEqual(['x.png']);
    expect(await zip.file('x.png').async('string')).toBe('abc');
  });
});

describe('settings', () => {
  it('defaults and sanitising', () => {
    expect(migrateSettings(null)).toEqual(DEFAULT_SETTINGS);
    const s = migrateSettings({ model: 'evil', backend: 'gpu', mode: 'image', color: 'red', blur: 999, feather: -3, format: 'gif', quality: 2, customColors: ['#ABCDEF', 'x', '#abcdef'] });
    expect(s.model).toBe('general');
    expect(s.backend).toBe('auto');
    expect(s.mode).toBe('transparent'); // custom background images are never stored
    expect(s.color).toBe('#ffffff');
    expect(s.blur).toBe(40);
    expect(s.feather).toBe(0);
    expect(s.format).toBe('png');
    expect(s.quality).toBe(1);
    expect(s.customColors).toEqual(['#abcdef']);
  });
  it('remembers custom colours, most recent first, skipping presets', () => {
    expect(rememberColor(['#111111'], '#222222')).toEqual(['#222222', '#111111']);
    expect(rememberColor(['#111111'], '#111111')).toEqual(['#111111']);
    expect(rememberColor([], COLOR_PRESETS[1].hex)).toEqual([]);
    expect(rememberColor(Array.from({ length: 8 }, (_, i) => `#00000${i}`), '#abcdef')).toHaveLength(8);
  });
  it('offers bold cut-paper colours next to the plain presets, all distinct and never remembered as custom', () => {
    const paper = COLOR_PRESETS.filter((p) => p.group === 'paper');
    expect(paper.length).toBeGreaterThanOrEqual(4);
    expect(COLOR_PRESETS.every((p) => ['plain', 'paper'].includes(p.group))).toBe(true);
    expect(new Set(COLOR_PRESETS.map((p) => p.hex)).size).toBe(COLOR_PRESETS.length);
    expect(rememberColor([], paper[0].hex)).toEqual([]);
  });
  it('paper lift is off by default, kept when on, and old settings without it still load', () => {
    expect(DEFAULT_SETTINGS.shadow).toBe(false);
    expect(migrateSettings({ shadow: true }).shadow).toBe(true);
    expect(migrateSettings({ shadow: 'yes' }).shadow).toBe(false);
    const old = { model: 'portrait', mode: 'color', color: '#438edb', feather: 2 };
    expect(migrateSettings(old)).toMatchObject({ ...old, shadow: false });
    expect(parseBackup(JSON.stringify({ kind: 'clearcut-settings', version: 1, settings: old })).shadow).toBe(false);
  });
  it('has white and ID-photo blue presets', () => {
    expect(COLOR_PRESETS.map((p) => p.id)).toContain('white');
    expect(COLOR_PRESETS.find((p) => p.id === 'id-blue').hex).toBe('#438edb');
  });
  it('export/import round-trip and validation', () => {
    const doc = buildBackup({ ...DEFAULT_SETTINGS, model: 'portrait', color: '#438edb' }, '1.0.0');
    expect(doc.kind).toBe('clearcut-settings');
    const back = parseBackup(JSON.stringify(doc));
    expect(back.model).toBe('portrait');
    expect(back.color).toBe('#438edb');
    expect(() => parseBackup('{')).toThrow('not valid JSON');
    expect(() => parseBackup('{"kind":"other"}')).toThrow('not a Clearcut settings backup');
    expect(() => parseBackup(JSON.stringify({ ...doc, version: 9 }))).toThrow('newer version');
  });
});

describe('queue', () => {
  const items = [
    { id: 'a', status: 'done' },
    { id: 'b', status: 'queued' },
    { id: 'c', status: 'queued' },
  ];
  it('processes one at a time, in order', () => {
    expect(createQueueState(items).next().id).toBe('b');
    expect(createQueueState([...items, { id: 'd', status: 'processing' }]).next()).toBeNull();
    expect(createQueueState([{ id: 'x', status: 'done' }]).next()).toBeNull();
  });
  it('fails every waiting photo when the model cannot load', () => {
    const out = failQueued([{ id: 'p', status: 'processing' }, { id: 'q', status: 'queued' }, { id: 'r', status: 'done' }], 'p', 'blocked');
    expect(out.map((i) => i.status)).toEqual(['error', 'error', 'done']);
    expect(out[1].error).toBe('blocked');
  });
  it('progress label', () => {
    expect(progressLabel(items)).toBe('1 of 3 done');
    expect(progressLabel([{ status: 'error' }, { status: 'done' }])).toBe('1 of 2 done, 1 failed');
    expect(progressLabel([])).toBe('');
  });
});

describe('privacy: CSP', () => {
  const csp = buildCsp();
  it('connect-src allows only this site and the Hugging Face hosts', () => {
    expect(CONNECT_SRC).toEqual(["'self'", 'blob:', 'data:', ...MODEL_HOSTS]);
    for (const h of MODEL_HOSTS) expect(h).toMatch(/^https:\/\/([a-z0-9-]+\.)*(huggingface\.co|hf\.co)$/);
    expect(csp).not.toMatch(/https:(\s|;|$)/); // no scheme-wide wildcard
    expect(csp).not.toMatch(/\*/);
    expect(csp).not.toMatch(/abacus|analytics|openai|openrouter/);
  });
  it('keeps scripts to self (+ WASM compile) and workers to self/blob', () => {
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("object-src 'none'");
  });
});

describe('FAQ JSON-LD', () => {
  it('mirrors the visible FAQ', () => {
    const ld = faqJsonLd();
    expect(ld['@type']).toBe('FAQPage');
    expect(ld.mainEntity).toHaveLength(FAQ.length);
    expect(ld.mainEntity[0].acceptedAnswer.text).toBe(FAQ[0].a);
    expect(FAQ.length).toBeGreaterThanOrEqual(6);
  });
});

describe('router', () => {
  it('parses hash routes', () => {
    expect(parseHash('')).toEqual({ name: 'home' });
    expect(parseHash('#/')).toEqual({ name: 'home' });
    expect(parseHash('#/settings')).toEqual({ name: 'settings' });
    expect(parseHash('#/about/')).toEqual({ name: 'about' });
    expect(parseHash('#faq')).toEqual({ name: 'home', anchor: 'faq' });
    expect(parseHash('#/x/y')).toEqual({ name: 'notfound' });
    expect(href('about')).toBe('#/about');
    expect(href('home')).toBe('#/');
  });
});

describe('model cache grouping', () => {
  it('groups cached files by repo, including pinned-revision URLs', () => {
    const rev = '33d7cc32d4a8c7a9f9e7654bfc775cf015ae61de';
    expect(repoFromCacheUrl(`https://huggingface.co/onnx-community/ormbg-ONNX/resolve/${rev}/onnx/model_quantized.onnx`)).toBe('onnx-community/ormbg-ONNX');
    const g = groupCacheEntries([
      { url: `https://huggingface.co/onnx-community/ormbg-ONNX/resolve/${rev}/config.json`, size: 10 },
      { url: `https://huggingface.co/onnx-community/ormbg-ONNX/resolve/${rev}/onnx/model_quantized.onnx`, size: 1000 },
      { url: 'https://huggingface.co/Xenova/modnet/resolve/fa2fa546052fba4c08921230a26cc69a333fca12/onnx/model.onnx', size: 500 },
      { url: 'not a url', size: 1 },
    ]);
    expect(g).toEqual([
      { repo: 'onnx-community/ormbg-ONNX', files: 2, bytes: 1010 },
      { repo: 'Xenova/modnet', files: 1, bytes: 500 },
    ]);
  });
});
