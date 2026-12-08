import { Router } from 'express';
import mongoose from 'mongoose';
import QRCode from 'qrcode';
import { env } from '../config/env.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { Room } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { randomRoomCode } from '../utils/codes.js';

const router = Router();
router.use(requireAuth, requireRole('staff'));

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

export default router;
