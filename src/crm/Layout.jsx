import { NavLink, useLocation } from 'react-router-dom';
import { useCrm } from './store.jsx';

const nav = [
  { to: '/', id: 'sidebar-dashboard', label: 'Dashboard', icon: '◫' },
  { to: '/contacts', id: 'sidebar-contacts', label: 'Contacts', icon: '👥' },
  { to: '/deals', id: 'sidebar-deals', label: 'Deals', icon: '💼' },
  { to: '/settings', id: 'sidebar-settings', label: 'Settings', icon: '⚙' },
];

const titles = {
  '/': 'Dashboard',
  '/contacts': 'Contacts',
  '/deals': 'Deals',
  '/settings': 'Settings',
};

export default function Layout({ children }) {
  const { pathname } = useLocation();
  const { settings } = useCrm();

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">
          <span className="logo-mark">◆</span> Nimbus CRM
        </div>
        <nav>
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              data-guide-id={n.id}
              className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
            >
              <span className="nav-icon">{n.icon}</span>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">Demo workspace</div>
      </aside>
      <div className="main">
        <header className="topbar">
          <h1>{titles[pathname] || 'Nimbus'}</h1>
          <div className="topbar-right">
            <input
              className="search"
              data-guide-id="topbar-search-input"
              placeholder="Search…"
              aria-label="Search"
            />
            <div className="avatar" title={settings.name}>
              {settings.name
                .split(' ')
                .map((w) => w[0])
                .join('')
                .slice(0, 2)}
            </div>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
