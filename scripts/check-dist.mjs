// Post-build checks: CSP, FAQ JSON-LD, self-hosted ONNX Runtime, PWA files, no analytics, no extra hosts.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { buildCsp } from '../src/lib/csp.js';
import { FAQ } from '../src/lib/faq.js';

const dist = new URL('../dist/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const fail = (m) => {
  console.error(`check-dist: ${m}`);
  process.exit(1);
};
const html = readFileSync(join(dist, 'index.html'), 'utf8');
if (!html.includes(`content="${buildCsp()}"`)) fail('CSP meta tag missing or different from src/lib/csp.js');
const ld = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
if (!ld) fail('FAQPage JSON-LD missing');
const data = JSON.parse(ld[1]);
if (data['@type'] !== 'FAQPage' || data.mainEntity.length !== FAQ.length) fail('FAQPage JSON-LD does not match src/lib/faq.js');
if (/abacus|googletagmanager|google-analytics|plausible/i.test(html)) fail('analytics found in index.html');
for (const f of ['manifest.webmanifest', 'sw.js', 'robots.txt', 'sitemap.xml', 'og-image.png', 'logo.svg', 'silverlight-mark.svg', 'icon-512.png']) {
  if (!existsSync(join(dist, f))) fail(`missing ${f}`);
}
const ortRoot = join(dist, 'ort');
const versions = existsSync(ortRoot) ? readdirSync(ortRoot) : [];
if (versions.length !== 1) fail(`expected one ONNX Runtime version folder, found ${versions.join(', ') || 'none'}`);
const ort = readdirSync(join(ortRoot, versions[0]));
for (const f of ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  if (!ort.includes(f)) fail(`missing ort/${versions[0]}/${f}`);
}
const assets = readdirSync(join(dist, 'assets'));
if (!assets.some((f) => f.startsWith('worker-'))) fail('segmentation worker bundle missing');
const appJs = assets.filter((f) => f.endsWith('.js') && !f.startsWith('worker-')).map((f) => readFileSync(join(dist, 'assets', f), 'utf8')).join('\n');
if (/abacus\.jasoncameron/.test(appJs)) fail('visit counter found in app bundle');
if (/api\.|openrouter|localhost/.test(buildCsp())) fail('CSP allows hosts other than this site and Hugging Face');
console.log(`check-dist: OK (ONNX Runtime ${versions[0]}, ${assets.length} assets)`);
