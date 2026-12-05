// Heatmap colour scale: empty -> pale yellow -> orange -> deep red.
export const HEAT_STEPS = ['#fef3c7', '#fcd34d', '#fb923c', '#ef4444', '#b91c1c'];
export const HEAT_EMPTY = '#f1f3f7';

export function heatStyle(value, max) {
  if (!value || !max) return { background: HEAT_EMPTY, color: '#9aa3b2' };
  const t = value / max;
  const idx = Math.min(HEAT_STEPS.length - 1, Math.max(0, Math.ceil(t * HEAT_STEPS.length) - 1));
  return { background: HEAT_STEPS[idx], color: idx >= 3 ? '#fff' : '#3b2a05' };
}
