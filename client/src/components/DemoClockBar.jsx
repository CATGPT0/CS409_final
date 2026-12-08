import { useCallback, useEffect, useRef, useState } from 'react';
import { getServerTime, moveDemoClock } from '../api/time.js';
import { useToast } from '../context/ToastContext.jsx';
import { CLOCK_CHANGED, serverNow, setServerOffset } from '../lib/serverClock.js';
import { plural, timeLabel } from '../lib/time.js';
import Banner from './Banner.jsx';
import { refreshNotifications } from './NotificationBell.jsx';

const POLL_MS = 30_000;
const STEPS = [5, 10, 30]; // 10: check-in grace; 5: offer window; 30: reminder lead time (SPEC §4)

function aheadLabel(ms) {
  const min = Math.round(ms / 60_000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
}

/** "1 booking released as a no-show, 1 offer expired" from the sweep counts. */
function sweepSummary(s = {}) {
  const parts = [];
  if (s.noShows) parts.push(`${plural(s.noShows, 'booking')} released as no-show`);
  if (s.offersExpired) parts.push(`${plural(s.offersExpired, 'offer')} expired`);
  if (s.catchUpOffers) parts.push(`${plural(s.catchUpOffers, 'offer')} sent`);
  if (s.reminders) parts.push(`${plural(s.reminders, 'reminder')} sent`);
  if (s.completed) parts.push(`${plural(s.completed, 'booking')} completed`);
  return parts.length ? `${parts.join(', ')}.` : 'Nothing was due yet.';
}

/**
 * Demo clock strip (SPEC §10), shown only when the server runs with DEMO_MODE=true.
 * Everyone sees it while the clock is ahead, so nobody mistakes the shifted time for real time.
 * Staff always see it, with "+5 / +10 / +30 min" and "Reset".
 * After the clock moves, pages listening for CLOCK_CHANGED reload and the bell refreshes.
 */
export default function DemoClockBar({ isStaff }) {
  const toast = useToast();
  const [info, setInfo] = useState(null); // { demoMode, now, offsetMs }
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  const knownOffset = useRef(0);
  const off = useRef(false); // 404: demo mode is off, stop asking

  const apply = useCallback((res) => {
    setServerOffset(new Date(res.now).getTime() - Date.now());
    setInfo(res);
    if (res.offsetMs !== knownOffset.current) {
      knownOffset.current = res.offsetMs;
      window.dispatchEvent(new Event(CLOCK_CHANGED));
      refreshNotifications();
    }
  }, []);

  const load = useCallback(async () => {
    if (off.current) return;
    try {
      apply(await getServerTime());
    } catch (err) {
      if (err.status === 404) {
        off.current = true;
        setServerOffset(0);
        setInfo(null);
      }
    }
  }, [apply]);

  useEffect(() => {
    load();
    const poll = setInterval(load, POLL_MS);
    window.addEventListener('focus', load);
    return () => {
      clearInterval(poll);
      window.removeEventListener('focus', load);
    };
  }, [load]);

  const visible = Boolean(info?.demoMode && (isStaff || info.offsetMs > 0));

  // Keep the shown time current between polls.
  useEffect(() => {
    if (!visible) return undefined;
    const t = setInterval(() => setTick((n) => n + 1), 10_000);
    return () => clearInterval(t);
  }, [visible]);

  if (!visible) return null;

  const move = async (change) => {
    setBusy(true);
    try {
      const res = await moveDemoClock(change);
      apply(res);
      toast.success(
        change.reset
          ? `Back to real time (${timeLabel(res.now)}).`
          : `It’s now ${timeLabel(res.now)} in OpenRoom. ${sweepSummary(res.sweep)}`,
        { duration: 6000 },
      );
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  const ahead = info.offsetMs > 0;
  const now = new Date(serverNow()).toISOString();

  return (
    <Banner
      variant={ahead ? 'warning' : 'info'}
      title={
        ahead
          ? `Demo clock: ${timeLabel(now)} (${aheadLabel(info.offsetMs)} ahead of real time)`
          : `Demo clock: real time (${timeLabel(now)})`
      }
      action={
        isStaff && (
          <div className="demo-clock-actions" role="group" aria-label="Move the demo clock">
            {STEPS.map((m) => (
              <button
                key={m}
                type="button"
                className="btn small ghost"
                disabled={busy}
                onClick={() => move({ addMinutes: m })}
              >
                +{m} min
              </button>
            ))}
            <button
              type="button"
              className="btn small link"
              disabled={busy || !ahead}
              onClick={() => move({ reset: true })}
            >
              Reset
            </button>
          </div>
        )
      }
    >
      {isStaff
        ? 'Moves time forward for everyone, then runs no-show releases, reminders and waitlist offers right away.'
        : 'OpenRoom is running ahead of real time for a demo.'}
    </Banner>
  );
}
