import { Alert, Button, Card, Spinner } from 'react-bootstrap';
import { Link } from 'react-router-dom';

export function PageHeader({ icon, title, subtitle, actions }) {
  return (
    <div className="page-header d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
      <div>
        <h1 className="h3 mb-1 d-flex align-items-center gap-2">
          {icon && <i className={`bi bi-${icon} text-brand`} />}
          {title}
        </h1>
        {subtitle && <p className="text-muted mb-0">{subtitle}</p>}
      </div>
      {actions && <div className="d-flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Loading({ label = 'Loading…', className = 'py-5' }) {
  return (
    <div className={`d-flex align-items-center justify-content-center gap-2 text-muted ${className}`} role="status">
      <Spinner animation="border" size="sm" /> <span>{label}</span>
    </div>
  );
}

export function ErrorAlert({ error, onRetry }) {
  if (!error) return null;
  return (
    <Alert variant="danger" className="d-flex align-items-center justify-content-between gap-3">
      <span>
        <i className="bi bi-exclamation-triangle me-2" />
        {error}
      </span>
      {onRetry && (
        <Button size="sm" variant="outline-danger" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Alert>
  );
}

export function EmptyState({ icon = 'inbox', title, children, action }) {
  return (
    <div className="empty-state text-center py-5 px-3">
      <div className="empty-icon mb-3">
        <i className={`bi bi-${icon}`} />
      </div>
      <h2 className="h5">{title}</h2>
      {children && <div className="text-muted mx-auto" style={{ maxWidth: 480 }}>{children}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function StatCard({ icon, label, value, hint, tone = 'brand', children }) {
  return (
    <Card className="stat-card h-100">
      <Card.Body>
        <div className="d-flex align-items-start justify-content-between gap-2">
          <div className="min-w-0">
            <div className="stat-label">{label}</div>
            <div className="stat-value text-truncate" title={typeof value === 'string' ? value : undefined}>
              {value}
            </div>
            {hint && <div className="stat-hint">{hint}</div>}
          </div>
          <span className={`stat-icon tone-${tone}`}>
            <i className={`bi bi-${icon}`} />
          </span>
        </div>
        {children}
      </Card.Body>
    </Card>
  );
}

/** Shown when no subject exists yet. */
export function NoSubjects({ isCR }) {
  return (
    <EmptyState
      icon="journal-plus"
      title="No subjects yet"
      action={
        isCR ? (
          <Button as={Link} to="/subjects">
            <i className="bi bi-plus-lg me-1" /> Create a subject
          </Button>
        ) : null
      }
    >
      {isCR
        ? 'Create a subject with its units and topics, then upload previous year papers.'
        : 'Your class representative has not added any subject yet. Check back soon.'}
    </EmptyState>
  );
}
