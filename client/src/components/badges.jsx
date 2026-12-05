import { Badge } from 'react-bootstrap';
import { examShort, unitColor, statusInfo } from '../utils/constants';

export function UnitBadge({ unit }) {
  if (!unit) return <span className="unit-badge unit-none">No unit</span>;
  return (
    <span className="unit-badge" style={{ '--unit': unitColor(unit) }}>
      Unit {unit}
    </span>
  );
}

export function PaperBadge({ year, examType, marks }) {
  return (
    <span className="paper-badge">
      <i className="bi bi-calendar3 me-1" />
      {year} · {examShort(examType)}
      {marks !== null && marks !== undefined && <span className="ms-1 text-muted">· {marks} marks</span>}
    </span>
  );
}

export function TopicSourceBadge({ question }) {
  if (!question.topic) return <Badge bg="danger-subtle" text="danger-emphasis">Untagged</Badge>;
  if (question.topicSource === 'ml') {
    const pct = Math.round((question.mlConfidence || 0) * 100);
    return (
      <Badge bg={question.needsReview ? 'warning-subtle' : 'info-subtle'} text={question.needsReview ? 'warning-emphasis' : 'info-emphasis'} title="Topic suggested by the ML model">
        <i className="bi bi-stars me-1" />
        Auto {pct}%
      </Badge>
    );
  }
  return (
    <Badge bg="success-subtle" text="success-emphasis" title="Topic set by a person">
      <i className="bi bi-person-check me-1" />
      Manual
    </Badge>
  );
}

export function StatusBadge({ status }) {
  const s = statusInfo(status);
  return (
    <Badge bg={`${s.variant}-subtle`} text={`${s.variant}-emphasis`}>
      <i className={`bi bi-${s.icon} me-1`} />
      {s.label}
    </Badge>
  );
}
