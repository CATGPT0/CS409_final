// /api/rooms (SPEC §11.2) and /api/rooms/:roomId/checkin (SPEC §11.3)
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { RULES } from '../config/rules.js';
import { Booking, Room } from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';
import { ApiError } from '../utils/ApiError.js';
import { validate } from '../utils/validate.js';
import { addDays, isValidDateStr, now as clockNow, todayStr } from '../utils/clock.js';
import { timeLabel } from '../utils/format.js';
import { roomsWithSlots } from '../services/roomAvailability.js';
import { BOOKING_POPULATE, checkinOpensAt, toBookingDTO } from '../services/bookingService.js';

const router = Router();
router.use(requireAuth);

const dateParam = z
  .string()
  .optional()
  .refine((d) => d === undefined || d === '' || isValidDateStr(d), 'Dates look like 2026-12-08.');

const listSchema = z.object({
  date: dateParam,
  floor: z.coerce.number({ error: 'Floor must be a number.' }).int().optional(),
  minCapacity: z.coerce.number({ error: 'Capacity must be a number.' }).int().min(1).optional(),
  features: z.string().optional(),
  availableNow: z.enum(['true', 'false', '1', '0']).optional(),
});

/** Envelope fields every rooms response shares: the date shown plus the bookable range in library time. */
function envelope(date, now) {
  const today = todayStr();
  return { date, now, today, maxDate: addDays(today, RULES.ADVANCE_DAYS) };
}

async function findRoom(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return Room.findOne({ _id: id, active: true });
}

function roomNotFound() {
  return ApiError.notFound('We couldn’t find that room. It may have been removed.', 'ROOM_NOT_FOUND');
}

// GET /rooms?date=&floor=&minCapacity=&features=Whiteboard,Display&availableNow=true
router.get('/', async (req, res) => {
  const q = validate(listSchema, req.query);
  const now = clockNow();
  const date = q.date || todayStr();

  const filter = { active: true };
  if (q.floor !== undefined) filter.floor = q.floor;
  if (q.minCapacity !== undefined) filter.capacity = { $gte: q.minCapacity };
  const features = (q.features ?? '')
    .split(',')
    .map((f) => f.trim())
    .filter(Boolean);
  if (features.length) filter.features = { $all: features };

  const rooms = await Room.find(filter).sort({ floor: 1, name: 1 });
  let result = await roomsWithSlots(rooms, date, req.user._id, now);
  if (q.availableNow === 'true' || q.availableNow === '1') result = result.filter((r) => r.availableNow);

  res.json({ ...envelope(date, now), rooms: result });
});

// GET /rooms/:id?date=
router.get('/:id', async (req, res) => {
  const { date: qDate } = validate(z.object({ date: dateParam }), req.query);
  const room = await findRoom(req.params.id);
  if (!room) throw roomNotFound();
  const now = clockNow();
  const date = qDate || todayStr();
  const [dto] = await roomsWithSlots([room], date, req.user._id, now);
  res.json({ ...envelope(date, now), room: dto });
});

const checkinSchema = z.object({
  code: z
    .string({ error: 'Enter the 6-character room code.' })
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{6}$/, 'Room codes are 6 letters and numbers, printed under the QR code on the door.'),
});

// POST /rooms/:roomId/checkin { code } → 200 { booking }
router.post('/:roomId/checkin', async (req, res) => {
  const room = await findRoom(req.params.roomId);
  if (!room) throw roomNotFound();
  const { code } = validate(checkinSchema, req.body);

  // The code proves the person is at the door (SPEC §8).
  if (code !== room.checkinCode) {
    throw ApiError.forbidden(
      `That code doesn't match ${room.name}. Check the code printed under the QR code on the door.`,
      'BAD_CODE',
    );
  }

  const now = clockNow();
  const me = req.user._id;
  const mine = { room: room._id, $or: [{ owner: me }, { members: me }] };

  // A booking whose check-in window has opened starts at or before this.
  const opensBy = new Date(now.getTime() + RULES.CHECKIN_OPENS_MIN_BEFORE * 60 * 1000);

  // Already checked in (e.g. a group member scanned first): succeed without changing anything.
  const already = await Booking.findOne({
    ...mine,
    status: 'checked_in',
    startAt: { $lte: opensBy },
    endAt: { $gt: now },
  }).populate(BOOKING_POPULATE);
  if (already) {
    return res.json({ booking: toBookingDTO(already, me, now), alreadyCheckedIn: true });
  }

  const booking = await Booking.findOneAndUpdate(
    {
      ...mine,
      status: { $in: ['reserved', 'confirmed'] },
      startAt: { $lte: opensBy },
      checkinDeadline: { $gte: now },
    },
    { $set: { status: 'checked_in', active: true, checkedInAt: now, checkedInBy: me } },
    { returnDocument: 'after', sort: { startAt: 1 } },
  ).populate(BOOKING_POPULATE);

  if (booking) return res.json({ booking: toBookingDTO(booking, me, now) });

  // Explain why not: a booking later today (too early) or one whose window has closed (too late).
  const upcoming = await Booking.findOne({
    ...mine,
    status: { $in: ['reserved', 'confirmed'] },
    endAt: { $gt: now },
  }).sort({ startAt: 1 });
  if (upcoming && upcoming.date === todayStr()) {
    if (checkinOpensAt(upcoming) > now) {
      throw ApiError.rule(
        'CHECKIN_WINDOW',
        `Check-in for ${room.name} opens at ${timeLabel(checkinOpensAt(upcoming))}, ${RULES.CHECKIN_OPENS_MIN_BEFORE} minutes before your booking starts.`,
        { opensAt: checkinOpensAt(upcoming) },
      );
    }
    throw ApiError.rule(
      'CHECKIN_WINDOW',
      `The check-in window for ${room.name} closed at ${timeLabel(upcoming.checkinDeadline)}, ${RULES.CHECKIN_GRACE_MIN} minutes after the start.`,
      { closedAt: upcoming.checkinDeadline },
    );
  }
  throw ApiError.notFound(
    `You don't have a booking for ${room.name} right now. Check My Bookings for the room and time.`,
    'NO_BOOKING_TO_CHECK_IN',
  );
});

export default router;
