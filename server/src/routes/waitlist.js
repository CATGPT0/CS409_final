// /api/waitlist (SPEC §11.4)
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Room } from '../models/index.js';
import { requireAuth, requireVerified } from '../middleware/auth.js';
import { ApiError } from '../utils/ApiError.js';
import { validate } from '../utils/validate.js';
import { isValidDateStr, now as clockNow } from '../utils/clock.js';
import { toBookingDTO } from '../services/bookingService.js';
import { claimOffer, joinWaitlist, leaveOrDecline, listMine } from '../services/waitlistService.js';

const router = Router();
router.use(requireAuth);

const joinSchema = z.object({
  roomId: z.string({ error: 'Pick a room.' }).refine(mongoose.isValidObjectId, 'Pick a room.'),
  date: z.string({ error: 'Pick a date.' }).refine(isValidDateStr, 'Dates look like 2026-12-08.'),
  hour: z.number({ error: 'Pick an hour.' }).int('Hours are whole numbers.'),
});

// POST /waitlist { roomId, date, hour } → 201 { entry }
router.post('/', requireVerified, async (req, res) => {
  const body = validate(joinSchema, req.body);
  const room = await Room.findOne({ _id: body.roomId, active: true });
  if (!room) throw ApiError.notFound('We couldn’t find that room. It may have been removed.', 'ROOM_NOT_FOUND');
  const entry = await joinWaitlist({ user: req.user, room, date: body.date, hour: body.hour, now: clockNow() });
  res.status(201).json({ entry });
});

// GET /waitlist/mine → { now, entries, recent }
//   `now` is the server time (demo clock aware): the client uses it to correct offer countdowns.
router.get('/mine', async (req, res) => {
  const now = clockNow();
  const { entries, recent } = await listMine(req.user._id, now);
  res.json({ now, entries, recent });
});

// POST /waitlist/:id/claim → 201 { booking }
router.post('/:id/claim', requireVerified, async (req, res) => {
  const now = clockNow();
  const booking = await claimOffer({ user: req.user, entryId: req.params.id, now });
  res.status(201).json({ booking: toBookingDTO(booking, req.user._id, now) });
});

// POST /waitlist/:id/decline → { entry }   (offered → left; the next in line gets the offer)
router.post('/:id/decline', async (req, res) => {
  const entry = await leaveOrDecline({ userId: req.user._id, entryId: req.params.id, now: clockNow(), expect: 'offered' });
  res.json({ entry });
});

// DELETE /waitlist/:id → { entry }   (waiting → left; an open offer is declined)
router.delete('/:id', async (req, res) => {
  const entry = await leaveOrDecline({ userId: req.user._id, entryId: req.params.id, now: clockNow() });
  res.json({ entry });
});

export default router;
