// Booking rule constants (SPEC §4). Change behaviour here, not in services.
export const RULES = {
  ADVANCE_DAYS: 14,
  MAX_HOURS_PER_DAY: 2,
  MAX_BOOKINGS_PER_WEEK: 2, // week = Mon 00:00 – Sun 24:00, Chicago
  CHECKIN_OPENS_MIN_BEFORE: 5,
  CHECKIN_GRACE_MIN: 10,
  // The hour already in progress can still be booked ("walk-in") while this much of it is left.
  // Its check-in deadline is then booking time + CHECKIN_GRACE_MIN, like a waitlist claim.
  WALK_IN_MIN_REMAINING_MIN: 20,
  REMINDER_MIN_BEFORE: 30,
  OFFER_WINDOW_MIN: 5,
  OFFER_MIN_REMAINING_MIN: 20, // don't offer a slot with < 20 min left
  NO_SHOW_HOLD_THRESHOLD: 3, // no-shows in the last 30 days
  NO_SHOW_HOLD_DAYS: 7,
  PEAK_HOURS: [14, 15, 16, 17, 18, 19, 20, 21],
};
