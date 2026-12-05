export const EXAM_TYPES = [
  { value: 'MID1', label: 'Mid-Term 1', short: 'Mid 1' },
  { value: 'MID2', label: 'Mid-Term 2', short: 'Mid 2' },
  { value: 'ENDSEM', label: 'End-Sem', short: 'End-Sem' },
];
export const examLabel = (v) => EXAM_TYPES.find((e) => e.value === v)?.label || v;
export const examShort = (v) => EXAM_TYPES.find((e) => e.value === v)?.short || v;

export const STATUSES = [
  { value: 'not_started', label: 'Not started', variant: 'secondary', icon: 'circle' },
  { value: 'in_progress', label: 'In progress', variant: 'warning', icon: 'circle-half' },
  { value: 'done', label: 'Done', variant: 'success', icon: 'check-circle-fill' },
];
export const statusInfo = (v) => STATUSES.find((s) => s.value === v) || STATUSES[0];

// One colour per unit (charts and badges).
export const UNIT_COLORS = ['#4f46e5', '#0891b2', '#059669', '#d97706', '#dc2626', '#7c3aed', '#db2777', '#0d9488', '#65a30d', '#475569'];
export const unitColor = (unit) => UNIT_COLORS[((unit || 1) - 1) % UNIT_COLORS.length];

export const ROLE_LABELS = { student: 'Student', cr: 'Class Rep', admin: 'Admin' };
