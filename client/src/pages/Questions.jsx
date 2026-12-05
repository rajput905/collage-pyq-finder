import { useCallback, useEffect, useState } from 'react';
import { Button, Card, Col, Form, Pagination, Row, Spinner, Table } from 'react-bootstrap';
import { useSearchParams } from 'react-router-dom';
import { analyticsApi, questionsApi } from '../api';
import { errorMessage } from '../api/client';
import { PaperBadge, TopicSourceBadge } from '../components/badges';
import { EmptyState, ErrorAlert, Loading, PageHeader } from '../components/common';
import SubjectGate from '../components/SubjectGate';
import { useAuth } from '../context/AuthContext';
import { EXAM_TYPES } from '../utils/constants';

export default function Questions() {
  return <SubjectGate>{(subject) => <QuestionsBody subject={subject} />}</SubjectGate>;
}

function QuestionsBody({ subject }) {
  const { isCR } = useAuth();
  const [params, setParams] = useSearchParams();
  const f = {
    examYear: params.get('year') || '',
    examType: params.get('exam') || '',
    unit: params.get('unit') || '',
    topic: params.get('topic') || '',
    needsReview: params.get('needsReview') === 'true',
    q: params.get('q') || '',
    page: Number(params.get('page') || 1),
  };
  const [text, setText] = useState(f.q);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [years, setYears] = useState([]);
  const [busy, setBusy] = useState({});

  const topics = subject.topics || [];
  const units = [...new Set(topics.map((t) => t.unit))].sort((a, b) => a - b);

  useEffect(() => {
    analyticsApi.summary(subject._id).then((s) => setYears(s.years.slice().reverse())).catch(() => {});
  }, [subject._id]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const d = await questionsApi.list({
        subject: subject._id,
        examYear: f.examYear || undefined,
        examType: f.examType || undefined,
        unit: f.unit || undefined,
        topic: f.topic || undefined,
        needsReview: f.needsReview ? 'true' : undefined,
        q: f.q || undefined,
        page: f.page,
        limit: 20,
      });
      setData(d);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject._id, params.toString()]);

  useEffect(() => {
    load();
  }, [load]);

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const updateQuestion = async (id, body) => {
    setBusy((b) => ({ ...b, [id]: true }));
    try {
      const { question } = await questionsApi.update(id, body);
      setData((d) => ({ ...d, items: d.items.map((q) => (q._id === id ? question : q)) }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy((b) => ({ ...b, [id]: false }));
    }
  };

  const deleteQuestion = async (q) => {
    if (!window.confirm(`Delete this question?\n\n"${q.text.slice(0, 120)}"`)) return;
    setBusy((b) => ({ ...b, [q._id]: true }));
    try {
      await questionsApi.remove(q._id);
      load();
    } catch (err) {
      setError(errorMessage(err));
      setBusy((b) => ({ ...b, [q._id]: false }));
    }
  };

  const pages = data?.pages || 1;
  const pageItems = [];
  const startPage = Math.max(1, Math.min(f.page - 2, pages - 4));
  for (let p = startPage; p <= Math.min(pages, startPage + 4); p += 1) pageItems.push(p);

  return (
    <>
      <PageHeader
        icon="list-ul"
        title="All questions"
        subtitle={isCR ? 'Browse every uploaded question. Fix topics here: your changes also help retrain the tagger.' : `Every uploaded question of ${subject.name}.`}
      />
      <Card className="mb-3">
        <Card.Body>
          <Row className="g-2">
            <Col md={3}>
              <Form
                onSubmit={(e) => {
                  e.preventDefault();
                  setFilter('q', text.trim());
                }}
              >
                <Form.Control size="sm" placeholder="Text contains… (Enter)" value={text} onChange={(e) => setText(e.target.value)} aria-label="Text filter" />
              </Form>
            </Col>
            <Col xs={6} md={2}>
              <Form.Select size="sm" value={f.examYear} onChange={(e) => setFilter('year', e.target.value)} aria-label="Year">
                <option value="">All years</option>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </Form.Select>
            </Col>
            <Col xs={6} md={2}>
              <Form.Select size="sm" value={f.examType} onChange={(e) => setFilter('exam', e.target.value)} aria-label="Exam type">
                <option value="">All exams</option>
                {EXAM_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </Form.Select>
            </Col>
            <Col xs={6} md={2}>
              <Form.Select size="sm" value={f.unit} onChange={(e) => setFilter('unit', e.target.value)} aria-label="Unit">
                <option value="">All units</option>
                {units.map((u) => <option key={u} value={u}>Unit {u}</option>)}
              </Form.Select>
            </Col>
            <Col xs={6} md={3}>
              <Form.Select size="sm" value={f.topic} onChange={(e) => setFilter('topic', e.target.value)} aria-label="Topic">
                <option value="">All topics</option>
                <option value="none">Untagged only</option>
                {topics.map((t) => <option key={t._id} value={t._id}>U{t.unit} · {t.name}</option>)}
              </Form.Select>
            </Col>
          </Row>
          <div className="d-flex flex-wrap justify-content-between align-items-center mt-2 gap-2">
            <Form.Check
              type="switch"
              id="needs-review"
              label="Only questions that need a topic review"
              checked={f.needsReview}
              onChange={(e) => setFilter('needsReview', e.target.checked ? 'true' : '')}
            />
            {[...params.keys()].length > 0 && (
              <Button
                size="sm"
                variant="link"
                onClick={() => {
                  setText('');
                  setParams(new URLSearchParams());
                }}
              >
                Clear filters
              </Button>
            )}
          </div>
        </Card.Body>
      </Card>

      <ErrorAlert error={error} onRetry={load} />
      {loading && !data && <Loading />}
      {data && data.total === 0 && (
        <EmptyState icon="funnel" title={f.needsReview ? 'Nothing to review' : 'No questions match'}>
          {f.needsReview ? 'Every question has a confident topic. Nice work!' : 'Try clearing some filters.'}
        </EmptyState>
      )}
      {data && data.total > 0 && (
        <Card className={loading ? 'opacity-50' : ''}>
          <Card.Header className="small text-muted">
            {data.total} question{data.total === 1 ? '' : 's'} · page {data.page} of {data.pages}
          </Card.Header>
          <Table responsive hover className="mb-0 align-middle questions-table">
            <thead>
              <tr>
                <th style={{ width: '46%' }}>Question</th>
                <th>Paper</th>
                <th style={{ minWidth: 220 }}>Topic</th>
                {isCR && <th className="text-end">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {data.items.map((q) => (
                <tr key={q._id} className={q.needsReview ? 'row-review' : ''}>
                  <td>
                    {q.questionNo && <span className="text-muted small me-1">{q.questionNo}.</span>}
                    {q.text}
                  </td>
                  <td className="text-nowrap"><PaperBadge year={q.examYear} examType={q.examType} marks={q.marks} /></td>
                  <td>
                    {isCR ? (
                      <Form.Select
                        size="sm"
                        value={q.topic?._id || ''}
                        disabled={busy[q._id]}
                        onChange={(e) => updateQuestion(q._id, { topic: e.target.value || null })}
                        aria-label="Topic"
                      >
                        <option value="">— Untagged —</option>
                        {topics.map((t) => <option key={t._id} value={t._id}>U{t.unit} · {t.name}</option>)}
                      </Form.Select>
                    ) : (
                      <span className="small">{q.topic ? `U${q.topic.unit} · ${q.topic.name}` : 'Untagged'}</span>
                    )}
                    <div className="mt-1"><TopicSourceBadge question={q} /></div>
                  </td>
                  {isCR && (
                    <td className="text-end text-nowrap">
                      {busy[q._id] && <Spinner size="sm" animation="border" className="me-2" />}
                      {q.needsReview && q.topic && (
                        <Button size="sm" variant="outline-success" className="me-1" title="Topic is correct" onClick={() => updateQuestion(q._id, { needsReview: false })}>
                          <i className="bi bi-check-lg" />
                        </Button>
                      )}
                      <Button size="sm" variant="outline-danger" title="Delete question" onClick={() => deleteQuestion(q)}>
                        <i className="bi bi-trash" />
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
          {pages > 1 && (
            <Card.Footer className="d-flex justify-content-center">
              <Pagination size="sm" className="mb-0">
                <Pagination.Prev disabled={f.page <= 1} onClick={() => setFilter('page', String(f.page - 1))} />
                {pageItems.map((p) => (
                  <Pagination.Item key={p} active={p === f.page} onClick={() => setFilter('page', String(p))}>{p}</Pagination.Item>
                ))}
                <Pagination.Next disabled={f.page >= pages} onClick={() => setFilter('page', String(f.page + 1))} />
              </Pagination>
            </Card.Footer>
          )}
        </Card>
      )}
    </>
  );
}
