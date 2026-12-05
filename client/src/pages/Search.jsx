import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Badge, Card, Col, Form, InputGroup, Row, Spinner } from 'react-bootstrap';
import { useSearchParams } from 'react-router-dom';
import { analyticsApi, searchApi } from '../api';
import { errorMessage } from '../api/client';
import { PaperBadge, UnitBadge } from '../components/badges';
import { EmptyState, ErrorAlert, PageHeader } from '../components/common';
import SubjectGate from '../components/SubjectGate';
import { EXAM_TYPES } from '../utils/constants';
import { Highlight } from '../utils/highlight';

const EXAMPLES = ['banker', 'page fault', 'round robin', 'semaphore', 'disk sched'];

export default function Search() {
  return <SubjectGate>{(subject) => <SearchBody subject={subject} />}</SubjectGate>;
}

function SearchBody({ subject }) {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const filters = { examYear: params.get('year') || '', examType: params.get('exam') || '', unit: params.get('unit') || '' };

  const [input, setInput] = useState(q);
  const [suggestions, setSuggestions] = useState({ words: [], questions: [] });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [years, setYears] = useState([]);
  const boxRef = useRef(null);

  useEffect(() => setInput(q), [q]);

  useEffect(() => {
    analyticsApi.summary(subject._id).then((s) => setYears(s.years.slice().reverse())).catch(() => {});
  }, [subject._id]);

  // Autocomplete (Trie on the server), debounced.
  useEffect(() => {
    if (!input.trim()) {
      setSuggestions({ words: [], questions: [] });
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      searchApi
        .suggest(subject._id, input, ctrl.signal)
        .then((d) => {
          setSuggestions(d);
          setActive(-1);
        })
        .catch(() => {});
    }, 150);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [input, subject._id]);

  // Run the search whenever the URL query or filters change.
  useEffect(() => {
    if (!q.trim()) {
      setResult(null);
      return;
    }
    let alive = true;
    setLoading(true);
    setError('');
    searchApi
      .search({ subject: subject._id, q, examYear: filters.examYear || undefined, examType: filters.examType || undefined, unit: filters.unit || undefined })
      .then((d) => alive && setResult(d))
      .catch((err) => alive && setError(errorMessage(err)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, filters.examYear, filters.examType, filters.unit, subject._id]);

  useEffect(() => {
    const onClick = (e) => boxRef.current && !boxRef.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const runSearch = (text) => {
    const next = new URLSearchParams(params);
    if (text.trim()) next.set('q', text.trim());
    else next.delete('q');
    setParams(next);
    setOpen(false);
  };
  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  };

  // Flat list for keyboard navigation: words first, then questions.
  const options = useMemo(
    () => [
      ...suggestions.words.map((w) => ({ type: 'word', value: w.word, count: w.count })),
      ...suggestions.questions.map((qq) => ({ type: 'question', value: qq.text, id: qq._id })),
    ],
    [suggestions]
  );

  const choose = (opt) => {
    if (opt.type === 'word') {
      const parts = input.trimEnd().split(/\s+/);
      parts[parts.length - 1] = opt.value;
      const text = `${parts.join(' ')} `;
      setInput(text);
      runSearch(text);
    } else {
      setInput(opt.value);
      runSearch(opt.value);
    }
  };

  const onKeyDown = (e) => {
    if (!open || !options.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (a + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a <= 0 ? options.length - 1 : a - 1));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      choose(options[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const unitNumbers = [...new Set((subject.topics || []).map((t) => t.unit))].sort((a, b) => a - b);

  return (
    <>
      <PageHeader icon="search" title="Search questions" subtitle={`Find any question from ${subject.name} papers. Suggestions appear as you type.`} />

      <Card className="mb-4 search-card">
        <Card.Body>
          <Form
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(input);
            }}
          >
            <div className="position-relative" ref={boxRef}>
              <InputGroup size="lg">
                <InputGroup.Text className="bg-white"><i className="bi bi-search" /></InputGroup.Text>
                <Form.Control
                  placeholder="e.g. banker's algorithm, page replacement, semaphore…"
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    setOpen(true);
                  }}
                  onFocus={() => setOpen(true)}
                  onKeyDown={onKeyDown}
                  aria-label="Search questions"
                  aria-autocomplete="list"
                  aria-expanded={open && options.length > 0}
                  aria-controls="search-suggestions"
                  role="combobox"
                  autoComplete="off"
                />
                <button type="submit" className="btn btn-primary px-4">Search</button>
              </InputGroup>
              {open && options.length > 0 && (
                <div className="suggest-box" id="search-suggestions" role="listbox">
                  {suggestions.words.length > 0 && <div className="suggest-head">Words</div>}
                  {options.map((opt, i) => (
                    <div key={`${opt.type}-${opt.value}`}>
                      {opt.type === 'question' && i === suggestions.words.length && <div className="suggest-head">Questions</div>}
                      <button
                        type="button"
                        role="option"
                        aria-selected={i === active}
                        className={`suggest-item ${i === active ? 'active' : ''}`}
                        onMouseEnter={() => setActive(i)}
                        onClick={() => choose(opt)}
                      >
                        {opt.type === 'word' ? (
                          <>
                            <i className="bi bi-type me-2 text-muted" />
                            <span className="fw-medium">{opt.value}</span>
                            <span className="ms-auto small text-muted">{opt.count} question{opt.count === 1 ? '' : 's'}</span>
                          </>
                        ) : (
                          <>
                            <i className="bi bi-question-circle me-2 text-muted" />
                            <span className="text-truncate">{opt.value}</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Form>
          <Row className="g-2 mt-2">
            <Col sm={4}>
              <Form.Select size="sm" value={filters.examYear} onChange={(e) => setFilter('year', e.target.value)} aria-label="Year">
                <option value="">All years</option>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </Form.Select>
            </Col>
            <Col sm={4}>
              <Form.Select size="sm" value={filters.examType} onChange={(e) => setFilter('exam', e.target.value)} aria-label="Exam type">
                <option value="">All exams</option>
                {EXAM_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </Form.Select>
            </Col>
            <Col sm={4}>
              <Form.Select size="sm" value={filters.unit} onChange={(e) => setFilter('unit', e.target.value)} aria-label="Unit">
                <option value="">All units</option>
                {unitNumbers.map((u) => <option key={u} value={u}>Unit {u}</option>)}
              </Form.Select>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      <ErrorAlert error={error} />

      {!q && (
        <EmptyState icon="lightbulb" title="Start typing to search">
          <div>Try one of these:</div>
          <div className="d-flex flex-wrap justify-content-center gap-2 mt-2">
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" className="btn btn-sm btn-outline-primary rounded-pill" onClick={() => runSearch(ex)}>
                {ex}
              </button>
            ))}
          </div>
        </EmptyState>
      )}

      {q && loading && !result && (
        <div className="text-center py-4"><Spinner animation="border" size="sm" /> Searching…</div>
      )}

      {q && result && (
        <div className={loading ? 'opacity-50' : ''}>
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="text-muted small">
              {result.total} result{result.total === 1 ? '' : 's'} for <strong>&ldquo;{result.query}&rdquo;</strong>
            </span>
          </div>
          {result.partial && result.total > 0 && (
            <Alert variant="info" className="py-2 small">No question matched every word, so these match some of them.</Alert>
          )}
          {result.total === 0 && (
            <EmptyState icon="emoji-neutral" title="No questions found">
              Try fewer or shorter words. The search matches word beginnings, so &ldquo;sched&rdquo; finds &ldquo;scheduling&rdquo;.
            </EmptyState>
          )}
          {result.results.map((r) => (
            <Card key={r._id} className="result-card mb-2">
              <Card.Body>
                <div className="d-flex justify-content-between gap-3">
                  <div className="result-text">
                    <Highlight text={r.text} words={result.words} />
                  </div>
                  {r.timesAsked > 1 && (
                    <Badge bg="danger" className="align-self-start text-nowrap" title="Same question appeared in several papers">
                      <i className="bi bi-arrow-repeat me-1" />
                      Asked {r.timesAsked}×
                    </Badge>
                  )}
                </div>
                <div className="d-flex flex-wrap align-items-center gap-2 mt-2">
                  <UnitBadge unit={r.unit} />
                  {r.topic && <span className="small text-muted">{r.topic.name}</span>}
                  <span className="vr mx-1" />
                  {r.occurrences.map((o) => (
                    <PaperBadge key={o._id} year={o.examYear} examType={o.examType} marks={o.marks} />
                  ))}
                </div>
              </Card.Body>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
