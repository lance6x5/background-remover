import { useCallback, useEffect } from 'react';
import Dropzone from './Dropzone.jsx';
import ModelBar from './ModelBar.jsx';
import Queue from './Queue.jsx';
import Editor from './Editor.jsx';
import OutputOptions from './OutputOptions.jsx';
import { Shield } from './Icons.jsx';
import { FAQ } from '../lib/faq.js';
import { href } from '../lib/router.js';

const FILEWARD_HEIC = 'https://lance6x5.github.io/private-file-toolkit/heic-to-jpg/';

const LEAF =
  'M100 230C96 200 98 180 92 160C70 168 48 160 40 140C62 138 78 142 90 148C86 130 84 118 80 104C58 110 38 100 32 80C54 80 70 84 82 92C82 74 86 60 90 46C76 40 66 26 66 10C82 18 94 30 98 44C104 30 116 18 132 12C130 28 120 40 106 48C110 62 112 76 112 90C124 80 142 74 162 76C154 96 136 104 114 104C114 118 112 132 110 146C124 138 144 134 164 140C154 160 132 166 108 160C104 182 104 206 108 230Z';

/** First-run illustration: a paper leaf cut from its backing sheet, lifted off along the dotted cut line. */
function Collage() {
  return (
    <svg className="collage" viewBox="0 0 360 290" aria-hidden="true" focusable="false">
      <polygon className="collage-sheet" points="38,30 182,22 300,34 318,150 306,268 170,276 46,262 30,140" />
      <path className="collage-hole" d={LEAF} transform="translate(80 36)" />
      <path className="collage-cutline" d={LEAF} transform="translate(80 36)" />
      <g className="collage-lift">
        <path className="collage-shadow" d={LEAF} transform="translate(152 34) rotate(12 100 120)" />
        <path className="collage-leaf" d={LEAF} transform="translate(144 20) rotate(12 100 120)" />
      </g>
    </svg>
  );
}

export default function HomePage({ titleRef, notify, settings, onSettingsChange, app, bgImage, onBgImage }) {
  const { items, selectedId, addFiles } = app;
  const selected = items.find((it) => it.id === selectedId) || null;

  const onFiles = useCallback(
    async (files) => {
      const { added, rejected } = await addFiles(files);
      if (rejected.length) {
        const heic = rejected.some((r) => r.reason === 'heic');
        const names = rejected.map((r) => r.name).slice(0, 3).join(', ');
        notify(
          heic
            ? `HEIC photos can't be opened by this browser (${names}). Convert them to JPG first, e.g. with Fileward's private HEIC converter.`
            : `Skipped ${rejected.length} file${rejected.length === 1 ? '' : 's'} that aren't readable images: ${names}`
        );
      } else if (added) {
        notify(`Added ${added} photo${added === 1 ? '' : 's'}`);
      }
    },
    [addFiles, notify]
  );

  // Paste images from the clipboard anywhere on this page.
  useEffect(() => {
    const onPaste = (e) => {
      const t = e.target;
      if (t instanceof HTMLElement && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type === 'text'))) return;
      const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
      if (files.length) {
        e.preventDefault();
        onFiles(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [onFiles]);

  const hasItems = items.length > 0;

  return (
    <>
      <section className={`hero${hasItems ? ' compact' : ''}`} aria-labelledby="page-title">
        <h1 id="page-title" ref={titleRef} tabIndex={-1}>
          Free background remover<span className="visually-hidden">: </span>
          <span className="h1-sub">no upload, private, works offline</span>
        </h1>
        <p className="privacy-badge">
          <Shield size={18} />
          Your photos never leave this device
        </p>
        {!hasItems && (
          <p className="lead">
            Clearcut cuts the subject out of your photos with an open-source AI model that runs in your browser. Get a transparent PNG, a clean colour
            background or a blurred backdrop in seconds, with no account and no watermark.
          </p>
        )}
        {!hasItems && <Collage />}
      </section>

      <div className="panel bench">
        <Dropzone onFiles={onFiles} compact={hasItems} />
        <ModelBar settings={settings} onChange={onSettingsChange} app={app} />
      </div>

      <Queue app={app} settings={settings} bgImage={bgImage} notify={notify} />

      {selected && (
        <div className="workspace">
          <Editor
            key={selected.id}
            item={selected}
            getHeavy={app.getHeavy}
            settings={settings}
            onSettingsChange={onSettingsChange}
            bgImage={bgImage}
            touch={app.touch}
            rerun={app.rerun}
            notify={notify}
          />
          <aside className="panel side" aria-label="Output options">
            <h2>Backing &amp; output</h2>
            <OutputOptions settings={settings} onChange={onSettingsChange} bgImage={bgImage} onBgImage={onBgImage} notify={notify} />
            <p className="small muted">These options apply to every photo, including the ZIP download.</p>
          </aside>
        </div>
      )}

      <section className="landing" aria-labelledby="how-h">
        <h2 id="how-h">How it works</h2>
        <ol className="steps">
          <li>
            <strong>Add photos.</strong> Drop them, pick them or paste a screenshot. Add a whole batch if you like.
          </li>
          <li>
            <strong>The model cuts on your device.</strong> The first time, your browser downloads the model (about 44 MB for the default) from Hugging Face
            and keeps it. After that it works offline.
          </li>
          <li>
            <strong>Choose a backing.</strong> Transparent, a colour such as white, ID-photo blue or a bold cut paper, a blurred copy of the photo, or your own
            image.
          </li>
          <li>
            <strong>Fix details and save.</strong> Refine by hand, soften the edge, compare before and after, then download PNG or WebP, copy it, or take
            everything as a ZIP.
          </li>
        </ol>
        <p>
          Nothing is uploaded: there is no server that processes photos, so there is nothing to leak, no queue to wait in and no limit on how many you do.
          Open your browser's developer tools on the Network tab while you work and you'll see no photo data leave the page. See{' '}
          <a href={href('about')}>About & models</a> for the full list of requests and the model licenses. iPhone HEIC photos? Convert them first with{' '}
          <a href={FILEWARD_HEIC}>Fileward's private HEIC to JPG converter</a>.
        </p>
      </section>

      <section className="faq" id="faq" aria-labelledby="faq-h">
        <h2 id="faq-h">Frequently asked questions</h2>
        {FAQ.map((f) => (
          <details key={f.q}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </section>
    </>
  );
}
