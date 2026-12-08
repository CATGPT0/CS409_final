// Booking rules (SPEC §4). `checkBookingRules` runs the checks in order and throws the first failure
// as an ApiError. Check #8 (the insert itself, guarded by the unique index) lives in bookingService.
// #7b (SLOT_HELD) keeps a released slot for the waitlisted student while their offer is open.
import { RULES } from '../config/rules.js';
import { ACTIVE_BOOKING_STATUSES, Booking, WaitlistEntry } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { addDays, slotEnd, slotStart, todayStr, weekBounds } from '../utils/clock.js';
import { dateLabel, dateTimeLabel, hourLabel, hoursRangeLabel, timeLabel } from '../utils/format.js';

const MIN = 60 * 1000;

/** Statuses that count toward the daily hour limit (SPEC §4 #5). */
const DAILY_COUNTED = [...ACTIVE_BOOKING_STATUSES, 'completed'];

/**
 * How much of the user's quota is used, as owner (invited members are never charged).
 * @returns {{ hoursUsedOnDate: number, bookingsThisWeek: number, week: { from: string, to: string } }}
 */
export async function getUsage(userId, date, { session } = {}) {
  const week = weekBounds(date);
  const [dayBookings, bookingsThisWeek] = await Promise.all([
    Booking.find({ owner: userId, date, status: { $in: DAILY_COUNTED } }, 'hours')
      .session(session ?? null)
      .lean(),
    // No-shows count: skipping a booking still costs a reservation.
    Booking.countDocuments({ owner: userId, date: { $gte: week.from, $lt: week.to }, status: { $ne: 'cancelled' } }).session(
      session ?? null,
    ),
  ]);
  const hoursUsedOnDate = dayBookings.reduce((sum, b) => sum + b.hours.length, 0);
  return { hoursUsedOnDate, bookingsThisWeek, week };
}

/** True when the hold blocks at least one of `hours`. */
export function holdBlocks(user, hours, now) {
  return Boolean(user.bookingHoldUntil && user.bookingHoldUntil > now && hours.some((h) => RULES.PEAK_HOURS.includes(h)));
}

/**
 * Throws the first broken rule for `user` booking `room` on `date` at `hours`.
 * `hours` must already be sorted ascending.
 *
 * @param {object} p
 * @param {import('mongoose').Document} p.user
 * @param {import('mongoose').Document} p.room
 * @param {string} p.date      'YYYY-MM-DD', library time
 * @param {number[]} p.hours
 * @param {Date} p.now         from clock.now()
 * @param {boolean} [p.isClaim] waitlist claim: the hour in progress may be claimed (#3)
 * @param {import('mongoose').ClientSession} [p.session]
 */
export async function checkBookingRules({ user, room, date, hours, now, isClaim = false, session }) {
  // 1. Verified email
  if (!user.emailVerified) {
    throw ApiError.forbidden(
      'Verify your email before booking a room. Check your inbox (and junk folder) for the link.',
      'EMAIL_NOT_VERIFIED',
    );
  }

  // 2. 1–2 consecutive whole hours inside opening hours
  const consecutive = hours.length === 1 || (hours.length === 2 && hours[1] === hours[0] + 1);
  const inOpenHours = hours.every((h) => Number.isInteger(h) && h >= room.openHour && h < room.closeHour);
  if (hours.length < 1 || hours.length > RULES.MAX_HOURS_PER_DAY || !consecutive || !inOpenHours) {
    throw ApiError.rule(
      'RULE_INVALID_HOURS',
      `Pick 1 or 2 back-to-back hours between ${hourLabel(room.openHour)} and ${hourLabel(room.closeHour)}.`,
    );
  }

  // 3. Booking window: not in the past, at most ADVANCE_DAYS ahead
  const lastDate = addDays(todayStr(), RULES.ADVANCE_DAYS);
  if (date > lastDate) {
    throw ApiError.rule(
      'RULE_WINDOW',
      `You can book up to ${RULES.ADVANCE_DAYS} days ahead, so the last day you can pick is ${dateLabel(lastDate)}.`,
      { lastDate },
    );
  }
  const firstStart = slotStart(date, hours[0]);
  const firstEnd = slotEnd(date, hours[0]);
  const minLeft = isClaim ? 0 : RULES.WALK_IN_MIN_REMAINING_MIN;
  const startsInFuture = firstStart > now;
  if (!startsInFuture && firstEnd.getTime() - now.getTime() <= minLeft * MIN) {
    throw ApiError.rule(
      'RULE_WINDOW',
      firstEnd <= now
        ? `${hourLabel(hours[0])} on ${dateLabel(date)} has already passed. Pick a later time.`
        : `The ${hourLabel(hours[0])} slot is almost over (less than ${minLeft} minutes left). Pick a later time.`,
    );
  }

  // 4. No-show hold blocks peak hours
  if (holdBlocks(user, hours, now)) {
    throw ApiError.forbidden(
      `You missed ${RULES.NO_SHOW_HOLD_THRESHOLD} bookings in 30 days, so peak hours (${hoursRangeLabel(RULES.PEAK_HOURS)}) ` +
        `are blocked until ${dateTimeLabel(user.bookingHoldUntil)}. Earlier hours are still open.`,
      'BOOKING_HOLD',
    );
  }

  const usage = await getUsage(user._id, date, { session });

  // 5. Hours per day (as owner)
  if (usage.hoursUsedOnDate + hours.length > RULES.MAX_HOURS_PER_DAY) {
    const left = Math.max(0, RULES.MAX_HOURS_PER_DAY - usage.hoursUsedOnDate);
    throw ApiError.rule(
      'RULE_DAILY_LIMIT',
      left === 0
        ? `You can book at most ${RULES.MAX_HOURS_PER_DAY} hours per day, and you've already booked ${usage.hoursUsedOnDate} on ${dateLabel(date)}.`
        : `You can book at most ${RULES.MAX_HOURS_PER_DAY} hours per day. You have ${left} hour left on ${dateLabel(date)}, so pick just one hour.`,
      { used: usage.hoursUsedOnDate, max: RULES.MAX_HOURS_PER_DAY },
    );
  }

  // 6. Bookings per week (Mon–Sun, as owner; no-shows count, cancellations don't)
  if (usage.bookingsThisWeek >= RULES.MAX_BOOKINGS_PER_WEEK) {
    throw ApiError.rule(
      'RULE_WEEKLY_LIMIT',
      `You can make ${RULES.MAX_BOOKINGS_PER_WEEK} reservations per week (Monday–Sunday), and you've used both for the week of ${dateLabel(usage.week.from)}. ` +
        'Releasing a booking you no longer need gives the reservation back.',
      { used: usage.bookingsThisWeek, max: RULES.MAX_BOOKINGS_PER_WEEK },
    );
  }

  // 7. Not already in a room (any room, as owner or member) at one of these hours
  const overlap = await Booking.findOne({
    active: true,
    date,
    hours: { $in: hours },
    $or: [{ owner: user._id }, { members: user._id }],
  })
    .populate('room', 'name')
    .session(session ?? null);
  if (overlap) {
    const clash = hours.find((h) => overlap.hours.includes(h));
    throw ApiError.conflict(
      'RULE_OVERLAP',
      `You already have ${overlap.room?.name ?? 'a room'} booked at ${hourLabel(clash)} on ${dateLabel(date)}.`,
      { bookingId: overlap._id.toString() },
    );
  }

  // 7b. A released hour with an open waitlist offer is held for that student until the offer ends,
  //     so "first in line gets 5 minutes" holds even if someone else spots the free slot.
  if (!isClaim) {
    const held = await WaitlistEntry.findOne({
      room: room._id,
      date,
      hour: { $in: hours },
      status: 'offered',
      offerExpiresAt: { $gt: now },
      user: { $ne: user._id },
    }).session(session ?? null);
    if (held) {
      throw ApiError.conflict(
        'SLOT_HELD',
        `${room.name} at ${hourLabel(held.hour)} was just released and is held for the next student on the waitlist until ` +
          `${timeLabel(held.offerExpiresAt)}. Join the waitlist, or pick another time.`,
        { hour: held.hour, heldUntil: held.offerExpiresAt },
      );
    }
  }
}
