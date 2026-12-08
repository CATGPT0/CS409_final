import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { confirmBooking, myBookings, releaseBooking } from '../api/bookings.js';
import { useToast } from '../context/ToastContext.jsx';
import { Banner, ConfirmDialog, EmptyState, Modal, Skeleton, Spinner, StatusTag } from '../components';
import CheckInForm from '../components/CheckInForm.jsx';
import { hoursRangeLabel, longDateLabel, relativeDateLabel, libraryToday, timeLabel } from '../lib/time.js';
import { CLOCK_CHANGED, serverNow } from '../lib/serverClock.js';

const TABS = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'history', label: 'History' },
];
const REFRESH_MS = 60_000; // keeps "Check in" appearing on time without a reload

function GroupLine({ b }) {
  const others = b.members.filter((m) => m.netid !== b.owner.netid);
  const pending = b.invitedNetids.filter((n) => !b.members.some((m) => m.netid === n));
  const who = b.isOwner ? 'Booked by you' : `Booked by ${b.owner.name} (${b.owner.netid})`;
  return (
    <p>
      {who}
      {others.length > 0 && ` · with ${others.map((m) => m.netid).join(', ')}`}
      {pending.length > 0 && (
        <span className="muted"> · invited, no account yet: {pending.join(', ')}</span>
      )}
    </p>
  );
}

function BookingRow({ b, today, highlight, onCheckIn, onRelease, onConfirm, confirming }) {
  const ref = useRef(null);
  useEffect(() => {
    if (highlight) ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [highlight]);

  const waiting = ['reserved', 'confirmed'].includes(b.status) && !b.canCheckIn;
  const opensLater = waiting && new Date(b.checkinOpensAt).getTime() > serverNow();

  return (
    <li ref={ref} className={`booking${highlight ? ' highlight' : ''}`}>
      <div className="booking-main">
        <div className="row booking-title">
          <strong>{b.room.name}</strong>
          <StatusTag status={b.status} />
          {b.releasedEarly && <StatusTag variant="neutral">Ended early</StatusTag>}
          {b.source === 'waitlist' && <StatusTag variant="info">From waitlist</StatusTag>}
        </div>
        <p>
          <b>
            {relativeDateLabel(b.date, today)}
            {b.date !== today && relativeDateLabel(b.date, today) !== 'Tomorrow' ? '' : ` · ${longDateLabel(b.date)}`}
          </b>{' '}
          · {hoursRangeLabel(b.hours)} · Floor {b.room.floor}
        </p>
        <GroupLine b={b} />
        {b.status === 'checked_in' && <p className="ok">Checked in. The room is yours until {timeLabel(b.endAt)}.</p>}
        {opensLater && (
          <p className="muted">
            Check-in opens at {timeLabel(b.checkinOpensAt)} and closes at {timeLabel(b.checkinDeadline)}.
          </p>
        )}
        {b.canConfirm && (
          <p className="warn">
            Starts at {timeLabel(b.startAt)}. Still coming? Let your group know, or release it for someone on the waitlist.
          </p>
        )}
        {b.status === 'confirmed' && !b.canCheckIn && <p className="ok">Your group is coming.</p>}
        {b.canCheckIn && (
          <p className="warn">Check in by {timeLabel(b.checkinDeadline)} or the room is released.</p>
        )}
      </div>
      <div className="actions booking-actions">
        {b.canConfirm && (
          <button type="button" className="btn small" onClick={() => onConfirm(b)} disabled={confirming} aria-busy={confirming}>
            {confirming && <Spinner size={14} label="Confirming" />}
            I’m coming
          </button>
        )}
        {b.canCheckIn && (
          <button type="button" className="btn small" onClick={() => onCheckIn(b)}>
            Check in
          </button>
        )}
        {b.canRelease && (
          <button type="button" className="btn small danger" onClick={() => onRelease(b)}>
            {b.status === 'checked_in' ? 'Leave & release' : 'Release room'}
          </button>
        )}
      </div>
    </li>
  );
}

function ListSkeleton() {
  return (
    <ul className="booking-list panel" aria-busy="true" aria-label="Loading bookings">
      {[0, 1].map((i) => (
        <li className="booking" key={i}>
          <div style={{ flex: 1 }}>
            <Skeleton width="30%" height={18} style={{ marginBottom: 10 }} />
            <Skeleton width="60%" style={{ marginBottom: 8 }} />
            <Skeleton width="45%" />
          </div>
          <Skeleton width={110} height={37} radius={9} />
        </li>
      ))}
    </ul>
  );
}

export default function MyBookings() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'history' ? 'history' : 'upcoming';
  const highlight = params.get('highlight');
  const toast = useToast();

  const [lists, setLists] = useState({});
  const [error, setError] = useState(null);
  const [checkInFor, setCheckInFor] = useState(null);
  const [releaseFor, setReleaseFor] = useState(null);
  const [confirmingId, setConfirmingId] = useState(null);

  const load = useCallback(
    async (scope, signal) => {
      try {
        const { bookings } = await myBookings(scope, { signal });
        setLists((l) => ({ ...l, [scope]: bookings }));
        setError(null);
      } catch (err) {
        if (err.name !== 'AbortError') setError(err);
      }
    },
    [],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    load(tab, ctrl.signal);
    const timer = tab === 'upcoming' ? setInterval(() => load('upcoming'), REFRESH_MS) : null;
    const onClock = () => load(tab);
    window.addEventListener(CLOCK_CHANGED, onClock);
    return () => {
      ctrl.abort();
      clearInterval(timer);
      window.removeEventListener(CLOCK_CHANGED, onClock);
    };
  }, [tab, load]);

  const today = libraryToday();
  const list = lists[tab];

  const selectTab = (key) => {
    const next = new URLSearchParams();
    if (key === 'history') next.set('tab', 'history');
    setParams(next, { replace: true });
  };

  const onTabKey = (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = TABS.findIndex((t) => t.key === tab);
    const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    selectTab(next.key);
    document.getElementById(`tab-${next.key}`)?.focus();
  };

  const replaceBooking = (b) =>
    setLists((l) => ({ ...l, upcoming: l.upcoming?.map((x) => (x.id === b.id ? b : x)), history: undefined }));

  const doConfirm = async (b) => {
    setConfirmingId(b.id);
    try {
      const { booking } = await confirmBooking(b.id);
      replaceBooking(booking);
      toast.success(`Confirmed. See you at ${booking.room.name} by ${timeLabel(booking.checkinDeadline)}!`);
    } catch (err) {
      toast.error(err);
      load('upcoming');
    } finally {
      setConfirmingId(null);
    }
  };

  const doRelease = async () => {
    const b = releaseFor;
    try {
      await releaseBooking(b.id);
      setReleaseFor(null);
      setLists((l) => ({ ...l, upcoming: l.upcoming?.filter((x) => x.id !== b.id), history: undefined }));
      toast.success(`${b.room.name} released. Thanks for passing it on!`);
    } catch (err) {
      setReleaseFor(null);
      toast.error(err);
      load('upcoming');
    }
  };

  return (
    <>
      <div className="eyebrow">Your dashboard</div>
      <h1>My bookings</h1>
      <p className="lead">Check in when you arrive, or release a room you no longer need so someone else can use it.</p>

      <div className="tabs" role="tablist" aria-label="Bookings">
        {TABS.map((t) => (
          <button
            key={t.key}
            id={`tab-${t.key}`}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            aria-controls="bookings-panel"
            tabIndex={tab === t.key ? 0 : -1}
            className={`tab${tab === t.key ? ' active' : ''}`}
            onClick={() => selectTab(t.key)}
            onKeyDown={onTabKey}
          >
            {t.label}
            {t.key === 'upcoming' && lists.upcoming?.length ? <span className="count">{lists.upcoming.length}</span> : null}
          </button>
        ))}
      </div>

      <div id="bookings-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {error && !list ? (
          <Banner
            variant="danger"
            title="Couldn’t load your bookings"
            action={
              <button type="button" className="btn small" onClick={() => load(tab)}>
                Try again
              </button>
            }
          >
            {error.message}
          </Banner>
        ) : !list ? (
          <ListSkeleton />
        ) : list.length === 0 ? (
          tab === 'upcoming' ? (
            <EmptyState
              title="No upcoming reservations"
              action={
                <Link className="btn" to="/">
                  Find a room
                </Link>
              }
            >
              Book a room and it shows up here, along with bookings your group invited you to.
            </EmptyState>
          ) : (
            <EmptyState title="No past bookings yet">Completed, released and missed bookings appear here.</EmptyState>
          )
        ) : (
          <ul className="booking-list panel">
            {list.map((b) => (
              <BookingRow
                key={b.id}
                b={b}
                today={today}
                highlight={b.id === highlight}
                onCheckIn={setCheckInFor}
                onRelease={setReleaseFor}
                onConfirm={doConfirm}
                confirming={confirmingId === b.id}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="section-head">
        <h2>How it works</h2>
      </div>
      <div className="panel how-it-works">
        <ol>
          <li>
            <b>Confirm when we remind you.</b> 30 minutes before the start you’ll get an email: tap “I’m coming”, or
            release the room.
          </li>
          <li>
            <b>Check in at the door.</b> Scan the QR code or type the room code, from 5 minutes before the start until 10
            minutes after.
          </li>
          <li>
            <b>Anyone in the group can check in.</b> Invited members see the booking here.
          </li>
          <li>
            <b>Plans changed?</b> Release the room. If nobody checks in, it’s released automatically and offered to
            the waitlist.
          </li>
        </ol>
      </div>

      <Modal open={Boolean(checkInFor)} onClose={() => setCheckInFor(null)} title={`Check in to ${checkInFor?.room.name ?? ''}`}>
        {checkInFor && (
          <>
            <p style={{ marginTop: 0 }}>
              On your phone? Scan the QR code on the door instead. Otherwise, type the code printed under it.
            </p>
            <CheckInForm
              roomId={checkInFor.room.id}
              onSuccess={({ booking, alreadyCheckedIn }) => {
                setCheckInFor(null);
                replaceBooking(booking);
                toast.success(
                  alreadyCheckedIn
                    ? `Your group already checked in to ${booking.room.name}.`
                    : `Checked in to ${booking.room.name}. Enjoy until ${timeLabel(booking.endAt)}!`,
                );
              }}
            />
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(releaseFor)}
        danger
        title={releaseFor?.status === 'checked_in' ? 'Leave and release this room?' : 'Release this room?'}
        message={
          releaseFor
            ? releaseFor.status === 'checked_in'
              ? `${releaseFor.room.name} becomes free for the rest of your time. This can’t be undone.`
              : `Other students will be able to book ${releaseFor.room.name} on ${longDateLabel(releaseFor.date)}, ${hoursRangeLabel(releaseFor.hours)}.` +
                ' The reservation goes back to your weekly allowance. This can’t be undone.'
            : ''
        }
        confirmLabel="Yes, release room"
        cancelLabel="Keep booking"
        onConfirm={doRelease}
        onCancel={() => setReleaseFor(null)}
      />
    </>
  );
}
