import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { checkIn, getRoom } from '../api/rooms.js';
import { Banner, EmptyState, PageLoading, Spinner } from '../components';
import CheckInForm from '../components/CheckInForm.jsx';
import { timeLabel } from '../lib/time.js';

/**
 * QR landing page: /checkin/:roomId?code=K7Q2XM (SPEC §12.1). Mobile first: one big button.
 * Without a code in the link (or with a wrong one) it falls back to typing the code.
 */
export default function CheckIn() {
  const { roomId } = useParams();
  const [params] = useSearchParams();
  const qrCode = (params.get('code') || '').toUpperCase();

  const [room, setRoom] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [manual, setManual] = useState(!qrCode);
  const [done, setDone] = useState(null);

  useEffect(() => {
    const ctrl = new AbortController();
    getRoom(roomId, undefined, { signal: ctrl.signal })
      .then((d) => setRoom(d.room))
      .catch((err) => err.name !== 'AbortError' && setLoadError(err));
    return () => ctrl.abort();
  }, [roomId]);

  const checkInWithQr = async () => {
    setBusy(true);
    setError(null);
    try {
      setDone(await checkIn(roomId, qrCode));
    } catch (err) {
      setError(err);
      if (err.code === 'BAD_CODE') setManual(true);
    } finally {
      setBusy(false);
    }
  };

  if (loadError) {
    return (
      <EmptyState
        icon="?"
        title={loadError.status === 404 ? 'Unknown room' : 'Couldn’t load this room'}
        action={
          <Link className="btn" to="/bookings">
            Go to my bookings
          </Link>
        }
      >
        {loadError.status === 404 ? 'This QR code doesn’t belong to an OpenRoom room.' : loadError.message}
      </EmptyState>
    );
  }
  if (!room) return <PageLoading />;

  if (done) {
    const b = done.booking;
    return (
      <div className="checkin-wrap">
        <div className="panel checkin-card center">
          <div className="big-icon success" aria-hidden="true">
            ✓
          </div>
          <div className="eyebrow">{done.alreadyCheckedIn ? 'Already checked in' : 'Checked in'}</div>
          <h1>Enjoy {b.room.name}!</h1>
          <p className="lead">
            {done.alreadyCheckedIn ? 'Someone in your group already checked in. ' : ''}
            The room is yours until <b>{timeLabel(b.endAt)}</b>.
          </p>
          <Link className="btn large block" to={`/bookings?highlight=${b.id}`}>
            View my booking
          </Link>
          <p className="note">Leaving early? Release the room from My Bookings so others can use it.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="checkin-wrap">
      <div className="panel checkin-card">
        <div className="eyebrow">Room check-in</div>
        <h1>{room.name}</h1>
        <p className="meta">
          {room.building} · Floor {room.floor}
        </p>

        {error && error.code !== 'BAD_CODE' && (
          <Banner variant={error.code === 'CHECKIN_WINDOW' ? 'warning' : 'danger'} title="Not checked in">
            {error.message}
          </Banner>
        )}
        {error?.code === 'BAD_CODE' && (
          <Banner variant="warning" title="This QR code is out of date">
            Type the code printed on the door instead.
          </Banner>
        )}

        {!manual ? (
          <>
            <button
              type="button"
              className="btn large block checkin-big"
              onClick={checkInWithQr}
              disabled={busy}
              aria-busy={busy}
            >
              {busy && <Spinner size={18} label="Checking in" />}
              Check in to {room.name}
            </button>
            <p className="note center">
              Check-in opens 5 minutes before your booking and closes 10 minutes after it starts.{' '}
              <button type="button" className="btn link" onClick={() => setManual(true)}>
                Enter the code instead
              </button>
            </p>
          </>
        ) : (
          <CheckInForm roomId={roomId} roomName={room.name} initialCode={qrCode} onSuccess={setDone} large />
        )}

        <div className="divider" />
        <p className="note">
          Not your room? <Link to="/bookings">See your bookings</Link> for the right room and time.
        </p>
      </div>
    </div>
  );
}
