// GET /api/time (SPEC §10, §11.6): the server's current time, shifted when the demo clock is ahead.
// Public: it reveals only the time. 404 unless DEMO_MODE=true, so the client knows there's no demo clock.
import { Router } from 'express';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { timeInfo } from '../services/demoClock.js';

const router = Router();

router.get('/time', (_req, res) => {
  if (!env.DEMO_MODE) throw ApiError.notFound('The demo clock is off.', 'DEMO_MODE_OFF');
  res.json(timeInfo());
});

export default router;
