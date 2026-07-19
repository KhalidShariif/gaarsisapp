// ─── Frontend form validation ─────────────────────────────────────────────────
// Mirrors backend/utils/validators.js so users get instant field-level feedback.
// The backend remains the enforcing source of truth.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9][0-9\s()-]{6,19}$/;

const str = (v) => String(v ?? '').trim();

export const isEmail = (v) => EMAIL_RE.test(str(v));
export const isPhone = (v) => PHONE_RE.test(str(v));
export const isNonEmpty = (v) => str(v).length > 0;
export const lenBetween = (v, min, max) => {
  const s = str(v);
  return s.length >= min && s.length <= max;
};
export const isName = (v) => /^[\p{L}0-9 .,'&\-]{2,80}$/u.test(str(v));

// Common field validators returning an error string or null.
export const vRequired = (v, label = 'This field') => (isNonEmpty(v) ? null : `${label} is required.`);
export const vName = (v, label = 'Name') => (isName(v) ? null : `${label} must be 2–80 characters.`);
export const vEmail = (v) => (isEmail(v) ? null : 'Enter a valid email address.');
export const vPhone = (v, required = false) => {
  if (!isNonEmpty(v)) return required ? 'Phone number is required.' : null;
  return isPhone(v) ? null : 'Enter a valid phone number.';
};
export const vNonNegative = (v, label = 'Value') => {
  const n = Number(v);
  if (!Number.isFinite(n)) return `${label} must be a number.`;
  return n >= 0 ? null : `${label} cannot be negative.`;
};
export const vPositive = (v, label = 'Value') => {
  const n = Number(v);
  if (!Number.isFinite(n)) return `${label} must be a number.`;
  return n > 0 ? null : `${label} must be greater than 0.`;
};
export const vRange = (v, min, max, label = 'Value') => {
  const n = Number(v);
  if (!Number.isFinite(n)) return `${label} must be a number.`;
  return n >= min && n <= max ? null : `${label} must be between ${min} and ${max}.`;
};

// Build an errors object from a { field: errorOrNull } map; returns {} if clean.
export const buildErrors = (map) =>
  Object.fromEntries(Object.entries(map).filter(([, v]) => Boolean(v)));
