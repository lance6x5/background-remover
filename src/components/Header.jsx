import { href } from '../lib/router.js';
import { Scissors } from './Icons.jsx';

const NAV = [
  ['home', 'Cut out'],
  ['settings', 'Settings'],
  ['about', 'About & models'],
];

export default function Header({ route }) {
  return (
    <header className="app-header">
      <div className="header-inner">
        <a className="brand" href={href('home')} aria-label="Clearcut home">
          <span className="brand-mark" aria-hidden="true">
            <Scissors size={22} />
          </span>
          <span className="brand-word" aria-hidden="true">
            Clear<span className="brand-cut">cut</span>
          </span>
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
