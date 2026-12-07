import { Router } from 'express';
import { dbStatus } from '../db.js';

const router = Router();

// Used by Render's health check. 503 when the database is unreachable.
router.get('/health', (_req, res) => {
  const db = dbStatus();
  res.status(db === 'up' ? 200 : 503).json({ ok: db === 'up', db });
});

export default router;
