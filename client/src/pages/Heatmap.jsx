import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, Col, Form, Row, ToggleButton, ToggleButtonGroup } from 'react-bootstrap';
import { Bar, Line } from 'react-chartjs-2';
import { analyticsApi } from '../api';
import { errorMessage } from '../api/client';
import '../charts/setup';
import { EmptyState, ErrorAlert, Loading, PageHeader } from '../components/common';
import HeatmapGrid, { HeatLegend } from '../components/HeatmapGrid';
import QuestionsModal from '../components/QuestionsModal';
import SubjectGate from '../components/SubjectGate';
import { EXAM_TYPES, examLabel, unitColor } from '../utils/constants';

export default function Heatmap() {
  return <SubjectGate>{(subject) => <HeatmapBody subject={subject} />}</SubjectGate>;
}

function HeatmapBody({ subject }) {
  const [groupBy, setGroupBy] = useState('topic');
  const [examType, setExamType] = useState('');
  const [metric, setMetric] = useState('count');
  const [data, setData] = useState(null);
  const [trend, setTrend] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [hm, tr] = await Promise.all([
        analyticsApi.heatmap({ subject: subject._id, groupBy, examType: examType || undefined }),
        analyticsApi.trend(subject._id),
      ]);
      setData(hm);
      setTrend(tr);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [subject._id, groupBy, examType]);

  useEffect(() => {
    load();
  }, [load]);

  const openCell = (row, year) => {
    const filters = { subject: subject._id, examYear: year };
    if (examType) filters.examType = examType;
    if (row.unassigned) filters.topic = 'none';
    else if (row.topicId) filters.topic = row.topicId;
    else filters.unit = row.unit;
    setModal({
      title: `${row.label} · ${year}`,
      subtitle: examType ? examLabel(examType) : 'All papers',
      filters,
    });
  };

  const insights = useMemo(() => {
    if (!data || !data.years.length) return null;
    const real = data.rows.filter((r) => !r.unassigned);
    const every = real.filter((r) => r.yearsAsked === data.years.length);
    const rare = real.filter((r) => r.yearsAsked <= 1);
    let hottest = null;
    for (const r of real) {
      for (const y of data.years) {
        const v = r.cells[y][metric];
        if (!hottest || v > hottest.v) hottest = { label: r.label, y, v };
      }
    }
    return { every, rare, hottest };
  }, [data, metric]);

  const barData = useMemo(() => {
    if (!data) return null;
    const rows = data.rows.filter((r) => !r.unassigned).slice().sort((a, b) => b.total[metric] - a.total[metric]);
    return {
      labels: rows.map((r) => r.label),
      datasets: [
        {
          label: metric === 'marks' ? 'Marks' : 'Questions',
          data: rows.map((r) => r.total[metric]),
          backgroundColor: rows.map((r) => unitColor(r.unit)),
          borderRadius: 6,
          maxBarThickness: 22,
        },
      ],
    };
  }, [data, metric]);

  const lineData = useMemo(() => {
    if (!trend) return null;
    const key = metric === 'marks' ? 'marks' : 'counts';
    return {
      labels: trend.years,
      datasets: trend.series.map((s) => ({
        label: s.label,
        data: s[key],
        borderColor: unitColor(s.unit),
        backgroundColor: unitColor(s.unit),
        tension: 0.3,
        pointRadius: 4,
      })),
    };
  }, [trend, metric]);

  const controls = (
    <Card className="mb-4">
      <Card.Body className="d-flex flex-wrap gap-3 align-items-end">
        <div>
          <div className="small text-muted mb-1">Rows</div>
          <ToggleButtonGroup type="radio" name="groupBy" value={groupBy} onChange={setGroupBy} size="sm">
            <ToggleButton id="g-topic" value="topic" variant="outline-primary">Topics</ToggleButton>
            <ToggleButton id="g-unit" value="unit" variant="outline-primary">Units</ToggleButton>
          </ToggleButtonGroup>
        </div>
        <div>
          <div className="small text-muted mb-1">Count</div>
          <ToggleButtonGroup type="radio" name="metric" value={metric} onChange={setMetric} size="sm">
            <ToggleButton id="m-count" value="count" variant="outline-primary">Questions</ToggleButton>
            <ToggleButton id="m-marks" value="marks" variant="outline-primary">Marks</ToggleButton>
          </ToggleButtonGroup>
        </div>
        <div>
          <div className="small text-muted mb-1">Papers</div>
          <Form.Select size="sm" value={examType} onChange={(e) => setExamType(e.target.value)} aria-label="Exam type">
            <option value="">All papers</option>
            {EXAM_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </Form.Select>
        </div>
        {data && data.years.length > 0 && (
          <div className="ms-lg-auto">
            <HeatLegend max={data.max[metric]} metric={metric} />
          </div>
        )}
      </Card.Body>
    </Card>
  );

  return (
    <>
      <PageHeader
        icon="fire"
        title="Topic heatmap"
        subtitle={`How often each ${groupBy} of ${subject.name} was asked, year by year. Click a cell to see the questions.`}
      />
      {controls}
      <ErrorAlert error={error} onRetry={load} />
      {loading && !data && <Loading />}
      {data && data.years.length === 0 && (
        <EmptyState icon="grid-3x3" title="No papers for this filter">
          Try &quot;All papers&quot;, or upload some question papers first.
        </EmptyState>
      )}
      {data && data.years.length > 0 && (
        <>
          <Card className={`mb-4 ${loading ? 'opacity-50' : ''}`}>
            <Card.Body className="p-2 p-md-3">
              <HeatmapGrid data={data} metric={metric} onCellClick={openCell} />
            </Card.Body>
          </Card>

          {insights && (
            <Row className="g-3 mb-4">
              <Col md={4}>
                <Card className="insight-card h-100 insight-hot">
                  <Card.Body>
                    <div className="insight-title"><i className="bi bi-fire me-1" />Asked every year</div>
                    {insights.every.length ? (
                      <ul className="mb-0 ps-3">{insights.every.map((r) => <li key={r.id}>{r.label}</li>)}</ul>
                    ) : (
                      <p className="mb-0 small text-muted">No {groupBy} appeared in every year.</p>
                    )}
                  </Card.Body>
                </Card>
              </Col>
              <Col md={4}>
                <Card className="insight-card h-100 insight-peak">
                  <Card.Body>
                    <div className="insight-title"><i className="bi bi-graph-up-arrow me-1" />Biggest single year</div>
                    {insights.hottest && insights.hottest.v > 0 ? (
                      <p className="mb-0">
                        <strong>{insights.hottest.label}</strong> in {insights.hottest.y}:{' '}
                        {insights.hottest.v} {metric === 'marks' ? 'marks' : 'questions'}
                      </p>
                    ) : (
                      <p className="mb-0 small text-muted">No data.</p>
                    )}
                  </Card.Body>
                </Card>
              </Col>
              <Col md={4}>
                <Card className="insight-card h-100 insight-cold">
                  <Card.Body>
                    <div className="insight-title"><i className="bi bi-snow me-1" />Rarely asked (0–1 years)</div>
                    {insights.rare.length ? (
                      <ul className="mb-0 ps-3">{insights.rare.map((r) => <li key={r.id}>{r.label}</li>)}</ul>
                    ) : (
                      <p className="mb-0 small text-muted">Every {groupBy} was asked in at least two years.</p>
                    )}
                  </Card.Body>
                </Card>
              </Col>
            </Row>
          )}

          <Row className="g-4">
            <Col lg={6}>
              <Card className="h-100">
                <Card.Header><i className="bi bi-bar-chart-line me-2 text-brand" />{groupBy === 'unit' ? 'Unit' : 'Topic'} frequency{examType ? ` · ${examLabel(examType)}` : ''}</Card.Header>
                <Card.Body>
                  <div style={{ height: Math.max(240, (barData?.labels.length || 0) * 30) }}>
                    {barData && (
                      <Bar
                        data={barData}
                        options={{
                          indexAxis: 'y',
                          plugins: { legend: { display: false } },
                          scales: { x: { beginAtZero: true, ticks: { precision: 0 } }, y: { grid: { display: false } } },
                        }}
                      />
                    )}
                  </div>
                </Card.Body>
              </Card>
            </Col>
            <Col lg={6}>
              <Card className="h-100">
                <Card.Header><i className="bi bi-graph-up me-2 text-brand" />Year-wise trend by unit (all papers)</Card.Header>
                <Card.Body>
                  <div style={{ height: 320 }}>
                    {lineData && (
                      <Line
                        data={lineData}
                        options={{
                          interaction: { mode: 'index', intersect: false },
                          plugins: { legend: { position: 'bottom' } },
                          scales: { y: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: metric === 'marks' ? 'Marks' : 'Questions' } } },
                        }}
                      />
                    )}
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </>
      )}
      <QuestionsModal show={Boolean(modal)} onHide={() => setModal(null)} {...(modal || {})} />
    </>
  );
}
