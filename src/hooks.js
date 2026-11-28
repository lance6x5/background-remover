import { useCallback, useEffect, useRef, useState } from 'react';
import { SegmenterClient } from './lib/worker-client.js';
import { decodeImage, inferenceInput, maskToPhoto, createRenderCache } from './lib/imaging.js';
import { createHistory, maxMegapixels } from './lib/mask.js';
import { isHeic, isSupportedImage } from './lib/files.js';
import { requestPersistentStorage } from './lib/modelCache.js';
import { createQueueState, failQueued } from './lib/queue.js';

const ENGINE_IDLE = {
  phase: 'idle', // idle | loading | ready | error
  model: null,
  device: null,
  dtype: null,
  reason: '',
  download: null, // { percent, loaded, total }
  error: '',
};

let nextId = 1;

/**
 * Owns the segmentation worker, the photo queue and each photo's heavy data
 * (bitmap, mask, undo history). React state holds only small metadata; the
 * heavy objects live in a ref keyed by photo id.
 */
export function useClearcut(settings) {
  const [engine, setEngine] = useState(ENGINE_IDLE);
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [caps, setCaps] = useState(null);
  const heavy = useRef(new Map()); // id -> { file, bitmap, width, height, mask, modelMask, history, cache, url }
  const clientRef = useRef(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const busyRef = useRef(null); // id being processed
  const readyRef = useRef(false); // has a model finished loading in this worker?

  const patchItem = useCallback((id, patch) => {
    setItems((list) => list.map((it) => (it.id === id ? { ...it, ...(typeof patch === 'function' ? patch(it) : patch) } : it)));
  }, []);

  const handle = useCallback(
    (msg) => {
      switch (msg.type) {
        case 'caps':
          setCaps({ webgpu: msg.webgpu, f16: msg.f16 });
          break;
        case 'status':
          setEngine((e) => ({
            ...e,
            phase: msg.phase,
            model: msg.model,
            device: msg.device,
            dtype: msg.dtype,
            reason: msg.reason || '',
            error: '',
            download: msg.phase === 'loading' ? e.download : null,
          }));
          readyRef.current = msg.phase === 'ready';
          break;
        case 'download':
          setEngine((e) => ({ ...e, download: { percent: msg.percent, loaded: msg.loaded, total: msg.total } }));
          break;
        case 'mask': {
          const h = heavy.current.get(msg.id);
          busyRef.current = null;
          if (h) {
            const mask = maskToPhoto(new Uint8ClampedArray(msg.mask), msg.width, msg.height, h.width, h.height);
            h.modelMask = mask;
            h.mask = Uint8ClampedArray.from(mask);
            h.history = createHistory();
            h.cache.clear();
            patchItem(msg.id, (it) => ({ status: 'done', ms: msg.ms, device: msg.device, model: msg.model, rev: (it.rev || 0) + 1, error: '' }));
          }
          setEngine((e) => ({ ...e, phase: 'ready' }));
          break;
        }
        case 'error': {
          const id = msg.id ?? busyRef.current;
          busyRef.current = null;
          if (id != null) {
            // The model never loaded: every waiting photo would fail the same way.
            if (!readyRef.current) setItems((list) => failQueued(list, id, msg.message));
            else patchItem(id, { status: 'error', error: msg.message });
          }
          setEngine((e) => ({ ...e, phase: 'error', error: msg.message }));
          break;
        }
        default:
          break;
      }
    },
    [patchItem]
  );

  const client = useCallback(() => {
    if (!clientRef.current) clientRef.current = new SegmenterClient((m) => handle(m));
    return clientRef.current;
  }, [handle]);

  // Detect WebGPU support once (from inside the worker, where inference runs).
  useEffect(() => {
    client().post({ type: 'caps' });
    return () => clientRef.current?.terminate();
  }, [client]);

  // Queue runner: process the next queued photo when the worker is free.
  useEffect(() => {
    if (busyRef.current != null) return;
    const next = createQueueState(items).next();
    if (!next) return;
    const h = heavy.current.get(next.id);
    if (!h) return;
    busyRef.current = next.id;
    patchItem(next.id, { status: 'processing', error: '' });
    const s = settingsRef.current;
    const input = inferenceInput(h.bitmap, h.width, h.height);
    requestPersistentStorage();
    client().post(
      { type: 'segment', id: next.id, rgba: input.rgba.buffer, width: input.width, height: input.height, model: s.model, backend: s.backend },
      [input.rgba.buffer]
    );
  }, [items, client, patchItem]);

  /** Add photos (from drop, picker or paste). Returns { added, rejected: [{ name, reason }] }. */
  const addFiles = useCallback(async (fileList) => {
    const files = [...(fileList || [])];
    const rejected = [];
    let added = 0;
    const maxPixels = maxMegapixels(globalThis.navigator?.deviceMemory) * 1e6;
    for (const file of files) {
      if (!isSupportedImage(file)) {
        rejected.push({ name: file.name || 'pasted file', reason: isHeic(file) ? 'heic' : 'type' });
        continue;
      }
      try {
        const img = await decodeImage(file, maxPixels);
        const id = String(nextId++);
        const url = URL.createObjectURL(file);
        heavy.current.set(id, { ...img, file, url, mask: null, modelMask: null, history: createHistory(), cache: createRenderCache() });
        const meta = {
          id,
          name: file.name || `pasted-image-${id}.png`,
          url,
          width: img.width,
          height: img.height,
          origWidth: img.origWidth,
          origHeight: img.origHeight,
          scaled: img.scaled,
          status: 'queued',
          error: '',
          rev: 0,
        };
        setItems((list) => [...list, meta]);
        setSelectedId((sel) => sel ?? id);
        added++;
      } catch (err) {
        rejected.push({ name: file.name || 'pasted file', reason: 'decode', message: err.message });
      }
    }
    return { added, rejected };
  }, []);

  const release = (id) => {
    const h = heavy.current.get(id);
    if (!h) return;
    h.bitmap?.close?.();
    URL.revokeObjectURL(h.url);
    heavy.current.delete(id);
  };

  const remove = useCallback((id) => {
    if (busyRef.current === id) {
      // Stop the running job: restart the worker (the cached model reloads quickly).
      clientRef.current?.terminate();
      clientRef.current = null;
      busyRef.current = null;
      setEngine(ENGINE_IDLE);
    }
    release(id);
    setItems((list) => {
      const rest = list.filter((it) => it.id !== id);
      setSelectedId((sel) => (sel === id ? rest[0]?.id ?? null : sel));
      return rest;
    });
  }, []);

  const clearAll = useCallback(() => {
    if (busyRef.current != null) {
      clientRef.current?.terminate();
      clientRef.current = null;
      busyRef.current = null;
    }
    for (const id of [...heavy.current.keys()]) release(id);
    setItems([]);
    setSelectedId(null);
    setEngine((e) => (e.phase === 'loading' ? ENGINE_IDLE : e));
  }, []);

  /** Run the model again on one photo (or all) - e.g. after switching model. Edits are discarded. */
  const rerun = useCallback((id) => {
    setItems((list) => list.map((it) => (id == null || it.id === id ? (it.status === 'processing' ? it : { ...it, status: 'queued', error: '' }) : it)));
  }, []);

  /** Download/prepare the selected model without processing a photo. */
  const preload = useCallback(() => {
    const s = settingsRef.current;
    setEngine((e) => ({ ...e, phase: 'loading', download: null, error: '' }));
    client().post({ type: 'load', model: s.model, backend: s.backend });
  }, [client]);

  /** Throw away the worker (e.g. before clearing the model cache). */
  const resetEngine = useCallback(() => {
    clientRef.current?.terminate();
    clientRef.current = null;
    if (busyRef.current != null) {
      const id = busyRef.current;
      busyRef.current = null;
      patchItem(id, { status: 'queued' });
    }
    setEngine(ENGINE_IDLE);
  }, [patchItem]);

  /** Bump a photo's revision after its mask was edited, so views re-render. */
  const touch = useCallback((id) => patchItem(id, (it) => ({ rev: (it.rev || 0) + 1 })), [patchItem]);

  return {
    engine,
    caps,
    items,
    selectedId,
    select: setSelectedId,
    getHeavy: (id) => heavy.current.get(id),
    addFiles,
    remove,
    clearAll,
    rerun,
    preload,
    resetEngine,
    touch,
  };
}

/** Subscribe to location.hash. */
export function useHash() {
  const [hash, setHash] = useState(() => (typeof location !== 'undefined' ? location.hash : ''));
  useEffect(() => {
    const on = () => setHash(location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

/** Tiny toast helper: returns [message, notify]. */
export function useToast() {
  const [msg, setMsg] = useState('');
  const timer = useRef(0);
  const notify = useCallback((m) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(''), 4000);
  }, []);
  return [msg, notify];
}
