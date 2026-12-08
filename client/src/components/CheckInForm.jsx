import { useId, useState } from 'react';
import { checkIn } from '../api/rooms.js';
import Spinner from './Spinner.jsx';

const clean = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

/**
 * Manual room-code entry: the 6-character code printed under the QR code on the door.
 * Calls `onSuccess({ booking, alreadyCheckedIn })` after a successful check-in.
 */
export default function CheckInForm({ roomId, roomName, initialCode = '', onSuccess, autoFocus = true, large = false }) {
  const id = useId();
  const [code, setCode] = useState(clean(initialCode));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (code.length !== 6) {
      setError('Enter all 6 characters of the room code.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await checkIn(roomId, code);
      onSuccess?.(result);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="checkin-form">
      <div className="field">
        <label htmlFor={id}>Room code{roomName ? ` for ${roomName}` : ''}</label>
        <input
          id={id}
          className="code-input"
          value={code}
          onChange={(e) => {
            setCode(clean(e.target.value));
            if (error) setError('');
          }}
          placeholder="K7Q2XM"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          inputMode="text"
          maxLength={6}
          autoFocus={autoFocus}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-help`}
        />
        <div id={`${id}-help`} className={error ? 'field-error' : 'hint'} role={error ? 'alert' : undefined}>
          {error || 'Printed under the QR code on the room door. Letters and numbers, no 0/O or 1/I.'}
        </div>
      </div>
      <button className={`btn block${large ? ' large' : ''}`} type="submit" disabled={busy} aria-busy={busy}>
        {busy && <Spinner size={16} label="Checking in" />}
        Check in
      </button>
    </form>
  );
}
