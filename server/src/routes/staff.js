import { Router } from 'express';
import mongoose from 'mongoose';
import QRCode from 'qrcode';
import { z } from 'zod';
import { env } from '../config/env.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { Room } from '../models/index.js';
import { resetDemoClock, shiftDemoClock } from '../services/demoClock.js';
import { getStaffStats } from '../services/staffStats.js';
import { ApiError } from '../utils/ApiError.js';
import { addDays, isValidDateStr, todayStr } from '../utils/clock.js';
import { randomRoomCode } from '../utils/codes.js';
import { validate } from '../utils/validate.js';

const router = Router();
router.use(requireAuth, requireRole('staff'));

const statsDate = z.string().refine(isValidDateStr, { error: 'Use a valid date in YYYY-MM-DD format.' });
const statsQuery = z.object({ from: statsDate.optional(), to: statsDate.optional() });

router.get('/stats', async (req, res) => {
  const query = validate(statsQuery, req.query);
  const to = query.to ?? todayStr();
  const from = query.from ?? addDays(to, -29);
  if (from > to) throw ApiError.badRequest('The start date must be on or before the end date.');
  res.set('Cache-Control', 'no-store').json(await getStaffStats({ from, to }));
});

function staffRoomDTO(room) {
  return { ...room.toDTO(), active: room.active, checkinCode: room.checkinCode };
}

async function findStaffRoom(id) {
  const room = mongoose.isObjectIdOrHexString(id) ? await Room.findById(id) : null;
  if (!room) throw ApiError.notFound('We couldn’t find that room.', 'ROOM_NOT_FOUND');
  return room;
}

// GET /api/staff/rooms
router.get('/rooms', async (_req, res) => {
  const rooms = await Room.find().sort({ floor: 1, name: 1 });
  res.set('Cache-Control', 'no-store').json({ rooms: rooms.map(staffRoomDTO) });
});

router.get('/rooms/:id/qr', async (req, res) => {
  const room = await findStaffRoom(req.params.id);
  const url = new URL(`${env.APP_URL}/checkin/${room.id}`);
  url.searchParams.set('code', room.checkinCode);
  const png = await QRCode.toBuffer(url.href, { width: 360, errorCorrectionLevel: 'M' });
  res.set('Cache-Control', 'no-store').type('png').send(png);
});

router.post('/rooms/:id/rotate-code', async (req, res) => {
  const room = await findStaffRoom(req.params.id);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const checkinCode = randomRoomCode();
    if (checkinCode === room.checkinCode) continue;

    try {
      const updated = await Room.findOneAndUpdate(
        { _id: room._id, checkinCode: room.checkinCode },
        { $set: { checkinCode } },
        { returnDocument: 'after', runValidators: true },
      );
      if (!updated) {
        throw ApiError.conflict('ROOM_CODE_CHANGED', 'The room code changed. Refresh the page and try again.');
      }
      return res.set('Cache-Control', 'no-store').json({ room: staffRoomDTO(updated) });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }

  throw ApiError.conflict('ROOM_CODE_UNAVAILABLE', 'Couldn’t generate a unique room code. Try again.');
});

const demoClockSchema = z.union([
  z.object({ reset: z.literal(true) }),
  z.object({
    addMinutes: z
      .number({ error: 'Choose how many minutes to move the clock forward.' })
      .int('Use whole minutes.')
      .min(1, 'The demo clock only moves forward. Use Reset to go back to real time.')
      .max(24 * 60, 'Move at most one day at a time.'),
  }),
]);

// POST /staff/demo-clock { addMinutes } | { reset: true } → { demoMode, now, offsetMs, sweep }
router.post('/demo-clock', async (req, res) => {
  if (!env.DEMO_MODE) throw ApiError.notFound('The demo clock is off.', 'DEMO_MODE_OFF');
  const body = validate(demoClockSchema, req.body);
  res.json(body.reset ? await resetDemoClock() : await shiftDemoClock(body.addMinutes));
});

export default router;
