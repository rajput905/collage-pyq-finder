import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { subjectsApi } from '../api';
import { errorMessage } from '../api/client';

const SubjectContext = createContext(null);
const KEY = 'pyq_subject';

/** Holds the subject list and the subject the user picked in the navbar. */
export function SubjectProvider({ children }) {
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectIdState] = useState(() => localStorage.getItem(KEY) || '');
  const [subject, setSubject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refreshSubjects = useCallback(async () => {
    try {
      const d = await subjectsApi.list();
      setSubjects(d.subjects);
      setError('');
      return d.subjects;
    } catch (err) {
      setError(errorMessage(err));
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSubjects();
  }, [refreshSubjects]);

  // Keep a valid selection.
  useEffect(() => {
    if (loading) return;
    if (!subjects.length) {
      setSubject(null);
      return;
    }
    if (!subjects.some((s) => s._id === subjectId)) {
      setSubjectIdState(subjects[0]._id);
      localStorage.setItem(KEY, subjects[0]._id);
    }
  }, [subjects, subjectId, loading]);

  const refreshSubject = useCallback(async () => {
    if (!subjectId) return;
    try {
      const d = await subjectsApi.get(subjectId);
      setSubject(d.subject);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [subjectId]);

  useEffect(() => {
    if (subjectId && subjects.some((s) => s._id === subjectId)) refreshSubject();
  }, [subjectId, subjects, refreshSubject]);

  const setSubjectId = useCallback((id) => {
    setSubjectIdState(id);
    localStorage.setItem(KEY, id);
  }, []);

  const value = useMemo(
    () => ({
      subjects,
      subjectId: subject && subject._id === subjectId ? subjectId : '',
      subject: subject && subject._id === subjectId ? subject : null,
      topics: subject && subject._id === subjectId ? subject.topics : [],
      loading,
      error,
      setSubjectId,
      refreshSubjects,
      refreshSubject,
    }),
    [subjects, subjectId, subject, loading, error, setSubjectId, refreshSubjects, refreshSubject]
  );
  return <SubjectContext.Provider value={value}>{children}</SubjectContext.Provider>;
}

export const useSubject = () => useContext(SubjectContext);
