import { Link } from 'react-router-dom';
import { EmptyState } from '../components';

// TODO(T2.5): my entries with position, live offer card with countdown, claim / decline / leave.
export default function Waitlist() {
  return (
    <>
      <div className="eyebrow">New opportunities</div>
      <h1>Room waitlist</h1>
      <p className="lead">When a booked room is released, the next student in line has five minutes to claim it.</p>
      <EmptyState
        title="You are not waiting for any room"
        action={
          <Link className="btn" to="/">
            Find a room
          </Link>
        }
      >
        On a room page, pick a booked hour and choose “Join waitlist”.
      </EmptyState>
    </>
  );
}
