import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { MODELS, getModel, modelCardUrl, resolvePlan, sizeSummary } from '../lib/models.js';
import { clearCachedModels, listCachedModels, storageEstimate } from '../lib/modelCache.js';
import { formatBytes } from '../lib/progress.js';
import { buildBackup, clearSettings, parseBackup } from '../lib/settings.js';
import { downloadText } from '../lib/browser.js';
import { APP_VERSION } from '../lib/feedback.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import BackendBadge from './BackendBadge.jsx';

function ModelChoice({ settings, onChange, caps }) {
  const uid = useId();
  return (
    <fieldset>
      <legend>Model</legend>
      <div className="radio-cards">
        {MODELS.map((m) => {
          const plan = caps ? resolvePlan(m, { ...caps, pref: settings.backend }) : null;
          return (
            <label key={m.id} className={`radio-card${settings.model === m.id ? ' selected' : ''}`}>
              <input type="radio" name={`${uid}-model`} value={m.id} checked={settings.model === m.id} onChange={() => onChange({ model: m.id })} />
              <span className="rc-title">
                {m.label} <span className="small muted">· {m.name}</span>
              </span>
              <span className="rc-meta small">
                {m.bestFor} <br />
                {sizeSummary(m)} · <span className="lic">{m.license}</span>
                {plan?.error && <span className="rc-warn"> · Not available here</span>}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function ModelStorage({ app, settings, notify }) {
  const [list, setList] = useState(null);
  const [est, setEst] = useState(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const { engine, preload, resetEngine, items } = app;
  const refresh = useCallback(async () => {
    setList(await listCachedModels().catch(() => []));
    setEst(await storageEstimate());
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh, engine.phase]);
  const total = (list || []).reduce((n, m) => n + m.bytes, 0);
  const nameOf = (repo) => {
    const m = MODELS.find((x) => x.repo === repo);
    return m ? `${m.label} (${m.name})` : repo;
  };
  const current = getModel(settings.model);
  const loading = engine.phase === 'loading';
  const processing = items.some((it) => it.status === 'processing');

  return (
    <div className="panel">
      <h2>Downloaded models</h2>
      <p className="small muted">
        Model files are cached in this browser (Cache API) so they download only once.
        {est ? ` This site currently uses ${formatBytes(est.usage)} of storage in total.` : ''}
      </p>
      {list === null ? (
        <p role="status">Checking…</p>
      ) : list.length === 0 ? (
        <p>No models downloaded yet.</p>
      ) : (
        <table className="simple-table">
          <caption className="visually-hidden">Downloaded models</caption>
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">Files</th>
              <th scope="col">Size</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.repo}>
                <td>
                  {nameOf(m.repo)} <span className="small muted">({m.repo})</span>
                </td>
                <td>{m.files}</td>
                <td>{formatBytes(m.bytes)}</td>
                <td>
                  <button
                    type="button"
                    className="btn small-btn"
                    disabled={processing || loading}
                    onClick={async () => {
                      resetEngine();
                      await clearCachedModels(m.repo);
                      notify(`Removed ${nameOf(m.repo)}`);
                      refresh();
                    }}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td />
              <td>{formatBytes(total)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      )}
      <div className="actions start">
        <button type="button" className="btn" onClick={preload} disabled={loading || processing}>
          {loading ? `Downloading ${current.name}… ${engine.download?.total ? `${engine.download.percent}%` : ''}` : `Download ${current.name} now`}
        </button>
        <button type="button" className="btn danger" disabled={!list?.length || processing} onClick={() => setConfirmAll(true)}>
          Clear downloaded models ({formatBytes(total)})
        </button>
      </div>
      {loading && <progress max="100" value={engine.download?.total ? engine.download.percent : undefined} aria-label="Model download progress" />}
      {engine.phase === 'ready' && engine.device && (
        <p className="small">
          {getModel(engine.model).name} is ready on <BackendBadge device={engine.device} dtype={engine.dtype} reason={engine.reason} />
        </p>
      )}
      {engine.phase === 'error' && <p className="error">{engine.error}</p>}
      {confirmAll && (
        <ConfirmDialog
          title="Clear downloaded models?"
          message="All model files are removed from this browser. They download again the next time you remove a background. Your settings are not affected."
          confirmLabel="Clear models"
          danger
          onClose={() => setConfirmAll(false)}
          onConfirm={async () => {
            resetEngine();
            await clearCachedModels();
            notify('Downloaded models cleared');
            refresh();
          }}
        />
      )}
    </div>
  );
}

function DataPanel({ settings, notify, onImport, onReset }) {
  const fileRef = useRef(null);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="panel">
      <h2>Your data</h2>
      <p className="small muted">
        Clearcut stores only your settings in this browser (model, backend, background, edge and brush options, recent colours). Photos and edits are
        never stored: they disappear when you close the tab.
      </p>
      <div className="actions start">
        <button
          type="button"
          className="btn"
          onClick={() => {
            downloadText(JSON.stringify(buildBackup(settings, APP_VERSION), null, 2), `clearcut-settings-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
            notify('Settings exported');
          }}
        >
          Export settings (JSON)
        </button>
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
          Import settings (JSON)
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="visually-hidden"
          tabIndex={-1}
          aria-label="Import a Clearcut settings file"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              onImport(parseBackup(await f.text()));
              notify('Settings imported');
            } catch (err) {
              notify(err.message || 'Import failed');
            }
          }}
        />
        <button type="button" className="btn danger" onClick={() => setConfirmReset(true)}>
          Reset all data
        </button>
      </div>
      {confirmReset && (
        <ConfirmDialog
          title="Reset all data?"
          message="This removes the photos open in this tab, your settings and the downloaded models from this browser. Download any results you want to keep first."
          confirmLabel="Delete everything"
          danger
          requireText="RESET"
          onClose={() => setConfirmReset(false)}
          onConfirm={async () => {
            onReset();
            clearSettings();
            await clearCachedModels();
            notify('All data reset');
          }}
        />
      )}
    </div>
  );
}

export default function SettingsPage({ settings, onChange, notify, app, onReset, titleRef }) {
  const uid = useId();
  const { caps } = app;

  return (
    <section aria-labelledby="page-title">
      <h1 id="page-title" ref={titleRef} tabIndex={-1}>
        Settings
      </h1>

      <div className="panel">
        <h2>Background removal</h2>
        <ModelChoice settings={settings} onChange={onChange} caps={caps} />
        <div className="field">
          <label htmlFor={`${uid}-backend`}>Compute backend</label>
          <select id={`${uid}-backend`} value={settings.backend} onChange={(e) => onChange({ backend: e.target.value })}>
            <option value="auto">Automatic (WebGPU when available, else WASM)</option>
            <option value="wasm">WASM only (CPU)</option>
          </select>
          <p className="small muted">
            {caps === null
              ? 'Checking for WebGPU…'
              : caps.webgpu
                ? `WebGPU is available in this browser${caps.f16 ? ' (with fp16 support)' : ' (without fp16 support)'}.`
                : 'WebGPU is not available in this browser; WASM will be used.'}{' '}
            Changing the model or backend applies to the next photo; use “Cut again” under a photo to redo it.
          </p>
        </div>
      </div>

      <ModelStorage app={app} settings={settings} notify={notify} />

      <DataPanel settings={settings} notify={notify} onImport={(s) => onChange(s)} onReset={onReset} />

      <p className="small muted">
        Model cards:{' '}
        {MODELS.map((m, i) => (
          <span key={m.id}>
            {i ? ', ' : ''}
            <a href={modelCardUrl(m)} target="_blank" rel="noopener noreferrer">
              {m.repo}
            </a>
          </span>
        ))}
        .
      </p>
    </section>
  );
}
