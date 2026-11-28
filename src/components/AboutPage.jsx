import { MODELS, modelCardUrl, sizeSummary } from '../lib/models.js';
import { MODEL_HOSTS } from '../lib/csp.js';
import { href } from '../lib/router.js';

export default function AboutPage({ titleRef }) {
  return (
    <section aria-labelledby="page-title" className="about">
      <h1 id="page-title" ref={titleRef} tabIndex={-1}>
        About Clearcut and its models
      </h1>
      <p className="lead">
        Clearcut removes photo backgrounds with open-source segmentation models that run in your browser through{' '}
        <a href="https://github.com/huggingface/transformers.js" target="_blank" rel="noopener noreferrer">
          Transformers.js
        </a>{' '}
        and ONNX Runtime Web. Your photos, cut-outs and edits never leave your device and are never stored.
      </p>

      <div className="panel">
        <h2>Models and licenses</h2>
        <div className="table-wrap">
          <table className="simple-table">
            <caption className="visually-hidden">Background-removal models</caption>
            <thead>
              <tr>
                <th scope="col">Model</th>
                <th scope="col">Best for</th>
                <th scope="col">Download</th>
                <th scope="col">License</th>
              </tr>
            </thead>
            <tbody>
              {MODELS.map((m) => (
                <tr key={m.id}>
                  <td>
                    <a href={modelCardUrl(m)} target="_blank" rel="noopener noreferrer">
                      {m.name}
                    </a>
                    <br />
                    <span className="small muted">
                      “{m.label}” · {m.arch}
                      <br />
                      {m.repo} @ <code>{m.revision.slice(0, 7)}</code>
                    </span>
                  </td>
                  <td>{m.bestFor}</td>
                  <td>{sizeSummary(m)}</td>
                  <td>
                    <a href={m.licenseUrl} target="_blank" rel="noopener noreferrer">
                      {m.license}
                    </a>
                    <br />
                    <span className="small muted">commercial use allowed</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted">
          Weights are requested from the Hugging Face Hub pinned to the exact commit shown, so the files can't change under you. Original projects:{' '}
          {MODELS.map((m, i) => (
            <span key={m.id}>
              {i ? ', ' : ''}
              <a href={m.upstream} target="_blank" rel="noopener noreferrer">
                {m.name}
              </a>
            </span>
          ))}
          . All three licenses are permissive. They cover the published weights; the original training datasets have their own terms, which Clearcut
          has not reviewed.
        </p>
        <p className="notice small" role="note">
          <strong>Why not BRIA RMBG?</strong> BRIA's RMBG-1.4 and RMBG-2.0 are popular and produce excellent cut-outs, but their licenses allow
          non-commercial use only (RMBG-2.0 is CC BY-NC 4.0). Clearcut uses only models whose licenses allow commercial use.
        </p>
      </div>

      <div className="panel">
        <h2>Privacy: every network request this app can make</h2>
        <ul>
          <li>
            <strong>The app itself</strong> from lance6x5.github.io, including the ONNX Runtime WebAssembly files (self-hosted, no CDN).
          </li>
          <li>
            <strong>Model weights</strong>, once per model, from Hugging Face: {MODEL_HOSTS.map((h) => h.replace('https://', '')).join(', ')} (the Hub
            redirects large files to its storage CDNs). These are downloads only; nothing about your photos is sent.
          </li>
        </ul>
        <p>
          There is <strong>no analytics, no visit counter, no cookies, no AI provider and no backend</strong>. A strict Content-Security-Policy makes the
          browser block any other connection, and the background-removal worker inherits that policy. Your settings are kept in this browser's
          localStorage; photos are kept only in memory.
        </p>
        <p className="small muted">
          Verify it yourself: open DevTools → Network while removing a background, or download a model and then turn Wi-Fi off. Clearcut keeps working.
        </p>
      </div>

      <div className="panel">
        <h2>Tips</h2>
        <ul>
          <li>Start with General. Try Portrait for head-and-shoulders shots, or High detail for products and pets if you have a recent graphics card.</li>
          <li>Hair and fur: keep feathering low (0–2) and switch off haze cleanup if fine strands disappear.</li>
          <li>Use the refine brush with low hardness for soft edges and high hardness for crisp product edges.</li>
          <li>Very large photos are scaled to fit your device's memory (16–24 megapixels on most computers); Clearcut warns when that happens.</li>
          <li>
            Install Clearcut as an app for offline use. Manage downloaded models in <a href={href('settings')}>Settings</a>.
          </li>
        </ul>
      </div>

      <div className="panel">
        <h2>More from Silverlight DevTech</h2>
        <ul>
          <li>
            <a href="https://lance6x5.github.io/private-file-toolkit/">Fileward</a>: PDF and image tools that never upload your files (compress, convert,
            HEIC to JPG, remove photo metadata).
          </li>
          <li>
            <a href="https://lance6x5.github.io/private-transcriber/">Hushscribe</a>: private audio transcription with Whisper, in your browser.
          </li>
          <li>
            <a href="https://lance6x5.github.io/">All apps</a>
          </li>
        </ul>
      </div>
    </section>
  );
}
