import { useId } from 'react';
import { MODELS, getModel, resolvePlan, sizeLabel } from '../lib/models.js';
import { formatBytes } from '../lib/progress.js';
import BackendBadge from './BackendBadge.jsx';
import { href } from '../lib/router.js';

/** "General (fast)" -> ["General", "fast"] so the picker stays short and the qualifier reads as a tag. */
const splitLabel = (label) => {
  const m = /^(.*?)\s*\((.*)\)$/.exec(label);
  return m ? [m[1], m[2]] : [label, ''];
};

/** Model picker + engine status (backend, download progress, errors), in plain words. */
export default function ModelBar({ settings, onChange, app }) {
  const uid = useId();
  const { engine, caps, items } = app;
  const model = getModel(settings.model);
  const plan = caps ? resolvePlan(model, { ...caps, pref: settings.backend }) : null;
  const busy = items.some((it) => it.status === 'processing');

  return (
    <div className="modelbar">
      <fieldset className="modelbar-pick">
        <legend>Cutting model</legend>
        <div className="seg" role="radiogroup" aria-label="Cutting model" aria-describedby={`${uid}-best`}>
          {MODELS.map((m) => {
            const [name, tag] = splitLabel(m.label);
            const unavailable = caps ? Boolean(resolvePlan(m, { ...caps, pref: settings.backend }).error) : false;
            return (
              <label key={m.id} className={`seg-btn${settings.model === m.id ? ' selected' : ''}`}>
                <input type="radio" name={`${uid}-model`} value={m.id} checked={settings.model === m.id} onChange={() => onChange({ model: m.id })} />
                {name}
                {tag && <span className="seg-tag">{unavailable ? 'needs WebGPU' : tag}</span>}
              </label>
            );
          })}
        </div>
        <p id={`${uid}-best`} className="small muted modelbar-best">
          {model.bestFor}
        </p>
      </fieldset>
      <div className="modelbar-status small" role="status" aria-live="polite">
        {engine.phase === 'loading' ? (
          <div>
            <p>
              {engine.download?.total
                ? `Fetching the ${model.label.toLowerCase()} model: ${formatBytes(engine.download.loaded)} of ${formatBytes(engine.download.total)}. Only the first time.`
                : `Getting the ${getModel(engine.model || settings.model).label.toLowerCase()} model ready…`}
            </p>
            <progress max="100" value={engine.download?.total ? engine.download.percent : undefined} aria-label="Model download progress" />
          </div>
        ) : engine.phase === 'ready' || busy ? (
          <p>
            <span className="status-dot ok" aria-hidden="true" />
            Ready, running on <BackendBadge device={engine.device} dtype={engine.dtype} reason={engine.reason} />
            {engine.reason && <span className="muted"> {engine.reason}.</span>}
          </p>
        ) : plan?.error ? (
          <p className="warning">{plan.error}</p>
        ) : plan ? (
          <p className="muted">
            First cut downloads the model once ({sizeLabel(model, plan.dtype)}), then it runs on <BackendBadge device={plan.device} dtype={plan.dtype} reason={plan.reason} />
            , even offline. <a href={href('about')}>About the models</a>
          </p>
        ) : (
          <p className="muted">Checking what this device can run…</p>
        )}
        {engine.phase === 'error' && engine.error && !items.some((it) => it.status === 'error') && <p className="error">{engine.error}</p>}
      </div>
    </div>
  );
}
