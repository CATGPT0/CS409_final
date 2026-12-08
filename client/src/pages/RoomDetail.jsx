import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getRoom } from '../api/rooms.js';
import { createBooking, getQuota } from '../api/bookings.js';
import { joinWaitlist } from '../api/waitlist.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Banner, ConfirmDialog, EmptyState, Modal, Skeleton, Spinner } from '../components';
import SlotGrid, { nextSelection } from '../components/SlotGrid.jsx';
import NetidInput from '../components/NetidInput.jsx';
import {
  addDays,
  dateLabel,
  dateRange,
  dateTimeLabel,
  hoursRangeLabel,
  libraryToday,
  longDateLabel,
  plural,
  relativeDateLabel,
  timeLabel,
} from '../lib/time.js';
import { CLOCK_CHANGED } from '../lib/serverClock.js';

function QuotaMeter({ label, used, max }) {
  const left = Math.max(0, max - used);
  return (
    <div className="quota">
      <div className="row">
        <span>{label}</span>
        <strong>
          {left} of {max} left
        </strong>
      </div>
      <div
        className={`meter${left === 0 ? ' is-empty' : ''}`} // not `.empty`: that's the EmptyState style
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={left}
        aria-valuetext={`${left} of ${max} left`}
      >
        <span style={{ width: `${(left / max) * 100}%` }} />
      </div>
    </div>
  );
}

function RulesPanel({ quota, date }) {
  return (
    <aside className="panel rules-panel" aria-labelledby="rules-title">
      <h2 id="rules-title">Your booking allowance</h2>
      {quota ? (
        <>
          <QuotaMeter label={`Hours on ${dateLabel(date)}`} used={quota.hoursUsed} max={quota.maxHoursPerDay} />
          <QuotaMeter
            label={`Reservations, week of ${dateLabel(quota.week.from)}`}
            used={quota.bookingsUsed}
            max={quota.maxBookingsPerWeek}
          />
        </>
      ) : (
        <>
          <Skeleton height={44} style={{ marginBottom: 12 }} />
          <Skeleton height={44} />
        </>
      )}
      <div className="divider" />
      <ul className="rule-list">
        <li>Up to 2 hours per day, back to back</li>
        <li>Up to 2 reservations per week (Mon–Sun)</li>
        <li>Book up to 14 days ahead</li>
        <li>Check in within 10 minutes of the start, or the room is released</li>
        <li>Release early if plans change: it gives the reservation back</li>
      </ul>
      <p className="note">Only the person who books is charged. Invited members keep their own allowance.</p>
    </aside>
  );
}

export default function RoomDetail() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [quota, setQuota] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState([]);
  const [invites, setInvites] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [booked, setBooked] = useState(null);
  const [waitFor, setWaitFor] = useState(null); // booked slot the user may join the waitlist for

  const today = data?.today ?? libraryToday();
  const date = params.get('date') || today;
  const room = data?.room;

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const [r, q] = await Promise.all([getRoom(id, date, { signal }), getQuota(date, { signal })]);
        setData(r);
        setQuota(q);
      } catch (err) {
        if (err.name !== 'AbortError') setError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [id, date],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal);
    const onClock = () => load();
    window.addEventListener(CLOCK_CHANGED, onClock);
    return () => {
      ctrl.abort();
      window.removeEventListener(CLOCK_CHANGED, onClock);
    };
  }, [load]);

  // A different day or room starts a new selection.
  useEffect(() => {
    setSelected([]);
    setFormError(null);
  }, [id, date]);

  const dates = useMemo(() => dateRange(today, data?.maxDate ?? addDays(today, 14)), [today, data?.maxDate]);
  const maxHours = quota ? Math.max(1, Math.min(2, quota.hoursLeft)) : 2;

  const holdUntil = quota?.holdUntil;
  const selectedPeak = holdUntil && selected.some((h) => quota.peakHours.includes(h));

  // Why the button is disabled, in plain words (SPEC §12.4 error prevention).
  let blocker = null;
  if (user && !user.emailVerified) blocker = 'Verify your email to book. Use the link we sent, or resend it from the banner above.';
  else if (quota && quota.bookingsLeft === 0)
    blocker = `You’ve used both reservations for the week of ${dateLabel(quota.week.from)}. Pick a day in another week, or release a booking you don’t need.`;
  else if (quota && quota.hoursLeft === 0) blocker = `You already have 2 hours booked on ${dateLabel(date)}. Pick another day.`;
  else if (selectedPeak) blocker = `Peak hours (2–10 PM) are blocked until ${dateTimeLabel(holdUntil)}. Pick an earlier hour.`;

  const toggle = (hour) => {
    setSelected((sel) => nextSelection(sel, hour, maxHours));
    setFormError(null);
  };

  const pickDate = (d) => {
    const next = new URLSearchParams(params);
    if (d === today) next.delete('date');
    else next.set('date', d);
    setParams(next, { replace: true });
  };

  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate('/'));

  const submit = async () => {
    if (!selected.length || blocker) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const { booking } = await createBooking({ roomId: id, date, hours: selected, inviteNetids: invites });
      setBooked(booking);
      setSelected([]);
      setInvites([]);
      load();
    } catch (err) {
      if (err.code === 'SLOT_TAKEN' || err.code === 'SLOT_HELD') {
        toast.error(err);
        setSelected([]);
        load();
      } else {
        setFormError(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Booked hour clicked: join its waitlist, or go to the Waitlist page if already in line.
  const onBookedClick = (slot) => {
    if (slot.offeredToMe || slot.onMyWaitlist) {
      navigate('/waitlist');
    } else if (user && !user.emailVerified) {
      toast.error('Verify your email to join a waitlist. Use the link we sent, or resend it from the banner above.');
    } else {
      setWaitFor(slot);
    }
  };

  const doJoin = async () => {
    const slot = waitFor;
    try {
      const { entry } = await joinWaitlist({ roomId: id, date, hour: slot.hour });
      setWaitFor(null);
      toast.success(
        `You’re #${entry.position} in line for ${room.name}, ${hoursRangeLabel([slot.hour])}. We’ll notify you if it’s released.`,
      );
    } catch (err) {
      setWaitFor(null);
      toast.error(err);
    }
    load();
  };

  if (error && !data) {
    return error.code === 'ROOM_NOT_FOUND' || error.status === 404 ? (
      <EmptyState
        icon="?"
        title="Room not found"
        action={
          <Link className="btn" to="/">
            Back to rooms
          </Link>
        }
      >
        {error.message}
      </EmptyState>
    ) : (
      <Banner
        variant="danger"
        title="Couldn’t load this room"
        action={
          <button type="button" className="btn small" onClick={() => load()}>
            Try again
          </button>
        }
      >
        {error.message}
      </Banner>
    );
  }

  const free = room?.slots.filter((s) => s.state === 'available' || s.state === 'released').length ?? 0;

  return (
    <>
      <button type="button" className="back-link" onClick={goBack}>
        ← Back to rooms
      </button>
      <div className="eyebrow">{room?.building ?? 'Grainger Engineering Library'}</div>
      <h1>{room ? room.name : <Skeleton width={180} height={34} />}</h1>
      <p className="lead">
        {room ? (
          <>
            Floor {room.floor} · {room.capacity} seats · {room.features.join(' · ')}
          </>
        ) : (
          <Skeleton width={260} />
        )}
      </p>

      <div className="detail-grid">
        <section className="panel" aria-labelledby="pick-title">
          <h2 id="pick-title">Pick a day and time</h2>

          <div className="date-strip" role="group" aria-label="Day">
            {dates.map((d) => (
              <button
                key={d}
                type="button"
                className={`date-chip${d === date ? ' selected' : ''}`}
                aria-pressed={d === date}
                onClick={() => pickDate(d)}
              >
                <span className="dow">{d === today ? 'Today' : relativeDateLabel(d, today) === 'Tomorrow' ? 'Tmrw' : dateLabel(d).slice(0, 3)}</span>
                <span className="dom">{Number(d.slice(8, 10))}</span>
              </button>
            ))}
          </div>

          <div className="row slot-head">
            <span className="meta">
              {longDateLabel(date)} · {room ? `${plural(free, 'free hour')}` : 'Loading…'}
            </span>
            {loading && data && <Spinner size={16} label="Refreshing" />}
          </div>

          {room ? (
            <SlotGrid
              slots={room.slots}
              selected={selected}
              onToggle={toggle}
              onBookedClick={onBookedClick}
              disabled={submitting}
            />
          ) : (
            <div className="slot-grid">
              {Array.from({ length: 12 }, (_, i) => (
                <Skeleton key={i} height={62} radius={9} />
              ))}
            </div>
          )}
          {room && free === 0 && (
            <p className="note">
              No free hours on this day. Try another day
              {room.slots.some((s) => s.state === 'booked') ? ', or join the waitlist for a booked hour' : ''}.
            </p>
          )}
          <p className="hint">
            {maxHours === 1 && quota?.hoursLeft === 1
              ? 'You have 1 hour left on this day, so you can pick one hour.'
              : 'Pick one hour, or two back-to-back hours.'}
            {room?.slots.some((s) => s.state === 'booked') && ' Booked hours: tap one to join its waitlist.'}
          </p>

          <div className="divider" />

          <NetidInput
            value={invites}
            onChange={setInvites}
            max={Math.max(0, (room?.capacity ?? 4) - 1)}
            selfNetid={user?.netid}
            disabled={submitting}
          />

          <div className="booking-summary" aria-live="polite">
            {selected.length ? (
              <>
                <strong>
                  {room?.name} · {relativeDateLabel(date, today)}, {hoursRangeLabel(selected)}
                </strong>
                <span className="meta">
                  {plural(selected.length, 'hour')}
                  {invites.length ? ` · with ${invites.join(', ')}` : ''}
                </span>
              </>
            ) : (
              <span className="meta">No time selected yet.</span>
            )}
          </div>

          {blocker && <p className="field-error">{blocker}</p>}
          {formError && (
            <Banner variant="danger" title="Couldn’t book this room">
              {formError.message}
            </Banner>
          )}

          <button
            type="button"
            className="btn block"
            onClick={submit}
            disabled={!selected.length || Boolean(blocker) || submitting}
            aria-busy={submitting}
          >
            {submitting && <Spinner size={16} label="Booking" />}
            {selected.length ? `Confirm reservation · ${hoursRangeLabel(selected)}` : 'Select a time to book'}
          </button>
        </section>

        <div className="stack">
          {holdUntil && (
            <Banner variant="danger" title={`Peak hours blocked until ${dateTimeLabel(holdUntil)}`}>
              You missed 3 bookings in 30 days, so 2–10 PM can’t be booked for now. Earlier hours are still open.
            </Banner>
          )}
          <RulesPanel quota={quota} date={date} />
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(waitFor)}
        title="Join the waitlist?"
        message={
          waitFor
            ? `${room?.name ?? 'This room'} is booked on ${longDateLabel(date)}, ${hoursRangeLabel([waitFor.hour])}` +
              (waitFor.held ? ' (just released and held for the next student in line).' : '.') +
              ` ${waitFor.waitlistCount ? `${plural(waitFor.waitlistCount, 'student')} ahead of you.` : 'You’d be first in line.'}`
            : ''
        }
        confirmLabel="Join waitlist"
        cancelLabel="Not now"
        onConfirm={doJoin}
        onCancel={() => setWaitFor(null)}
      >
        <p className="note" style={{ marginBottom: 0 }}>
          If it’s released (cancelled or nobody checks in), the first student in line gets an email and{' '}
          <b>5 minutes</b> to claim it. Claiming counts toward your daily and weekly allowance.
        </p>
        {quota && (quota.bookingsLeft === 0 || quota.hoursLeft === 0) && (
          <p className="field-error" style={{ marginBottom: 0 }}>
            {quota.bookingsLeft === 0
              ? 'You have no reservations left this week, so you couldn’t claim it unless you release a booking first.'
              : `You already have 2 hours on ${dateLabel(date)}, so you couldn’t claim it unless you release one first.`}
          </p>
        )}
      </ConfirmDialog>

      <Modal
        open={Boolean(booked)}
        onClose={() => setBooked(null)}
        title="Booking confirmed!"
        footer={
          <>
            <button type="button" className="btn ghost" onClick={() => setBooked(null)}>
              Book another
            </button>
            <Link className="btn" to={`/bookings?highlight=${booked?.id ?? ''}`}>
              View my bookings
            </Link>
          </>
        }
      >
        {booked && (
          <>
            <p style={{ marginTop: 0 }}>
              <b>{booked.room.name}</b> is yours on <b>{longDateLabel(booked.date)}</b>, {hoursRangeLabel(booked.hours)}.
            </p>
            {booked.invitedNetids.length > 0 && (
              <p>
                Group: {booked.invitedNetids.join(', ')}.{' '}
                {booked.invitedNetids.length > booked.members.length &&
                  'NetIDs without an OpenRoom account will see it after they sign up.'}
              </p>
            )}
            <div className="rule-box">
              Check in at the door between <b>{timeLabel(booked.checkinOpensAt)}</b> and{' '}
              <b>{timeLabel(booked.checkinDeadline)}</b> by scanning the QR code or entering the room code. Otherwise the
              room is released to others.
            </div>
          </>
        )}
      </Modal>
    </>
  );
}

