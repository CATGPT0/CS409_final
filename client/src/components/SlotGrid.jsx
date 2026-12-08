import { hourLabel, hoursRangeLabel } from '../lib/time.js';

const STATE_TEXT = {
  available: 'Available',
  released: 'Just released',
  booked: 'Booked',
  mine: 'Your booking',
  past: 'Past',
};

export const isFree = (slot) => slot.state === 'available' || slot.state === 'released';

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
 * `renderExtra(slot)` can add content under a slot (e.g. a waitlist count).
 */
export default function SlotGrid({ slots, selected, onToggle, disabled = false, renderExtra }) {
  return (
    <div className="slot-grid" role="group" aria-label="Hours">
      {slots.map((slot) => {
        const free = isFree(slot);
        const isSelected = selected.includes(slot.hour);
        return (
          <button
            key={slot.hour}
            type="button"
            className={`slot ${slot.state}${isSelected ? ' selected' : ''}`}
            aria-pressed={free ? isSelected : undefined}
            disabled={!free || disabled}
            onClick={() => onToggle(slot.hour)}
            aria-label={`${hoursRangeLabel([slot.hour])}, ${isSelected ? 'selected' : STATE_TEXT[slot.state]}`}
          >
            <span className="slot-time">
              {hourLabel(slot.hour)}
              <span className="slot-to"> – {hourLabel(slot.hour + 1)}</span>
            </span>
            <span className="slot-state">{isSelected ? '✓ Selected' : STATE_TEXT[slot.state]}</span>
            {renderExtra?.(slot)}
          </button>
        );
      })}
    </div>
  );
}
