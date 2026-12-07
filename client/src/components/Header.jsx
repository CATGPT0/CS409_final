import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';

const NAV = [
  { to: '/', label: 'Find Rooms', end: true },
  { to: '/bookings', label: 'My Bookings' },
  { to: '/waitlist', label: 'Waitlist' },
];

export function initials(name = '', fallback = '?') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

function UserMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const menuId = useId();
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        ref.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="user-menu" ref={ref}>
      <button
        type="button"
        className="user-menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        title={user.email}
      >
        <span className="avatar" aria-hidden="true">
          {initials(user.name, user.netid?.[0]?.toUpperCase())}
        </span>
        <span className="sr-only">Account menu for {user.name}</span>
        <span className="caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open && (
        <div className="menu" id={menuId} role="menu">
          <div className="menu-head">
            <strong>{user.name}</strong>
            <span className="meta">
              {user.netid}
              {user.role === 'staff' ? ' · Staff' : ''}
            </span>
          </div>
          <Link className="menu-item" role="menuitem" to="/bookings">
            My bookings
          </Link>
          {user.role === 'staff' && (
            <Link className="menu-item" role="menuitem" to="/staff">
              Staff dashboard
            </Link>
          )}
          <button
            type="button"
            className="menu-item danger"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onLogout?.();
            }}
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Site header: logo, main navigation, and the user menu.
 * `user` is the SPEC §11.1 user DTO, or null when logged out.
 * `actions` is an optional slot rendered before the avatar (e.g. <NotificationBell />).
 */
export default function Header({ user, onLogout, actions }) {
  const links = user?.role === 'staff' ? [...NAV, { to: '/staff', label: 'Staff' }] : NAV;

  return (
    <header className="site-header">
      <div className="top">
        <Link to="/" className="brand" aria-label="OpenRoom home">
          <span className="logo" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <rect x="2" y="2" width="16" height="16" rx="2" stroke="currentColor" strokeWidth="2.2" />
              <path d="M10 2v16M2 10h16" stroke="currentColor" strokeWidth="1.8" />
            </svg>
          </span>
          OpenRoom
        </Link>

        {/* Logged-out visitors also see the nav; ProtectedRoute sends them to /login. */}
        <nav className="nav" aria-label="Main">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end}>
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="header-actions">
          {user ? (
            <>
              {actions}
              <UserMenu user={user} onLogout={onLogout} />
            </>
          ) : (
            <Link className="btn small" to="/login">
              Log in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
