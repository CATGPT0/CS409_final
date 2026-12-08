// Background job (SPEC §6). `runSweep(now)` moves bookings and waitlist entries along as time passes:
//
//   1. reminders         reserved, starts within 30 min, not reminded yet → notify owner + members
//   2. no-show release   reserved/confirmed past the check-in deadline → no_show, offer hours, maybe hold
//   3. offer expiry      offered, past offerExpiresAt → expired, offer the next in line
//   4. catch-up offers   free slots that still have people waiting (e.g. a crash between release and offer)
//   5. completion        checked_in past endAt → completed
//   6. stale waitlist    waiting / offered entries whose hour has ended → expired
//
// It runs every minute (node-cron) and on API requests at most every 30 s (maybeSweep), because the
// free Render instance sleeps and cron doesn't run while it does. Every step is idempotent: each change
// is a findOneAndUpdate filtered on the old status, so overlapping runs never handle a document twice.
import cron from 'node-cron';
import { RULES } from '../config/rules.js';
import { Booking, User, WaitlistEntry } from '../models/index.js';
import { now as clockNow } from '../utils/clock.js';
import { dateLabel, dateTimeLabel, hoursRangeLabel, timeLabel } from '../utils/format.js';
import { BOOKING_POPULATE } from '../services/bookingService.js';
import { bookingPeople, notifyUser, notifyUsers } from '../services/notify.js';
import { expireOffer, offerReleasedHours, offerSlot } from '../services/waitlistService.js';
import * as templates from '../services/emailTemplates.js';

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

const roomNameOf = (b) => b.room?.name ?? 'Your room';
const rangeOf = (b) => `${dateLabel(b.date)}, ${hoursRangeLabel(b.hours)}`;

// ---- 1. Reminders ----

async function sendReminders(now) {
  const soon = new Date(now.getTime() + RULES.REMINDER_MIN_BEFORE * MIN);
  const due = await Booking.find({
    status: 'reserved',
    reminderSentAt: null,
    startAt: { $lte: soon },
    checkinDeadline: { $gte: now },
    // Walk-ins and claims are made after the start: those students are already at the door.
    $expr: { $lt: ['$createdAt', '$startAt'] },
  });

  let count = 0;
  for (const b of due) {
    const booking = await Booking.findOneAndUpdate(
      { _id: b._id, status: 'reserved', reminderSentAt: null },
      { $set: { reminderSentAt: now } },
      { returnDocument: 'after' },
    ).populate(BOOKING_POPULATE);
    if (!booking) continue;
    count += 1;
    await notifyUsers(bookingPeople(booking), (user) => ({
      type: 'reminder',
      title: `${roomNameOf(booking)} starts at ${timeLabel(booking.startAt)}`,
      body: `Still coming? Confirm, or release it for someone else. Check in by ${timeLabel(booking.checkinDeadline)}.`,
      link: `/bookings?highlight=${booking._id}`,
      booking: booking._id,
      email: templates.reminder({ name: user.name, booking, roomName: roomNameOf(booking) }),
    }));
  }
  return count;
}

// ---- 2. No-show release ----

/**
 * Recounts the owner's no-shows in the last 30 days and, at the threshold, blocks peak hours
 * for NO_SHOW_HOLD_DAYS (SPEC §4). A hold that's already running is not extended.
 */
export async function applyNoShowHold(ownerId, now) {
  const since = new Date(now.getTime() - 30 * DAY);
  const noShows = await Booking.countDocuments({ owner: ownerId, status: 'no_show', startAt: { $gte: since } });
  await User.updateOne({ _id: ownerId }, { $set: { noShowCount: noShows } });
  if (noShows < RULES.NO_SHOW_HOLD_THRESHOLD) return null;

  const until = new Date(now.getTime() + RULES.NO_SHOW_HOLD_DAYS * DAY);
  const held = await User.findOneAndUpdate(
    { _id: ownerId, $or: [{ bookingHoldUntil: null }, { bookingHoldUntil: { $lte: now } }] },
    { $set: { bookingHoldUntil: until } },
    { returnDocument: 'after' },
  );
  if (!held) return null;

  await notifyUser(ownerId, (user) => ({
    type: 'hold',
    title: `Peak hours paused until ${dateTimeLabel(until)}`,
    body: `${RULES.NO_SHOW_HOLD_THRESHOLD} missed bookings in 30 days. Earlier hours are still open.`,
    link: '/',
    email: templates.hold({ name: user.name, until }),
  }));
  return until;
}

async function releaseNoShows(now) {
  const late = await Booking.find({ status: { $in: ['reserved', 'confirmed'] }, checkinDeadline: { $lt: now } }, '_id status');

  let count = 0;
  for (const b of late) {
    const booking = await Booking.findOneAndUpdate(
      { _id: b._id, status: b.status },
      { $set: { status: 'no_show', active: false, endedAt: now } },
      { returnDocument: 'after' },
    ).populate(BOOKING_POPULATE);
    if (!booking) continue;
    count += 1;

    // Offer first: the waiting student's minutes are the scarce part.
    await offerReleasedHours(booking, now);

    const ownerId = booking.owner._id.toString();
    await notifyUsers(bookingPeople(booking), (user) => ({
      type: 'released_no_show',
      title: `${roomNameOf(booking)} was released`,
      body: `Nobody checked in by ${timeLabel(booking.checkinDeadline)} (${rangeOf(booking)}).`,
      link: '/bookings?tab=history',
      booking: booking._id,
      email: templates.releasedNoShow({
        name: user.name,
        booking,
        roomName: roomNameOf(booking),
        isOwner: user._id.toString() === ownerId,
      }),
    }));
    await applyNoShowHold(booking.owner._id, now);
  }
  return count;
}

// ---- 3. Offer expiry ----

async function expireOffers(now) {
  const expired = await WaitlistEntry.find({ status: 'offered', offerExpiresAt: { $lt: now } });
  let count = 0;
  for (const entry of expired) {
    if (await expireOffer(entry, now)) count += 1;
  }
  return count;
}

// ---- 4. Catch-up offers ----

async function catchUpOffers(now) {
  const slots = await WaitlistEntry.aggregate([
    { $match: { status: 'waiting', endAt: { $gt: new Date(now.getTime() + RULES.OFFER_MIN_REMAINING_MIN * MIN) } } },
    { $group: { _id: { room: '$room', date: '$date', hour: '$hour' } } },
  ]);
  let count = 0;
  for (const { _id: s } of slots) {
    if (await offerSlot(s.room, s.date, s.hour, now)) count += 1;
  }
  return count;
}

// ---- 5. Completion ----

async function completeFinished(now) {
  const res = await Booking.updateMany(
    { status: 'checked_in', endAt: { $lt: now } },
    { $set: { status: 'completed', active: false, endedAt: now } },
  );
  return res.modifiedCount;
}

// ---- 6. Stale waitlist ----

async function expireStaleEntries(now) {
  const res = await WaitlistEntry.updateMany(
    { status: { $in: ['waiting', 'offered'] }, endAt: { $lte: now } },
    { $set: { status: 'expired', open: false } },
  );
  return res.modifiedCount;
}

// ---- Runner ----

const STEPS = [
  ['reminders', sendReminders],
  ['noShows', releaseNoShows],
  ['offersExpired', expireOffers],
  ['catchUpOffers', catchUpOffers],
  ['completed', completeFinished],
  ['staleWaitlist', expireStaleEntries],
];

let inFlight = null;

/**
 * Runs every step once. Concurrent calls in this process share the run in progress.
 * One failing step is logged and doesn't stop the others.
 *
 * @param {Date} [now]  defaults to clock.now() (demo clock aware)
 * @returns {Promise<Record<string, number>>} how many documents each step changed
 */
export function runSweep(now) {
  inFlight ??= (async () => {
    const at = now ?? clockNow();
    const result = {};
    for (const [name, step] of STEPS) {
      try {
        result[name] = await step(at);
      } catch (err) {
        result[name] = 0;
        console.error(`[sweep] ${name} failed:`, err);
      }
    }
    const changed = Object.entries(result).filter(([, n]) => n > 0);
    if (changed.length) console.log(`[sweep] ${changed.map(([k, n]) => `${k}=${n}`).join(' ')}`);
    return result;
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/**
 * Like runSweep(), but never shares a run that started before the call. Used after the demo clock
 * moves: a run already in progress is still using the old time, so wait for it and start another.
 */
export async function runFreshSweep() {
  if (inFlight) await inFlight.catch(() => {});
  return runSweep();
}

/** Starts the every-minute schedule. Returns the cron task (call .stop() on shutdown). */
export function startSweepJob() {
  return cron.schedule('* * * * *', () => {
    runSweep().catch((err) => console.error('[sweep] run failed:', err));
  });
}
