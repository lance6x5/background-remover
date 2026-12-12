import { useId, useRef } from 'react';
import { COLOR_PRESETS, rememberColor } from '../lib/settings.js';
import { loadBackgroundImage } from '../lib/imaging.js';

const MODES = [
  ['transparent', 'Transparent'],
  ['color', 'Colour'],
  ['blur', 'Blurred photo'],
  ['image', 'Your image'],
];

const GROUPS = [
  ['paper', 'Cut papers'],
  ['plain', 'Plain'],
];

/** Background, edge and file-format options. They apply to every photo in the batch. */
export default function OutputOptions({ settings, onChange, bgImage, onBgImage, notify }) {
  const uid = useId();
  const fileRef = useRef(null);
  const pickColor = (hex) => onChange({ color: hex, mode: 'color' });

  return (
    <div className="options">
      <fieldset>
        <legend>Backing</legend>
        <div className="seg" role="radiogroup" aria-label="Backing">
          {MODES.map(([id, label]) => (
            <label key={id} className={`seg-btn${settings.mode === id ? ' selected' : ''}`}>
              <input type="radio" name={`${uid}-mode`} value={id} checked={settings.mode === id} onChange={() => onChange({ mode: id })} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {settings.mode === 'color' && (
        <div className="field">
          <span className="field-label visually-hidden" id={`${uid}-sw`}>
            Your colours and a colour picker
          </span>
          {GROUPS.map(([group, label]) => (
            <div key={group} className="swatch-row">
              <span className="swatch-group small muted">{label}</span>
              <div className="swatches" role="group" aria-label={`${label} colours`}>
                {COLOR_PRESETS.filter((p) => p.group === group).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`swatch${group === 'paper' ? ' paper' : ''}`}
                    style={{ '--swatch': p.hex }}
                    aria-label={p.label}
                    aria-pressed={settings.color === p.hex}
                    title={p.label}
                    onClick={() => pickColor(p.hex)}
                  />
                ))}
              </div>
            </div>
          ))}
          <div className="swatch-row">
            <span className="swatch-group small muted">Your colours</span>
            <div className="swatches" role="group" aria-labelledby={`${uid}-sw`}>
              {settings.customColors.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="swatch"
                  style={{ '--swatch': c }}
                  aria-label={`Recent colour ${c}`}
                  aria-pressed={settings.color === c}
                  title={c}
                  onClick={() => pickColor(c)}
                />
              ))}
              <label className="color-input">
                <span className="visually-hidden">Pick any colour</span>
                <input
                  type="color"
                  value={settings.color}
                  onChange={(e) => onChange({ color: e.target.value.toLowerCase() })}
                  onBlur={(e) => onChange({ customColors: rememberColor(settings.customColors, e.target.value) })}
                />
              </label>
              <code className="small">{settings.color}</code>
            </div>
          </div>
        </div>
      )}

      {settings.mode === 'blur' && (
        <div className="field">
          <div className="field-head">
            <label htmlFor={`${uid}-blur`}>Background blur</label>
            <span className="small muted">{settings.blur}</span>
          </div>
          <input id={`${uid}-blur`} type="range" min="2" max="40" step="1" value={settings.blur} onChange={(e) => onChange({ blur: Number(e.target.value) })} />
        </div>
      )}

      {settings.mode === 'image' && (
        <div className="field">
          <span className="field-label">Background image</span>
          <div className="actions start">
            <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
              {bgImage ? 'Change image' : 'Choose image'}
            </button>
            {bgImage && (
              <button type="button" className="btn small-btn" onClick={() => onBgImage(null)}>
                Remove
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="visually-hidden"
            tabIndex={-1}
            aria-label="Choose a background image"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                onBgImage(await loadBackgroundImage(f));
              } catch (err) {
                notify(err.message);
              }
            }}
          />
          <p className="small muted">
            {bgImage ? `Using a ${bgImage.width} × ${bgImage.height} image, scaled to cover.` : 'Until you pick one, the result stays transparent.'} It
            stays on this device and is not saved.
          </p>
        </div>
      )}

      <label className="toggle-row">
        <input type="checkbox" checked={settings.shadow} onChange={(e) => onChange({ shadow: e.target.checked })} />
        <span>
          <strong>Paper lift</strong>
          <span className="small muted"> A soft shadow under the subject, as if it were cut from paper and laid on top. Included in downloads.</span>
        </span>
      </label>

      <fieldset>
        <legend>Edges</legend>
        <div className="field">
          <div className="field-head">
            <label htmlFor={`${uid}-feather`}>Edge feathering</label>
            <span className="small muted">{settings.feather === 0 ? 'off' : settings.feather}</span>
          </div>
          <input
            id={`${uid}-feather`}
            type="range"
            min="0"
            max="20"
            step="0.5"
            value={settings.feather}
            onChange={(e) => onChange({ feather: Number(e.target.value) })}
            aria-describedby={`${uid}-feather-hint`}
          />
          <p id={`${uid}-feather-hint`} className="small muted">
            Softens the cut-out edge. 0 keeps the model's edge as is.
          </p>
        </div>
        <label className="inline">
          <input type="checkbox" checked={settings.cleanup} onChange={(e) => onChange({ cleanup: e.target.checked })} /> Clean up faint haze and make the
          subject solid
        </label>
      </fieldset>

      <fieldset>
        <legend>File format</legend>
        <div className="seg" role="radiogroup" aria-label="File format">
          {[
            ['png', 'PNG'],
            ['webp', 'WebP'],
          ].map(([id, label]) => (
            <label key={id} className={`seg-btn${settings.format === id ? ' selected' : ''}`}>
              <input type="radio" name={`${uid}-fmt`} value={id} checked={settings.format === id} onChange={() => onChange({ format: id })} />
              {label}
            </label>
          ))}
        </div>
        {settings.format === 'webp' && (
          <div className="field">
            <div className="field-head">
              <label htmlFor={`${uid}-q`}>WebP quality</label>
              <span className="small muted">{Math.round(settings.quality * 100)}%</span>
            </div>
            <input id={`${uid}-q`} type="range" min="0.5" max="1" step="0.01" value={settings.quality} onChange={(e) => onChange({ quality: Number(e.target.value) })} />
          </div>
        )}
        <p className="small muted">{settings.format === 'png' ? 'Lossless, best for transparency. Larger files.' : 'Much smaller files, keeps transparency.'}</p>
      </fieldset>
    </div>
  );
}
