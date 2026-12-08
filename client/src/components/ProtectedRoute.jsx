import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { PageLoading } from './Spinner.jsx';

/** Only same-site paths: '/bookings?x=1' yes, '//evil.com' or 'https://…' no. */
export function safeRedirect(path, fallback = '/') {
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\')
    ? path
    : fallback;
}

/**
 * Route guard for pages that need a session. Logged-out visitors go to /login and come back
 * to the page they asked for (e.g. a scanned check-in QR) after logging in.
 * `role="staff"` additionally requires that role.
 */
export default function ProtectedRoute({ role, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoading />;
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (role && user.role !== role) {
    return (
      <>
        <h1>Access denied</h1>
        <p className="lead">Your account doesn’t have access to this page.</p>
        <Link className="btn" to="/">Back to rooms</Link>
      </>
    );
  }
  return children ?? <Outlet />;
}

/**
 * For /login and /register: a logged-in user is sent on to where they were going.
 * Right after sign-up (unverified user on /register) that is the "check your inbox" screen.
 */
export function GuestOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoading />;
  if (user) {
    const from = location.state?.from;
    if (location.pathname === '/register' && !user.emailVerified) {
      return <Navigate to="/verify-email" replace state={{ justRegistered: true, from }} />;
    }
    return <Navigate to={safeRedirect(from)} replace />;
  }
  return children ?? <Outlet />;
}
