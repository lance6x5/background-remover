import { useCallback, useEffect, useRef, useState } from 'react';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import HomePage from './components/HomePage.jsx';
import SettingsPage from './components/SettingsPage.jsx';
import AboutPage from './components/AboutPage.jsx';
import { useClearcut, useHash, useToast } from './hooks.js';
import { parseHash, href } from './lib/router.js';
import { loadSettings, saveSettings, migrateSettings } from './lib/settings.js';

export default function App() {
  const hash = useHash();
  const route = parseHash(hash);
  const [settings, setSettings] = useState(loadSettings);
  const [toast, notify] = useToast();
  const titleRef = useRef(null);
  const firstRender = useRef(true);
  // The custom background image is kept in memory only (never stored).
  const [bgImage, setBgImage] = useState(null);

  const updateSettings = useCallback((patch) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const app = useClearcut(settings);

  // Move focus to the new page's heading on navigation (not on first load).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      if (route.anchor) document.getElementById(route.anchor)?.scrollIntoView();
      return;
    }
    if (route.anchor) {
      document.getElementById(route.anchor)?.scrollIntoView();
      return;
    }
    window.scrollTo(0, 0);
    requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
  }, [route.name, route.anchor]);

  // Warn before closing the tab while photos are being processed or results are unsaved.
  const hasWork = app.items.length > 0;
  useEffect(() => {
    if (!hasWork) return undefined;
    const onBefore = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBefore);
    return () => window.removeEventListener('beforeunload', onBefore);
  }, [hasWork]);

  const common = { titleRef, notify };
  let page;
  switch (route.name) {
    case 'home':
      page = <HomePage {...common} settings={settings} onSettingsChange={updateSettings} app={app} bgImage={bgImage} onBgImage={setBgImage} />;
      break;
    case 'settings':
      page = (
        <SettingsPage
          {...common}
          settings={settings}
          onChange={updateSettings}
          app={app}
          onReset={() => {
            app.clearAll();
            app.resetEngine();
            setBgImage(null);
            setSettings(migrateSettings(null));
          }}
        />
      );
      break;
    case 'about':
      page = <AboutPage {...common} />;
      break;
    default:
      page = (
        <section>
          <h1 id="page-title" ref={titleRef} tabIndex={-1}>
            Page not found
          </h1>
          <p>
            <a href={href('home')}>Go to the background remover</a>
          </p>
        </section>
      );
  }

  return (
    <>
      <button type="button" className="skip-link" onClick={() => document.getElementById('main')?.focus()}>
        Skip to content
      </button>
      <Header route={route} />
      <main id="main" tabIndex={-1}>
        {page}
      </main>
      <Footer />
      <div className="toast" role="status" aria-live="polite">
        {toast}
      </div>
    </>
  );
}
