import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Booking, Room, User } from './models/index.js';
import { RULES } from './config/rules.js';
import { addDays, slotEnd, slotStart, todayStr } from './utils/clock.js';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const HISTORY_DAYS = 30;
const statuses = ['completed', 'completed', 'no_show', 'completed', 'cancelled', 'completed'];

function sampleId(key) {
  const hex = createHash('sha256').update(`openroom-history:${key}`).digest('hex').slice(0, 24);
  return new mongoose.Types.ObjectId(hex);
}

export async function seedBookingHistory() {
  const rooms = await Room.find({ active: true }, 'openHour closeHour').sort('_id').lean();
  const bookableRooms = rooms.filter((room) => room.closeHour > room.openHour);
  if (bookableRooms.length === 0) throw new Error('No bookable rooms. Run npm run seed first.');

  const owner = sampleId('owner');
  if (!(await User.exists({ _id: owner }))) {
    await User.updateOne({ _id: owner }, { $setOnInsert: {
      email: 'demo.stats.history@illinois.edu',
      netid: 'demo.stats.history',
      name: 'Demo booking history',
      passwordHash: await bcrypt.hash(randomBytes(24).toString('hex'), 10),
      emailVerified: true,
      isDemo: true,
    } }, { upsert: true, runValidators: true });
  }

  const today = todayStr();
  const writes = [];
  for (let daysAgo = HISTORY_DAYS; daysAgo >= 1; daysAgo -= 1) {
    const date = addDays(today, -daysAgo);
    const calendarDay = Date.parse(date) / DAY_MS;
    for (const [index, room] of bookableRooms.entries()) {
      const variant = calendarDay + index;
      const status = statuses[variant % statuses.length];
      const source = status === 'completed' && variant % 4 === 0 ? 'waitlist' : 'direct';
      const span = Math.min(room.closeHour - room.openHour, source === 'direct' && variant % 3 === 0 ? 2 : 1);
      const hour = room.openHour + variant % (room.closeHour - room.openHour - span + 1);
      const startAt = slotStart(date, hour);
      const endAt = slotEnd(date, hour + span - 1);
      const checkinDeadline = new Date(startAt.getTime() + RULES.CHECKIN_GRACE_MIN * MINUTE_MS);
      const checkedIn = status === 'completed';
      const endedAt = checkedIn ? endAt : status === 'no_show' ? checkinDeadline : new Date(startAt.getTime() - 15 * MINUTE_MS);

      writes.push({ updateOne: {
        filter: { _id: sampleId(`${room._id}:${date}`) },
        update: { $setOnInsert: {
          room: room._id,
          owner,
          date,
          hours: span === 2 ? [hour, hour + 1] : [hour],
          startAt,
          endAt,
          checkinDeadline,
          status,
          source,
          active: false,
          checkedInAt: checkedIn ? startAt : null,
          checkedInBy: checkedIn ? owner : null,
          endedAt,
          createdAt: source === 'waitlist' ? startAt : new Date(startAt.getTime() - DAY_MS),
          updatedAt: endedAt,
        } },
        upsert: true,
        timestamps: false,
      } });
    }
  }

  const result = await Booking.bulkWrite(writes);
  return result.upsertedCount;
}
