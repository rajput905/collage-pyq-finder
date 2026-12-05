import { useState } from 'react';
import { Alert, Badge, Button, Card, Col, Form, ListGroup, Modal, Row, Spinner, Table } from 'react-bootstrap';
import { subjectsApi } from '../api';
import { errorMessage } from '../api/client';
import { UnitBadge } from '../components/badges';
import { EmptyState, Loading, PageHeader } from '../components/common';
import { useAuth } from '../context/AuthContext';
import { useSubject } from '../context/SubjectContext';

export default function Subjects() {
  const { subjects, subject, subjectId, setSubjectId, loading, refreshSubjects, refreshSubject } = useSubject();
  const { isAdmin } = useAuth();
  const [showNew, setShowNew] = useState(false);

  const refreshAll = async () => {
    await refreshSubjects();
    await refreshSubject();
  };

  return (
    <>
      <PageHeader
        icon="journal-bookmark"
        title="Subjects & topics"
        subtitle="Set up each subject's units and topics. Uploaded questions are tagged with these topics."
        actions={
          <Button onClick={() => setShowNew(true)}>
            <i className="bi bi-plus-lg me-1" />New subject
          </Button>
        }
      />
      {loading && <Loading />}
      {!loading && subjects.length === 0 && (
        <EmptyState icon="journal-plus" title="No subjects yet" action={<Button onClick={() => setShowNew(true)}>Create the first subject</Button>}>
          A subject has a short code (e.g. OS), and topics grouped by unit.
        </EmptyState>
      )}
      {!loading && subjects.length > 0 && (
        <Row className="g-4">
          <Col lg={4}>
            <ListGroup className="subject-list">
              {subjects.map((s) => (
                <ListGroup.Item key={s._id} action active={s._id === subjectId} onClick={() => setSubjectId(s._id)}>
                  <div className="d-flex justify-content-between align-items-center">
                    <span className="fw-semibold">{s.code}</span>
                    <Badge bg={s._id === subjectId ? 'light' : 'secondary'} text={s._id === subjectId ? 'dark' : undefined}>{s.questionCount} Qs</Badge>
                  </div>
                  <div className="small">{s.name}</div>
                  <div className="small opacity-75">{s.unitCount} units · {s.topicCount} topics</div>
                </ListGroup.Item>
              ))}
            </ListGroup>
          </Col>
          <Col lg={8}>
            {subject ? <SubjectEditor key={subject._id} subject={subject} isAdmin={isAdmin} onChange={refreshAll} /> : <Loading />}
          </Col>
        </Row>
      )}
      <NewSubjectModal
        show={showNew}
        onHide={() => setShowNew(false)}
        onCreated={async (s) => {
          setShowNew(false);
          await refreshSubjects();
          setSubjectId(s._id);
        }}
      />
    </>
  );
}

function SubjectEditor({ subject, isAdmin, onChange }) {
  const [error, setError] = useState('');
  const [info, setInfo] = useState({ name: subject.name, branch: subject.branch || '', semester: subject.semester || '', description: subject.description || '' });
  const [savingInfo, setSavingInfo] = useState(false);
  const [newTopic, setNewTopic] = useState({ unit: '', name: '', estimatedHours: 4 });

  const run = async (fn) => {
    setError('');
    try {
      await fn();
      await onChange();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const saveInfo = async (e) => {
    e.preventDefault();
    setSavingInfo(true);
    await run(() => subjectsApi.update(subject._id, info));
    setSavingInfo(false);
  };

  const addTopic = async (e) => {
    e.preventDefault();
    await run(async () => {
      await subjectsApi.addTopic(subject._id, newTopic);
      setNewTopic((t) => ({ unit: t.unit, name: '', estimatedHours: 4 }));
    });
  };

  const removeSubject = async () => {
    const typed = window.prompt(`This deletes ${subject.code} with ALL its topics, questions and student progress.\nType the subject code (${subject.code}) to confirm:`);
    if (typed !== subject.code) return;
    await run(() => subjectsApi.remove(subject._id));
  };

  return (
    <>
      {error && <Alert variant="danger" onClose={() => setError('')} dismissible>{error}</Alert>}
      <Card className="mb-4">
        <Card.Header>Subject details · <code>{subject.code}</code></Card.Header>
        <Card.Body>
          <Form onSubmit={saveInfo}>
            <Row className="g-2">
              <Col md={6}>
                <Form.Label className="small" htmlFor="s-name">Name</Form.Label>
                <Form.Control id="s-name" required value={info.name} onChange={(e) => setInfo({ ...info, name: e.target.value })} />
              </Col>
              <Col xs={7} md={4}>
                <Form.Label className="small" htmlFor="s-branch">Branch</Form.Label>
                <Form.Control id="s-branch" value={info.branch} onChange={(e) => setInfo({ ...info, branch: e.target.value })} />
              </Col>
              <Col xs={5} md={2}>
                <Form.Label className="small" htmlFor="s-sem">Semester</Form.Label>
                <Form.Control id="s-sem" type="number" min={1} max={10} value={info.semester} onChange={(e) => setInfo({ ...info, semester: e.target.value })} />
              </Col>
              <Col xs={12}>
                <Form.Label className="small" htmlFor="s-desc">Description</Form.Label>
                <Form.Control id="s-desc" value={info.description} onChange={(e) => setInfo({ ...info, description: e.target.value })} />
              </Col>
            </Row>
            <div className="d-flex justify-content-between mt-3">
              <Button type="submit" size="sm" disabled={savingInfo}>{savingInfo ? <Spinner size="sm" animation="border" /> : 'Save details'}</Button>
              {isAdmin && (
                <Button size="sm" variant="outline-danger" onClick={removeSubject}>
                  <i className="bi bi-trash me-1" />Delete subject
                </Button>
              )}
            </div>
          </Form>
        </Card.Body>
      </Card>

      <Card>
        <Card.Header>Topics ({subject.topics.length})</Card.Header>
        <Table responsive className="mb-0 align-middle">
          <thead>
            <tr>
              <th style={{ width: 90 }}>Unit</th>
              <th>Topic name</th>
              <th style={{ width: 110 }} title="Study hours a student needs; used by the planner">Hours</th>
              <th style={{ width: 120 }} />
            </tr>
          </thead>
          <tbody>
            {subject.topics.map((t) => (
              <TopicRow key={`${t._id}-${t.updatedAt}`} topic={t} run={run} />
            ))}
            <tr className="table-light">
              <td>
                <Form.Control size="sm" type="number" min={1} max={20} placeholder="1" value={newTopic.unit} onChange={(e) => setNewTopic({ ...newTopic, unit: e.target.value })} aria-label="New topic unit" form="add-topic" required />
              </td>
              <td>
                <Form.Control size="sm" placeholder="New topic name" value={newTopic.name} onChange={(e) => setNewTopic({ ...newTopic, name: e.target.value })} aria-label="New topic name" form="add-topic" required />
              </td>
              <td>
                <Form.Control size="sm" type="number" min={0.5} max={100} step={0.5} value={newTopic.estimatedHours} onChange={(e) => setNewTopic({ ...newTopic, estimatedHours: e.target.value })} aria-label="New topic hours" form="add-topic" />
              </td>
              <td className="text-end">
                <form id="add-topic" onSubmit={addTopic}>
                  <Button type="submit" size="sm" variant="success"><i className="bi bi-plus-lg me-1" />Add</Button>
                </form>
              </td>
            </tr>
          </tbody>
        </Table>
        <Card.Footer className="small text-muted">
          Deleting a topic keeps its questions but marks them as untagged. Topic names must match the <code>topic</code> column in CSV uploads.
        </Card.Footer>
      </Card>
    </>
  );
}

function TopicRow({ topic, run }) {
  const [t, setT] = useState({ unit: topic.unit, name: topic.name, estimatedHours: topic.estimatedHours });
  const dirty = Number(t.unit) !== topic.unit || t.name !== topic.name || Number(t.estimatedHours) !== topic.estimatedHours;
  return (
    <tr>
      <td>
        <div className="d-flex align-items-center gap-1">
          <Form.Control size="sm" type="number" min={1} max={20} value={t.unit} onChange={(e) => setT({ ...t, unit: e.target.value })} aria-label="Unit" />
        </div>
      </td>
      <td>
        <div className="d-flex align-items-center gap-2">
          <UnitBadge unit={topic.unit} />
          <Form.Control size="sm" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} aria-label="Topic name" />
        </div>
      </td>
      <td>
        <Form.Control size="sm" type="number" min={0.5} max={100} step={0.5} value={t.estimatedHours} onChange={(e) => setT({ ...t, estimatedHours: e.target.value })} aria-label="Hours" />
      </td>
      <td className="text-end text-nowrap">
        <Button size="sm" variant={dirty ? 'primary' : 'outline-secondary'} disabled={!dirty} className="me-1" onClick={() => run(() => subjectsApi.updateTopic(topic._id, t))} title="Save">
          <i className="bi bi-check-lg" />
        </Button>
        <Button
          size="sm"
          variant="outline-danger"
          title="Delete topic"
          onClick={() => window.confirm(`Delete topic "${topic.name}"? Its questions become untagged.`) && run(() => subjectsApi.deleteTopic(topic._id))}
        >
          <i className="bi bi-trash" />
        </Button>
      </td>
    </tr>
  );
}

const blankTopic = () => ({ unit: '', name: '', estimatedHours: 4 });

function NewSubjectModal({ show, onHide, onCreated }) {
  const [form, setForm] = useState({ name: '', code: '', branch: 'BTech', semester: '', description: '' });
  const [topics, setTopics] = useState([{ ...blankTopic(), unit: 1 }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const setTopic = (i, key, value) => setTopics((ts) => ts.map((t, j) => (j === i ? { ...t, [key]: value } : t)));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { subject } = await subjectsApi.create({ ...form, topics: topics.filter((t) => t.name.trim()) });
      setForm({ name: '', code: '', branch: 'BTech', semester: '', description: '' });
      setTopics([{ ...blankTopic(), unit: 1 }]);
      onCreated(subject);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal show={show} onHide={onHide} size="lg" centered>
      <Form onSubmit={submit}>
        <Modal.Header closeButton>
          <Modal.Title>New subject</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <Row className="g-2 mb-3">
            <Col md={6}>
              <Form.Label className="small" htmlFor="n-name">Subject name</Form.Label>
              <Form.Control id="n-name" required placeholder="Database Management Systems" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Col>
            <Col xs={6} md={3}>
              <Form.Label className="small" htmlFor="n-code">Code</Form.Label>
              <Form.Control id="n-code" required placeholder="DBMS" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
            </Col>
            <Col xs={6} md={3}>
              <Form.Label className="small" htmlFor="n-sem">Semester</Form.Label>
              <Form.Control id="n-sem" type="number" min={1} max={10} value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value })} />
            </Col>
          </Row>
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span className="fw-semibold small">Topics</span>
            <Button size="sm" variant="outline-primary" onClick={() => setTopics((ts) => [...ts, { ...blankTopic(), unit: ts.length ? ts[ts.length - 1].unit : 1 }])}>
              <i className="bi bi-plus-lg me-1" />Add topic
            </Button>
          </div>
          {topics.map((t, i) => (
            <Row key={i} className="g-2 mb-2 align-items-center">
              <Col xs={3} md={2}>
                <Form.Control size="sm" type="number" min={1} max={20} required placeholder="Unit" value={t.unit} onChange={(e) => setTopic(i, 'unit', e.target.value)} aria-label="Unit" />
              </Col>
              <Col>
                <Form.Control size="sm" required placeholder="Topic name, e.g. Normalization" value={t.name} onChange={(e) => setTopic(i, 'name', e.target.value)} aria-label="Topic name" />
              </Col>
              <Col xs={3} md={2}>
                <Form.Control size="sm" type="number" min={0.5} max={100} step={0.5} value={t.estimatedHours} onChange={(e) => setTopic(i, 'estimatedHours', e.target.value)} aria-label="Hours" title="Study hours" />
              </Col>
              <Col xs="auto">
                <Button size="sm" variant="outline-danger" disabled={topics.length === 1} onClick={() => setTopics((ts) => ts.filter((_, j) => j !== i))} aria-label="Remove topic">
                  <i className="bi bi-x-lg" />
                </Button>
              </Col>
            </Row>
          ))}
          <Form.Text>Columns: unit number · topic name · estimated study hours (used by the planner).</Form.Text>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={onHide}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? <Spinner size="sm" animation="border" /> : 'Create subject'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
