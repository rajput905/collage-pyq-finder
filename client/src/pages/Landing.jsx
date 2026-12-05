import { Button, Card, Col, Container, Row } from 'react-bootstrap';
import { Link, Navigate } from 'react-router-dom';
import BrandLogo from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { heatStyle } from '../utils/heat';

// Small illustrative heatmap for the hero (not real data).
const DEMO_ROWS = [
  ['CPU Scheduling', [4, 5, 4, 5]],
  ["Banker's Algorithm", [5, 3, 4, 5]],
  ['Page Replacement', [3, 5, 4, 3]],
  ['Disk Scheduling', [3, 2, 2, 3]],
  ['File Systems', [0, 1, 1, 0]],
];
const DEMO_YEARS = [2022, 2023, 2024, 2025];

const FEATURES = [
  { icon: 'fire', title: 'Topic heatmap', text: 'A topic-by-year grid shows at a glance which topics keep coming back in mid-terms and end-sems.' },
  { icon: 'bar-chart-line', title: 'Topic frequency', text: 'See how many papers each topic appeared in, so you know which units deserve more of your time.' },
  { icon: 'calendar-week', title: 'Weekly study plan', text: 'A greedy planner fills your weekly hours with the highest-priority topics, based on frequency and your progress.' },
  { icon: 'search', title: 'Instant search', text: 'Remember half a question? Prefix autocomplete (built on a Trie) finds it across every uploaded paper.' },
  { icon: 'stars', title: 'Auto topic tagging', text: 'A Python ML model (TF-IDF + Logistic Regression) suggests the topic of each new question.' },
  { icon: 'check2-square', title: 'Progress tracking', text: 'Mark topics as not started, in progress or done and watch your plan adapt.' },
];

export default function Landing() {
  const { user, ready } = useAuth();
  if (ready && user) return <Navigate to="/dashboard" replace />;

  return (
    <div className="landing">
      <header className="landing-nav">
        <Container className="d-flex align-items-center justify-content-between py-3">
          <span className="d-flex align-items-center gap-2 fw-semibold text-white fs-5">
            <BrandLogo size={30} /> PYQ Heatmap
          </span>
          <div className="d-flex gap-2">
            <Button as={Link} to="/login" variant="outline-light" size="sm">
              Log in
            </Button>
            <Button as={Link} to="/signup" variant="warning" size="sm">
              Sign up free
            </Button>
          </div>
        </Container>
      </header>

      <section className="hero">
        <Container>
          <Row className="align-items-center g-5">
            <Col lg={6}>
              <span className="hero-pill">
                <i className="bi bi-mortarboard me-1" /> Built for BTech students
              </span>
              <h1 className="hero-title mt-3">
                Know what gets asked.
                <br />
                <span className="hero-accent">Study what matters.</span>
              </h1>
              <p className="hero-lead">
                Upload previous year question papers once. Everyone in your class gets a topic heatmap, frequency charts, a
                searchable question bank and a weekly study plan built around what examiners actually ask.
              </p>
              <div className="d-flex flex-wrap gap-2 mt-4">
                <Button as={Link} to="/signup" size="lg" variant="warning">
                  Get started <i className="bi bi-arrow-right ms-1" />
                </Button>
                <Button as={Link} to="/login" size="lg" variant="outline-light">
                  I have an account
                </Button>
              </div>
            </Col>
            <Col lg={6}>
              <Card className="hero-card">
                <Card.Body>
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <span className="fw-semibold">Operating Systems · topic heatmap</span>
                    <span className="small text-muted">example</span>
                  </div>
                  <table className="mini-heatmap w-100">
                    <thead>
                      <tr>
                        <th />
                        {DEMO_YEARS.map((y) => (
                          <th key={y}>{y}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {DEMO_ROWS.map(([name, vals]) => (
                        <tr key={name}>
                          <th>{name}</th>
                          {vals.map((v, i) => (
                            <td key={i}>
                              <span style={heatStyle(v, 5)}>{v || ''}</span>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="small text-muted mt-3">
                    <i className="bi bi-fire text-danger me-1" />
                    CPU Scheduling and Banker&apos;s Algorithm appeared in every year&apos;s papers.
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Container>
      </section>

      <section className="py-5 bg-body">
        <Container>
          <h2 className="h3 text-center mb-2">Everything you need before the exam</h2>
          <p className="text-center text-muted mb-5">Stop revising the whole syllabus equally. Let past papers guide you.</p>
          <Row className="g-4">
            {FEATURES.map((f) => (
              <Col md={6} lg={4} key={f.title}>
                <Card className="feature-card h-100">
                  <Card.Body>
                    <span className="feature-icon">
                      <i className={`bi bi-${f.icon}`} />
                    </span>
                    <h3 className="h6 mt-3">{f.title}</h3>
                    <p className="text-muted small mb-0">{f.text}</p>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        </Container>
      </section>

      <section className="py-5 how-it-works">
        <Container>
          <h2 className="h3 text-center mb-5">How it works</h2>
          <Row className="g-4 text-center">
            {[
              ['cloud-arrow-up', 'CR uploads papers', 'Class representatives upload a CSV of questions with year, exam type and marks.'],
              ['diagram-3', 'Topics get tagged', 'Questions without a topic are tagged automatically by the ML service, then reviewed.'],
              ['graph-up-arrow', 'You study smarter', 'Check the heatmap, track your progress and follow your weekly plan.'],
            ].map(([icon, title, text], i) => (
              <Col md={4} key={title}>
                <div className="step-num">{i + 1}</div>
                <i className={`bi bi-${icon} fs-2 text-brand`} />
                <h3 className="h6 mt-2">{title}</h3>
                <p className="text-muted small">{text}</p>
              </Col>
            ))}
          </Row>
        </Container>
      </section>

      <footer className="app-footer">
        <Container className="d-flex flex-wrap justify-content-between gap-2">
          <span>College PYQ Topic Heatmap &amp; Study Planner</span>
          <span>BTech BED Project · VGU Jaipur</span>
        </Container>
      </footer>
    </div>
  );
}
