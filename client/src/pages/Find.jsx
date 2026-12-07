import { EmptyState } from '../components';

// TODO(T1.8): filters (date / floor / capacity / features / available now) + room cards.
export default function Find() {
  return (
    <>
      <div className="eyebrow">Grainger Engineering Library</div>
      <h1>Find your next study room</h1>
      <p className="lead">Browse rooms, book open hours, or join the waitlist when a room is full.</p>
      <EmptyState title="Room search is coming soon">
        The OpenRoom skeleton is deployed. Room search arrives in the next milestone.
      </EmptyState>
    </>
  );
}
