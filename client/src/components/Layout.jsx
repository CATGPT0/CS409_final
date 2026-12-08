import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Header from './Header.jsx';
import Banner from './Banner.jsx';
import ResendVerificationButton from './ResendVerificationButton.jsx';

/**
 * App shell: header, the "verify your email" banner, and the routed page.
 * TODO(T2.6): pass <NotificationBell /> as Header `actions`.
 */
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
      <Header user={user} onLogout={handleLogout} />
      <main id="main" className="page" tabIndex={-1}>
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
