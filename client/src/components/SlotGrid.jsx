import { hourLabel, hoursRangeLabel } from '../lib/time.js';

const STATE_TEXT = {
  available: 'Available',
  released: 'Just released',
  booked: 'Booked',
  mine: 'Your booking',
  past: 'Past',
};

export const isFree = (slot) => slot.state === 'available' || slot.state === 'released';

/** Text for a booked slot when the waitlist is offered on it. */
function bookedText(slot) {
  if (slot.offeredToMe) return 'Held for you · Claim';
  if (slot.onMyWaitlist) return 'On your waitlist';
  if (slot.held) return 'Held · Join waitlist';
  return slot.waitlistCount ? `Booked · ${slot.waitlistCount} waiting` : 'Booked · Join waitlist';
}

/**
 * Next selection after clicking `hour` (SPEC §12.4 error prevention): at most `max` back-to-back hours.
 * Clicking a selected hour removes it; an adjacent hour extends; anything else starts over.
 */
export function nextSelection(selected, hour, max = 2) {
  if (selected.includes(hour)) return selected.filter((h) => h !== hour);
  if (selected.length > 0 && selected.length < max) {
    const lo = Math.min(...selected);
    const hi = Math.max(...selected);
    if (hour === lo - 1 || hour === hi + 1) return [...selected, hour].sort((a, b) => a - b);
  }
  return [hour];
}

/**
 * Hour-by-hour grid for one room and date. Only free hours can be picked.
 * With `onBookedClick(slot)`, booked hours are buttons too (join the waitlist, or go to it).
 * `renderExtra(slot)` can add content under a slot.
 */
export default function SlotGrid({ slots, selected, onToggle, onBookedClick, disabled = false, renderExtra }) {
  return (
    <div className="slot-grid" role="group" aria-label="Hours">
      {slots.map((slot) => {
        const free = isFree(slot);
        const waitable = slot.state === 'booked' && Boolean(onBookedClick);
        const isSelected = selected.includes(slot.hour);
        const stateText = waitable ? bookedText(slot) : STATE_TEXT[slot.state];
        return (
          <button
            key={slot.hour}
            type="button"
            className={`slot ${slot.state}${isSelected ? ' selected' : ''}${waitable ? ' waitable' : ''}${slot.offeredToMe ? ' offered' : ''}`}
            aria-pressed={free ? isSelected : undefined}
            disabled={!(free || waitable) || disabled}
            onClick={() => (free ? onToggle(slot.hour) : onBookedClick(slot))}
            aria-label={`${hoursRangeLabel([slot.hour])}, ${isSelected ? 'selected' : stateText}`}
          >
            <span className="slot-time">
              {hourLabel(slot.hour)}
              <span className="slot-to"> – {hourLabel(slot.hour + 1)}</span>
            </span>
            <span className="slot-state">{isSelected ? '✓ Selected' : stateText}</span>
            {renderExtra?.(slot)}
          </button>
        );
      })}
    </div>
  );
}
