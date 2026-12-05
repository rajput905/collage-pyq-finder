import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Col, ProgressBar, Row } from 'react-bootstrap';
import { Doughnut } from 'react-chartjs-2';
import { Link } from 'react-router-dom';
import { analyticsApi, progressApi } from '../api';
import { errorMessage } from '../api/client';
import '../charts/setup';
import { StatusBadge, UnitBadge } from '../components/badges';
import { ErrorAlert, Loading, PageHeader, StatCard } from '../components/common';
import SubjectGate from '../components/SubjectGate';
import { useAuth } from '../context/AuthContext';
import { unitColor } from '../utils/constants';

export default function Dashboard() {
  return <SubjectGate>{(subject) => <DashboardBody subject={subject} />}</SubjectGate>;
}

function DashboardBody({ subject }) {
  const { user, isCR } = useAuth();
  const [state, setState] = useState({ loading: true, error: '' });

  const load = useCallback(async () => {
    setState({ loading: true, error: '' });
    try {
      const [summary, frequency, progress] = await Promise.all([
        analyticsApi.summary(subject._id),
        analyticsApi.frequency(subject._id),
        progressApi.list(subject._id),
      ]);
      setState({ loading: false, error: '', summary, frequency, progress });
    } catch (err) {
      setState({ loading: false, error: errorMessage(err) });
    }
  }, [subject._id]);

  useEffect(() => {
    load();
  }, [load]);

  const statusByTopic = useMemo(
    () => Object.fromEntries((state.progress?.progress || []).map((p) => [String(p.topicId), p.status])),
    [state.progress]
  );

  const firstName = (user?.name || '').split(' ')[0];
  const header = (
    <PageHeader
      title={`Hi ${firstName}, here's ${subject.name}`}
      subtitle={[subject.code, subject.branch, subject.semester ? `Semester ${subject.semester}` : null].filter(Boolean).join(' · ')}
      actions={
        <Button as={Link} to="/planner">
          <i className="bi bi-calendar-week me-1" /> Open my study plan
        </Button>
      }
    />
  );

  if (state.loading) return (<>{header}<Loading /></>);
  if (state.error) return (<>{header}<ErrorAlert error={state.error} onRetry={load} /></>);

  const { summary, frequency, progress } = state;
  const top = frequency.topics.filter((t) => t.questionCount > 0);
  const mostRepeated = top[0];
  const done = progress.counts.done;
  const inProgress = progress.counts.in_progress;
  const pctDone = progress.total ? Math.round((done / progress.total) * 100) : 0;
  const yearsLabel = summary.years.length ? `${summary.years[0]}–${summary.years[summary.years.length - 1]}` : 'No papers yet';
  const focus = top.filter((t) => statusByTopic[t.topicId] !== 'done').slice(0, 4);

  const doughnut = {
    labels: summary.questionsPerUnit.map((u) => `Unit ${u.unit}`),
    datasets: [
      {
        data: summary.questionsPerUnit.map((u) => u.count),
        backgroundColor: summary.questionsPerUnit.map((u) => unitColor(u.unit)),
        borderWidth: 2,
        borderColor: '#fff',
      },
    ],
  };

  return (
    <>
      {header}

      {isCR && summary.needsReview > 0 && (
        <Alert variant="warning" className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <span>
            <i className="bi bi-exclamation-diamond me-2" />
            <strong>{summary.needsReview}</strong> question{summary.needsReview === 1 ? '' : 's'} need a topic review (untagged or low-confidence auto-tags).
          </span>
          <Button as={Link} to="/questions?needsReview=true" size="sm" variant="warning">
            Review now
          </Button>
        </Alert>
      )}

      {summary.totalQuestions === 0 ? (
        <Card className="mb-4">
          <Card.Body className="text-center py-5">
            <i className="bi bi-file-earmark-arrow-up fs-1 text-brand" />
            <h2 className="h5 mt-3">No question papers uploaded yet</h2>
            <p className="text-muted">
              {isCR ? 'Upload a CSV of previous year questions to build the heatmap.' : 'Ask your class representative to upload previous year papers.'}
            </p>
            {isCR && (
              <Button as={Link} to="/upload">
                Upload papers
              </Button>
            )}
          </Card.Body>
        </Card>
      ) : (
        <>
          <Row className="g-3 mb-4">
            <Col sm={6} xl={3}>
              <StatCard icon="file-earmark-text" label="Papers analysed" value={summary.totalPapers} hint={yearsLabel} />
            </Col>
            <Col sm={6} xl={3}>
              <StatCard icon="question-circle" tone="teal" label="Questions" value={summary.totalQuestions} hint={`${summary.topicCount} topics · ${summary.questionsPerUnit.length} units`} />
            </Col>
            <Col sm={6} xl={3}>
              <StatCard
                icon="fire"
                tone="red"
                label="Most repeated topic"
                value={mostRepeated ? mostRepeated.name : '—'}
                hint={mostRepeated ? `in ${mostRepeated.papersAppeared} of ${frequency.totalPapers} papers` : ''}
              />
            </Col>
            <Col sm={6} xl={3}>
              <StatCard icon="check2-circle" tone="green" label="Your progress" value={`${done}/${progress.total} done`} hint={`${inProgress} in progress`}>
                <ProgressBar className="mt-2 thin-progress">
                  <ProgressBar variant="success" now={pctDone} />
                  <ProgressBar variant="warning" now={progress.total ? (inProgress / progress.total) * 100 : 0} />
                </ProgressBar>
              </StatCard>
            </Col>
          </Row>

          <Row className="g-4 mb-4">
            <Col lg={7}>
              <Card className="h-100">
                <Card.Header className="d-flex justify-content-between align-items-center">
                  <span><i className="bi bi-trophy me-2 text-warning" />Most repeated topics</span>
                  <Link to="/heatmap" className="small">Full heatmap →</Link>
                </Card.Header>
                <Card.Body>
                  {top.slice(0, 6).map((t) => (
                    <div key={t.topicId} className="freq-row">
                      <div className="d-flex justify-content-between align-items-center gap-2 mb-1">
                        <span className="d-flex align-items-center gap-2 min-w-0">
                          <UnitBadge unit={t.unit} />
                          <span className="text-truncate fw-medium">{t.name}</span>
                        </span>
                        <span className="small text-muted text-nowrap">
                          {t.papersAppeared}/{frequency.totalPapers} papers · {t.questionCount} Qs
                        </span>
                      </div>
                      <div className="freq-bar">
                        <span style={{ width: `${Math.round(t.appearanceRate * 100)}%`, background: unitColor(t.unit) }} />
                      </div>
                    </div>
                  ))}
                </Card.Body>
              </Card>
            </Col>
            <Col lg={5}>
              <Card className="h-100">
                <Card.Header><i className="bi bi-pie-chart me-2 text-brand" />Questions per unit</Card.Header>
                <Card.Body>
                  <div style={{ height: 260 }}>
                    <Doughnut data={doughnut} options={{ cutout: '62%', plugins: { legend: { position: 'right' } } }} />
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          <Row className="g-4">
            <Col lg={7}>
              <Card className="h-100">
                <Card.Header><i className="bi bi-bullseye me-2 text-danger" />Most asked topics you haven&apos;t finished</Card.Header>
                <Card.Body>
                  {focus.length === 0 ? (
                    <p className="text-muted mb-0">You&apos;ve marked every asked topic as done. Time for full-paper practice!</p>
                  ) : (
                    <ul className="list-unstyled mb-0 focus-list">
                      {focus.map((t) => (
                        <li key={t.topicId} className="d-flex justify-content-between align-items-center gap-2">
                          <span className="min-w-0">
                            <span className="fw-medium">{t.name}</span>
                            <span className="small text-muted d-block">
                              Unit {t.unit} · asked {t.questionCount} times · last in {t.lastAsked}
                            </span>
                          </span>
                          <StatusBadge status={statusByTopic[t.topicId]} />
                        </li>
                      ))}
                    </ul>
                  )}
                </Card.Body>
              </Card>
            </Col>
            <Col lg={5}>
              <Row className="g-3">
                {[
                  { to: '/heatmap', icon: 'fire', title: 'Heatmap', text: 'Topic × year grid' },
                  { to: '/planner', icon: 'calendar-week', title: 'Planner', text: 'Your weekly plan' },
                  { to: '/search', icon: 'search', title: 'Search', text: 'Find any question' },
                  isCR
                    ? { to: '/upload', icon: 'cloud-arrow-up', title: 'Upload', text: 'Add new papers' }
                    : { to: '/questions', icon: 'list-ul', title: 'Questions', text: 'Browse all PYQs' },
                ].map((q) => (
                  <Col xs={6} key={q.to}>
                    <Link to={q.to} className="quick-link">
                      <i className={`bi bi-${q.icon}`} />
                      <span className="fw-semibold">{q.title}</span>
                      <span className="small text-muted">{q.text}</span>
                    </Link>
                  </Col>
                ))}
              </Row>
            </Col>
          </Row>
        </>
      )}
    </>
  );
}
