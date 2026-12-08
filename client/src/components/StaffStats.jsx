import { useEffect, useState } from 'react';
import { getStaffStats } from '../api/staff.js';
import { CLOCK_CHANGED } from '../lib/serverClock.js';
import { addDays, hourLabel, libraryToday } from '../lib/time.js';
import Banner from './Banner.jsx';
import EmptyState from './EmptyState.jsx';
import { PageLoading } from './Spinner.jsx';
import StatusTag from './StatusTag.jsx';

const formatPercent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
const formatHours = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const percent = (value) => value === null ? '—' : formatPercent.format(value);

function StatsSummary({ stats }) {
  const used = stats.usedHours > 0 && stats.usedHours < 0.1 ? '<0.1' : formatHours.format(stats.usedHours);
  const bookable = formatHours.format(stats.bookableHours);
  return (
    <>
      <dl className="staff-stats-summary">
        <div className="panel stat"><dt>Bookings</dt><dd>{stats.totals.bookings}</dd></div>
        <div className="panel stat"><dt>Checked in</dt><dd>{stats.totals.checkedIn}</dd></div>
        <div className="panel stat"><dt>No-shows</dt><dd>{stats.totals.noShows}</dd></div>
        <div className="panel stat"><dt>Cancelled</dt><dd>{stats.totals.cancelled}</dd></div>
        <div className="panel stat"><dt>Waitlist claims</dt><dd>{stats.totals.waitlistClaims}</dd></div>
        <div className="panel stat"><dt>No-show rate</dt><dd>{percent(stats.noShowRate)}</dd></div>
        <div className="panel stat">
          <dt>Room usage</dt>
          <dd aria-describedby="staff-usage-note">{percent(stats.utilizationRate)}</dd>
        </div>
      </dl>
      <p className="note staff-usage-note" id="staff-usage-note">
        <strong>Room usage</strong> · Time used after check-in ÷ bookable time.
        {' '}{stats.utilizationRate === null ? 'No bookable hours in this range.' : `${used} of ${bookable} hours used across all active rooms.`}
      </p>
    </>
  );
}

function BookingsByHour({ hours }) {
  const peak = Math.max(1, ...hours.map((slot) => slot.bookings));
  const countWidth = `${Math.max(3, String(peak).length)}ch`;

  return (
    <section className="panel" aria-labelledby="staff-stats-hours">
      <h3 id="staff-stats-hours">Bookings by hour</h3>
      <p id="staff-stats-hours-note" className="note staff-hour-note">
        No-shows are included in the booking total.
      </p>
      <div className="staff-stats-table">
        <table
          className="staff-hour-table"
          aria-labelledby="staff-stats-hours"
          aria-describedby="staff-stats-hours-note"
          style={{ '--hour-count-width': countWidth }}
        >
          <thead>
            <tr>
              <th scope="col">Hour</th>
              <th scope="col" className="staff-hour-bookings-heading">Total bookings</th>
              <th scope="col" className="staff-hour-no-shows">No-shows</th>
            </tr>
          </thead>
          <tbody>
            {hours.map(({ hour, bookings, noShows }) => (
              <tr key={hour}>
                <th scope="row">{hourLabel(hour)}</th>
                <td>
                  <div className="staff-hour-bookings">
                    <span className="staff-hour-track" aria-hidden="true">
                      <span className="staff-hour-bar" style={{ width: `${100 * bookings / peak}%` }} />
                    </span>
                    <span className="staff-hour-count">{bookings}</span>
                  </div>
                </td>
                <td className="staff-hour-no-shows">
                  <StatusTag variant={noShows > 0 ? 'warning' : 'neutral'}>{noShows} missed</StatusTag>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function StaffStats() {
  const [draft, setDraft] = useState(null);
  const [query, setQuery] = useState(null);
  const [result, setResult] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getStaffStats(query, { signal: controller.signal })
      .then((stats) => {
        if (!controller.signal.aborted) setResult({ stats });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ error });
      });
    return () => controller.abort();
  }, [query, reloadKey]);

  useEffect(() => {
    const refresh = () => setReloadKey((key) => key + 1);
    window.addEventListener(CLOCK_CHANGED, refresh);
    return () => window.removeEventListener(CLOCK_CHANGED, refresh);
  }, []);

  const stats = result?.stats;
  const today = libraryToday();
  const dates = draft ?? stats ?? { from: addDays(today, -29), to: today };

  function changeDate(key, value) {
    setDraft({ from: dates.from, to: dates.to, [key]: value });
  }

  function applyDates(event) {
    event.preventDefault();
    const range = { from: dates.from, to: dates.to };
    setDraft(range);
    setResult(null);
    setQuery(range);
  }

  function retry() {
    setResult(null);
    setReloadKey((key) => key + 1);
  }

  return (
    <section aria-labelledby="staff-stats-heading">
      <div className="section-head">
        <h2 id="staff-stats-heading">Statistics</h2>
      </div>
      <form className="panel staff-stats-filter" onSubmit={applyDates}>
        <div className="field">
          <label htmlFor="staff-stats-from">From date</label>
          <input id="staff-stats-from" type="date" required value={dates.from} max={dates.to || undefined}
            onChange={(event) => changeDate('from', event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="staff-stats-to">To date</label>
          <input id="staff-stats-to" type="date" required value={dates.to} min={dates.from || undefined}
            onChange={(event) => changeDate('to', event.target.value)} />
        </div>
        <button className="btn" type="submit">Apply dates</button>
      </form>

      {!result ? (
        <PageLoading label="Loading statistics…" />
      ) : result.error ? (
        <Banner variant="danger" title="Couldn’t load statistics"
          action={<button type="button" className="btn small" onClick={retry}>Try again</button>}>
          {result.error.message}
        </Banner>
      ) : (
        <div className="stack staff-stats-results">
          <StatsSummary stats={stats} />
          {stats.totals.bookings === 0 ? (
            <EmptyState title="No bookings in this date range" />
          ) : (
            <>
              <section className="panel" aria-labelledby="staff-stats-rooms">
                <h3 id="staff-stats-rooms">By room</h3>
                <div className="staff-stats-table" tabIndex={0} role="region" aria-labelledby="staff-stats-rooms">
                  <table aria-labelledby="staff-stats-rooms">
                    <thead>
                      <tr><th scope="col">Room</th><th scope="col">Bookings</th><th scope="col">No-show rate</th><th scope="col" aria-describedby="staff-usage-note">Room usage</th></tr>
                    </thead>
                    <tbody>
                      {stats.byRoom.map((room) => (
                        <tr key={room.id}>
                          <th scope="row">{room.room}</th><td>{room.bookings}</td>
                          <td>{percent(room.noShowRate)}</td>
                          <td>{percent(room.utilization)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              {stats.byHour.length > 0 && <BookingsByHour hours={stats.byHour} />}
            </>
          )}
        </div>
      )}
    </section>
  );
}
