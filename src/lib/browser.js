/** Save a Blob as a file download (stays on the device). */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function downloadText(text, filename, type = 'text/plain') {
  downloadBlob(new Blob([text], { type: `${type};charset=utf-8` }), filename);
}

/** Let the browser paint between heavy steps (batch export). */
export const nextFrame = () => new Promise((r) => setTimeout(r, 0));

/** Can this browser put an image on the clipboard? (Needs a secure context and ClipboardItem.) */
export function canCopyImage() {
  return typeof window !== 'undefined' && window.isSecureContext && typeof window.ClipboardItem === 'function' && Boolean(navigator.clipboard?.write);
}

/**
 * Copy a PNG to the clipboard (stays on the device). `makeBlob` may return a
 * Promise: Safari only allows the write if ClipboardItem gets the Promise
 * synchronously inside the click.
 */
export async function copyImage(makeBlob) {
  const item = new window.ClipboardItem({ 'image/png': Promise.resolve().then(makeBlob) });
  await navigator.clipboard.write([item]);
}
