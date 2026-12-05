import api from './client';

const data = (p) => p.then((r) => r.data);

export const authApi = {
  login: (body) => data(api.post('/auth/login', body)),
  signup: (body) => data(api.post('/auth/signup', body)),
  me: () => data(api.get('/auth/me')),
};

export const subjectsApi = {
  list: () => data(api.get('/subjects')),
  get: (id) => data(api.get(`/subjects/${id}`)),
  create: (body) => data(api.post('/subjects', body)),
  update: (id, body) => data(api.patch(`/subjects/${id}`, body)),
  remove: (id) => data(api.delete(`/subjects/${id}`)),
  addTopic: (id, body) => data(api.post(`/subjects/${id}/topics`, body)),
  updateTopic: (topicId, body) => data(api.patch(`/subjects/topics/${topicId}`, body)),
  deleteTopic: (topicId) => data(api.delete(`/subjects/topics/${topicId}`)),
};

export const questionsApi = {
  list: (params) => data(api.get('/questions', { params })),
  create: (body) => data(api.post('/questions', body)),
  update: (id, body) => data(api.patch(`/questions/${id}`, body)),
  remove: (id) => data(api.delete(`/questions/${id}`)),
  upload: (formData, onUploadProgress) => data(api.post('/questions/upload', formData, { onUploadProgress })),
  undoBatch: (batchId) => data(api.delete(`/questions/batch/${batchId}`)),
  suggestTopic: (body) => data(api.post('/questions/suggest-topic', body)),
};

export const analyticsApi = {
  heatmap: (params) => data(api.get('/analytics/heatmap', { params })),
  frequency: (subject) => data(api.get('/analytics/frequency', { params: { subject } })),
  trend: (subject) => data(api.get('/analytics/trend', { params: { subject } })),
  summary: (subject) => data(api.get('/analytics/summary', { params: { subject } })),
};

export const progressApi = {
  list: (subject) => data(api.get('/progress', { params: { subject } })),
  set: (topicId, status) => data(api.put(`/progress/${topicId}`, { status })),
};

export const plannerApi = {
  generate: (body) => data(api.post('/planner/generate', body)),
};

export const searchApi = {
  suggest: (subject, q, signal) => data(api.get('/search/suggest', { params: { subject, q }, signal })),
  search: (params) => data(api.get('/search', { params })),
};

export const mlApi = {
  status: () => data(api.get('/ml/status')),
  retrain: (subject) => data(api.post('/ml/retrain', { subject })),
};
