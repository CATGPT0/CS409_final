import { Outlet } from 'react-router-dom';
import Header from './Header.jsx';

/**
 * App shell: header + routed page.
 * TODO(T1.7): read `user` / `logout` from AuthContext and pass them to <Header>.
 * TODO(T2.6): pass <NotificationBell /> as Header `actions`.
 */
export default function Layout() {
  const user = null;
  const logout = undefined;

  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Header user={user} onLogout={logout} />
      <main id="main" className="page" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
