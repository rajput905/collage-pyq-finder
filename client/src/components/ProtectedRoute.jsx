import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { EmptyState, Loading } from './common';

export default function ProtectedRoute({ roles, children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Loading label="Checking your session…" className="py-5 my-5" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (roles && !roles.includes(user.role)) {
    return (
      <EmptyState icon="shield-lock" title="Class representatives only">
        This page is for class representatives (CRs), who upload and tag question papers.
      </EmptyState>
    );
  }
  return children;
}
