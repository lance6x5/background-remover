/**
 * Downloaded model files live in the browser's Cache API under the
 * Transformers.js cache name. This module lists them (grouped by model) and
 * clears them. Nothing here touches the network.
 */
export const CACHE_NAME = 'transformers-cache';

/** "https://huggingface.co/onnx-community/whisper-base/resolve/main/onnx/x.onnx" -> "onnx-community/whisper-base" */
export function repoFromCacheUrl(url) {
  try {
    const u = new URL(url);
    const m = u.pathname.match(/^\/([^/]+\/[^/]+)\/resolve\//);
    return m ? decodeURIComponent(m[1]) : null;
  } catch {
    return null;
  }
}

/** Group [{ url, size }] by model repo: [{ repo, files, bytes }], largest first. */
export function groupCacheEntries(entries) {
  const map = new Map();
  for (const e of entries) {
    const repo = repoFromCacheUrl(e.url);
    if (!repo) continue;
    const g = map.get(repo) || { repo, files: 0, bytes: 0 };
    g.files++;
    g.bytes += Number(e.size) || 0;
    map.set(repo, g);
  }
  return [...map.values()].sort((a, b) => b.bytes - a.bytes);
}

const hasCaches = () => typeof caches !== 'undefined';

async function sizeOf(response) {
  const len = Number(response.headers.get('content-length'));
  if (len > 0) return len;
  try {
    return (await response.blob()).size;
  } catch {
    return 0;
  }
}

/** @returns {Promise<{ repo: string, files: number, bytes: number }[]>} */
export async function listCachedModels() {
  if (!hasCaches()) return [];
  if (!(await caches.has(CACHE_NAME))) return [];
  const cache = await caches.open(CACHE_NAME);
  const entries = [];
  for (const req of await cache.keys()) {
    const res = await cache.match(req);
    entries.push({ url: req.url, size: res ? await sizeOf(res) : 0 });
  }
  return groupCacheEntries(entries);
}

/** Delete one model's files (or every downloaded model when repo is omitted). */
export async function clearCachedModels(repo) {
  if (!hasCaches()) return 0;
  if (!repo) {
    return (await caches.delete(CACHE_NAME)) ? 1 : 0;
  }
  const cache = await caches.open(CACHE_NAME);
  let n = 0;
  for (const req of await cache.keys()) {
    if (repoFromCacheUrl(req.url) === repo && (await cache.delete(req))) n++;
  }
  return n;
}

/** Browser-wide storage estimate for this site (models + app). */
export async function storageEstimate() {
  try {
    const est = await navigator.storage?.estimate?.();
    return est ? { usage: est.usage || 0, quota: est.quota || 0 } : null;
  } catch {
    return null;
  }
}

/** Ask the browser not to evict downloaded models under storage pressure (best effort). */
export async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) || false;
  } catch {
    return false;
  }
}
