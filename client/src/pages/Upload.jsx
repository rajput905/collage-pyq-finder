import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Badge, Button, Card, Col, Form, ProgressBar, Row, Spinner, Table } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { mlApi, questionsApi } from '../api';
import { errorMessage } from '../api/client';
import { PageHeader } from '../components/common';
import SubjectGate from '../components/SubjectGate';
import { useSubject } from '../context/SubjectContext';
import { EXAM_TYPES } from '../utils/constants';

export default function Upload() {
  return <SubjectGate>{(subject) => <UploadBody subject={subject} />}</SubjectGate>;
}

function MlStatus({ status, onRefresh }) {
  if (!status) return <Badge bg="secondary-subtle" text="secondary-emphasis"><Spinner size="sm" animation="grow" className="me-1" />Checking ML service…</Badge>;
  if (!status.available) {
    return (
      <span className="d-inline-flex align-items-center gap-2">
        <Badge bg="danger-subtle" text="danger-emphasis"><i className="bi bi-cpu me-1" />Auto-tagging offline</Badge>
        <Button size="sm" variant="link" className="p-0" onClick={onRefresh}>Re-check</Button>
      </span>
    );
  }
  return <Badge bg="success-subtle" text="success-emphasis"><i className="bi bi-cpu me-1" />Auto-tagging online</Badge>;
}

function UploadBody({ subject }) {
  const { refreshSubjects } = useSubject();
  const [ml, setMl] = useState(null);
  const checkMl = useCallback(() => {
    setMl(null);
    mlApi.status().then(setMl).catch(() => setMl({ available: false }));
  }, []);
  useEffect(checkMl, [checkMl]);
  const subjectModel = ml?.subjects?.[subject.code];

  return (
    <>
      <PageHeader
        icon="cloud-arrow-up"
        title="Upload question papers"
        subtitle={`Adding questions to ${subject.code} · ${subject.name}. Change the subject from the top bar.`}
        actions={<MlStatus status={ml} onRefresh={checkMl} />}
      />
      {ml && ml.available && !subjectModel && (
        <Alert variant="warning" className="small">
          The ML service has no model for subject code <strong>{subject.code}</strong> yet, so new questions will be saved as
          &ldquo;needs review&rdquo;. Tag some questions by hand, then use <em>Retrain the tagger</em> below.
        </Alert>
      )}
      {ml && !ml.available && (
        <Alert variant="secondary" className="small">
          <i className="bi bi-info-circle me-1" />
          The Python ML service is not running, so questions without a topic are saved as <strong>needs review</strong>. You can tag them on the Questions page. Start it with <code>npm run dev</code> (see README).
        </Alert>
      )}
      <Row className="g-4">
        <Col xl={7}>
          <CsvUpload subject={subject} onDone={refreshSubjects} />
        </Col>
        <Col xl={5}>
          <SingleQuestion subject={subject} mlAvailable={Boolean(ml?.available)} />
          <RetrainCard subject={subject} model={subjectModel} mlAvailable={Boolean(ml?.available)} onDone={checkMl} />
        </Col>
      </Row>
    </>
  );
}

function CsvUpload({ subject, onDone }) {
  const [file, setFile] = useState(null);
  const [drag, setDrag] = useState(false);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [undone, setUndone] = useState(null);
  const inputRef = useRef(null);

  const pick = (f) => {
    setError('');
    setResult(null);
    setUndone(null);
    if (!f) return;
    if (!f.name.toLowerCase().endsWith('.csv')) {
      setError('Please choose a .csv file (in Excel: File → Save As → CSV UTF-8).');
      return;
    }
    setFile(f);
  };

  const upload = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    setProgress(0);
    const fd = new FormData();
    fd.append('subject', subject._id);
    fd.append('file', file);
    try {
      const r = await questionsApi.upload(fd, (e) => e.total && setProgress(Math.round((e.loaded / e.total) * 100)));
      setResult(r);
      setFile(null);
      if (inputRef.current) inputRef.current.value = '';
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    if (!result?.batchId || !window.confirm(`Remove the ${result.inserted} questions added by this upload?`)) return;
    try {
      const r = await questionsApi.undoBatch(result.batchId);
      setUndone(r.deleted);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Card>
      <Card.Header><i className="bi bi-filetype-csv me-2 text-success" />Upload a CSV file</Card.Header>
      <Card.Body>
        <label
          className={`dropzone ${drag ? 'drag' : ''} ${file ? 'has-file' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            pick(e.dataTransfer.files[0]);
          }}
        >
          <input ref={inputRef} type="file" accept=".csv,text/csv" className="d-none" onChange={(e) => pick(e.target.files[0])} />
          <i className={`bi ${file ? 'bi-file-earmark-check' : 'bi-cloud-arrow-up'} fs-1`} />
          {file ? (
            <>
              <div className="fw-semibold mt-2">{file.name}</div>
              <div className="small text-muted">{(file.size / 1024).toFixed(1)} KB · click to choose another</div>
            </>
          ) : (
            <>
              <div className="fw-semibold mt-2">Drop a CSV here or click to browse</div>
              <div className="small text-muted">Max 2 MB, up to 2000 questions</div>
            </>
          )}
        </label>
        {busy && <ProgressBar now={progress} animated className="mt-3" label={`${progress}%`} />}
        <div className="d-flex flex-wrap gap-2 mt-3">
          <Button onClick={upload} disabled={!file || busy}>
            {busy ? <><Spinner size="sm" animation="border" className="me-1" />Uploading & tagging…</> : <><i className="bi bi-upload me-1" />Upload questions</>}
          </Button>
          <Button variant="outline-secondary" href="/pyq-upload-template.csv" download>
            <i className="bi bi-download me-1" />Template
          </Button>
          <Button variant="outline-secondary" href="/sample-os-2026-untagged.csv" download>
            <i className="bi bi-file-earmark-text me-1" />Sample (untagged)
          </Button>
        </div>
        {error && <Alert variant="danger" className="mt-3 mb-0">{error}</Alert>}
        {result && <UploadResult result={result} undo={undo} undone={undone} />}

        <hr className="my-4" />
        <h3 className="h6">CSV format</h3>
        <Table size="sm" bordered className="small mb-2 format-table">
          <thead>
            <tr><th>Column</th><th>Required</th><th>Example</th></tr>
          </thead>
          <tbody>
            <tr><td><code>question_text</code></td><td>Yes</td><td>Explain Banker&apos;s algorithm.</td></tr>
            <tr><td><code>exam_year</code></td><td>Yes</td><td>2025</td></tr>
            <tr><td><code>exam_type</code></td><td>Yes</td><td>Mid-Term 1 · Mid-Term 2 · End-Sem</td></tr>
            <tr><td><code>marks</code></td><td>No</td><td>10</td></tr>
            <tr><td><code>unit</code></td><td>No</td><td>3 (helps the tagger)</td></tr>
            <tr><td><code>topic</code></td><td>No</td><td>Must match a topic name; empty = auto-tag</td></tr>
            <tr><td><code>question_no</code></td><td>No</td><td>Q4</td></tr>
          </tbody>
        </Table>
        <p className="small text-muted mb-0">
          Topics of {subject.code}: {(subject.topics || []).map((t) => t.name).join(' · ')}. Re-uploading the same paper skips duplicate questions.
        </p>
      </Card.Body>
    </Card>
  );
}

function UploadResult({ result, undo, undone }) {
  const stats = [
    ['Added', result.inserted, 'success'],
    ['Auto-tagged', result.autoTagged, 'info'],
    ['Need review', result.needsReview, 'warning'],
    ['Duplicates skipped', result.duplicates, 'secondary'],
    ['Rows with errors', result.skipped, 'danger'],
  ];
  return (
    <div className="upload-result mt-3">
      {undone !== null ? (
        <Alert variant="secondary" className="mb-0"><i className="bi bi-arrow-counterclockwise me-1" />Upload undone: {undone} questions removed.</Alert>
      ) : (
        <>
          <Alert variant={result.inserted ? 'success' : 'warning'} className="mb-2">
            <i className={`bi ${result.inserted ? 'bi-check-circle' : 'bi-info-circle'} me-2`} />
            {result.inserted ? `Added ${result.inserted} of ${result.totalRows} rows.` : 'No new questions were added.'}
            {result.mlAvailable === false && ' The ML service was offline, so untagged questions need review.'}
          </Alert>
          <div className="d-flex flex-wrap gap-2 mb-2">
            {stats.map(([label, n, v]) => (
              <Badge key={label} bg={`${v}-subtle`} text={`${v}-emphasis`} className="fs-6 fw-normal">
                <strong>{n}</strong> {label}
              </Badge>
            ))}
          </div>
          {result.errors.length > 0 && (
            <details className="small mb-2" open>
              <summary className="text-danger">Rows skipped ({result.errors.length})</summary>
              <ul className="mb-0 mt-1">{result.errors.slice(0, 50).map((e) => <li key={`e${e.row}`}>Row {e.row}: {e.message}</li>)}</ul>
            </details>
          )}
          {result.warnings.length > 0 && (
            <details className="small mb-2">
              <summary className="text-warning-emphasis">Warnings ({result.warnings.length})</summary>
              <ul className="mb-0 mt-1">{result.warnings.slice(0, 50).map((w, i) => <li key={`w${i}`}>Row {w.row}: {w.message}</li>)}</ul>
            </details>
          )}
          <div className="d-flex flex-wrap gap-2">
            {result.needsReview > 0 && (
              <Button as={Link} to="/questions?needsReview=true" size="sm" variant="warning">
                Review {result.needsReview} question{result.needsReview === 1 ? '' : 's'}
              </Button>
            )}
            <Button as={Link} to="/heatmap" size="sm" variant="outline-primary">See heatmap</Button>
            {result.batchId && (
              <Button size="sm" variant="outline-danger" onClick={undo}><i className="bi bi-arrow-counterclockwise me-1" />Undo this upload</Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const thisYear = new Date().getFullYear();
const emptyForm = { text: '', examYear: String(thisYear), examType: 'ENDSEM', marks: '', unit: '', topic: '', questionNo: '' };

function SingleQuestion({ subject, mlAvailable }) {
  const [form, setForm] = useState(emptyForm);
  const [suggest, setSuggest] = useState(null);
  const [busy, setBusy] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [msg, setMsg] = useState(null);
  const topics = subject.topics || [];
  const units = [...new Set(topics.map((t) => t.unit))].sort((a, b) => a - b);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const askMl = async () => {
    setSuggesting(true);
    setSuggest(null);
    try {
      setSuggest(await questionsApi.suggestTopic({ subject: subject._id, text: form.text, unit: form.unit || undefined }));
    } catch (err) {
      setMsg({ variant: 'danger', text: errorMessage(err) });
    } finally {
      setSuggesting(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const { question } = await questionsApi.create({
        subject: subject._id,
        text: form.text,
        examYear: form.examYear,
        examType: form.examType,
        marks: form.marks,
        unit: form.unit || undefined,
        topic: form.topic || undefined,
        questionNo: form.questionNo,
      });
      const how = question.topicSource === 'ml' ? `auto-tagged as “${question.topic.name}” (${Math.round(question.mlConfidence * 100)}%)` : question.topic ? `tagged “${question.topic.name}”` : 'saved as untagged (needs review)';
      setMsg({ variant: 'success', text: `Question added and ${how}.` });
      setForm((f) => ({ ...emptyForm, examYear: f.examYear, examType: f.examType }));
      setSuggest(null);
    } catch (err) {
      setMsg({ variant: 'danger', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const chip = (s, primary) => (
    <button
      key={s.topicId}
      type="button"
      className={`btn btn-sm ${form.topic === s.topicId ? 'btn-primary' : primary ? 'btn-outline-primary' : 'btn-outline-secondary'} rounded-pill`}
      onClick={() => setForm((f) => ({ ...f, topic: s.topicId }))}
    >
      {s.name} · {Math.round(s.confidence * 100)}%
    </button>
  );

  return (
    <Card className="mb-4">
      <Card.Header><i className="bi bi-plus-square me-2 text-brand" />Add one question</Card.Header>
      <Card.Body>
        <Form onSubmit={submit}>
          <Form.Group className="mb-2" controlId="q-text">
            <Form.Label className="small">Question</Form.Label>
            <Form.Control as="textarea" rows={3} required minLength={5} value={form.text} onChange={set('text')} placeholder="Type the question as it appears in the paper" />
          </Form.Group>
          <Row className="g-2 mb-2">
            <Col xs={4}>
              <Form.Label className="small" htmlFor="q-year">Year</Form.Label>
              <Form.Control id="q-year" type="number" min={1990} max={thisYear + 1} required value={form.examYear} onChange={set('examYear')} />
            </Col>
            <Col xs={5}>
              <Form.Label className="small" htmlFor="q-exam">Exam</Form.Label>
              <Form.Select id="q-exam" value={form.examType} onChange={set('examType')}>
                {EXAM_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </Form.Select>
            </Col>
            <Col xs={3}>
              <Form.Label className="small" htmlFor="q-marks">Marks</Form.Label>
              <Form.Control id="q-marks" type="number" min={0} max={100} value={form.marks} onChange={set('marks')} />
            </Col>
          </Row>
          <Row className="g-2 mb-2">
            <Col xs={4}>
              <Form.Label className="small" htmlFor="q-unit">Unit</Form.Label>
              <Form.Select id="q-unit" value={form.unit} onChange={set('unit')}>
                <option value="">Any</option>
                {units.map((u) => <option key={u} value={u}>Unit {u}</option>)}
              </Form.Select>
            </Col>
            <Col xs={8}>
              <Form.Label className="small" htmlFor="q-topic">Topic</Form.Label>
              <Form.Select id="q-topic" value={form.topic} onChange={set('topic')}>
                <option value="">Let the ML model choose</option>
                {topics.filter((t) => !form.unit || t.unit === Number(form.unit)).map((t) => (
                  <option key={t._id} value={t._id}>U{t.unit} · {t.name}</option>
                ))}
              </Form.Select>
            </Col>
          </Row>
          <div className="mb-3">
            <Button size="sm" variant="outline-primary" onClick={askMl} disabled={!mlAvailable || form.text.trim().length < 5 || suggesting}>
              {suggesting ? <Spinner size="sm" animation="border" /> : <><i className="bi bi-stars me-1" />Suggest topic</>}
            </Button>
            {!mlAvailable && <span className="small text-muted ms-2">ML service offline</span>}
            {suggest && !suggest.available && <div className="small text-danger mt-2">ML service is not reachable.</div>}
            {suggest && suggest.available && (
              <div className="d-flex flex-wrap gap-2 mt-2">
                {suggest.suggestion ? chip(suggest.suggestion, true) : <span className="small text-muted">No suggestion.</span>}
                {suggest.alternatives.map((a) => chip(a, false))}
              </div>
            )}
          </div>
          <Button type="submit" disabled={busy} className="w-100">
            {busy ? <Spinner size="sm" animation="border" /> : 'Add question'}
          </Button>
          {msg && <Alert variant={msg.variant} className="mt-3 mb-0 small">{msg.text}</Alert>}
        </Form>
      </Card.Body>
    </Card>
  );
}

function RetrainCard({ subject, model, mlAvailable, onDone }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const retrain = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await mlApi.retrain(subject._id);
      setMsg({ variant: 'success', text: `Retrained on ${r.samples} questions across ${r.topics} topics${r.cv_accuracy != null ? ` · cross-validated accuracy ${Math.round(r.cv_accuracy * 100)}%` : ''}.` });
      onDone();
    } catch (err) {
      setMsg({ variant: 'danger', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <Card.Header><i className="bi bi-cpu me-2 text-brand" />Retrain the tagger</Card.Header>
      <Card.Body className="small">
        <p className="text-muted">
          Sends every hand-tagged (or CR-confirmed) question of {subject.code} to the ML service so it learns your syllabus wording.
        </p>
        {model && (
          <p className="mb-2">
            Current {subject.code} model: {model.samples} examples · {model.topics} topics
            {model.cv_accuracy != null && <> · accuracy ≈ <strong>{Math.round(model.cv_accuracy * 100)}%</strong></>}
          </p>
        )}
        <Button size="sm" variant="outline-primary" onClick={retrain} disabled={!mlAvailable || busy}>
          {busy ? <Spinner size="sm" animation="border" /> : <><i className="bi bi-arrow-repeat me-1" />Retrain now</>}
        </Button>
        {msg && <Alert variant={msg.variant} className="mt-3 mb-0">{msg.text}</Alert>}
      </Card.Body>
    </Card>
  );
}
