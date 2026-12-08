import { Booking, Room } from '../models/index.js';
import { now } from '../utils/clock.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const roomProjection = 'name active openHour closeHour';
const emptyCounts = { bookings: 0, checkedIn: 0, noShows: 0, cancelled: 0, waitlistClaims: 0 };

function ratio(count, total) {
  return total > 0 ? count / total : null;
}

export async function getStaffStats({ from, to }) {
  const asOf = now();
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  const [facets, rooms] = await Promise.all([
    Booking.aggregate([
      { $match: { date: { $gte: from, $lte: to } } },
      { $project: {
        room: 1,
        hours: 1,
        noShow: { $eq: ['$status', 'no_show'] },
        cancelled: { $eq: ['$status', 'cancelled'] },
        waitlistClaim: { $eq: ['$source', 'waitlist'] },
        checkedIn: { $or: [
          { $ne: [{ $ifNull: ['$checkedInAt', null] }, null] },
          { $in: ['$status', ['checked_in', 'completed']] },
        ] },
        // Count actual use inside the reserved interval, including early releases.
        useMs: { $max: [0, { $subtract: [
          { $min: ['$endAt', { $ifNull: ['$endedAt', '$endAt'] }, asOf] },
          { $max: ['$startAt', { $ifNull: ['$checkedInAt', '$startAt'] }] },
        ] }] },
      } },
      { $facet: {
        totals: [{ $group: {
          _id: null,
          bookings: { $sum: 1 },
          checkedIn: { $sum: { $cond: ['$checkedIn', 1, 0] } },
          noShows: { $sum: { $cond: ['$noShow', 1, 0] } },
          cancelled: { $sum: { $cond: ['$cancelled', 1, 0] } },
          waitlistClaims: { $sum: { $cond: ['$waitlistClaim', 1, 0] } },
        } }],
        byRoom: [{ $group: {
          _id: '$room',
          bookings: { $sum: 1 },
          checkedIn: { $sum: { $cond: ['$checkedIn', 1, 0] } },
          noShows: { $sum: { $cond: ['$noShow', 1, 0] } },
          usedMs: { $sum: { $cond: ['$checkedIn', '$useMs', 0] } },
        } }],
        byHour: [
          { $unwind: '$hours' },
          { $group: { _id: '$hours', bookings: { $sum: 1 }, noShows: { $sum: { $cond: ['$noShow', 1, 0] } } } },
          { $sort: { _id: 1 } },
        ],
      } },
    ]),
    Room.find({}, roomProjection).sort({ floor: 1, name: 1 }).lean(),
  ]);

  const [stats] = facets;
  const { _id, ...totals } = stats.totals[0] ?? emptyCounts;
  const roomStats = new Map(stats.byRoom.map((room) => [String(room._id), room]));
  let availableMs = 0;
  let usedMs = 0;
  const byRoom = rooms.map((room) => {
    const id = String(room._id);
    const usage = roomStats.get(id);
    const bookableMs = room.active ? Math.max(0, room.closeHour - room.openHour) * HOUR_MS * days : 0;
    const roomUsedMs = usage?.usedMs ?? 0;
    if (bookableMs > 0) {
      availableMs += bookableMs;
      usedMs += roomUsedMs;
    }
    return {
      id,
      room: room.name,
      bookings: usage?.bookings ?? 0,
      noShowRate: usage ? ratio(usage.noShows, usage.checkedIn + usage.noShows) : null,
      utilization: ratio(roomUsedMs, bookableMs),
      usedHours: roomUsedMs / HOUR_MS,
      bookableHours: bookableMs / HOUR_MS,
    };
  });

  return {
    from,
    to,
    totals,
    noShowRate: ratio(totals.noShows, totals.checkedIn + totals.noShows),
    utilizationRate: ratio(usedMs, availableMs),
    usedHours: usedMs / HOUR_MS,
    bookableHours: availableMs / HOUR_MS,
    byRoom,
    byHour: stats.byHour.map(({ _id: hour, bookings, noShows }) => ({ hour, bookings, noShows })),
  };
}
