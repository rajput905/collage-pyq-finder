import { useState } from 'react';
import { Alert, Button, Form, InputGroup, Spinner } from 'react-bootstrap';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { errorMessage } from '../api/client';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, SHOW_DEMO_LOGINS } from '../config/demo';
import { useAuth } from '../context/AuthContext';
import AuthLayout from './AuthLayout';

export default function Login() {
  const { user, ready, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const target = location.state?.from?.pathname || '/dashboard';
  if (ready && user) return <Navigate to={target} replace />;

  const doLogin = async (em, pw) => {
    setBusy(true);
    setError('');
    try {
      await login(em, pw);
      navigate(target, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to see your heatmap and study plan."
      footer={
        <>
          New here? <Link to="/signup">Create an account</Link>
        </>
      }
    >
      {error && <Alert variant="danger">{error}</Alert>}
      <Form
        onSubmit={(e) => {
          e.preventDefault();
          doLogin(email, password);
        }}
      >
        <Form.Group className="mb-3" controlId="email">
          <Form.Label>Email</Form.Label>
          <Form.Control type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Form.Group>
        <Form.Group className="mb-4" controlId="password">
          <Form.Label>Password</Form.Label>
          <InputGroup>
            <Form.Control
              type={showPw ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button variant="outline-secondary" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? 'Hide password' : 'Show password'}>
              <i className={`bi bi-eye${showPw ? '-slash' : ''}`} />
            </Button>
          </InputGroup>
        </Form.Group>
        <Button type="submit" className="w-100" size="lg" disabled={busy}>
          {busy ? <Spinner size="sm" animation="border" /> : 'Log in'}
        </Button>
      </Form>

      {SHOW_DEMO_LOGINS && (
        <div className="demo-box mt-4">
          <div className="small fw-semibold mb-2">
            <i className="bi bi-lightning-charge me-1" />
            Try a demo account
          </div>
          <div className="d-flex flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((a) => (
              <Button key={a.email} size="sm" variant="outline-primary" disabled={busy} onClick={() => doLogin(a.email, DEMO_PASSWORD)}>
                <i className={`bi bi-${a.icon} me-1`} />
                {a.label}
              </Button>
            ))}
          </div>
        </div>
      )}
    </AuthLayout>
  );
}
