import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Banner, Spinner } from '../components';
import PasswordInput from '../components/PasswordInput.jsx';

const DEMO = { email: 'demo.student1@illinois.edu', password: 'openroom-demo' };

export default function Login() {
  const { login } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const fromCheckin = location.state?.from?.startsWith('/checkin/');

  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await login(email.trim(), password);
      // GuestOnlyRoute sends the user on to the page they came from.
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="panel auth-card">
        <div className="eyebrow">Welcome back</div>
        <h1>Log in to OpenRoom</h1>
        <p className="lead">
          {fromCheckin ? 'Log in to finish checking in to your room.' : 'Book Grainger study rooms, check in, or pass them on.'}
        </p>

        {error && (
          <Banner variant="danger" title="Couldn’t log you in">
            {error}
          </Banner>
        )}

        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="login-email">Illinois email</label>
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              inputMode="email"
              placeholder="netid@illinois.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus
            />
          </div>
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button className="btn block" type="submit" disabled={busy} aria-busy={busy} style={{ marginTop: 20 }}>
            {busy && <Spinner size={16} label="Logging in" />}
            Log in
          </button>
        </form>

        <p className="auth-switch">
          New to OpenRoom?{' '}
          <Link to="/register" state={location.state}>
            Create an account
          </Link>
        </p>

        <div className="demo-hint">
          <span>
            Just looking around? Try the demo account <code>{DEMO.email}</code>.
          </span>
          <button
            type="button"
            className="btn small ghost"
            onClick={() => {
              setEmail(DEMO.email);
              setPassword(DEMO.password);
              setError('');
            }}
          >
            Fill in demo account
          </button>
        </div>
      </div>
    </div>
  );
}
