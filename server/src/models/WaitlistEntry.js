import mongoose from 'mongoose';
import { now } from '../utils/clock.js';

const { ObjectId } = mongoose.Schema.Types;

export const WAITLIST_STATUSES = ['waiting', 'offered', 'claimed', 'expired', 'left'];
/** `open: true` iff status is one of these (SPEC §3.4). */
export const OPEN_WAITLIST_STATUSES = ['waiting', 'offered'];

const waitlistEntrySchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    room: { type: ObjectId, ref: 'Room', required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    hour: { type: Number, required: true, min: 0, max: 23 },
    // The slot's bounds (from date + hour), stored so the sweep can query them directly.
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    status: { type: String, enum: WAITLIST_STATUSES, default: 'waiting' },
    open: { type: Boolean, default: true },
    offeredAt: { type: Date, default: null },
    offerExpiresAt: { type: Date, default: null },
  },
  // createdAt = queue order (FIFO). Timestamps follow the demo clock, like every other time in the app.
  { timestamps: { currentTime: () => now() } },
);

// NOTE: findOneAndUpdate / updateOne skip this hook: set `open` yourself in those updates.
waitlistEntrySchema.pre('validate', function syncOpen() {
  this.open = OPEN_WAITLIST_STATUSES.includes(this.status);
});

// FIFO queue lookup per slot.
waitlistEntrySchema.index({ room: 1, date: 1, hour: 1, status: 1, createdAt: 1 });
// One open entry per user per slot. Uses a boolean instead of $in (partial filters with $in need MongoDB ≥ 6).
waitlistEntrySchema.index(
  { user: 1, room: 1, date: 1, hour: 1 },
  { unique: true, partialFilterExpression: { open: true }, name: 'uniq_open_user_slot' },
);
// At most one open offer per slot: two overlapping sweeps can't offer the same hour to two people.
waitlistEntrySchema.index(
  { room: 1, date: 1, hour: 1 },
  { unique: true, partialFilterExpression: { status: 'offered' }, name: 'uniq_offer_per_slot' },
);
// Sweep: offer expiry; stale and catch-up entries.
waitlistEntrySchema.index({ status: 1, offerExpiresAt: 1 });
waitlistEntrySchema.index({ status: 1, endAt: 1 });
// "My waitlist" page.
waitlistEntrySchema.index({ user: 1, open: 1, createdAt: -1 });

export const WaitlistEntry =
  mongoose.models.WaitlistEntry || mongoose.model('WaitlistEntry', waitlistEntrySchema);
