import { Link } from 'react-router-dom';
import StatusTag from './StatusTag.jsx';
import { hourLabel, plural, relativeDateLabel } from '../lib/time.js';

const STRIP_LABEL = {
  available: 'available',
  released: 'just released',
  booked: 'booked',
  mine: 'your booking',
  past: 'past',
};

/** A table with chairs: one chair per seat, half on each side. */
function RoomIcon({ capacity }) {
  const perSide = Math.max(1, Math.min(5, Math.ceil(capacity / 2)));
  const xs = Array.from({ length: perSide }, (_, i) => 15 + (44 / (perSide + 1)) * (i + 1));
  return (
    <svg width="74" height="58" viewBox="0 0 74 58" fill="none" aria-hidden="true">
      <rect x="15" y="17" width="44" height="22" rx="4" fill="#fff" stroke="#7fb0cb" strokeWidth="2" />
      {xs.map((x) => (
        <g key={x} fill="#a9cde0">
          <circle cx={x} cy="9" r="5" />
          <circle cx={x} cy="48" r="5" />
        </g>
      ))}
    </svg>
  );
}

/** One room on Find Rooms: status at a glance, per-hour strip, and the next free hour (SPEC §12.4). */
export default function RoomCard({ room, date, today }) {
  const free = room.slots.filter((s) => s.state === 'available' || s.state === 'released').length;
  const released = room.slots.some((s) => s.state === 'released');
  const day = relativeDateLabel(date, today);

  let tag;
  if (room.availableNow) tag = <StatusTag variant="success" dot>Available now</StatusTag>;
  else if (room.nextAvailableHour !== null) tag = <StatusTag variant="info">Free from {hourLabel(room.nextAvailableHour)}</StatusTag>;
  else tag = <StatusTag variant="warning">Fully booked</StatusTag>;

  return (
    <article className="room-card">
      <div className="room-top">
        <RoomIcon capacity={room.capacity} />
        <div className="room-top-tag">{tag}</div>
        {released && (
          <div className="room-top-flag">
            <StatusTag kind="slot" status="released" />
          </div>
        )}
      </div>
      <div className="room-body">
        <h3>{room.name}</h3>
        <div className="meta">
          Floor {room.floor} · {room.capacity} seats
        </div>

        <div className="slot-strip" aria-hidden="true">
          {room.slots.map((s) => (
            <span key={s.hour} className={`strip-cell ${s.state}`} title={`${hourLabel(s.hour)}: ${STRIP_LABEL[s.state]}`} />
          ))}
        </div>
        <div className="strip-scale" aria-hidden="true">
          <span>{hourLabel(room.openHour)}</span>
          <span>{hourLabel(room.closeHour)}</span>
        </div>

        <div className="tags">
          {room.features.map((f) => (
            <span className="chip" key={f}>
              {f}
            </span>
          ))}
        </div>

        <div className="room-actions">
          <span className="meta">
            {room.nextAvailableHour !== null
              ? `${plural(free, 'free hour')} · next at ${hourLabel(room.nextAvailableHour)}`
              : `No free hours ${day === 'Today' || day === 'Tomorrow' ? day.toLowerCase() : `on ${day}`}`}
          </span>
          <Link
            className={`btn small${room.nextAvailableHour === null ? ' ghost' : ''}`}
            to={`/rooms/${room.id}?date=${date}`}
            aria-label={`View times for ${room.name}`}
          >
            View times
          </Link>
        </div>
      </div>
    </article>
  );
}
