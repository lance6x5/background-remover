/**
 * Pure helpers for the photo queue. Items: { id, status: 'queued'|'processing'|'done'|'error', ... }.
 * Photos are processed one at a time, in the order they were added.
 */
export function createQueueState(items) {
  return {
    /** The next photo to process, or null if one is already running or nothing is queued. */
    next() {
      if (items.some((it) => it.status === 'processing')) return null;
      return items.find((it) => it.status === 'queued') || null;
    },
    counts() {
      const c = { queued: 0, processing: 0, done: 0, error: 0, total: items.length };
      for (const it of items) c[it.status] = (c[it.status] || 0) + 1;
      return c;
    },
  };
}

/**
 * When the model itself can't load (e.g. the download is blocked), every
 * waiting photo would fail the same way, so mark them all failed at once
 * instead of retrying the download for each one.
 */
export function failQueued(items, failedId, message) {
  return items.map((it) => (it.id === failedId || it.status === 'queued' ? { ...it, status: 'error', error: message } : it));
}

/** Progress label like "2 of 5 done". */
export function progressLabel(items) {
  const c = createQueueState(items).counts();
  if (!c.total) return '';
  const parts = [`${c.done} of ${c.total} done`];
  if (c.error) parts.push(`${c.error} failed`);
  return parts.join(', ');
}
