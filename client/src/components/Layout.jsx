import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Header from './Header.jsx';
import Banner from './Banner.jsx';
import ResendVerificationButton from './ResendVerificationButton.jsx';
import NotificationBell from './NotificationBell.jsx';
import DemoClockBar from './DemoClockBar.jsx';

/** App shell: header (with the notification bell), the demo clock strip, the "verify your email" banner, and the routed page. */
export default function Layout() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
    toast.info('You’re logged out.');
  };

  // Account switched in another tab (AuthContext re-checks on focus): say so, and remount the page so it
  // reloads with the new account's data instead of showing the previous account's bookings.
  const prevUserId = useRef(user?.id);
  const [sessionKey, setSessionKey] = useState(0);
  useEffect(() => {
    const prev = prevUserId.current;
    prevUserId.current = user?.id;
    if (prev && user && prev !== user.id) {
      setSessionKey((k) => k + 1);
      toast.info(`You’re now signed in as ${user.name} (${user.netid}). The account was changed in another tab.`, {
        duration: 8000,
      });
    }
  }, [user, toast]);

  const showVerify = user && !user.emailVerified && pathname !== '/verify-email';

  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      {/* key: a different account gets a fresh bell (no toasts for the previous user's items). */}
      <Header user={user} onLogout={handleLogout} actions={user && <NotificationBell key={user.id} />} />
      <main id="main" className="page" tabIndex={-1}>
        <DemoClockBar isStaff={user?.role === 'staff'} />
        {showVerify && (
          <Banner
            variant="warning"
            title="Verify your email to book rooms"
            action={<ResendVerificationButton email={user.email} />}
          >
            We sent a link to <b>{user.email}</b>. Check your junk folder too. You can browse rooms in the meantime.
          </Banner>
        )}
        <Outlet key={sessionKey} />
      </main>
    </div>
  );
}
