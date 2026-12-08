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
        <Outlet />
      </main>
    </div>
  );
}
