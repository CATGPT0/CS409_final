// Waitlist (SPEC §5.2, §7, §11.4). One entry = one user waiting for one (room, date, hour).
//
//   waiting ──offer──▶ offered ──claim──▶ claimed
//      │                  │ └──5 min / decline──▶ expired / left, and the next in line gets the offer
//      └──leave──▶ left   └──slot taken meanwhile──▶ back to waiting (keeps its place)
//
// Only one entry per slot can be `offered` at a time; the partial unique index `uniq_offer_per_slot`
// enforces this even when two sweeps run at once.
import mongoose from 'mongoose';
import { RULES } from '../config/rules.js';
import { Booking, Room, WaitlistEntry } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { addDays, slotEnd, slotStart, todayStr } from '../utils/clock.js';
import { dateLabel, hourLabel, hoursRangeLabel, timeLabel } from '../utils/format.js';
import { BOOKING_POPULATE, createBooking, isParticipant, notifyBookingCreated } from './bookingService.js';
import { notifyUser } from './notify.js';
import * as templates from './emailTemplates.js';

const MIN = 60 * 1000;
const RECENT_MS = 24 * 60 * MIN; // closed entries shown under "Recent" on the Waitlist page

const offerMinLeftMs = () => RULES.OFFER_MIN_REMAINING_MIN * MIN;

/** "Room 201 · Tue, Dec 8 · 2–3 PM" */
const slotLabel = (roomName, date, hour) => `${roomName} · ${dateLabel(date)} · ${hoursRangeLabel([hour])}`;

/** The active booking holding (room, date, hour), if any. */
function activeBookingAt(roomId, date, hour, session) {
  return Booking.findOne({ room: roomId, date, hours: hour, active: true }).session(session ?? null);
}

// ---- DTO ----

/** Waitlist entry DTO. `entry.room` must be populated. `position` is 1-based for open entries. */
export function toWaitlistDTO(entry, position = null) {
  const r = entry.room;
  return {
    id: entry._id.toString(),
    room: r?._id ? { id: r._id.toString(), name: r.name, floor: r.floor, capacity: r.capacity } : { id: String(r) },
    date: entry.date,
    hour: entry.hour,
    startAt: entry.startAt,
    endAt: entry.endAt,
    status: entry.status,
    position,
    offeredAt: entry.offeredAt,
    offerExpiresAt: entry.offerExpiresAt,
    createdAt: entry.createdAt,
  };
}

/**
 * The user's open entries (with their place in line) and their entries closed in the last 24 h.
 * @returns {Promise<{ entries: object[], recent: object[] }>}
 */
export async function listMine(userId, now) {
  const [open, recent] = await Promise.all([
    WaitlistEntry.find({ user: userId, open: true }).sort({ startAt: 1 }).populate('room', 'name floor capacity'),
    WaitlistEntry.find({ user: userId, open: false, updatedAt: { $gte: new Date(now.getTime() - RECENT_MS) } })
      .sort({ updatedAt: -1 })
      .limit(10)
      .populate('room', 'name floor capacity'),
  ]);

  // Position = open entries for the same slot that joined earlier, + 1. An offered entry is first.
  const positions = await Promise.all(
    open.map((e) =>
      e.status === 'offered'
        ? 1
        : WaitlistEntry.countDocuments({
            room: e.room._id,
            date: e.date,
            hour: e.hour,
            open: true,
            createdAt: { $lt: e.createdAt },
          }).then((n) => n + 1),
    ),
  );

  return {
    entries: open.map((e, i) => toWaitlistDTO(e, positions[i])),
    recent: recent.map((e) => toWaitlistDTO(e)),
  };
}

// ---- Join / leave ----

/**
 * Puts `user` in line for (room, date, hour). The slot must currently be booked by someone else
 * (or held for another student's offer).
 */
export async function joinWaitlist({ user, room, date, hour, now }) {
  if (!Number.isInteger(hour) || hour < room.openHour || hour >= room.closeHour) {
    throw ApiError.rule('RULE_INVALID_HOURS', `Pick an hour between ${hourLabel(room.openHour)} and ${hourLabel(room.closeHour)}.`);
  }
  const lastDate = addDays(todayStr(), RULES.ADVANCE_DAYS);
  if (date > lastDate) {
    throw ApiError.rule('RULE_WINDOW', `You can wait for rooms up to ${RULES.ADVANCE_DAYS} days ahead (until ${dateLabel(lastDate)}).`);
  }
  const startAt = slotStart(date, hour);
  const endAt = slotEnd(date, hour);
  if (endAt.getTime() - now.getTime() < offerMinLeftMs()) {
    throw ApiError.rule(
      'RULE_WINDOW',
      `${hourLabel(hour)} on ${dateLabel(date)} is (almost) over, so there's no point waiting for it. Pick a later time.`,
    );
  }

  const booking = await activeBookingAt(room._id, date, hour);
  if (booking && isParticipant(booking, user._id)) {
    throw ApiError.conflict('ALREADY_BOOKED', `You already have ${room.name} at ${hourLabel(hour)}. It's in My Bookings.`);
  }
  if (!booking) {
    const offered = await WaitlistEntry.findOne({ room: room._id, date, hour, status: 'offered', offerExpiresAt: { $gt: now } });
    if (!offered) {
      throw ApiError.conflict('SLOT_AVAILABLE', `${room.name} is free at ${hourLabel(hour)}. Book it directly instead.`);
    }
    if (offered.user.equals(user._id)) {
      throw ApiError.conflict('ALREADY_WAITLISTED', `${room.name} at ${hourLabel(hour)} is already offered to you. Claim it on the Waitlist page.`);
    }
  }

  try {
    const entry = await WaitlistEntry.create({ user: user._id, room: room._id, date, hour, startAt, endAt, status: 'waiting' });
    await entry.populate('room', 'name floor capacity');
    const ahead = await WaitlistEntry.countDocuments({ room: room._id, date, hour, open: true, createdAt: { $lt: entry.createdAt } });
    return toWaitlistDTO(entry, ahead + 1);
  } catch (err) {
    if (err?.code === 11000) {
      throw ApiError.conflict('ALREADY_WAITLISTED', `You're already on the waitlist for ${room.name} at ${hourLabel(hour)}.`);
    }
    throw err;
  }
}

async function loadOwnEntry(userId, entryId) {
  const entry = mongoose.isValidObjectId(entryId)
    ? await WaitlistEntry.findOne({ _id: entryId, user: userId }).populate('room', 'name floor capacity')
    : null;
  if (!entry) throw ApiError.notFound('We couldn’t find that waitlist entry.', 'WAITLIST_NOT_FOUND');
  return entry;
}

/**
 * Leaves the line (waiting → left) or turns down an offer (offered → left, next in line gets it).
 * Both DELETE /waitlist/:id and POST /waitlist/:id/decline end up here.
 */
export async function leaveOrDecline({ userId, entryId, now, expect }) {
  const entry = await loadOwnEntry(userId, entryId);
  const allowed = expect ? [expect] : ['waiting', 'offered'];
  const updated = await WaitlistEntry.findOneAndUpdate(
    { _id: entry._id, status: { $in: allowed } },
    { $set: { status: 'left', open: false } },
    { returnDocument: 'after' },
  ).populate('room', 'name floor capacity');

  if (!updated) {
    throw ApiError.conflict(
      'WAITLIST_NOT_OPEN',
      expect === 'offered'
        ? 'This offer has already ended. Refresh to see your waitlist.'
        : 'You’re no longer on this waitlist. Refresh to see its current status.',
    );
  }
  if (entry.status === 'offered') await offerSlot(entry.room, entry.date, entry.hour, now);
  return toWaitlistDTO(updated);
}

// ---- Offers ----

/**
 * Offers (room, date, hour) to the first waiting student, if the slot is free, no offer is open,
 * and at least OFFER_MIN_REMAINING_MIN of the hour is left. Idempotent: safe to call from the
 * release handler and from every sweep. Returns the offered entry or null.
 *
 * @param {import('mongoose').Document|import('mongoose').Types.ObjectId} room  document or id
 */
export async function offerSlot(room, date, hour, now) {
  const roomId = room._id ?? room;
  const endAt = slotEnd(date, hour);
  if (endAt.getTime() - now.getTime() < offerMinLeftMs()) return null;
  if (await activeBookingAt(roomId, date, hour)) return null;
  if (await WaitlistEntry.exists({ room: roomId, date, hour, status: 'offered' })) return null;

  // Normally one attempt; retried if the first entry changed between the read and the update.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const next = await WaitlistEntry.findOne({ room: roomId, date, hour, status: 'waiting' }).sort({ createdAt: 1 });
    if (!next) return null;

    let offered;
    try {
      offered = await WaitlistEntry.findOneAndUpdate(
        { _id: next._id, status: 'waiting' },
        { $set: { status: 'offered', open: true, offeredAt: now, offerExpiresAt: new Date(now.getTime() + RULES.OFFER_WINDOW_MIN * MIN) } },
        { returnDocument: 'after' },
      ).populate('room', 'name floor capacity');
    } catch (err) {
      if (err?.code === 11000) return null; // another sweep offered this slot first
      throw err;
    }
    if (!offered) continue;

    const roomName = offered.room?.name ?? 'A room';
    await notifyUser(offered.user, (user) => ({
      type: 'offer',
      title: `${roomName} is free for you`,
      body: `${dateLabel(date)}, ${hoursRangeLabel([hour])}. Claim it by ${timeLabel(offered.offerExpiresAt)}.`,
      link: '/waitlist',
      waitlistEntry: offered._id,
      email: templates.offer({ name: user.name, entry: offered, roomName }),
    }));
    return offered;
  }
  return null;
}

/**
 * Offers the hours a booking just gave back (cancelled, no-show or ended early) to the waitlist.
 * Only hours that haven't ended are offered; offerSlot skips hours with too little time left.
 * Never throws: the release itself already succeeded.
 */
export async function offerReleasedHours(booking, now) {
  const roomId = booking.room?._id ?? booking.room;
  for (const hour of booking.hours) {
    if (slotEnd(booking.date, hour) <= now) continue;
    try {
      await offerSlot(roomId, booking.date, hour, now);
    } catch (err) {
      console.error(`[waitlist] offer for ${roomId} ${booking.date} ${hour}:00 failed (the next sweep retries): ${err.message}`);
    }
  }
}

/**
 * Turns an expired offer into `expired`, tells the user, and offers the slot to the next in line.
 * Returns true if this call expired it (false if something else got there first).
 */
export async function expireOffer(entry, now) {
  const expired = await WaitlistEntry.findOneAndUpdate(
    { _id: entry._id, status: 'offered' },
    { $set: { status: 'expired', open: false } },
    { returnDocument: 'after' },
  ).populate('room', 'name');
  if (!expired) return false;

  const roomName = expired.room?.name ?? 'The room';
  await notifyUser(expired.user, () => ({
    type: 'offer_expired',
    title: `Your offer for ${roomName} ended`,
    body: `${slotLabel(roomName, expired.date, expired.hour)} went to the next student in line.`,
    link: '/waitlist',
    waitlistEntry: expired._id,
  }));
  await offerSlot(expired.room, expired.date, expired.hour, now);
  return true;
}

// ---- Claim ----

/**
 * Turns the user's open offer into a 1-hour booking (source: 'waitlist'), in one transaction (SPEC §7):
 * the booking insert and `offered → claimed` both happen, or neither does.
 * Booking rules still apply (daily / weekly limits, overlap); only the "hour already started" rule is relaxed.
 *
 * @returns {Promise<import('mongoose').Document>} the populated booking
 */
export async function claimOffer({ user, entryId, now }) {
  const entry = await loadOwnEntry(user._id, entryId);
  if (entry.status !== 'offered' || entry.offerExpiresAt <= now) {
    throw new ApiError(
      410,
      'OFFER_EXPIRED',
      entry.status === 'claimed'
        ? 'You already claimed this room. It’s in My Bookings.'
        : 'This offer has ended, so the room went to the next student in line.',
    );
  }
  const room = await Room.findById(entry.room._id);

  let booking;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // Re-read inside the transaction; a concurrent decline / expiry makes this fail cleanly.
      const fresh = await WaitlistEntry.findOneAndUpdate(
        { _id: entry._id, status: 'offered', offerExpiresAt: { $gt: now } },
        { $set: { status: 'claimed', open: false } },
        { returnDocument: 'after', session },
      );
      if (!fresh) throw new ApiError(410, 'OFFER_EXPIRED', 'This offer has just ended, so the room went to the next student in line.');

      booking = await createBooking({ user, room, date: entry.date, hours: [entry.hour], now, source: 'waitlist', session });
    });
  } catch (err) {
    if (err?.code === 'SLOT_TAKEN') {
      // Someone got the room between the release and the claim. Keep the student's place in line.
      await WaitlistEntry.updateOne({ _id: entry._id, status: 'offered' }, { $set: { status: 'waiting', open: true, offeredAt: null, offerExpiresAt: null } });
      throw ApiError.conflict(
        'SLOT_TAKEN',
        `${room.name} at ${hourLabel(entry.hour)} was just taken. You’re still first in line if it’s released again.`,
        { hour: entry.hour },
      );
    }
    throw err;
  } finally {
    await session.endSession();
  }

  await booking.populate(BOOKING_POPULATE);
  await notifyBookingCreated(booking);
  return booking;
}

/**
 * After a booking is made, the owner no longer needs to wait for those hours in that room:
 * close their own open entries for them (an open offer counts as claimed).
 */
export async function closeOwnEntriesFor(booking) {
  const owner = booking.owner?._id ?? booking.owner;
  const room = booking.room?._id ?? booking.room;
  await Promise.all([
    WaitlistEntry.updateMany(
      { user: owner, room, date: booking.date, hour: { $in: booking.hours }, status: 'waiting' },
      { $set: { status: 'left', open: false } },
    ),
    WaitlistEntry.updateMany(
      { user: owner, room, date: booking.date, hour: { $in: booking.hours }, status: 'offered' },
      { $set: { status: 'claimed', open: false } },
    ),
  ]);
}
