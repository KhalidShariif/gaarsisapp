// Shared status metadata + formatting for the Car Wash Worker app.

export const STATUS_META = {
  worker_assigned: { label: 'Assigned', badge: 'bg-amber-500/15 text-amber-600 border-amber-500/20' },
  washing: { label: 'Washing', badge: 'bg-sky-500/15 text-sky-600 border-sky-500/20' },
  ready: { label: 'Ready', badge: 'bg-violet-500/15 text-violet-600 border-violet-500/20' },
  completed: { label: 'Completed', badge: 'bg-emerald-500/15 text-emerald-600 border-emerald-500/20' },
  cancelled: { label: 'Cancelled', badge: 'bg-rose-500/15 text-rose-600 border-rose-500/20' },
  rejected: { label: 'Rejected', badge: 'bg-rose-500/15 text-rose-600 border-rose-500/20' },
};

export const statusMeta = (status) =>
  STATUS_META[status] || { label: status, badge: 'bg-surface-container-high text-on-surface-variant border-outline-variant/20' };

// The single valid next action a worker may take, given the booking state.
// Returns null when there is nothing for the worker to do.
export const nextAction = (booking) => {
  if (!booking) return null;
  if (booking.status === 'worker_assigned') {
    return booking.worker_accepted_at
      ? { key: 'start', label: 'Start Washing', endpoint: 'start' }
      : { key: 'accept', label: 'Accept Assigned Job', endpoint: 'accept' };
  }
  if (booking.status === 'washing') return { key: 'ready', label: 'Mark Vehicle Ready', endpoint: 'ready' };
  if (booking.status === 'ready') return { key: 'complete', label: 'Mark Job Completed', endpoint: 'complete' };
  return null;
};

export const fmtDate = (d) => {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  } catch {
    return String(d);
  }
};

export const fmtTime = (t) => {
  if (!t) return '';
  const [h, m] = String(t).split(':');
  const hour = Number(h);
  if (Number.isNaN(hour)) return String(t);
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${m || '00'} ${period}`;
};

export const money = (v) => `$${Number(v || 0).toFixed(2)}`;
