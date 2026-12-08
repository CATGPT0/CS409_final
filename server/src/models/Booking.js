import mongoose from 'mongoose';
import { now } from '../utils/clock.js';

const { ObjectId } = mongoose.Schema.Types;

export const BOOKING_STATUSES = ['reserved', 'confirmed', 'checked_in', 'completed', 'cancelled', 'no_show'];
/** `active: true` iff status is one of these (SPEC §3.3). */
export const ACTIVE_BOOKING_STATUSES = ['reserved', 'confirmed', 'checked_in'];
export const isActiveStatus = (status) => ACTIVE_BOOKING_STATUSES.includes(status);

const bookingSchema = new mongoose.Schema(
  {
    room: { type: ObjectId, ref: 'Room', required: true },
    owner: { type: ObjectId, ref: 'User', required: true },
    members: { type: [{ type: ObjectId, ref: 'User' }], default: [] },
    invitedNetids: { type: [String], default: [] },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // library-local date
    hours: {
      type: [Number],
      required: true,
      validate: {
        // 1 or 2 consecutive whole hours (SPEC §4 check #2 repeats this with a friendlier error)
        validator: (h) =>
          Array.isArray(h) &&
          h.length >= 1 &&
          h.length <= 2 &&
          h.every((x) => Number.isInteger(x) && x >= 0 && x <= 23) &&
          (h.length === 1 || h[1] === h[0] + 1),
        message: 'hours must be 1 or 2 consecutive hours.',
      },
    },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    checkinDeadline: { type: Date, required: true },
    status: { type: String, enum: BOOKING_STATUSES, default: 'reserved' },
    active: { type: Boolean, default: true },
    source: { type: String, enum: ['direct', 'waitlist'], default: 'direct' },
    reminderSentAt: { type: Date, default: null },
    confirmedAt: { type: Date, default: null },
    checkedInAt: { type: Date, default: null },
    checkedInBy: { type: ObjectId, ref: 'User', default: null },
    endedAt: { type: Date, default: null },
    releasedEarly: { type: Boolean, default: false },
  },
  // createdAt follows the demo clock: the sweep compares it with startAt to spot walk-ins.
  { timestamps: { currentTime: () => now() } },
);

// Keep `active` in step with `status` on save().
// NOTE: findOneAndUpdate / updateOne skip this hook: set `active` yourself in those updates.
bookingSchema.pre('validate', function syncActive() {
  this.active = isActiveStatus(this.status);
});

// ---- Indexes (SPEC §3.3) ----

// Double-booking guard. `hours` is an array, so this is a multikey unique index:
// no two ACTIVE bookings can share any (room, date, hour). A clash throws E11000 → 409 SLOT_TAKEN.
// Setting active:false (cancel / no-show / completed) removes the keys and frees the slot.
bookingSchema.index(
  { room: 1, date: 1, hours: 1 },
  { unique: true, partialFilterExpression: { active: true }, name: 'uniq_active_room_date_hour' },
);
bookingSchema.index({ owner: 1, startAt: -1 });
bookingSchema.index({ members: 1, startAt: -1 });
bookingSchema.index({ status: 1, checkinDeadline: 1 }); // sweep: no-show release
bookingSchema.index({ status: 1, startAt: 1 }); // sweep: reminders
bookingSchema.index({ room: 1, date: 1, status: 1 }); // room availability / "released" slots

export const Booking = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
