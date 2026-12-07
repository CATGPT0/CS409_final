import { Link } from 'react-router-dom';
import { EmptyState } from '../components';

export default function NotFound() {
  return (
    <EmptyState
      icon="?"
      title="Page not found"
      action={
        <Link className="btn" to="/">
          Back to rooms
        </Link>
      }
    >
      The page you were looking for doesn’t exist or has moved.
    </EmptyState>
  );
}
