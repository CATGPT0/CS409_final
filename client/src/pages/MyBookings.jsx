import { Link } from 'react-router-dom';
import { EmptyState } from '../components';

// TODO(T1.10): Upcoming / History tabs, status tags, release with confirmation.
export default function MyBookings() {
  return (
    <>
      <div className="eyebrow">Your dashboard</div>
      <h1>My bookings</h1>
      <p className="lead">Manage upcoming reservations, check in, or release a room you no longer need.</p>
      <EmptyState
        title="No upcoming reservations"
        action={
          <Link className="btn" to="/">
            Find a room
          </Link>
        }
      >
        Book a room and it will show up here.
      </EmptyState>
    </>
  );
}
