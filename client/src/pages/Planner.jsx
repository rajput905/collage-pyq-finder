import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Accordion, Alert, Badge, Button, ButtonGroup, Card, Col, Collapse, Form, ProgressBar, Row, Spinner, Table } from 'react-bootstrap';
import { plannerApi, progressApi } from '../api';
import { errorMessage } from '../api/client';
import { StatusBadge, UnitBadge } from '../components/badges';
import { ErrorAlert, Loading, PageHeader } from '../components/common';
import SubjectGate from '../components/SubjectGate';
import { examShort, STATUSES } from '../utils/constants';

const SETTINGS_KEY = 'pyq_plan_settings';

export default function Planner() {
  return <SubjectGate>{(subject) => <PlannerBody subject={subject} />}</SubjectGate>;
}

function loadSettings() {
  try {
    return { hoursPerWeek: 10, weeks: 4, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return { hoursPerWeek: 10, weeks: 4 };
  }
}

function PlannerBody({ subject }) {
  const [progress, setProgress] = useState(null);
  const [progressError, setProgressError] = useState('');
  const [settings, setSettings] = useState(loadSettings);
  const [plan, setPlan] = useState(null);
  const [planError, setPlanError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState({});
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const generate = useCallback(async () => {
    setGenerating(true);
    setPlanError('');
    try {
      const s = settingsRef.current;
      const p = await plannerApi.generate({ subject: subject._id, hoursPerWeek: s.hoursPerWeek, weeks: s.weeks });
      setPlan(p);
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
    } catch (err) {
      setPlanError(errorMessage(err));
    } finally {
      setGenerating(false);
    }
  }, [subject._id]);

  const loadProgress = useCallback(async () => {
    try {
      setProgress(await progressApi.list(subject._id));
      setProgressError('');
    } catch (err) {
      setProgressError(errorMessage(err));
    }
  }, [subject._id]);

  useEffect(() => {
    setPlan(null);
    loadProgress();
    generate();
  }, [loadProgress, generate]);

  const setStatus = async (topicId, status) => {
    const before = progress;
    // optimistic update
    setProgress((p) => {
      const list = p.progress.map((t) => (t.topicId === topicId ? { ...t, status } : t));
      const counts = { not_started: 0, in_progress: 0, done: 0 };
      list.forEach((t) => (counts[t.status] += 1));
      return { ...p, progress: list, counts };
    });
    setSaving((s) => ({ ...s, [topicId]: true }));
    try {
      await progressApi.set(topicId, status);
      generate(); // the plan depends on progress
    } catch (err) {
      setProgress(before);
      setProgressError(errorMessage(err));
    } finally {
      setSaving((s) => ({ ...s, [topicId]: false }));
    }
  };

  const units = useMemo(() => {
    if (!progress) return [];
    const map = new Map();
    for (const t of progress.progress) {
      if (!map.has(t.unit)) map.set(t.unit, []);
      map.get(t.unit).push(t);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [progress]);

  return (
    <>
      <PageHeader
        icon="calendar-week"
        title="Study planner"
        subtitle="Mark your progress, set your weekly hours, and get a plan that puts the most-asked topics first."
      />
      <Row className="g-4">
        <Col lg={5} className="order-2 order-lg-1">
          <Card className="mb-4 mb-lg-0 planner-sticky">
            <Card.Header className="d-flex justify-content-between align-items-center">
              <span><i className="bi bi-check2-square me-2 text-success" />Your progress</span>
              {progress && <span className="small text-muted">{progress.counts.done}/{progress.total} done</span>}
            </Card.Header>
            <Card.Body className="progress-panel">
              <ErrorAlert error={progressError} onRetry={loadProgress} />
              {!progress && !progressError && <Loading />}
              {progress && (
                <>
                  <ProgressBar className="mb-3">
                    <ProgressBar variant="success" now={(progress.counts.done / Math.max(1, progress.total)) * 100} label={progress.counts.done || ''} />
                    <ProgressBar variant="warning" now={(progress.counts.in_progress / Math.max(1, progress.total)) * 100} label={progress.counts.in_progress || ''} />
                  </ProgressBar>
                  {units.map(([unit, topics]) => (
                    <div key={unit} className="mb-3">
                      <div className="mb-2"><UnitBadge unit={unit} /></div>
                      {topics.map((t) => (
                        <div key={t.topicId} className="progress-row">
                          <span className="small fw-medium flex-grow-1">{t.name}</span>
                          <ButtonGroup size="sm" aria-label={`Progress for ${t.name}`}>
                            {STATUSES.map((s) => (
                              <Button
                                key={s.value}
                                variant={t.status === s.value ? s.variant : `outline-${s.variant}`}
                                className="status-btn"
                                title={s.label}
                                aria-pressed={t.status === s.value}
                                disabled={saving[t.topicId]}
                                onClick={() => t.status !== s.value && setStatus(t.topicId, s.value)}
                              >
                                <i className={`bi bi-${s.icon}`} />
                                <span className="d-none d-xxl-inline ms-1">{s.label}</span>
                              </Button>
                            ))}
                          </ButtonGroup>
                        </div>
                      ))}
                    </div>
                  ))}
                  <div className="small text-muted d-flex flex-wrap gap-3">
                    {STATUSES.map((s) => (
                      <span key={s.value}><i className={`bi bi-${s.icon} text-${s.variant} me-1`} />{s.label}</span>
                    ))}
                  </div>
                </>
              )}
            </Card.Body>
          </Card>
        </Col>

        <Col lg={7} className="order-1 order-lg-2">
          <Card className="mb-4">
            <Card.Body>
              <Form
                onSubmit={(e) => {
                  e.preventDefault();
                  generate();
                }}
              >
                <Row className="g-3 align-items-end">
                  <Col sm={5}>
                    <Form.Label htmlFor="hours" className="d-flex justify-content-between">
                      <span>Study hours per week</span>
                      <strong>{settings.hoursPerWeek} h</strong>
                    </Form.Label>
                    <Form.Range id="hours" min={1} max={40} value={settings.hoursPerWeek} onChange={(e) => setSettings((s) => ({ ...s, hoursPerWeek: Number(e.target.value) }))} />
                  </Col>
                  <Col sm={4}>
                    <Form.Label htmlFor="weeks" className="d-flex justify-content-between">
                      <span>Weeks until exam</span>
                      <strong>{settings.weeks}</strong>
                    </Form.Label>
                    <Form.Range id="weeks" min={1} max={16} value={settings.weeks} onChange={(e) => setSettings((s) => ({ ...s, weeks: Number(e.target.value) }))} />
                  </Col>
                  <Col sm={3}>
                    <Button type="submit" className="w-100" disabled={generating}>
                      {generating ? <Spinner size="sm" animation="border" /> : <><i className="bi bi-magic me-1" />Make plan</>}
                    </Button>
                  </Col>
                </Row>
              </Form>
            </Card.Body>
          </Card>

          <ErrorAlert error={planError} onRetry={generate} />
          {!plan && !planError && <Loading label="Building your plan…" />}
          {plan && <PlanView plan={plan} busy={generating} />}
        </Col>
      </Row>
    </>
  );
}

function PlanView({ plan, busy }) {
  const { summary, weeks, unscheduled, ranking, practice, settings } = plan;
  const neededPerWeek = Math.ceil(summary.requiredHours / settings.weeks);

  return (
    <div className={busy ? 'opacity-75' : ''}>
      <Row className="g-3 mb-3">
        {[
          ['Hours needed', `${summary.requiredHours} h`, 'hourglass-split'],
          ['Hours you have', `${summary.availableHours} h`, 'clock'],
          ['Covered by plan', `${summary.coverage}%`, 'pie-chart'],
        ].map(([label, value, icon]) => (
          <Col xs={4} key={label}>
            <div className="mini-stat">
              <i className={`bi bi-${icon}`} />
              <div className="mini-stat-value">{value}</div>
              <div className="mini-stat-label">{label}</div>
            </div>
          </Col>
        ))}
      </Row>

      {summary.requiredHours === 0 && (
        <Alert variant="success">
          <i className="bi bi-emoji-smile me-2" />
          Every topic is marked done. Use your hours to solve full previous year papers.
        </Alert>
      )}
      {unscheduled.length > 0 && (
        <Alert variant="warning">
          <i className="bi bi-exclamation-triangle me-2" />
          {unscheduled.length} topic{unscheduled.length === 1 ? '' : 's'} did not fit:{' '}
          <strong>{unscheduled.map((u) => u.name).join(', ')}</strong>. They are the lowest priority, but to cover everything
          study about <strong>{neededPerWeek} h/week</strong>.
        </Alert>
      )}

      <div className="week-list">
        {weeks.map((w) => (
          <Card key={w.week} className="week-card mb-3">
            <Card.Header className="d-flex justify-content-between align-items-center">
              <span className="fw-semibold">Week {w.week}</span>
              <span className="small text-muted">{w.hoursUsed} / {settings.hoursPerWeek} h planned</span>
            </Card.Header>
            <Card.Body className="py-2">
              {w.items.length === 0 && !w.revision && <div className="text-muted small py-2">Nothing left to plan.</div>}
              {w.items.map((it) => (
                <PlanItem key={`${w.week}-${it.topicId}`} item={it} practice={practice[it.topicId] || []} />
              ))}
              {w.revision && (
                <div className="plan-item plan-revision">
                  <div className="plan-hours">{w.revision.hours}h</div>
                  <div>
                    <div className="fw-medium"><i className="bi bi-arrow-repeat me-1" />Revision and PYQ practice</div>
                    <div className="small text-muted">Spare time: re-solve past questions of {w.revision.topics.map((t) => t.name).join(', ')}.</div>
                  </div>
                </div>
              )}
            </Card.Body>
          </Card>
        ))}
      </div>

      <Accordion className="mt-4">
        <Accordion.Item eventKey="how">
          <Accordion.Header><i className="bi bi-info-circle me-2" />How the plan is made (greedy algorithm)</Accordion.Header>
          <Accordion.Body className="small">
            <ol className="mb-3">
              <li><strong>Frequency score</strong> = 0.6 × (papers the topic appeared in ÷ all {summary.totalPapers} papers) + 0.4 × (its questions ÷ the most-asked topic&apos;s questions).</li>
              <li><strong>Priority</strong> = 100 × frequency score × progress weight (not started 1.0, in progress 0.6, done 0).</li>
              <li><strong>Hours left</strong> = the topic&apos;s estimated hours (half if in progress, none if done).</li>
              <li>Topics are sorted by priority. Each week is filled from the top of the list until its hours are used up. A topic that does not fit continues next week.</li>
            </ol>
            <Table size="sm" responsive className="mb-0 align-middle">
              <thead>
                <tr>
                  <th>#</th><th>Topic</th><th className="text-center">Papers</th><th className="text-center">Qs</th><th>Status</th><th className="text-end">Hours left</th><th className="text-end">Priority</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((r, i) => (
                  <tr key={r.topicId}>
                    <td className="text-muted">{i + 1}</td>
                    <td>{r.name} <span className="text-muted">(U{r.unit})</span></td>
                    <td className="text-center">{r.papersAppeared}/{summary.totalPapers}</td>
                    <td className="text-center">{r.questionCount}</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td className="text-end">{r.remainingHours}</td>
                    <td className="text-end fw-semibold">{r.priority}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Accordion.Body>
        </Accordion.Item>
      </Accordion>
    </div>
  );
}

function PlanItem({ item, practice }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="plan-item">
      <div className="plan-hours">{item.hours}h</div>
      <div className="flex-grow-1 min-w-0">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <span className="fw-medium">{item.name}</span>
          <UnitBadge unit={item.unit} />
          {item.continued && <Badge bg="light" text="dark" className="border">continued</Badge>}
          {item.status === 'in_progress' && <Badge bg="warning-subtle" text="warning-emphasis">in progress</Badge>}
        </div>
        <div className="d-flex align-items-center gap-3 small text-muted mt-1">
          <span>Priority {item.priority}</span>
          {!item.finishes && <span>continues next week</span>}
          {practice.length > 0 && (
            <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              {open ? 'Hide' : 'Show'} PYQs to practise ({practice.length})
            </button>
          )}
        </div>
        <Collapse in={open}>
          <div>
            <ul className="practice-list small mt-2 mb-1">
              {practice.map((q) => (
                <li key={q._id}>
                  {q.text} <span className="text-muted">({q.examYear} {examShort(q.examType)}{q.marks ? `, ${q.marks}m` : ''})</span>
                </li>
              ))}
            </ul>
          </div>
        </Collapse>
      </div>
      <div className="plan-priority" style={{ '--p': `${Math.min(100, item.priority)}%` }} title={`Priority ${item.priority}`} />
    </div>
  );
}
