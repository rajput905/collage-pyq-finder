import { useState } from 'react';
import { Alert, Button, Form, Spinner, ToggleButton, ToggleButtonGroup } from 'react-bootstrap';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import AuthLayout from './AuthLayout';

export default function Signup() {
  const { user, ready, signup } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', role: 'student', crCode: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (ready && user) return <Navigate to="/dashboard" replace />;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const pwOk = form.password.length >= 8 && /[A-Za-z]/.test(form.password) && /[0-9]/.test(form.password);

  const submit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirm) return setError('Passwords do not match');
    if (!pwOk) return setError('Password must be at least 8 characters with letters and numbers');
    setBusy(true);
    setError('');
    try {
      await signup({ name: form.name, email: form.email, password: form.password, role: form.role, crCode: form.crCode });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Free for every student in your class."
      footer={
        <>
          Already have an account? <Link to="/login">Log in</Link>
        </>
      }
    >
      {error && <Alert variant="danger">{error}</Alert>}
      <Form onSubmit={submit}>
        <Form.Group className="mb-3" controlId="name">
          <Form.Label>Full name</Form.Label>
          <Form.Control required minLength={2} maxLength={60} autoComplete="name" value={form.name} onChange={set('name')} />
        </Form.Group>
        <Form.Group className="mb-3" controlId="email">
          <Form.Label>College email</Form.Label>
          <Form.Control type="email" required autoComplete="email" value={form.email} onChange={set('email')} />
        </Form.Group>
        <Form.Group className="mb-3" controlId="password">
          <Form.Label>Password</Form.Label>
          <Form.Control type="password" required autoComplete="new-password" value={form.password} onChange={set('password')} isValid={form.password && pwOk} />
          <Form.Text>At least 8 characters, with letters and numbers.</Form.Text>
        </Form.Group>
        <Form.Group className="mb-3" controlId="confirm">
          <Form.Label>Confirm password</Form.Label>
          <Form.Control
            type="password"
            required
            autoComplete="new-password"
            value={form.confirm}
            onChange={set('confirm')}
            isInvalid={Boolean(form.confirm) && form.confirm !== form.password}
          />
        </Form.Group>
        <Form.Group className="mb-3">
          <Form.Label className="d-block">I am a</Form.Label>
          <ToggleButtonGroup type="radio" name="role" value={form.role} onChange={(v) => setForm((f) => ({ ...f, role: v }))} className="w-100">
            <ToggleButton id="role-student" value="student" variant="outline-primary">
              <i className="bi bi-mortarboard me-1" /> Student
            </ToggleButton>
            <ToggleButton id="role-cr" value="cr" variant="outline-primary">
              <i className="bi bi-person-badge me-1" /> Class representative
            </ToggleButton>
          </ToggleButtonGroup>
        </Form.Group>
        {form.role === 'cr' && (
          <Form.Group className="mb-3" controlId="crCode">
            <Form.Label>CR code</Form.Label>
            <Form.Control required value={form.crCode} onChange={set('crCode')} placeholder="Given by the project admin" />
            <Form.Text>CRs can upload papers and edit topics, so this role needs a code.</Form.Text>
          </Form.Group>
        )}
        <Button type="submit" size="lg" className="w-100 mt-2" disabled={busy}>
          {busy ? <Spinner size="sm" animation="border" /> : 'Create account'}
        </Button>
      </Form>
    </AuthLayout>
  );
}
