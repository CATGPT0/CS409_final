// In-app notifications + email (SPEC §9). Every event writes a `notifications` document first, so the
// bell always has it; the email is sent in the background and never delays the request or the sweep.
import { Notification, User } from '../models/index.js';
import { sendMailToUser } from './mailer.js';

const USER_FIELDS = 'email name netid isDemo';

/**
 * Notifies each user in `userIds`.
 *
 * `build(user)` returns the notification for that user (so emails can greet them by name):
 *   { type, title, body?, link?, booking?, waitlistEntry?, email?: { subject, html, text } }
 * Return null to skip a user. Without `email`, only the in-app notification is created.
 *
 * Resolves once the notifications are stored. Never rejects: a notification must not undo the
 * action that caused it.
 *
 * @param {Array<import('mongoose').Types.ObjectId|string>} userIds
 * @param {(user: import('mongoose').Document) => object|null} build
 */
export async function notifyUsers(userIds, build) {
  try {
    const ids = [...new Set(userIds.filter(Boolean).map(String))];
    if (ids.length === 0) return;
    const users = await User.find({ _id: { $in: ids } }, USER_FIELDS);

    const items = [];
    for (const user of users) {
      const n = build(user);
      if (n) items.push({ user, n });
    }
    if (items.length === 0) return;

    const docs = await Notification.insertMany(
      items.map(({ user, n }) => ({
        user: user._id,
        type: n.type,
        title: n.title,
        body: n.body ?? '',
        link: n.link ?? null,
        booking: n.booking ?? null,
        waitlistEntry: n.waitlistEntry ?? null,
      })),
    );

    items.forEach(({ user, n }, i) => {
      if (!n.email) return;
      sendMailToUser(user, n.email)
        .then(({ ok }) => ok && Notification.updateOne({ _id: docs[i]._id }, { $set: { emailed: true } }))
        .catch((err) => console.error(`[notify] email bookkeeping failed: ${err.message}`));
    });
  } catch (err) {
    console.error(`[notify] failed: ${err.message}`);
  }
}

/** Notifies one user. */
export function notifyUser(userId, build) {
  return notifyUsers([userId], build);
}

/** Owner and members of a booking, as ids. */
export function bookingPeople(booking) {
  const id = (ref) => (ref?._id ?? ref)?.toString();
  return [id(booking.owner), ...(booking.members ?? []).map(id)].filter(Boolean);
}
