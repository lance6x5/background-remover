import { useId } from 'react';
import { MODELS, getModel, resolvePlan, sizeLabel } from '../lib/models.js';
import { formatBytes } from '../lib/progress.js';
import BackendBadge from './BackendBadge.jsx';
import { href } from '../lib/router.js';

/** Model picker + engine status (backend, download progress, errors). */
export default function ModelBar({ settings, onChange, app }) {
  const uid = useId();
  const { engine, caps, items } = app;
  const model = getModel(settings.model);
  const plan = caps ? resolvePlan(model, { ...caps, pref: settings.backend }) : null;
  const busy = items.some((it) => it.status === 'processing');

  return (
    <div className="modelbar">
      <div className="field modelbar-pick">
        <label htmlFor={`${uid}-model`}>Model</label>
        <select id={`${uid}-model`} value={settings.model} onChange={(e) => onChange({ model: e.target.value })}>
          {MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}: {m.name} ({m.license})
            </option>
          ))}
        </select>
      </div>
      <div className="modelbar-status small" role="status" aria-live="polite">
        {engine.phase === 'loading' ? (
          <div>
            <p>
              {engine.download?.total
                ? `Downloading ${model.name}: ${formatBytes(engine.download.loaded)} of ${formatBytes(engine.download.total)} (only the first time)`
                : `Preparing ${getModel(engine.model || settings.model).name}…`}{' '}
              <BackendBadge device={engine.device} dtype={engine.dtype} reason={engine.reason} />
            </p>
            <progress max="100" value={engine.download?.total ? engine.download.percent : undefined} aria-label="Model download progress" />
          </div>
        ) : engine.phase === 'ready' || busy ? (
          <p>
            {getModel(engine.model).name} ready on <BackendBadge device={engine.device} dtype={engine.dtype} reason={engine.reason} />{' '}
            {engine.reason && <span className="muted">{engine.reason}</span>}
          </p>
        ) : plan?.error ? (
          <p className="warning">{plan.error}</p>
        ) : plan ? (
          <p className="muted">
            {model.bestFor} Downloads {sizeLabel(model, plan.dtype)} once, then runs on <BackendBadge device={plan.device} dtype={plan.dtype} reason={plan.reason} />
            {plan.reason ? ` (${plan.reason})` : ''}. <a href={href('about')}>About the models</a>
          </p>
        ) : (
          <p className="muted">Checking for WebGPU…</p>
        )}
        {engine.phase === 'error' && engine.error && !items.some((it) => it.status === 'error') && <p className="error">{engine.error}</p>}
      </div>
    </div>
  );
}
