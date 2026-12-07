import { useEffect, useState } from 'react';
import { getHealth } from '../api/client.js';
import { useToast } from '../context/ToastContext.jsx';
import {
  Banner,
  ConfirmDialog,
  EmptyState,
  Header,
  Modal,
  SkeletonCards,
  Spinner,
  StatusTag,
} from '../components';
import { STATUS_LABELS } from '../components/StatusTag.jsx';

// Development-only gallery of shared components (/dev/components). Not included in production routes.
export default function DevComponents() {
  const toast = useToast();
  const [health, setHealth] = useState('checking…');
  const [modal, setModal] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [banner, setBanner] = useState(true);

  useEffect(() => {
    getHealth()
      .then((h) => setHealth(JSON.stringify(h)))
      .catch((e) => setHealth(`${e.code}: ${e.message}`));
  }, []);

  const demoUser = { name: 'Yifan Cui', netid: 'yifanc28', email: 'yifanc28@illinois.edu', role: 'staff' };

  return (
    <div className="stack" style={{ gap: 28 }}>
      <div>
        <div className="eyebrow">Development</div>
        <h1>Component gallery</h1>
        <p className="lead">
          <code>GET /api/health</code> → <code>{health}</code>
        </p>
      </div>

      <section>
        <h2>Header (logged in as staff)</h2>
        <div className="panel" style={{ padding: 0, overflow: 'visible' }}>
          <Header user={demoUser} onLogout={() => toast.info('Logged out (demo)')} />
        </div>
      </section>

      <section>
        <h2>StatusTag</h2>
        {Object.entries(STATUS_LABELS).map(([kind, map]) => (
          <div key={kind} className="actions" style={{ marginBottom: 10 }}>
            <span className="meta" style={{ width: 70 }}>
              {kind}
            </span>
            {Object.keys(map).map((s) => (
              <StatusTag key={s} kind={kind} status={s} />
            ))}
          </div>
        ))}
        <StatusTag variant="warning">You are #2 in line</StatusTag>
      </section>

      <section>
        <h2>Buttons</h2>
        <div className="actions">
          <button className="btn">Primary</button>
          <button className="btn ghost">Ghost</button>
          <button className="btn danger">Release room</button>
          <button className="btn small">Small</button>
          <button className="btn" disabled>
            <Spinner size={16} /> Saving
          </button>
        </div>
      </section>

      <section>
        <h2>Toast · Modal · ConfirmDialog</h2>
        <div className="actions">
          <button className="btn ghost" onClick={() => toast.success('Room 201 booked for 2–4 PM.')}>
            Success toast
          </button>
          <button
            className="btn ghost"
            onClick={() => toast.error('Room 201 was just booked at 2 PM. Pick another time or join the waitlist.')}
          >
            Error toast
          </button>
          <button className="btn ghost" onClick={() => setModal(true)}>
            Open modal
          </button>
          <button className="btn danger" onClick={() => setConfirm(true)}>
            Release room…
          </button>
        </div>
        <Modal
          open={modal}
          onClose={() => setModal(false)}
          title="Booking confirmed!"
          footer={
            <button className="btn" onClick={() => setModal(false)}>
              View my booking
            </button>
          }
        >
          Your reservation for <b>Room 201</b> (2:00–4:00 PM) has been created.
        </Modal>
        <ConfirmDialog
          open={confirm}
          danger
          title="Release this room?"
          message="Other students will be able to book Room 201 at 2 PM. This can’t be undone."
          confirmLabel="Yes, release room"
          cancelLabel="Keep reservation"
          onCancel={() => setConfirm(false)}
          onConfirm={async () => {
            await new Promise((r) => setTimeout(r, 800));
            setConfirm(false);
            toast.success('Reservation released.');
          }}
        />
      </section>

      <section>
        <h2>Banner</h2>
        {banner && (
          <Banner
            variant="warning"
            title="Verify your email to book rooms"
            action={<button className="btn small">Resend email</button>}
            onDismiss={() => setBanner(false)}
          >
            We sent a link to yifanc28@illinois.edu. Check your junk folder too.
          </Banner>
        )}
        <Banner variant="info">Room codes are printed under the QR code on each door.</Banner>
        <Banner variant="success" title="Checked in">
          Enjoy Room 201 until 4:00 PM.
        </Banner>
        <Banner variant="danger" title="Booking hold until Dec 14">
          You missed 3 bookings in 30 days, so peak hours (2–10 PM) are blocked for 7 days.
        </Banner>
      </section>

      <section>
        <h2>EmptyState</h2>
        <EmptyState title="No rooms match these filters" action={<button className="btn ghost">Clear filters</button>}>
          Try another date or fewer equipment filters.
        </EmptyState>
      </section>

      <section>
        <h2>Skeleton</h2>
        <SkeletonCards count={3} />
      </section>
    </div>
  );
}
