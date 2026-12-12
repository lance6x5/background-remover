import { useRef, useState } from 'react';
import { ACCEPT } from '../lib/files.js';
import { AddSheet, Scissors } from './Icons.jsx';

/** Drag-and-drop zone + file picker, drawn as a "cut here" outline on the mat. Paste (Ctrl/Cmd+V) is handled by the home page. */
export default function Dropzone({ onFiles, compact = false }) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);
  const depth = useRef(0);

  return (
    <div
      className={`dropzone${dragging ? ' dragging' : ''}${compact ? ' compact' : ''}`}
      onDragEnter={(e) => {
        e.preventDefault();
        depth.current++;
        setDragging(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (!depth.current) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        depth.current = 0;
        setDragging(false);
        if (e.dataTransfer?.files?.length) onFiles(e.dataTransfer.files);
      }}
    >
      <span className="dz-scissors" aria-hidden="true">
        <Scissors size={compact ? 18 : 24} />
      </span>
      {!compact && <p className="dz-title">{dragging ? 'Let go to lay them on the mat' : 'Drop photos on the mat'}</p>}
      <p className={compact ? 'dz-text' : 'dz-text muted'}>
        {compact ? (
          <>
            <strong>Add more photos</strong>: drop, paste (<kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>V</kbd>) or
          </>
        ) : (
          <>
            or paste one with <kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>V</kbd>
          </>
        )}
      </p>
      <button type="button" className="btn primary" onClick={() => inputRef.current?.click()}>
        <AddSheet />
        Choose photos
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        multiple
        className="visually-hidden"
        tabIndex={-1}
        aria-label="Choose photos"
        onChange={(e) => {
          if (e.target.files?.length) onFiles(e.target.files);
          e.target.value = '';
        }}
      />
      {!compact && <p className="dz-hint small">JPG, PNG, WebP, GIF, BMP or AVIF. Add a whole batch: they're cut out one by one, on this device.</p>}
    </div>
  );
}
