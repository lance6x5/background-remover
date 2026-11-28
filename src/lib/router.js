/**
 * Hash routes (refresh-safe on GitHub Pages):
 *   #/          remove backgrounds (home, landing + FAQ)
 *   #/settings  model, backend, downloaded models, your data
 *   #/about     about, models, licenses and privacy
 * Anything else that is a single word (e.g. #faq) is an anchor on the home page.
 */
const SIMPLE = new Set(['settings', 'about']);

export function parseHash(hash = '') {
  const path = String(hash).replace(/^#/, '').replace(/^\/+/, '').replace(/\/+$/, '');
  if (path === '') return { name: 'home' };
  if (SIMPLE.has(path)) return { name: path };
  if (/^[a-z-]+$/.test(path)) return { name: 'home', anchor: path };
  return { name: 'notfound' };
}

export function href(name) {
  if (!name || name === 'home') return '#/';
  return `#/${name}`;
}
