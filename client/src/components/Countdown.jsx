import { useEffect, useRef, useState } from 'react';

const pad = (n) => String(n).padStart(2, '0');

/** Milliseconds left until `until`, on the server's clock. */
function msLeft(until, offsetMs) {
  return Math.max(0, new Date(until).getTime() - (Date.now() + offsetMs));
}

/**
 * Live mm:ss countdown (SPEC §12.4: offers show a live timer).
 *
 * `offsetMs` = server time − device time, so a wrong phone clock (or the server's demo clock)
 * doesn't skew it. `onExpire` fires once when it reaches 0:00.
 *
 * <Countdown until={entry.offerExpiresAt} offsetMs={offset} onExpire={reload} />
 */
export default function Countdown({ until, offsetMs = 0, onExpire, label = 'Time left to claim' }) {
  const [left, setLeft] = useState(() => msLeft(until, offsetMs));
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    let fired = false;
    const tick = () => {
      const ms = msLeft(until, offsetMs);
      setLeft(ms);
      if (ms === 0 && !fired) {
        fired = true;
        onExpireRef.current?.();
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [until, offsetMs]);

  const sec = Math.ceil(left / 1000);
  const text = `${Math.floor(sec / 60)}:${pad(sec % 60)}`;
  const urgent = sec <= 60;

  return (
    // role="timer" is not announced every second; the label gives screen readers the context.
    <span className={`countdown${urgent ? ' urgent' : ''}`} role="timer" aria-label={`${label}: ${text}`}>
      {text}
    </span>
  );
}
