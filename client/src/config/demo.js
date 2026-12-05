// Demo accounts created by the server seed (server/seed/seed.js).
// The buttons are shown in development, or when VITE_SHOW_DEMO_LOGINS=true.
export const SHOW_DEMO_LOGINS = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_LOGINS === 'true';
export const DEMO_PASSWORD = 'Demo@1234';
export const DEMO_ACCOUNTS = [
  { label: 'Student', email: 'student@pyq.demo', icon: 'mortarboard' },
  { label: 'Class Rep', email: 'cr@pyq.demo', icon: 'person-badge' },
  { label: 'Admin', email: 'admin@pyq.demo', icon: 'shield-lock' },
];
