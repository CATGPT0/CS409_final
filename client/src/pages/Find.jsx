import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listRooms } from '../api/rooms.js';
import { Banner, EmptyState, SkeletonCards } from '../components';
import RoomCard from '../components/RoomCard.jsx';
import { addDays, dateRange, libraryToday, relativeDateLabel, dateLabel } from '../lib/time.js';
import { CLOCK_CHANGED } from '../lib/serverClock.js';

const FEATURES = ['Whiteboard', 'Display', 'Power outlets'];
const FLOORS = [2, 3, 4];
const ADVANCE_DAYS = 14;

/** Filters live in the URL (?date=&floor=&cap=&f=Whiteboard,Display&now=1) so Back and sharing work. */
function useFilters() {
  const [params, setParams] = useSearchParams();
  const filters = {
    date: params.get('date') || '',
    floor: params.get('floor') || '',
    cap: params.get('cap') || '',
    features: (params.get('f') || '').split(',').filter((f) => FEATURES.includes(f)),
    now: params.get('now') === '1',
  };
  const update = (patch) => {
    const next = { ...filters, ...patch };
    const p = new URLSearchParams();
    if (next.date) p.set('date', next.date);
    if (next.floor) p.set('floor', next.floor);
    if (next.cap) p.set('cap', next.cap);
    if (next.features.length) p.set('f', next.features.join(','));
    if (next.now) p.set('now', '1');
    setParams(p, { replace: true });
  };
  return [filters, update];
}

export default function Find() {
  const [filters, update] = useFilters();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const today = data?.today ?? libraryToday();
  const date = filters.date || today;
  const isToday = date === today;
  const onlyNow = filters.now && isToday;
  const featureKey = filters.features.join(',');

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    listRooms(
      {
        date: filters.date || undefined,
        floor: filters.floor || undefined,
        minCapacity: filters.cap || undefined,
        features: featureKey || undefined,
        availableNow: onlyNow || undefined,
      },
      { signal: ctrl.signal },
    )
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(err);
        setLoading(false);
      });
    return () => ctrl.abort();
  }, [filters.date, filters.floor, filters.cap, featureKey, onlyNow, reloadKey]);

  useEffect(() => {
    const onClock = () => setReloadKey((k) => k + 1);
    window.addEventListener(CLOCK_CHANGED, onClock);
    return () => window.removeEventListener(CLOCK_CHANGED, onClock);
  }, []);

  const dates = useMemo(() => dateRange(today, data?.maxDate ?? addDays(today, ADVANCE_DAYS)), [today, data?.maxDate]);
  const rooms = data?.rooms ?? [];
  const stats = useMemo(
    () => ({
      availableNow: rooms.filter((r) => r.availableNow).length,
      freeHours: rooms.reduce((n, r) => n + r.slots.filter((s) => s.state === 'available' || s.state === 'released').length, 0),
      released: rooms.reduce((n, r) => n + r.slots.filter((s) => s.state === 'released').length, 0),
    }),
    [rooms],
  );

  const hasFilters = filters.floor || filters.cap || filters.features.length || filters.now;
  const clearFilters = () => update({ floor: '', cap: '', features: [], now: false });
  const toggleFeature = (f) =>
    update({ features: filters.features.includes(f) ? filters.features.filter((x) => x !== f) : [...filters.features, f] });

  return (
    <>
      <div className="eyebrow">Grainger Engineering Library</div>
      <h1>Find your next study room</h1>
      <p className="lead">Pick a day, see every room’s hours at a glance, and book up to two hours.</p>

      <section className="panel filters" aria-label="Filter rooms">
        <div className="filter-grid">
          <div className="field">
            <label htmlFor="f-date">Date</label>
            <select id="f-date" value={date} onChange={(e) => update({ date: e.target.value === today ? '' : e.target.value })}>
              {dates.map((d) => (
                <option key={d} value={d}>
                  {d === today || d === addDays(today, 1) ? `${relativeDateLabel(d, today)} · ${dateLabel(d)}` : dateLabel(d)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-floor">Floor</label>
            <select id="f-floor" value={filters.floor} onChange={(e) => update({ floor: e.target.value })}>
              <option value="">All floors</option>
              {FLOORS.map((f) => (
                <option key={f} value={f}>
                  Floor {f}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-cap">Capacity</label>
            <select id="f-cap" value={filters.cap} onChange={(e) => update({ cap: e.target.value })}>
              <option value="">Any capacity</option>
              <option value="4">4+ seats</option>
              <option value="8">8+ seats</option>
            </select>
          </div>
          <div className="field">
            <span className="label" id="f-now-label">
              Right now
            </span>
            <label className={`switch${!isToday ? ' disabled' : ''}`}>
              <input
                type="checkbox"
                role="switch"
                checked={onlyNow}
                disabled={!isToday}
                aria-labelledby="f-now-label f-now-text"
                onChange={(e) => update({ now: e.target.checked })}
              />
              <span className="switch-track" aria-hidden="true" />
              <span id="f-now-text">{isToday ? 'Available now only' : 'Only for today'}</span>
            </label>
          </div>
        </div>

        <fieldset className="feature-filter">
          <legend>Equipment</legend>
          <div className="actions">
            {FEATURES.map((f) => (
              <label key={f} className={`check-chip${filters.features.includes(f) ? ' on' : ''}`}>
                <input type="checkbox" checked={filters.features.includes(f)} onChange={() => toggleFeature(f)} />
                <span aria-hidden="true">{filters.features.includes(f) ? '✓' : '+'}</span>
                {f}
              </label>
            ))}
            {hasFilters ? (
              <button type="button" className="btn link" onClick={clearFilters}>
                Clear filters
              </button>
            ) : null}
          </div>
        </fieldset>
      </section>

      {!error && (
        <div className="stats" aria-live="polite">
          <div className="stat">
            <strong>{loading && !data ? '–' : rooms.length}</strong>
            <span className="meta">{rooms.length === 1 ? 'Room matches' : 'Rooms match'}</span>
          </div>
          <div className="stat">
            <strong>{loading && !data ? '–' : isToday ? stats.availableNow : stats.freeHours}</strong>
            <span className="meta">{isToday ? 'Free right now' : `Free hours on ${dateLabel(date)}`}</span>
          </div>
          <div className="stat">
            <strong>{loading && !data ? '–' : stats.released}</strong>
            <span className="meta">Just-released hours</span>
          </div>
        </div>
      )}

      <div className="section-head">
        <h2>{isToday ? 'Rooms today' : `Rooms on ${dateLabel(date)}`}</h2>
        {!loading && !error && <span className="meta">{rooms.length} results</span>}
      </div>

      {error ? (
        <Banner
          variant="danger"
          title="Couldn’t load rooms"
          action={
            <button type="button" className="btn small" onClick={() => setReloadKey((k) => k + 1)}>
              Try again
            </button>
          }
        >
          {error.message}
        </Banner>
      ) : loading && !data ? (
        <SkeletonCards count={6} />
      ) : rooms.length === 0 ? (
        <EmptyState
          title={onlyNow ? 'No rooms are free right now' : 'No rooms match these filters'}
          action={
            <div className="actions" style={{ justifyContent: 'center' }}>
              {onlyNow && (
                <button type="button" className="btn" onClick={() => update({ now: false })}>
                  Show later hours
                </button>
              )}
              {hasFilters && (
                <button type="button" className="btn ghost" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
            </div>
          }
        >
          {onlyNow ? 'Rooms free later today are still bookable.' : 'Try another day or fewer equipment filters.'}
        </EmptyState>
      ) : (
        <div className={`cards${loading ? ' is-refreshing' : ''}`} aria-busy={loading}>
          {rooms.map((r) => (
            <RoomCard key={r.id} room={r} date={date} today={today} />
          ))}
        </div>
      )}

      <p className="legend" aria-hidden="true">
        <span className="strip-cell available" /> Free <span className="strip-cell released" /> Just released{' '}
        <span className="strip-cell booked" /> Booked <span className="strip-cell mine" /> Yours{' '}
        <span className="strip-cell past" /> Past
      </p>
    </>
  );
}
