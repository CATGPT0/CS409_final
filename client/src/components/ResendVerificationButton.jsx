import { useEffect, useState } from 'react';
import { resendVerification } from '../api/auth.js';
import { useToast } from '../context/ToastContext.jsx';
import Spinner from './Spinner.jsx';

const COOLDOWN_SEC = 60;

/** "Resend email" with the server's 1-per-minute limit shown as a countdown. */
export default function ResendVerificationButton({ email, className = 'btn small ghost' }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const resend = async () => {
    setBusy(true);
    try {
      await resendVerification();
      toast.success(`Sent a new link to ${email}. Check your junk folder too.`);
      setWait(COOLDOWN_SEC);
    } catch (err) {
      if (err.code === 'RESEND_TOO_SOON') setWait(err.details?.retryAfterSec ?? COOLDOWN_SEC);
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" className={className} onClick={resend} disabled={busy || wait > 0} aria-busy={busy}>
      {busy && <Spinner size={14} label="Sending" />}
      {wait > 0 ? `Resend in ${wait}s` : 'Resend email'}
    </button>
  );
}
