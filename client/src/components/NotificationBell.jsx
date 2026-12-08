import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { listNotifications, markAllRead, markRead } from '../api/notifications.js';
import { useToast } from '../context/ToastContext.jsx';
import { timeAgo } from '../lib/time.js';

const POLL_MS = 30_000; // SPEC §9

/** Ask the bell to refresh now (e.g. after an action that creates a notification). */
export const refreshNotifications = () => window.dispatchEvent(new Event('notifications:refresh'));

/**
 * Header bell (T2.6): unread count, dropdown list; clicking an item marks it read and opens its link.
 * Polls every 30 s and when the tab regains focus. A new waitlist offer also pops a toast,
 * because it expires in 5 minutes.
 */
export default function NotificationBell() {
  const [data, setData] = useState({ items: [], unreadCount: 0 });
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const seen = useRef(null); // ids already shown, so only new offers pop a toast
  const menuId = useId();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      const next = await listNotifications();
      setData(next);
      if (seen.current) {
        const fresh = next.items.filter((n) => !n.read && !seen.current.has(n.id) && n.type === 'offer');
        fresh.forEach((n) => toast.warning(`${n.title}. ${n.body}`, { duration: 12_000 }));
      }
      seen.current = new Set(next.items.map((n) => n.id));
    } catch {
      // Not critical: the next poll tries again.
    }
  }, [toast]);

  useEffect(() => {
    load();
    const timer = setInterval(load, POLL_MS);
    window.addEventListener('focus', load);
    window.addEventListener('notifications:refresh', load);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', load);
      window.removeEventListener('notifications:refresh', load);
    };
  }, [load]);

  useEffect(() => setOpen(false), [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        ref.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const openItem = async (n) => {
    setOpen(false);
    if (!n.read) {
      setData((d) => ({
        items: d.items.map((x) => (x.id === n.id ? { ...x, read: true } : x)),
        unreadCount: Math.max(0, d.unreadCount - 1),
      }));
      markRead(n.id).catch(() => {});
    }
    if (n.link) navigate(n.link);
  };

  const readAll = async () => {
    setData((d) => ({ items: d.items.map((x) => ({ ...x, read: true })), unreadCount: 0 }));
    await markAllRead().catch(() => load());
  };

  const count = data.unreadCount;

  return (
    <div className="bell" ref={ref}>
      <button
        type="button"
        className="bell-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M10 2.5a5 5 0 0 0-5 5v3.2L3.5 13.5h13L15 10.7V7.5a5 5 0 0 0-5-5ZM8 15.5a2 2 0 0 0 4 0"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {count > 0 && (
          <span className="bell-badge" aria-hidden="true">
            {count > 9 ? '9+' : count}
          </span>
        )}
        <span className="sr-only">{count > 0 ? `Notifications, ${count} unread` : 'Notifications'}</span>
      </button>

      {open && (
        <div className="menu bell-menu" id={menuId} role="menu" aria-label="Notifications">
          <div className="bell-head">
            <strong>Notifications</strong>
            {count > 0 && (
              <button type="button" className="link-btn" onClick={readAll}>
                Mark all read
              </button>
            )}
          </div>
          {data.items.length === 0 ? (
            <p className="bell-empty">Nothing yet. Reminders, released rooms and waitlist offers show up here.</p>
          ) : (
            <ul className="bell-list">
              {data.items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    role="menuitem"
                    className={`bell-item${n.read ? '' : ' unread'}${n.type === 'offer' ? ' offer' : ''}`}
                    onClick={() => openItem(n)}
                  >
                    {!n.read && <span className="bell-dot" aria-label="Unread" />}
                    <span className="bell-text">
                      <strong>{n.title}</strong>
                      {n.body && <span>{n.body}</span>}
                      <time className="meta" dateTime={n.createdAt}>
                        {timeAgo(n.createdAt)}
                      </time>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
