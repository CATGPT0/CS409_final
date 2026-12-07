// Status is never shown by colour alone: every tag has a text label (SPEC §12.3).
const MAPS = {
  booking: {
    reserved: ['Reserved', 'info'],
    confirmed: ['Confirmed', 'info'],
    checked_in: ['Checked in', 'success'],
    completed: ['Completed', 'neutral'],
    cancelled: ['Released', 'neutral'],
    no_show: ['No-show', 'danger'],
  },
  waitlist: {
    waiting: ['Waitlisted', 'warning'],
    offered: ['Offer open', 'success'],
    claimed: ['Claimed', 'success'],
    expired: ['Expired', 'neutral'],
    left: ['Left', 'neutral'],
  },
  slot: {
    available: ['Available', 'success'],
    released: ['Just released', 'success'],
    booked: ['Fully booked', 'warning'],
    mine: ['Your booking', 'info'],
    past: ['Past', 'neutral'],
  },
};

/**
 * <StatusTag status="checked_in" />                 → "Checked in" (green)
 * <StatusTag kind="waitlist" status="waiting" />    → "Waitlisted" (amber)
 * <StatusTag kind="slot" status="available" />      → "Available"
 * <StatusTag variant="warning">You are #2 in line</StatusTag>  (custom)
 */
export default function StatusTag({ status, kind = 'booking', variant, children, dot = false }) {
  const [label, tone] = MAPS[kind]?.[status] ?? [status, 'neutral'];
  return (
    <span className={`tag ${variant ?? tone}`}>
      {dot && <span className="tag-dot" aria-hidden="true" />}
      {children ?? label}
    </span>
  );
}

export const STATUS_LABELS = MAPS;
