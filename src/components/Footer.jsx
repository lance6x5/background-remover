import FeedbackMenu from './FeedbackMenu.jsx';
import StudioCredit from './StudioCredit.jsx';
import { APP_VERSION } from '../lib/feedback.js';

const FILEWARD_URL = 'https://lance6x5.github.io/private-file-toolkit/';

export default function Footer() {
  return (
    <footer className="app-footer">
      <FeedbackMenu version={APP_VERSION} />
      <p className="small">
        Your photos never leave this device. No uploads, no accounts, no analytics and no visit counter. The only outside requests are
        model downloads from Hugging Face.
      </p>
      <p className="small">
        Need to compress, convert or strip metadata from photos, or merge PDFs? Try{' '}
        <a href={FILEWARD_URL}>Fileward, the private file toolkit</a> (also no uploads).
      </p>
      <p className="app-version small">Clearcut v{APP_VERSION}</p>
      <StudioCredit />
    </footer>
  );
}
