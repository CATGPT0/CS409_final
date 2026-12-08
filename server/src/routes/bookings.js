// /api/bookings (SPEC §11.3)
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { RULES } from '../config/rules.js';
import { Booking, Room } from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';
import { ApiError } from '../utils/ApiError.js';
import { validate } from '../utils/validate.js';
import { addDays, isValidDateStr, now as clockNow, todayStr } from '../utils/clock.js';
import { getUsage } from '../services/bookingRules.js';
import {
  BOOKING_POPULATE,
  canConfirm,
  canRelease,
  createBooking,
  isOwner,
  isParticipant,
  notifyBookingCreated,
  toBookingDTO,
} from '../services/bookingService.js';
import { closeOwnEntriesFor, offerReleasedHours } from '../services/waitlistService.js';
import { notifyUsers } from '../services/notify.js';
import * as templates from '../services/emailTemplates.js';
import { dateLabel, hoursRangeLabel } from '../utils/format.js';

const router = Router();
router.use(requireAuth);

const dateStr = z
  .string({ error: 'Pick a date.' })
  .refine(isValidDateStr, 'Dates look like 2026-12-08.');

const createSchema = z.object({
  roomId: z.string({ error: 'Pick a room.' }).refine(mongoose.isValidObjectId, 'Pick a room.'),
  date: dateStr,
  hours: z
    .array(z.number().int('Hours are whole numbers.'), { error: 'Pick at least one hour.' })
    .min(1, 'Pick at least one hour.')
    .max(RULES.MAX_HOURS_PER_DAY, `You can book at most ${RULES.MAX_HOURS_PER_DAY} hours at a time.`),
  inviteNetids: z.array(z.string().max(60)).max(20).optional().default([]),
});

// POST /bookings { roomId, date, hours, inviteNetids } → 201 { booking }
router.post('/', async (req, res) => {
  const body = validate(createSchema, req.body);
  const room = await Room.findOne({ _id: body.roomId, active: true });
  if (!room) throw ApiError.notFound('We couldn’t find that room. It may have been removed.', 'ROOM_NOT_FOUND');

  const now = clockNow();
  const booking = await createBooking({
    user: req.user,
    room,
    date: body.date,
    hours: body.hours,
    inviteNetids: body.inviteNetids,
    now,
  });
  await Promise.all([notifyBookingCreated(booking), closeOwnEntriesFor(booking)]);
  res.status(201).json({ booking: toBookingDTO(booking, req.user._id, now) });
});

// GET /bookings/quota?date= → the viewer's remaining quota for that date and its week (rules panel).
// Declared before /:id so "quota" isn't read as an id.
router.get('/quota', async (req, res) => {
  const { date: qDate } = validate(z.object({ date: dateStr.optional() }), req.query);
  const date = qDate || todayStr();
  const now = clockNow();
  const usage = await getUsage(req.user._id, date);
  const hold = req.user.bookingHoldUntil && req.user.bookingHoldUntil > now ? req.user.bookingHoldUntil : null;
  res.json({
    date,
    hoursUsed: usage.hoursUsedOnDate,
    hoursLeft: Math.max(0, RULES.MAX_HOURS_PER_DAY - usage.hoursUsedOnDate),
    maxHoursPerDay: RULES.MAX_HOURS_PER_DAY,
    week: usage.week,
    bookingsUsed: usage.bookingsThisWeek,
    bookingsLeft: Math.max(0, RULES.MAX_BOOKINGS_PER_WEEK - usage.bookingsThisWeek),
    maxBookingsPerWeek: RULES.MAX_BOOKINGS_PER_WEEK,
    advanceDays: RULES.ADVANCE_DAYS,
    maxDate: addDays(todayStr(), RULES.ADVANCE_DAYS),
    checkinGraceMin: RULES.CHECKIN_GRACE_MIN,
    holdUntil: hold,
    peakHours: RULES.PEAK_HOURS,
  });
});

// GET /bookings/mine?scope=upcoming|history → { bookings }
router.get('/mine', async (req, res) => {
  const { scope } = validate(
    z.object({ scope: z.enum(['upcoming', 'history'], { error: 'scope is upcoming or history.' }).default('upcoming') }),
    req.query,
  );
  const now = clockNow();
  const me = req.user._id;
  const involved = { $or: [{ owner: me }, { members: me }] };

  const query =
    scope === 'upcoming'
      ? Booking.find({ ...involved, active: true, endAt: { $gt: now } }).sort({ startAt: 1 })
      : Booking.find({ $and: [involved, { $or: [{ active: false }, { endAt: { $lte: now } }] }] })
          .sort({ startAt: -1 })
          .limit(50);
  const bookings = await query.populate(BOOKING_POPULATE);
  res.json({ scope, bookings: bookings.map((b) => toBookingDTO(b, me, now)) });
});

async function loadBookingFor(req) {
  const { id } = req.params;
  const booking = mongoose.isValidObjectId(id) ? await Booking.findById(id).populate(BOOKING_POPULATE) : null;
  // 404 (not 403) for other people's bookings, so ids don't reveal anything.
  if (!booking || !(isParticipant(booking, req.user._id) || req.user.role === 'staff')) {
    throw ApiError.notFound('We couldn’t find that booking.', 'BOOKING_NOT_FOUND');
  }
  return booking;
}

// GET /bookings/:id → { booking }
router.get('/:id', async (req, res) => {
  const booking = await loadBookingFor(req);
  res.json({ booking: toBookingDTO(booking, req.user._id, clockNow()) });
});

// POST /bookings/:id/confirm → { booking }   ("I'm coming", after the 30-minute reminder)
router.post('/:id/confirm', async (req, res) => {
  const booking = await loadBookingFor(req);
  const now = clockNow();
  if (!canConfirm(booking, req.user._id, now)) {
    throw ApiError.conflict(
      'CANNOT_CONFIRM',
      booking.status === 'confirmed'
        ? 'Your group already confirmed this booking.'
        : booking.active
          ? 'You can confirm once the reminder arrives, 30 minutes before the start.'
          : 'This booking has already ended or been released.',
    );
  }
  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, status: 'reserved' },
    { $set: { status: 'confirmed', active: true, confirmedAt: now } },
    { returnDocument: 'after' },
  ).populate(BOOKING_POPULATE);
  if (!updated) {
    throw ApiError.conflict('CANNOT_CONFIRM', 'This booking just changed. Refresh to see its current status.');
  }
  res.json({ booking: toBookingDTO(updated, req.user._id, now) });
});

// POST /bookings/:id/release → { booking }
//   reserved/confirmed → cancelled;  checked_in → completed (releasedEarly)
router.post('/:id/release', async (req, res) => {
  const booking = await loadBookingFor(req);
  const now = clockNow();
  const me = req.user._id;

  if (!isOwner(booking, me)) {
    throw ApiError.forbidden(
      `Only ${booking.owner?.name ?? 'the person who booked'} can release this booking.`,
      'NOT_OWNER',
    );
  }
  if (!canRelease(booking, me, now)) {
    throw ApiError.conflict(
      'BOOKING_NOT_ACTIVE',
      booking.active
        ? 'This booking can no longer be released.'
        : 'This booking has already ended or been released.',
    );
  }

  const early = booking.status === 'checked_in';
  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, status: booking.status }, // nobody changed it in between
    {
      $set: early
        ? { status: 'completed', active: false, endedAt: now, releasedEarly: true }
        : { status: 'cancelled', active: false, endedAt: now },
    },
    { returnDocument: 'after' },
  ).populate(BOOKING_POPULATE);
  if (!updated) {
    throw ApiError.conflict('BOOKING_NOT_ACTIVE', 'This booking just changed. Refresh to see its current status.');
  }

  // Offer the freed hours to the first person in line, then tell the rest of the group.
  await offerReleasedHours(updated, now);
  if (!early) {
    const roomName = updated.room?.name ?? 'The room';
    const ownerName = updated.owner?.name ?? 'The organizer';
    await notifyUsers(
      (updated.members ?? []).map((m) => m._id),
      (user) => ({
        type: 'cancelled',
        title: `${ownerName} released ${roomName}`,
        body: `${dateLabel(updated.date)}, ${hoursRangeLabel(updated.hours)} is no longer booked for your group.`,
        link: '/bookings?tab=history',
        booking: updated._id,
        email: templates.cancelledByOwner({ name: user.name, booking: updated, roomName, ownerName }),
      }),
    );
  }
  res.json({ booking: toBookingDTO(updated, me, now) });
});

export default router;
