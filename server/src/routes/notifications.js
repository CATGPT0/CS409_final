// /api/notifications (SPEC §11.5). The bell polls GET / every 30 s.
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Notification } from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';
import { ApiError } from '../utils/ApiError.js';
import { validate } from '../utils/validate.js';

const router = Router();
router.use(requireAuth);

const toDTO = (n) => ({
  id: n._id.toString(),
  type: n.type,
  title: n.title,
  body: n.body,
  link: n.link,
  read: n.read,
  createdAt: n.createdAt,
});

const listSchema = z.object({
  unread: z.enum(['true', 'false', '1', '0']).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

// GET /notifications?unread=true&limit=20 → { items, unreadCount }
router.get('/', async (req, res) => {
  const q = validate(listSchema, req.query);
  const filter = { user: req.user._id };
  if (q.unread === 'true' || q.unread === '1') filter.read = false;
  const [items, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(q.limit),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);
  res.json({ items: items.map(toDTO), unreadCount });
});

// POST /notifications/read-all → 204   (declared before /:id/read)
router.post('/read-all', async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { $set: { read: true } });
  res.status(204).end();
});

// POST /notifications/:id/read → { notification }
router.post('/:id/read', async (req, res) => {
  const { id } = req.params;
  const n = mongoose.isValidObjectId(id)
    ? await Notification.findOneAndUpdate({ _id: id, user: req.user._id }, { $set: { read: true } }, { returnDocument: 'after' })
    : null;
  if (!n) throw ApiError.notFound('We couldn’t find that notification.', 'NOTIFICATION_NOT_FOUND');
  res.json({ notification: toDTO(n) });
});

export default router;
