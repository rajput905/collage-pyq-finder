import { Button } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/common';

export default function NotFound() {
  return (
    <div className="py-5">
      <EmptyState
        icon="signpost-split"
        title="Page not found"
        action={
          <Button as={Link} to="/">
            Go home
          </Button>
        }
      >
        The page you are looking for does not exist.
      </EmptyState>
    </div>
  );
}
