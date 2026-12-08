import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Banner, Spinner } from '../components';
import PasswordInput from '../components/PasswordInput.jsx';

// Same rule as the server (SPEC §8).
export const ILLINOIS_EMAIL_RE = /^[a-z0-9._-]+@illinois\.edu$/i;

function validateFields({ name, email, password }) {
  const errors = {};
  if (!name.trim()) errors.name = 'Enter your name.';
  if (!email.trim()) errors.email = 'Enter your @illinois.edu email address.';
  else if (!ILLINOIS_EMAIL_RE.test(email.trim())) {
    errors.email = 'Use your @illinois.edu email address (for example netid@illinois.edu).';
  }
  if (password.length < 8) errors.password = 'Use at least 8 characters.';
  return errors;
}

export default function Register() {
  const { register } = useAuth();
  const location = useLocation();
  const [fields, setFields] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => {
    const next = { ...fields, [key]: e.target.value };
    setFields(next);
    if (touched[key]) setErrors(validateFields(next));
  };
  const blur = (key) => () => {
    setTouched((t) => ({ ...t, [key]: true }));
    setErrors(validateFields(fields));
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = validateFields(fields);
    setErrors(errs);
    setTouched({ name: true, email: true, password: true });
    if (Object.keys(errs).length) {
      document.getElementById(`reg-${Object.keys(errs)[0]}`)?.focus();
      return;
    }
    setBusy(true);
    setServerError(null);
    try {
      await register({ ...fields, name: fields.name.trim(), email: fields.email.trim() });
      // GuestOnlyRoute now sends the new (unverified) user to the "check your inbox" screen.
    } catch (err) {
      setServerError(err);
      setBusy(false);
    }
  };

  const fieldError = (key) => touched[key] && errors[key];

  return (
    <div className="auth-wrap">
      <div className="panel auth-card">
        <div className="eyebrow">Create your account</div>
        <h1>Join OpenRoom</h1>
        <p className="lead">Use your Illinois email. We’ll send a link to confirm it before your first booking.</p>

        {serverError && (
          <Banner variant="danger" title="Couldn’t create your account">
            {serverError.message}{' '}
            {serverError.code === 'EMAIL_TAKEN' && (
              <Link to="/login" state={location.state}>
                Log in
              </Link>
            )}
          </Banner>
        )}

        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="reg-name">Name</label>
            <input
              id="reg-name"
              autoComplete="name"
              value={fields.name}
              onChange={set('name')}
              onBlur={blur('name')}
              aria-invalid={Boolean(fieldError('name'))}
              aria-describedby={fieldError('name') ? 'reg-name-err' : undefined}
              maxLength={80}
              autoFocus
            />
            {fieldError('name') && (
              <div className="field-error" id="reg-name-err">
                {errors.name}
              </div>
            )}
          </div>
          <div className="field">
            <label htmlFor="reg-email">Illinois email</label>
            <input
              id="reg-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="netid@illinois.edu"
              value={fields.email}
              onChange={set('email')}
              onBlur={blur('email')}
              aria-invalid={Boolean(fieldError('email'))}
              aria-describedby={fieldError('email') ? 'reg-email-err' : 'reg-email-hint'}
            />
            {fieldError('email') ? (
              <div className="field-error" id="reg-email-err">
                {errors.email}
              </div>
            ) : (
              <div className="hint" id="reg-email-hint">
                Your NetID (the part before @) is how group members invite you.
              </div>
            )}
          </div>
          <div className="field">
            <label htmlFor="reg-password">Password</label>
            <PasswordInput
              id="reg-password"
              autoComplete="new-password"
              value={fields.password}
              onChange={set('password')}
              onBlur={blur('password')}
              aria-invalid={Boolean(fieldError('password'))}
              aria-describedby={fieldError('password') ? 'reg-password-err' : 'reg-password-hint'}
            />
            {fieldError('password') ? (
              <div className="field-error" id="reg-password-err">
                {errors.password}
              </div>
            ) : (
              <div className="hint" id="reg-password-hint">
                At least 8 characters. Don’t reuse your Illinois password.
              </div>
            )}
          </div>
          <button className="btn block" type="submit" disabled={busy} aria-busy={busy} style={{ marginTop: 20 }}>
            {busy && <Spinner size={16} label="Creating account" />}
            Create account
          </button>
        </form>

        <p className="auth-switch">
          Already have an account?{' '}
          <Link to="/login" state={location.state}>
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
