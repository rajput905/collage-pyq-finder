import { useEffect, useState } from 'react';
import { Badge, ListGroup, Modal } from 'react-bootstrap';
import { questionsApi } from '../api';
import { errorMessage } from '../api/client';
import { ErrorAlert, Loading } from './common';
import { PaperBadge, TopicSourceBadge, UnitBadge } from './badges';

/** Lists the questions behind a heatmap cell (or any filter). */
export default function QuestionsModal({ show, onHide, title, subtitle, filters }) {
  const [state, setState] = useState({ loading: false, error: '', items: [], total: 0 });

  useEffect(() => {
    if (!show || !filters) return;
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: '' }));
    questionsApi
      .list({ ...filters, limit: 200 })
      .then((d) => alive && setState({ loading: false, error: '', items: d.items, total: d.total }))
      .catch((err) => alive && setState({ loading: false, error: errorMessage(err), items: [], total: 0 }));
    return () => {
      alive = false;
    };
  }, [show, filters]);

  return (
    <Modal show={show} onHide={onHide} size="lg" scrollable centered>
      <Modal.Header closeButton>
        <Modal.Title as="div">
          <div className="h5 mb-0">{title}</div>
          {subtitle && <div className="small text-muted">{subtitle}</div>}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {state.loading && <Loading />}
        <ErrorAlert error={state.error} />
        {!state.loading && !state.error && (
          <>
            <div className="small text-muted mb-2">
              {state.total} question{state.total === 1 ? '' : 's'}
            </div>
            <ListGroup variant="flush">
              {state.items.map((q) => (
                <ListGroup.Item key={q._id} className="px-0">
                  <div className="d-flex gap-2">
                    {q.questionNo && <Badge bg="light" text="dark" className="align-self-start border">{q.questionNo}</Badge>}
                    <div className="flex-grow-1">
                      <div>{q.text}</div>
                      <div className="d-flex flex-wrap gap-2 mt-1 align-items-center">
                        <PaperBadge year={q.examYear} examType={q.examType} marks={q.marks} />
                        {q.topic ? <span className="small text-muted">{q.topic.name}</span> : <UnitBadge unit={q.unit} />}
                        <TopicSourceBadge question={q} />
                      </div>
                    </div>
                  </div>
                </ListGroup.Item>
              ))}
            </ListGroup>
          </>
        )}
      </Modal.Body>
    </Modal>
  );
}
