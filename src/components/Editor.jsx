import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { composeRGBA, paint } from '../lib/imaging.js';
import { dabPoints, paintDab, unionRect } from '../lib/mask.js';
import { downloadBlob } from '../lib/browser.js';
import { exportPhoto, renderOptions } from '../lib/export.js';
import { getModel } from '../lib/models.js';

/** Longest side of the on-screen preview (downloads are always full size). */
const PREVIEW_MAX = 1400;

/**
 * Preview + before/after slider + refine brush for the selected photo.
 * The mask is edited in place at full working resolution; each stroke is one undo step.
 */
export default function Editor({ item, getHeavy, settings, onSettingsChange, bgImage, touch, rerun, notify }) {
  const uid = useId();
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const [refine, setRefine] = useState(false);
  const [tool, setTool] = useState('erase');
  const [ghost, setGhost] = useState(true);
  const [split, setSplit] = useState(50);
  const [cursor, setCursor] = useState(null); // { x, y, d } in stage px
  const [saving, setSaving] = useState(false);
  const [, setHistoryTick] = useState(0);
  const stroke = useRef(null); // { before, rect, last }
  const frame = useRef(0);

  const heavy = getHeavy(item.id);
  const ready = item.status === 'done' && heavy?.mask;
  const photo = ready ? { bitmap: heavy.bitmap, width: heavy.width, height: heavy.height, mask: heavy.mask, cache: heavy.cache } : null;

  const opts = renderOptions(settings, bgImage);
  // While refining, show the plain cut-out so erased/restored areas are easy to see.
  const viewOpts = refine ? { ...opts, mode: 'transparent' } : opts;
  const optsKey = JSON.stringify({ ...viewOpts, bgImage: bgImage ? `${bgImage.width}x${bgImage.height}` : null });

  const render = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const h = getHeavy(item.id);
      if (!h?.mask || !canvasRef.current) return;
      const img = composeRGBA({ bitmap: h.bitmap, width: h.width, height: h.height, mask: h.mask, cache: h.cache }, viewOpts, PREVIEW_MAX);
      paint(canvasRef.current, img);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, optsKey, bgImage]);

  useEffect(() => {
    if (ready) render();
    return () => cancelAnimationFrame(frame.current);
  }, [ready, render, item.rev]);

  // Leave refine mode when switching photos.
  useEffect(() => {
    setRefine(false);
    setCursor(null);
  }, [item.id]);

  const undo = useCallback(() => {
    const h = getHeavy(item.id);
    if (h?.history.undo(h.mask, h.width)) {
      touch(item.id);
      setHistoryTick((t) => t + 1);
    }
  }, [getHeavy, item.id, touch]);

  const redo = useCallback(() => {
    const h = getHeavy(item.id);
    if (h?.history.redo(h.mask, h.width)) {
      touch(item.id);
      setHistoryTick((t) => t + 1);
    }
  }, [getHeavy, item.id, touch]);

  // Keyboard shortcuts while refining: Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl+Y, [ and ], E and R.
  useEffect(() => {
    if (!refine) return undefined;
    const onKey = (e) => {
      const t = e.target;
      const typing = t instanceof HTMLElement && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && !['range', 'radio', 'checkbox'].includes(t.type)));
      if (typing) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (!mod && e.key === '[') onSettingsChange({ brushSize: Math.max(4, settings.brushSize - 4) });
      else if (!mod && e.key === ']') onSettingsChange({ brushSize: Math.min(200, settings.brushSize + 4) });
      else if (!mod && e.key.toLowerCase() === 'e') setTool('erase');
      else if (!mod && e.key.toLowerCase() === 'r') setTool('restore');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [refine, undo, redo, settings.brushSize, onSettingsChange]);

  if (!heavy) return null;

  // ---- brush ------------------------------------------------------------
  const toImage = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    const scale = heavy.width / r.width;
    return {
      x: (e.clientX - r.left) * scale,
      y: (e.clientY - r.top) * scale,
      radius: (settings.brushSize / 2) * scale,
      sx: e.clientX - r.left,
      sy: e.clientY - r.top,
    };
  };

  const dab = (p) => paintDab(heavy.mask, heavy.width, heavy.height, p.x, p.y, p.radius, tool, settings.hardness);

  const onPointerDown = (e) => {
    if (!refine || !ready || (e.button !== undefined && e.button !== 0)) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = toImage(e);
    stroke.current = { before: Uint8ClampedArray.from(heavy.mask), rect: dab(p), last: p };
    render();
  };

  const onPointerMove = (e) => {
    if (!refine) return;
    const p = toImage(e);
    setCursor({ x: p.sx, y: p.sy, d: settings.brushSize });
    const s = stroke.current;
    if (!s) return;
    for (const q of dabPoints(s.last, p, p.radius)) s.rect = unionRect(s.rect, dab({ ...q, radius: p.radius }));
    s.last = p;
    render();
  };

  const endStroke = () => {
    const s = stroke.current;
    if (!s) return;
    stroke.current = null;
    heavy.history.push(s.before, heavy.mask, heavy.width, s.rect);
    touch(item.id);
    setHistoryTick((t) => t + 1);
  };

  const resetEdits = () => {
    if (!heavy.modelMask) return;
    heavy.mask.set(heavy.modelMask);
    heavy.history.clear();
    touch(item.id);
    notify('Edits reset to the model’s mask');
  };

  const download = async () => {
    setSaving(true);
    try {
      await new Promise((r) => setTimeout(r, 0));
      const { blob, name, fellBack } = await exportPhoto(photo, item.name, settings, bgImage);
      downloadBlob(blob, name);
      notify(fellBack ? 'This browser can’t save WebP, so it was saved as PNG' : `Saved ${name}`);
    } catch (err) {
      notify(`Couldn’t save: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const model = item.model ? getModel(item.model) : null;

  return (
    <section className="panel editor" aria-labelledby={`${uid}-h`}>
      <div className="editor-head">
        <h2 id={`${uid}-h`} className="truncate">
          {item.name}
        </h2>
        <p className="small muted">
          {item.width} × {item.height} px
          {model ? ` · ${model.label} model` : ''}
          {item.ms ? ` · ${(item.ms / 1000).toFixed(1)} s` : ''}
        </p>
      </div>
      {item.scaled && (
        <p className="warning small">
          This photo is {item.origWidth} × {item.origHeight} px, more than this device can safely edit in memory, so it was scaled down to {item.width} ×{' '}
          {item.height} px. Downloads use that size.
        </p>
      )}

      {item.status === 'error' && (
        <div className="error-box" role="alert">
          <p className="error">{item.error}</p>
          <button type="button" className="btn" onClick={() => rerun(item.id)}>
            Try again
          </button>
        </div>
      )}

      <div
        ref={stageRef}
        className={`stage checker${refine ? ' refining' : ''}`}
        style={{ aspectRatio: `${item.width} / ${item.height}`, width: `min(100%, calc(70vh * ${(item.width / item.height).toFixed(4)}))` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endStroke}
        onPointerCancel={endStroke}
        onPointerLeave={() => setCursor(null)}
      >
        <img
          className="stage-orig"
          src={item.url}
          alt={ready ? '' : `Original photo: ${item.name}`}
          draggable="false"
          style={!ready ? undefined : refine ? { opacity: ghost ? 0.3 : 0 } : { clipPath: `inset(0 ${100 - split}% 0 0)` }}
        />
        {ready && (
          <canvas
            ref={canvasRef}
            className="stage-result"
            role="img"
            aria-label={`Result for ${item.name}`}
            style={refine ? undefined : { clipPath: `inset(0 0 0 ${split}%)` }}
          />
        )}
        {ready && !refine && <div className="split-line" style={{ left: `${split}%` }} aria-hidden="true" />}
        {ready && !refine && (
          <>
            <span className="stage-tag left" aria-hidden="true">
              Before
            </span>
            <span className="stage-tag right" aria-hidden="true">
              After
            </span>
          </>
        )}
        {refine && cursor && (
          <div
            className={`brush-cursor ${tool}`}
            style={{ width: cursor.d, height: cursor.d, left: cursor.x - cursor.d / 2, top: cursor.y - cursor.d / 2 }}
            aria-hidden="true"
          />
        )}
        {(item.status === 'queued' || item.status === 'processing') && (
          <div className="stage-busy" role="status">
            <span className="spinner" aria-hidden="true" />
            {item.status === 'queued' ? 'Waiting in the queue…' : 'Removing the background on your device…'}
          </div>
        )}
      </div>

      {ready && !refine && (
        <div className="field compare">
          <label htmlFor={`${uid}-split`}>Before / after</label>
          <input id={`${uid}-split`} type="range" min="0" max="100" step="1" value={split} onChange={(e) => setSplit(Number(e.target.value))} />
        </div>
      )}

      {ready && (
        <div className="refine">
          <div className="actions start">
            <button type="button" className={`btn${refine ? ' primary' : ''}`} aria-pressed={refine} onClick={() => setRefine((r) => !r)}>
              {refine ? 'Done refining' : 'Refine with brush'}
            </button>
            {refine && (
              <>
                <div className="seg" role="radiogroup" aria-label="Brush">
                  {[
                    ['erase', 'Erase'],
                    ['restore', 'Restore'],
                  ].map(([id, label]) => (
                    <label key={id} className={`seg-btn${tool === id ? ' selected' : ''}`}>
                      <input type="radio" name={`${uid}-tool`} value={id} checked={tool === id} onChange={() => setTool(id)} />
                      {label}
                    </label>
                  ))}
                </div>
                <button type="button" className="btn" onClick={undo} disabled={!heavy.history.canUndo}>
                  Undo
                </button>
                <button type="button" className="btn" onClick={redo} disabled={!heavy.history.canRedo}>
                  Redo
                </button>
              </>
            )}
          </div>
          {refine && (
            <div className="grid-2">
              <div className="field">
                <div className="field-head">
                  <label htmlFor={`${uid}-size`}>Brush size</label>
                  <span className="small muted">{settings.brushSize} px</span>
                </div>
                <input id={`${uid}-size`} type="range" min="4" max="200" step="1" value={settings.brushSize} onChange={(e) => onSettingsChange({ brushSize: Number(e.target.value) })} />
              </div>
              <div className="field">
                <div className="field-head">
                  <label htmlFor={`${uid}-hard`}>Brush hardness</label>
                  <span className="small muted">{Math.round(settings.hardness * 100)}%</span>
                </div>
                <input id={`${uid}-hard`} type="range" min="0" max="1" step="0.05" value={settings.hardness} onChange={(e) => onSettingsChange({ hardness: Number(e.target.value) })} />
              </div>
              <label className="inline">
                <input type="checkbox" checked={ghost} onChange={(e) => setGhost(e.target.checked)} /> Show the original faintly
              </label>
              <button type="button" className="link-btn" onClick={resetEdits} disabled={!heavy.history.canUndo && !heavy.history.canRedo}>
                Reset all edits
              </button>
              <p className="small muted span-2">
                Paint with the mouse, a pen or your finger. <strong>Erase</strong> removes leftover background, <strong>Restore</strong> brings back parts of the
                subject. Shortcuts: <kbd>E</kbd>/<kbd>R</kbd> switch tool, <kbd>[</kbd>/<kbd>]</kbd> brush size, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo,{' '}
                <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> redo. While refining, the preview shows the cut-out on a checkerboard.
              </p>
            </div>
          )}
        </div>
      )}

      {ready && (
        <div className="actions start">
          <button type="button" className="btn primary" onClick={download} disabled={saving}>
            {saving ? 'Saving…' : `Download ${settings.format === 'webp' ? 'WebP' : 'PNG'}`}
          </button>
          <button type="button" className="btn" onClick={() => rerun(item.id)} title="Run the selected model again (discards brush edits)">
            Run again with {getModel(settings.model).label}
          </button>
        </div>
      )}
    </section>
  );
}
