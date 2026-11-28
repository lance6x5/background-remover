import { href } from '../lib/router.js';

const NAV = [
  ['home', 'Remove background'],
  ['settings', 'Settings'],
  ['about', 'About & models'],
];

export default function Header({ route }) {
  return (
    <header className="app-header">
      <div className="header-inner">
        <a className="brand" href={href('home')} aria-label="Clearcut home">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="Clearcut" width="150" height="36" />
        </a>
        <nav aria-label="Main">
          <ul className="nav">
            {NAV.map(([name, label]) => (
              <li key={name}>
                <a href={href(name)} aria-current={route.name === name ? 'page' : undefined}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
