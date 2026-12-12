import { useState } from 'react';
import { progressLabel } from '../lib/queue.js';
import { downloadBlob } from '../lib/browser.js';
import { exportZip } from '../lib/export.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import { Again, Alert, Bundle, Check, Close, Scissors, Sweep, Waiting } from './Icons.jsx';

const STATUS = { queued: 'Waiting', processing: 'Cutting…', done: 'Cut out', error: 'Failed' };
const STATUS_ICON = { queued: Waiting, processing: Scissors, done: Check, error: Alert };

/** The batch: thumbnails with status, select / remove, ZIP download of everything finished. */
export default function Queue({ app, settings, bgImage, notify }) {
  const { items, selectedId, select, remove, clearAll, getHeavy, rerun } = app;
  const [zipping, setZipping] = useState(null); // { done, total }
  const [confirmClear, setConfirmClear] = useState(false);
  const done = items.filter((it) => it.status === 'done');
  const failed = items.filter((it) => it.status === 'error');

  const downloadAll = async () => {
    setZipping({ done: 0, total: done.length });
    try {
      const photos = done.map((it) => {
        const h = getHeavy(it.id);
        return { name: it.name, photo: { bitmap: h.bitmap, width: h.width, height: h.height, mask: h.mask } };
      });
      const r = await exportZip(photos, settings, bgImage, (d, t) => setZipping({ done: d, total: t }));
      downloadBlob(r.blob, r.name);
      notify(`Saved ${r.count} image${r.count === 1 ? '' : 's'} in ${r.name}${r.fellBack ? ' (as PNG: this browser can’t save WebP)' : ''}`);
    } catch (err) {
      notify(`Couldn’t build the ZIP: ${err.message}`);
    } finally {
      setZipping(null);
    }
  };

  if (!items.length) return null;

  return (
    <section className="panel queue" aria-labelledby="queue-h">
      <div className="queue-head">
        <h2 id="queue-h">
          On the mat <span className="queue-count">{progressLabel(items)}</span>
        </h2>
        <div className="actions">
          {failed.length > 0 && (
            <button type="button" className="btn" onClick={() => failed.forEach((it) => rerun(it.id))}>
              <Again />
              Retry failed
            </button>
          )}
          <button type="button" className="btn" onClick={downloadAll} disabled={!done.length || Boolean(zipping)}>
            <Bundle />
            {zipping ? `Packing ${zipping.done} of ${zipping.total}…` : `Download all as ZIP (${done.length})`}
          </button>
          <button type="button" className="btn quiet danger" onClick={() => setConfirmClear(true)}>
            <Sweep />
            Clear the mat
          </button>
        </div>
      </div>
      {zipping && <progress max={zipping.total || 1} value={zipping.done} aria-label="ZIP progress" />}
      <ul className="thumbs">
        {items.map((it) => {
          const StatusIcon = STATUS_ICON[it.status];
          return (
            <li key={it.id} className={`thumb${it.id === selectedId ? ' selected' : ''} st-${it.status}`}>
              <button type="button" className="thumb-btn" onClick={() => select(it.id)} aria-pressed={it.id === selectedId} aria-label={`${it.name}: ${STATUS[it.status]}`}>
                <img src={it.url} alt="" draggable="false" />
                <span className="thumb-status">
                  <StatusIcon size={14} />
                  {STATUS[it.status]}
                </span>
              </button>
              <button type="button" className="thumb-remove" onClick={() => remove(it.id)} aria-label={`Remove ${it.name}`} title="Remove">
                <span className="thumb-remove-dot">
                  <Close size={14} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {confirmClear && (
        <ConfirmDialog
          title="Clear the mat?"
          message="All photos and your edits are removed from this tab. Download anything you want to keep first. Downloaded models stay on this device."
          confirmLabel="Clear photos"
          danger
          onClose={() => setConfirmClear(false)}
          onConfirm={() => {
            clearAll();
            notify('Photos cleared');
          }}
        />
      )}
    </section>
  );
}
