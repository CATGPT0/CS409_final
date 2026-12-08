// Per-hour slot states for rooms on a date (SPEC §11.2):
//   past       the hour is over, or too little of it is left to book (RULES.WALK_IN_MIN_REMAINING_MIN)
//   booked     another group holds an active booking (waitlistCount / onMyWaitlist for the waitlist UI),
//              or the hour was released and is held for a waitlist offer (`held: true`, `offeredToMe`)
//   mine       the viewer is the owner or a member of the active booking
//   released   free again because a booking for it was cancelled, no-show, or ended early
//   available  free
import { RULES } from '../config/rules.js';
import { Booking, WaitlistEntry } from '../models/index.js';
import { slotEnd, slotStart, todayStr } from '../utils/clock.js';

const MIN = 60 * 1000;
const FREE = new Set(['available', 'released']);

const sid = (x) => x.toString();

/**
 * @param {import('mongoose').Document[]} rooms
 * @param {string} date     'YYYY-MM-DD'
 * @param {import('mongoose').Types.ObjectId} viewerId
 * @param {Date} now
 * @returns {Promise<object[]>} room DTOs with availableNow, nextAvailableHour and slots
 */
export async function roomsWithSlots(rooms, date, viewerId, now) {
  if (rooms.length === 0) return [];
  const roomIds = rooms.map((r) => r._id);
  const viewer = sid(viewerId);

  const [bookings, waitCounts] = await Promise.all([
    Booking.find(
      {
        room: { $in: roomIds },
        date,
        $or: [{ active: true }, { status: { $in: ['cancelled', 'no_show'] } }, { releasedEarly: true }],
      },
      'room owner members hours active endedAt',
    ).lean(),
    WaitlistEntry.aggregate([
      { $match: { room: { $in: roomIds }, date, open: true } },
      {
        $group: {
          _id: { room: '$room', hour: '$hour' },
          count: { $sum: 1 },
          mine: { $max: { $eq: ['$user', viewerId] } },
          // An open (unexpired) offer holds the slot for that student (bookingRules #7b).
          held: {
            $max: { $and: [{ $eq: ['$status', 'offered'] }, { $gt: ['$offerExpiresAt', now] }] },
          },
          offeredToMe: {
            $max: {
              $and: [{ $eq: ['$status', 'offered'] }, { $gt: ['$offerExpiresAt', now] }, { $eq: ['$user', viewerId] }],
            },
          },
        },
      },
    ]),
  ]);

  // Index: roomId → hour → { active booking } / released flag
  const activeAt = new Map();
  const releasedAt = new Set();
  for (const b of bookings) {
    for (const h of b.hours) {
      const key = `${sid(b.room)}:${h}`;
      if (b.active) activeAt.set(key, b);
      // Ended early: only the hours after it ended were given back.
      else if (!b.endedAt || slotEnd(date, h) > b.endedAt) releasedAt.add(key);
    }
  }
  const waitAt = new Map(waitCounts.map((w) => [`${sid(w._id.room)}:${w._id.hour}`, w]));

  const isToday = date === todayStr();
  const nowMs = now.getTime();
  const bounds = new Map(); // hour → [startMs, endMs], shared by all rooms
  const boundsOf = (h) => {
    if (!bounds.has(h)) bounds.set(h, [slotStart(date, h).getTime(), slotEnd(date, h).getTime()]);
    return bounds.get(h);
  };

  return rooms.map((room) => {
    const roomId = sid(room._id);
    const slots = [];
    let availableNow = false;
    let nextAvailableHour = null;

    for (let h = room.openHour; h < room.closeHour; h += 1) {
      const key = `${roomId}:${h}`;
      const [start, end] = boundsOf(h);
      const booking = activeAt.get(key);
      const wait = waitAt.get(key);
      const slot = { hour: h };

      if (end <= nowMs) {
        slot.state = 'past';
      } else if (booking) {
        const mine = sid(booking.owner) === viewer || booking.members.some((m) => sid(m) === viewer);
        slot.state = mine ? 'mine' : 'booked';
        if (!mine) {
          slot.waitlistCount = wait?.count ?? 0;
          slot.onMyWaitlist = Boolean(wait?.mine);
        }
      } else if (wait?.held) {
        slot.state = 'booked';
        slot.held = true;
        slot.offeredToMe = Boolean(wait.offeredToMe);
        slot.waitlistCount = Math.max(0, wait.count - 1); // the offered student isn't "waiting"
        slot.onMyWaitlist = Boolean(wait.mine);
      } else if (start <= nowMs && end - nowMs <= RULES.WALK_IN_MIN_REMAINING_MIN * MIN) {
        slot.state = 'past';
      } else {
        slot.state = releasedAt.has(key) ? 'released' : 'available';
      }

      if (FREE.has(slot.state)) {
        if (nextAvailableHour === null) nextAvailableHour = h;
        if (isToday && start <= nowMs) availableNow = true;
      }
      slots.push(slot);
    }

    return { ...room.toDTO(), availableNow, nextAvailableHour, slots };
  });
}
