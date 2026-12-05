import { Link } from 'react-router-dom';
import BrandLogo from '../components/BrandLogo';

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <Link to="/" className="d-inline-flex align-items-center gap-2 text-decoration-none mb-4">
          <BrandLogo size={30} />
          <span className="fw-semibold fs-5 text-body">PYQ Heatmap</span>
        </Link>
        <h1 className="h4 mb-1">{title}</h1>
        {subtitle && <p className="text-muted mb-4">{subtitle}</p>}
        {children}
        {footer && <div className="text-center small text-muted mt-4">{footer}</div>}
      </div>
    </div>
  );
}
