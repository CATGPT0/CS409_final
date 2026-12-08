import mongoose from 'mongoose';
import { now } from '../utils/clock.js';

const { ObjectId } = mongoose.Schema.Types;

export const NOTIFICATION_TYPES = [
  'verify',
  'booking_created',
  'invited',
  'reminder',
  'offer',
  'offer_expired',
  'released_no_show',
  'cancelled',
  'hold',
];

const notificationSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    link: { type: String, default: null }, // in-app path, e.g. '/bookings' or '/waitlist'
    booking: { type: ObjectId, ref: 'Booking', default: null },
    waitlistEntry: { type: ObjectId, ref: 'WaitlistEntry', default: null },
    read: { type: Boolean, default: false },
    emailed: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false, currentTime: () => now() } },
);

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, read: 1 });
// Auto-delete after 30 days.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const Notification =
  mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
