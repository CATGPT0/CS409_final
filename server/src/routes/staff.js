// /api/staff (SPEC §11.6). Staff only. T3.1 adds stats, rooms, rotate-code and QR here.
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { ApiError } from '../utils/ApiError.js';
import { validate } from '../utils/validate.js';
import { resetDemoClock, shiftDemoClock } from '../services/demoClock.js';

const router = Router();
router.use(requireAuth, requireRole('staff'));

const demoClockSchema = z.union([
  z.object({ reset: z.literal(true) }),
  z.object({
    addMinutes: z
      .number({ error: 'Choose how many minutes to move the clock forward.' })
      .int('Use whole minutes.')
      .min(1, 'The demo clock only moves forward. Use Reset to go back to real time.')
      .max(24 * 60, 'Move at most one day at a time.'),
  }),
]);

// POST /staff/demo-clock { addMinutes } | { reset: true } → { demoMode, now, offsetMs, sweep }
router.post('/demo-clock', async (req, res) => {
  if (!env.DEMO_MODE) throw ApiError.notFound('The demo clock is off.', 'DEMO_MODE_OFF');
  const body = validate(demoClockSchema, req.body);
  res.json(body.reset ? await resetDemoClock() : await shiftDemoClock(body.addMinutes));
});

export default router;
