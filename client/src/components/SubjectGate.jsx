import { useAuth } from '../context/AuthContext';
import { useSubject } from '../context/SubjectContext';
import { ErrorAlert, Loading, NoSubjects } from './common';

/** Renders children(subject) once a subject is selected and loaded. */
export default function SubjectGate({ children }) {
  const { subjects, subject, loading, error, refreshSubjects } = useSubject();
  const { isCR } = useAuth();
  if (loading) return <Loading />;
  if (error && !subjects.length) return <ErrorAlert error={error} onRetry={refreshSubjects} />;
  if (!subjects.length) return <NoSubjects isCR={isCR} />;
  if (!subject) return <Loading />;
  return children(subject);
}
