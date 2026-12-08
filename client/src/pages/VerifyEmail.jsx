import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { verifyEmail } from '../api/auth.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { PageLoading } from '../components';
import ResendVerificationButton from '../components/ResendVerificationButton.jsx';
import { safeRedirect } from '../components/ProtectedRoute.jsx';

/**
 * /verify-email?token=…  verifies the account, then goes to Find Rooms (SPEC §12.1).
 * /verify-email          "check your inbox" screen shown right after sign-up.
 */
export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const { user, loading, setUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState(null);
  const started = useRef(null); // the token already sent (StrictMode runs effects twice; tokens are single-use)

  useEffect(() => {
    if (!token || started.current === token) return;
    started.current = token;
    verifyEmail(token)
      .then(({ user: u }) => {
        setUser(u);
        toast.success('Email verified. You can book rooms now.');
        navigate('/', { replace: true });
      })
      .catch(setError);
  }, [token, setUser, toast, navigate]);

  if (token && !error) return <PageLoading label="Verifying your email…" />;
  if (loading) return <PageLoading />;

  if (error) {
    return (
      <div className="auth-wrap">
        <div className="panel auth-card center">
          <div className="big-icon danger" aria-hidden="true">
            !
          </div>
          <h1>Link didn’t work</h1>
          <p className="lead">{error.message}</p>
          {user && !user.emailVerified ? (
            <ResendVerificationButton email={user.email} className="btn" />
          ) : user ? (
            <Link className="btn" to="/">
              Find a room
            </Link>
          ) : (
            <Link className="btn" to="/login">
              Log in
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="auth-wrap">
        <div className="panel auth-card center">
          <h1>Verify your email</h1>
          <p className="lead">Open the link we emailed you. To get a new link, log in and choose “Resend email”.</p>
          <Link className="btn" to="/login">
            Log in
          </Link>
        </div>
      </div>
    );
  }

  if (user.emailVerified) {
    return (
      <div className="auth-wrap">
        <div className="panel auth-card center">
          <div className="big-icon success" aria-hidden="true">
            ✓
          </div>
          <h1>Your email is verified</h1>
          <p className="lead">You’re all set to book rooms.</p>
          <Link className="btn" to={safeRedirect(location.state?.from)}>
            Continue
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-wrap">
      <div className="panel auth-card center">
        <div className="big-icon" aria-hidden="true">
          ✉
        </div>
        <div className="eyebrow">{location.state?.justRegistered ? 'Account created' : 'One more step'}</div>
        <h1>Check your inbox</h1>
        <p className="lead">
          We sent a verification link to <b>{user.email}</b>. Open it on any device to start booking.
        </p>
        <ul className="checklist">
          <li>Can’t find it? Look in your junk or spam folder: Illinois mail often files new senders there.</li>
          <li>The link works for 24 hours.</li>
          <li>You can browse rooms while you wait.</li>
        </ul>
        <div className="actions" style={{ justifyContent: 'center' }}>
          <ResendVerificationButton email={user.email} className="btn ghost" />
          <Link className="btn" to={safeRedirect(location.state?.from)}>
            Browse rooms
          </Link>
        </div>
      </div>
    </div>
  );
}
