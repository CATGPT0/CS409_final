// Creating bookings, the booking DTO (SPEC §11.3) and the server-computed `can*` flags.
import { RULES } from '../config/rules.js';
import { Booking, User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { now as clockNow, slotEnd, slotStart } from '../utils/clock.js';
import { dateLabel, hourLabel, hoursRangeLabel, timeLabel } from '../utils/format.js';
import { checkBookingRules } from './bookingRules.js';
import { notifyUser, notifyUsers } from './notify.js';
import * as templates from './emailTemplates.js';

const MIN = 60 * 1000;
export const NETID_RE = /^[a-z][a-z0-9._-]{0,31}$/;

/** Fields populated for the DTO. */
export const BOOKING_POPULATE = [
  { path: 'room', select: 'name floor building' },
  { path: 'owner', select: 'netid name' },
  { path: 'members', select: 'netid name' },
];

/** Opening of the check-in window (SPEC §11.3: startAt − 5 min ≤ now ≤ checkinDeadline). */
export const checkinOpensAt = (b) => new Date(b.startAt.getTime() - RULES.CHECKIN_OPENS_MIN_BEFORE * MIN);

const idOf = (ref) => (ref?._id ?? ref)?.toString();

export function isOwner(booking, userId) {
  return idOf(booking.owner) === userId.toString();
}

export function isParticipant(booking, userId) {
  const id = userId.toString();
  return isOwner(booking, id) || (booking.members ?? []).some((m) => idOf(m) === id);
}

/** reserved/confirmed: until the check-in deadline (after it, the booking becomes a no-show). checked_in: until the end. */
export function canRelease(booking, userId, now) {
  if (!isOwner(booking, userId)) return false;
  if (['reserved', 'confirmed'].includes(booking.status)) return now <= booking.checkinDeadline;
  if (booking.status === 'checked_in') return now < booking.endAt;
  return false;
}

/** "I'm coming": any participant, once the reminder went out, until the check-in deadline. */
export function canConfirm(booking, userId, now) {
  return (
    isParticipant(booking, userId) &&
    booking.status === 'reserved' &&
    Boolean(booking.reminderSentAt) &&
    now <= booking.checkinDeadline
  );
}

export function canCheckIn(booking, userId, now) {
  return (
    isParticipant(booking, userId) &&
    ['reserved', 'confirmed'].includes(booking.status) &&
    now >= checkinOpensAt(booking) &&
    now <= booking.checkinDeadline
  );
}

/** Booking DTO for `viewerId`. `booking` must be populated with BOOKING_POPULATE. */
export function toBookingDTO(booking, viewerId, now) {
  const b = booking;
  const owner = isOwner(b, viewerId);
  const participant = isParticipant(b, viewerId);
  return {
    id: b._id.toString(),
    room: b.room?._id
      ? { id: b.room._id.toString(), name: b.room.name, floor: b.room.floor, building: b.room.building }
      : { id: idOf(b.room) },
    owner: b.owner?._id ? { id: b.owner._id.toString(), netid: b.owner.netid, name: b.owner.name } : { id: idOf(b.owner) },
    members: (b.members ?? []).filter((m) => m?._id).map((m) => ({ id: m._id.toString(), netid: m.netid, name: m.name })),
    invitedNetids: b.invitedNetids ?? [],
    date: b.date,
    hours: b.hours,
    startAt: b.startAt,
    endAt: b.endAt,
    checkinOpensAt: checkinOpensAt(b),
    checkinDeadline: b.checkinDeadline,
    status: b.status,
    source: b.source,
    reminderSentAt: b.reminderSentAt,
    checkedInAt: b.checkedInAt,
    releasedEarly: b.releasedEarly,
    isOwner: owner,
    canConfirm: canConfirm(b, viewerId, now),
    canCheckIn: canCheckIn(b, viewerId, now),
    canRelease: canRelease(b, viewerId, now),
  };
}

/**
 * Cleans the invite list: lowercases, accepts 'jdoe2' or 'jdoe2@illinois.edu', drops duplicates and
 * the owner's own NetID. Throws 400 for anything that isn't a NetID.
 */
export function normalizeNetids(list, ownerNetid) {
  const out = [];
  for (const raw of list ?? []) {
    const netid = String(raw).trim().toLowerCase().replace(/@illinois\.edu$/, '');
    if (!netid) continue;
    if (!NETID_RE.test(netid)) {
      throw ApiError.badRequest(`"${raw}" doesn't look like a NetID. Use the part before @illinois.edu, e.g. jdoe2.`);
    }
    if (netid !== ownerNetid && !out.includes(netid)) out.push(netid);
  }
  return out;
}

/**
 * Checks the rules and inserts a booking. Returns the saved, populated document.
 * The partial unique index on { room, date, hours } is what actually prevents double booking (SPEC §3.3).
 *
 * @param {object} p
 * @param {import('mongoose').Document} p.user   owner
 * @param {import('mongoose').Document} p.room
 * @param {string} p.date
 * @param {number[]} p.hours
 * @param {string[]} [p.inviteNetids]
 * @param {Date} p.now
 * @param {'direct'|'waitlist'} [p.source]   'waitlist' for claims (T2.2): also relaxes rule #3
 * @param {import('mongoose').ClientSession} [p.session]
 */
export async function createBooking({ user, room, date, hours, inviteNetids = [], now, source = 'direct', session }) {
  const sortedHours = [...new Set(hours)].sort((a, b) => a - b);
  await checkBookingRules({ user, room, date, hours: sortedHours, now, isClaim: source === 'waitlist', session });

  const invited = normalizeNetids(inviteNetids, user.netid);
  if (invited.length > room.capacity - 1) {
    throw ApiError.rule(
      'RULE_TOO_MANY_INVITES',
      `${room.name} fits ${room.capacity} people, so you can invite up to ${room.capacity - 1}.`,
    );
  }
  // Only verified accounts become members now; others are attached when they verify (attachPendingInvites).
  const members = invited.length
    ? await User.find({ netid: { $in: invited }, emailVerified: true }, '_id').session(session ?? null)
    : [];

  const startAt = slotStart(date, sortedHours[0]);
  const endAt = slotEnd(date, sortedHours[sortedHours.length - 1]);
  // A booking made after its start (walk-in or claim) still gets the full grace period.
  const graceFrom = Math.max(startAt.getTime(), now.getTime());

  const booking = new Booking({
    room: room._id,
    owner: user._id,
    members: members.map((m) => m._id),
    invitedNetids: invited,
    date,
    hours: sortedHours,
    startAt,
    endAt,
    checkinDeadline: new Date(graceFrom + RULES.CHECKIN_GRACE_MIN * MIN),
    status: 'reserved',
    source,
  });

  try {
    await booking.save({ session });
  } catch (err) {
    if (err?.code === 11000) {
      // Read outside the session: a write error has already aborted the transaction, if there is one.
      const taken = await Booking.findOne({ room: room._id, date, active: true, hours: { $in: sortedHours } }, 'hours').lean();
      const hour = sortedHours.find((h) => taken?.hours.includes(h)) ?? sortedHours[0];
      throw ApiError.conflict(
        'SLOT_TAKEN',
        `${room.name} was just booked at ${hourLabel(hour)} on ${dateLabel(date)}. Pick another time or join the waitlist.`,
        { hour },
      );
    }
    throw err;
  }

  // Notifications are sent by the caller (notifyBookingCreated) once the booking is final:
  // a waitlist claim can still roll back after this insert.
  return booking.populate(BOOKING_POPULATE);
}

/**
 * Tells the owner the booking exists (booking_created) and each registered member they were added (invited).
 * `booking` must be populated with BOOKING_POPULATE.
 */
export async function notifyBookingCreated(booking) {
  const roomName = booking.room?.name ?? 'Your room';
  const ownerName = booking.owner?.name ?? 'A classmate';
  const range = `${dateLabel(booking.date)}, ${hoursRangeLabel(booking.hours)}`;
  const link = `/bookings?highlight=${booking._id}`;
  const claimed = booking.source === 'waitlist';

  await Promise.all([
    notifyUser(booking.owner._id ?? booking.owner, (user) => ({
      type: 'booking_created',
      title: `${claimed ? 'Claimed' : 'Booked'} ${roomName}`,
      body: `${range}. Check in by ${timeLabel(booking.checkinDeadline)}.`,
      link,
      booking: booking._id,
      email: templates.bookingCreated({ name: user.name, booking, roomName }),
    })),
    notifyUsers(
      (booking.members ?? []).map((m) => m._id ?? m),
      (user) => ({
        type: 'invited',
        title: `${ownerName} added you to ${roomName}`,
        body: `${range}. Anyone in the group can check in.`,
        link,
        booking: booking._id,
        email: templates.invited({ name: user.name, booking, roomName, ownerName }),
      }),
    ),
  ]);
}

/**
 * Adds a newly verified user to the upcoming bookings that invited their NetID before they had an account.
 */
export async function attachPendingInvites(user) {
  await Booking.updateMany(
    {
      invitedNetids: user.netid,
      active: true,
      endAt: { $gt: clockNow() },
      owner: { $ne: user._id },
      members: { $ne: user._id },
    },
    { $addToSet: { members: user._id } },
  );
}
