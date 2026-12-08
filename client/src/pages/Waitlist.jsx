import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { claimOffer, declineOffer, leaveWaitlist, myWaitlist } from '../api/waitlist.js';
import { useToast } from '../context/ToastContext.jsx';
import { Banner, ConfirmDialog, Countdown, EmptyState, Modal, Skeleton, Spinner, StatusTag } from '../components';
import { refreshNotifications } from '../components/NotificationBell.jsx';
import { hoursRangeLabel, libraryToday, longDateLabel, relativeDateLabel, timeLabel } from '../lib/time.js';
import { CLOCK_CHANGED } from '../lib/serverClock.js';

const REFRESH_MS = 15_000; // offers last 5 minutes: notice a new one quickly

function whenLabel(e, today) {
  const rel = relativeDateLabel(e.date, today);
  return `${rel === 'Today' || rel === 'Tomorrow' ? `${rel} · ${longDateLabel(e.date)}` : longDateLabel(e.date)} · ${hoursRangeLabel([e.hour])}`;
}

function OfferCard({ e, today, offsetMs, busy, onClaim, onDecline, onExpire }) {
  const titleId = `offer-${e.id}`;
  return (
    <section className="panel offer-card" aria-labelledby={titleId}>
      <div className="offer-top">
        <div>
          <div className="row booking-title">
            <h2 id={titleId}>{e.room.name} is free for you</h2>
            <StatusTag kind="waitlist" status="offered" />
          </div>
          <p className="meta">
            {whenLabel(e, today)} · Floor {e.room.floor} · {e.room.capacity} seats
          </p>
        </div>
        <div className="offer-timer">
          <Countdown until={e.offerExpiresAt} offsetMs={offsetMs} onExpire={onExpire} />
          <span className="meta">left to claim</span>
        </div>
      </div>
      <p>
        It was released and you’re first in line. It’s held for you until <b>{timeLabel(e.offerExpiresAt)}</b>, then it
        goes to the next student.
      </p>
      <div className="actions">
        <button type="button" className="btn" onClick={() => onClaim(e)} disabled={busy} aria-busy={busy}>
          {busy && <Spinner size={16} label="Claiming" />}
          Claim {e.room.name}
        </button>
        <button type="button" className="btn ghost" onClick={() => onDecline(e)} disabled={busy}>
          No thanks, pass it on
        </button>
      </div>
    </section>
  );
}

function WaitingRow({ e, today, onLeave }) {
  return (
    <li className="booking">
      <div className="booking-main">
        <div className="row booking-title">
          <strong>{e.room.name}</strong>
          <StatusTag variant="warning">{e.position === 1 ? 'You are next in line' : `You are #${e.position} in line`}</StatusTag>
        </div>
        <p>
          <b>{whenLabel(e, today)}</b> · Floor {e.room.floor}
        </p>
        <p className="muted">If it’s released, you’ll get an email and an offer here with 5 minutes to claim it.</p>
      </div>
      <div className="actions booking-actions">
        <button type="button" className="btn small ghost" onClick={() => onLeave(e)}>
          Leave waitlist
        </button>
      </div>
    </li>
  );
}

const RECENT_TEXT = {
  claimed: 'Claimed: it’s in My Bookings.',
  expired: 'Not claimed in time, or the hour ended.',
  left: 'You left this waitlist.',
};

function ListSkeleton() {
  return (
    <ul className="booking-list panel" aria-busy="true" aria-label="Loading waitlist">
      {[0, 1].map((i) => (
        <li className="booking" key={i}>
          <div style={{ flex: 1 }}>
            <Skeleton width="30%" height={18} style={{ marginBottom: 10 }} />
            <Skeleton width="55%" />
          </div>
          <Skeleton width={120} height={37} radius={9} />
        </li>
      ))}
    </ul>
  );
}

export default function Waitlist() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [offsetMs, setOffsetMs] = useState(0); // server time − device time
  const [busyId, setBusyId] = useState(null);
  const [leaveFor, setLeaveFor] = useState(null);
  const [claimed, setClaimed] = useState(null);

  const load = useCallback(async (signal) => {
    try {
      const res = await myWaitlist({ signal });
      setOffsetMs(new Date(res.now).getTime() - Date.now());
      setData(res);
      setError(null);
    } catch (err) {
      if (err.name !== 'AbortError') setError(err);
    }
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal);
    const timer = setInterval(() => load(), REFRESH_MS);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    window.addEventListener(CLOCK_CHANGED, onFocus);
    return () => {
      ctrl.abort();
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(CLOCK_CHANGED, onFocus);
    };
  }, [load]);

  const today = libraryToday(new Date(Date.now() + offsetMs));
  const offers = data?.entries.filter((e) => e.status === 'offered') ?? [];
  const waiting = data?.entries.filter((e) => e.status === 'waiting') ?? [];

  const claim = async (e) => {
    setBusyId(e.id);
    try {
      const { booking } = await claimOffer(e.id);
      setClaimed(booking);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyId(null);
      refreshNotifications();
      load();
    }
  };

  const decline = async (e) => {
    setBusyId(e.id);
    try {
      await declineOffer(e.id);
      toast.info(`Thanks! ${e.room.name} goes to the next student in line.`);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyId(null);
      load();
    }
  };

  const doLeave = async () => {
    const e = leaveFor;
    try {
      await leaveWaitlist(e.id);
      toast.info(`You left the waitlist for ${e.room.name}, ${hoursRangeLabel([e.hour])}.`);
    } catch (err) {
      toast.error(err);
    }
    setLeaveFor(null);
    load();
  };

  return (
    <>
      <div className="eyebrow">New opportunities</div>
      <h1>Room waitlist</h1>
      <p className="lead">When a booked room is released, the next student in line has five minutes to claim it.</p>

      {error && !data ? (
        <Banner
          variant="danger"
          title="Couldn’t load your waitlist"
          action={
            <button type="button" className="btn small" onClick={() => load()}>
              Try again
            </button>
          }
        >
          {error.message}
        </Banner>
      ) : !data ? (
        <ListSkeleton />
      ) : (
        <>
          {offers.length > 0 && (
            <div className="stack offer-stack" aria-live="polite">
              {offers.map((e) => (
                <OfferCard
                  key={e.id}
                  e={e}
                  today={today}
                  offsetMs={offsetMs}
                  busy={busyId === e.id}
                  onClaim={claim}
                  onDecline={decline}
                  onExpire={() => load()}
                />
              ))}
            </div>
          )}

          {waiting.length > 0 && (
            <>
              <div className="section-head">
                <h2>You’re waiting for</h2>
                <span className="meta">{waiting.length} in line</span>
              </div>
              <ul className="booking-list panel">
                {waiting.map((e) => (
                  <WaitingRow key={e.id} e={e} today={today} onLeave={setLeaveFor} />
                ))}
              </ul>
            </>
          )}

          {offers.length === 0 && waiting.length === 0 && (
            <EmptyState
              title="You are not waiting for any room"
              action={
                <Link className="btn" to="/">
                  Find a room
                </Link>
              }
            >
              On a room page, tap a booked hour and choose “Join waitlist”.
            </EmptyState>
          )}

          {data.recent.length > 0 && (
            <>
              <div className="section-head">
                <h2>Recent</h2>
              </div>
              <ul className="booking-list panel">
                {data.recent.map((e) => (
                  <li className="booking" key={e.id}>
                    <div className="booking-main">
                      <div className="row booking-title">
                        <strong>{e.room.name}</strong>
                        <StatusTag kind="waitlist" status={e.status} />
                      </div>
                      <p>
                        {whenLabel(e, today)} · {RECENT_TEXT[e.status]}
                      </p>
                    </div>
                    {e.status === 'claimed' && (
                      <div className="actions booking-actions">
                        <Link className="btn small ghost" to="/bookings">
                          My bookings
                        </Link>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <div className="section-head">
        <h2>How it works</h2>
      </div>
      <div className="panel how-it-works">
        <ol>
          <li>
            <b>Join for a specific hour.</b> On a room page, tap a booked hour. You can wait for several rooms at once.
          </li>
          <li>
            <b>Rooms come back often.</b> Groups release rooms they don’t need, and a booking nobody checks in to is
            released 10 minutes after the start.
          </li>
          <li>
            <b>First in line gets 5 minutes.</b> You get an email and an offer here. Claim it, or it goes to the next
            student. Claims count toward your daily and weekly allowance.
          </li>
        </ol>
      </div>

      <ConfirmDialog
        open={Boolean(leaveFor)}
        title="Leave this waitlist?"
        message={
          leaveFor
            ? `You’ll lose your place in line for ${leaveFor.room.name}, ${longDateLabel(leaveFor.date)}, ${hoursRangeLabel([leaveFor.hour])}.`
            : ''
        }
        confirmLabel="Leave waitlist"
        cancelLabel="Stay in line"
        danger
        onConfirm={doLeave}
        onCancel={() => setLeaveFor(null)}
      />

      <Modal
        open={Boolean(claimed)}
        onClose={() => setClaimed(null)}
        title="Room claimed!"
        footer={
          <Link className="btn" to={`/bookings?highlight=${claimed?.id ?? ''}`}>
            View my bookings
          </Link>
        }
      >
        {claimed && (
          <>
            <p style={{ marginTop: 0 }}>
              <b>{claimed.room.name}</b> is yours on <b>{longDateLabel(claimed.date)}</b>, {hoursRangeLabel(claimed.hours)}.
            </p>
            <div className="rule-box">
              Check in at the door by <b>{timeLabel(claimed.checkinDeadline)}</b> by scanning the QR code or entering the
              room code. Otherwise it’s released to the next student.
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
