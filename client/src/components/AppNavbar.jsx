import { Badge, Container, Form, Nav, Navbar, NavDropdown } from 'react-bootstrap';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSubject } from '../context/SubjectContext';
import { ROLE_LABELS } from '../utils/constants';
import BrandLogo from './BrandLogo';

const LINKS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'grid-1x2' },
  { to: '/heatmap', label: 'Heatmap', icon: 'fire' },
  { to: '/planner', label: 'Planner', icon: 'calendar-week' },
  { to: '/search', label: 'Search', icon: 'search' },
  { to: '/questions', label: 'Questions', icon: 'list-ul' },
];
const CR_LINKS = [
  { to: '/upload', label: 'Upload', icon: 'cloud-arrow-up' },
  { to: '/subjects', label: 'Subjects', icon: 'journal-bookmark' },
];

export default function AppNavbar() {
  const { user, logout, isCR } = useAuth();
  const { subjects, subjectId, setSubjectId } = useSubject();
  const navigate = useNavigate();
  const links = isCR ? [...LINKS, ...CR_LINKS] : LINKS;

  return (
    <Navbar expand="xl" variant="dark" className="app-navbar" sticky="top" collapseOnSelect>
      <Container fluid="xl">
        <Navbar.Brand as={NavLink} to="/dashboard" className="d-flex align-items-center gap-2">
          <BrandLogo size={26} />
          <span className="fw-semibold">PYQ Heatmap</span>
        </Navbar.Brand>
        <Navbar.Toggle aria-controls="main-nav" />
        <Navbar.Collapse id="main-nav">
          <Nav className="me-auto">
            {links.map((l) => (
              <Nav.Link as={NavLink} key={l.to} to={l.to} eventKey={l.to}>
                <i className={`bi bi-${l.icon} me-1`} />
                {l.label}
              </Nav.Link>
            ))}
          </Nav>
          <div className="d-flex flex-column flex-xl-row align-items-xl-center gap-2 py-2 py-xl-0">
            {subjects.length > 0 && (
              <Form.Select
                size="sm"
                className="subject-select"
                aria-label="Choose subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
              >
                {subjects.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </Form.Select>
            )}
            <NavDropdown
              align="end"
              title={
                <span className="d-inline-flex align-items-center gap-2 text-white">
                  <span className="avatar">{(user?.name || '?').charAt(0).toUpperCase()}</span>
                  <span className="d-xl-none d-xxl-inline">{user?.name}</span>
                </span>
              }
              id="user-menu"
            >
              <NavDropdown.ItemText>
                <div className="fw-semibold">{user?.name}</div>
                <div className="small text-muted">{user?.email}</div>
                <Badge bg="primary-subtle" text="primary-emphasis" className="mt-1">
                  {ROLE_LABELS[user?.role] || user?.role}
                </Badge>
              </NavDropdown.ItemText>
              <NavDropdown.Divider />
              <NavDropdown.Item
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
              >
                <i className="bi bi-box-arrow-right me-2" />
                Log out
              </NavDropdown.Item>
            </NavDropdown>
          </div>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}
