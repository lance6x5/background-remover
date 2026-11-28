import { useRef, useState } from 'react';
import { ACCEPT } from '../lib/files.js';

/** Drag-and-drop zone + file picker. Paste (Ctrl/Cmd+V) is handled by the home page. */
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
      {!compact && (
        <svg className="dz-icon" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
          <rect x="6" y="9" width="36" height="30" rx="5" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="18" cy="20" r="4" fill="currentColor" />
          <path d="M9 35l10-10 7 7 5-5 8 8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
        </svg>
      )}
      <p className={compact ? 'dz-text small' : 'dz-text'}>
        <strong>Drop photos here</strong>, paste with <kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>V</kbd>, or
      </p>
      <button type="button" className="btn primary" onClick={() => inputRef.current?.click()}>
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
      {!compact && <p className="small muted">JPG, PNG, WebP, GIF, BMP or AVIF. Add as many as you like: they're processed one by one.</p>}
    </div>
  );
}
