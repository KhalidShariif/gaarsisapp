import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  CalendarDays,
  CarFront,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  CreditCard,
  Droplets,
  FileText,
  Flag,
  Inbox,
  Loader2,
  MapPin,
  Phone,
  Play,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  User,
  UserCheck,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import api, { SOCKET_URL } from '../../utils/api';
import { getToken, getUser } from '../../utils/auth';

const STATUS_META = {
  pending: { label: 'Pending', color: '#F59E0B', soft: 'bg-amber-50 text-amber-700 border-amber-200' },
  confirmed: { label: 'Confirmed', color: '#2563EB', soft: 'bg-blue-50 text-blue-700 border-blue-200' },
  worker_assigned: { label: 'Worker Assigned', color: '#7C3AED', soft: 'bg-violet-50 text-violet-700 border-violet-200' },
  washing: { label: 'Washing', color: '#0891B2', soft: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
  ready: { label: 'Vehicle Ready', color: '#16A34A', soft: 'bg-green-50 text-green-700 border-green-200' },
  completed: { label: 'Completed', color: '#166534', soft: 'bg-green-50 text-green-800 border-green-200' },
  cancelled: { label: 'Cancelled', color: '#DC2626', soft: 'bg-red-50 text-red-700 border-red-200' },
  rejected: { label: 'Rejected', color: '#BE123C', soft: 'bg-rose-50 text-rose-700 border-rose-200' },
  payment_failed: { label: 'Payment Failed', color: '#EA580C', soft: 'bg-orange-50 text-orange-700 border-orange-200' },
};

const FLOW = [
  { status: 'pending', label: 'Booking Submitted', icon: Send, timestampKeys: ['submitted_at', 'created_at'] },
  { status: 'confirmed', label: 'Confirmed by Vendor', icon: BadgeCheck, timestampKeys: ['confirmed_at'] },
  { status: 'worker_assigned', label: 'Worker Assigned', icon: UserCheck, timestampKeys: ['worker_assigned_at', 'assigned_at'] },
  { status: 'washing', label: 'Washing Started', icon: Droplets, timestampKeys: ['washing_at', 'started_at'] },
  { status: 'ready', label: 'Vehicle Ready', icon: Sparkles, timestampKeys: ['ready_at'] },
  { status: 'completed', label: 'Completed', icon: CheckCircle2, timestampKeys: ['completed_at'] },
];

// Vendor actions mirror the server state machine. Terminal bookings have no actions.
// Pending bookings are rejected; confirmed/assigned bookings may be cancelled before washing starts.
const NEXT_ACTIONS = {
  pending: [
    { to: 'confirmed', label: 'Confirm booking', shortLabel: 'Confirm', icon: CheckCircle2, tone: 'bg-blue-600 hover:bg-blue-700' },
    { to: 'rejected', label: 'Reject booking', shortLabel: 'Reject', icon: XCircle, tone: 'bg-rose-600 hover:bg-rose-700', destructive: true },
  ],
  confirmed: [
    { to: 'worker_assigned', label: 'Assign worker', shortLabel: 'Assign worker', icon: UserPlus, tone: 'bg-violet-600 hover:bg-violet-700', needsWorker: true },
    { to: 'cancelled', label: 'Cancel booking', shortLabel: 'Cancel', icon: XCircle, tone: 'bg-red-600 hover:bg-red-700', destructive: true },
  ],
  worker_assigned: [
    { to: 'washing', label: 'Start washing', shortLabel: 'Start washing', icon: Play, tone: 'bg-cyan-600 hover:bg-cyan-700' },
    { to: 'cancelled', label: 'Cancel booking', shortLabel: 'Cancel', icon: XCircle, tone: 'bg-red-600 hover:bg-red-700', destructive: true },
  ],
  washing: [
    { to: 'ready', label: 'Mark vehicle ready', shortLabel: 'Mark ready', icon: Flag, tone: 'bg-emerald-600 hover:bg-emerald-700' },
  ],
  ready: [
    { to: 'completed', label: 'Complete booking', shortLabel: 'Complete', icon: Check, tone: 'bg-green-700 hover:bg-green-800' },
  ],
};

const FILTERS = [
  { key: 'all', label: 'All', matches: () => true },
  { key: 'pending', label: 'Pending / Payment', matches: (status) => ['pending', 'payment_failed'].includes(status) },
  { key: 'active', label: 'Active', matches: (status) => ['confirmed', 'worker_assigned', 'washing', 'ready'].includes(status) },
  { key: 'completed', label: 'Completed', matches: (status) => status === 'completed' },
  { key: 'closed', label: 'Cancelled / Rejected', matches: (status) => ['cancelled', 'rejected'].includes(status) },
];

const TERMINAL_STATUSES = new Set(['completed', 'cancelled', 'rejected']);

const money = (value) => `$${Number(value || 0).toFixed(2)}`;

const bookingReference = (booking) =>
  booking?.booking_reference || booking?.booking_code || 'Reference pending';

const titleCase = (value, fallback = 'Not provided') => {
  if (!value) return fallback;
  return String(value)
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
};

const parseDate = (value) => {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const formatDateTime = (value, fallback = 'Not recorded') => {
  const date = parseDate(value);
  if (!date) return fallback;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(date);
};

const formatScheduledDate = (dateValue, timeValue) => {
  if (!dateValue) return 'Schedule not set';
  const datePart = String(dateValue).slice(0, 10);
  const timePart = String(timeValue || '00:00:00').slice(0, 8);
  const parsed = parseDate(`${datePart}T${timePart}`);
  if (!parsed) return `${datePart}${timeValue ? ` ${String(timeValue).slice(0, 5)}` : ''}`;
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(parsed);
};

const getHistoryTimestamp = (booking, stage) => {
  const history = Array.isArray(booking?.status_history) ? booking.status_history : [];
  const historyEntry = history.find((entry) => entry.status === stage.status);
  const fromHistory = historyEntry?.created_at || historyEntry?.changed_at || historyEntry?.timestamp;
  if (fromHistory) return fromHistory;
  return stage.timestampKeys.map((key) => booking?.[key]).find(Boolean) || null;
};

const latestProgressStatus = (booking) => {
  if (!booking) return 'pending';
  if (!TERMINAL_STATUSES.has(booking.status)) return booking.status;
  if (booking.status === 'completed') return 'completed';
  if (FLOW.some((stage) => stage.status === booking.previous_status)) return booking.previous_status;
  const history = Array.isArray(booking.status_history) ? booking.status_history : [];
  const completedFlowStatuses = history
    .map((entry) => entry.status)
    .filter((status) => FLOW.some((stage) => stage.status === status));
  if (completedFlowStatuses.length > 0) return completedFlowStatuses.at(-1);
  if (booking.ready_at) return 'ready';
  if (booking.started_at || booking.washing_at) return 'washing';
  if (booking.worker_id || booking.worker_assigned_at || booking.assigned_at) return 'worker_assigned';
  if (booking.confirmed_at) return 'confirmed';
  return 'pending';
};

const StatusBadge = ({ status }) => {
  const meta = STATUS_META[status] || { label: titleCase(status, 'Unknown'), color: '#64748B' };
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 font-bold text-[10px] rounded-full uppercase tracking-wide whitespace-nowrap border"
      style={{ backgroundColor: `${meta.color}12`, borderColor: `${meta.color}30`, color: meta.color }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
      {meta.label}
    </span>
  );
};

const PaymentBadge = ({ status }) => {
  const normalized = String(status || 'unpaid').toLowerCase();
  const classes = normalized === 'paid'
    ? 'bg-green-50 text-green-700 border-green-200'
    : normalized === 'refunded'
      ? 'bg-slate-100 text-slate-700 border-slate-200'
      : normalized === 'failed'
        ? 'bg-red-50 text-red-700 border-red-200'
        : 'bg-amber-50 text-amber-700 border-amber-200';
  return (
    <span className={`inline-flex px-2 py-1 rounded-lg border text-[10px] font-bold uppercase tracking-wide ${classes}`}>
      {titleCase(normalized)}
    </span>
  );
};

const CompactProgress = ({ booking }) => {
  const progressStatus = latestProgressStatus(booking);
  const progressIndex = Math.max(0, FLOW.findIndex((stage) => stage.status === progressStatus));
  const isInterrupted = ['cancelled', 'rejected', 'payment_failed'].includes(booking.status);
  const interruptionTone = booking.status === 'payment_failed' ? 'orange' : 'red';

  return (
    <div className="space-y-2" aria-label={`Booking progress: ${STATUS_META[booking.status]?.label || booking.status}`}>
      <div className="flex items-center" aria-hidden="true">
        {FLOW.map((stage, index) => {
          const reached = index <= progressIndex;
          return (
            <div key={stage.status} className={`flex items-center ${index === FLOW.length - 1 ? '' : 'flex-1'}`}>
              <span
                className={`h-2.5 w-2.5 rounded-full border-2 shrink-0 ${
                  reached && !isInterrupted
                    ? 'bg-blue-600 border-blue-600'
                    : reached && interruptionTone === 'orange'
                      ? 'bg-orange-500 border-orange-500'
                      : reached
                        ? 'bg-red-500 border-red-500'
                        : 'bg-white border-slate-300'
                }`}
              />
              {index < FLOW.length - 1 && (
                <span className={`h-0.5 flex-1 ${
                  index < progressIndex
                    ? isInterrupted
                      ? interruptionTone === 'orange' ? 'bg-orange-300' : 'bg-red-300'
                      : 'bg-blue-500'
                    : 'bg-slate-200'
                }`} />
              )}
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-[11px] font-semibold">
        <span className={isInterrupted ? (interruptionTone === 'orange' ? 'text-orange-600' : 'text-red-600') : 'text-on-surface-variant'}>
          {isInterrupted ? STATUS_META[booking.status].label : FLOW[progressIndex]?.label}
        </span>
        {!isInterrupted && (
          <span className="text-on-surface-variant/70">Step {progressIndex + 1} of {FLOW.length}</span>
        )}
      </div>
    </div>
  );
};

const BookingTimeline = ({ booking }) => {
  const progressStatus = latestProgressStatus(booking);
  const progressIndex = Math.max(0, FLOW.findIndex((stage) => stage.status === progressStatus));
  const isInterrupted = ['cancelled', 'rejected', 'payment_failed'].includes(booking.status);
  const paymentFailed = booking.status === 'payment_failed';
  const terminalTimestamp = booking.cancelled_at || booking.rejected_at || booking.payment_failed_at || booking.updated_at;

  return (
    <div className="space-y-0">
      {FLOW.map((stage, index) => {
        const reached = index <= progressIndex;
        const isCurrent = !isInterrupted && index === progressIndex;
        const timestamp = reached ? getHistoryTimestamp(booking, stage) : null;
        const Icon = stage.icon;
        return (
          <div key={stage.status} className="relative flex gap-3 pb-5 last:pb-0">
            {index < FLOW.length - 1 && (
              <span className={`absolute left-[17px] top-9 h-[calc(100%-18px)] w-0.5 ${index < progressIndex ? 'bg-blue-500' : 'bg-slate-200'}`} />
            )}
            <span className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 ${
              isCurrent
                ? 'border-blue-600 bg-blue-600 text-white shadow-md shadow-blue-600/20'
                : reached
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-300'
            }`}>
              {reached && !isCurrent ? <Check size={16} strokeWidth={3} /> : <Icon size={16} />}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={`text-sm font-bold ${reached ? 'text-on-surface' : 'text-on-surface-variant/45'}`}>
                {stage.label}
              </p>
              <p className={`text-xs mt-0.5 ${reached ? 'text-on-surface-variant' : 'text-on-surface-variant/40'}`}>
                {timestamp ? formatDateTime(timestamp) : reached ? (isCurrent ? 'Current stage' : 'Completed') : 'Waiting'}
              </p>
            </div>
          </div>
        );
      })}

      {isInterrupted && (
        <div className={`flex gap-3 pt-4 mt-4 border-t ${paymentFailed ? 'border-orange-100' : 'border-red-100'}`}>
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 ${paymentFailed ? 'border-orange-200 bg-orange-50 text-orange-600' : 'border-red-200 bg-red-50 text-red-600'}`}>
            <XCircle size={17} />
          </span>
          <div className="pt-0.5">
            <p className={`text-sm font-bold ${paymentFailed ? 'text-orange-700' : 'text-red-700'}`}>{STATUS_META[booking.status].label}</p>
            <p className={`text-xs mt-0.5 ${paymentFailed ? 'text-orange-600/75' : 'text-red-600/75'}`}>{formatDateTime(terminalTimestamp)}</p>
          </div>
        </div>
      )}
    </div>
  );
};

const InfoItem = ({ icon, label, value, className = '' }) => {
  const ItemIcon = icon;
  return (
    <div className={`flex gap-3 rounded-2xl border border-outline-variant/15 bg-surface-container-low/45 p-3.5 ${className}`}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm">
        <ItemIcon size={17} />
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/70">{label}</p>
        <div className="mt-0.5 break-words text-sm font-semibold text-on-surface">{value || 'Not provided'}</div>
      </div>
    </div>
  );
};

const ActionButtons = ({ booking, busy, onAction }) => {
  const actions = NEXT_ACTIONS[booking.status] || [];
  if (actions.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((action) => {
        const requiresAssignedWorker = action.to === 'washing' && !booking.worker_id;
        return (
          <button
            key={action.to}
            type="button"
            disabled={busy || requiresAssignedWorker}
            title={requiresAssignedWorker ? 'A worker must be assigned before washing can start.' : action.label}
            onClick={() => onAction(booking, action)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${action.tone}`}
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <action.icon size={14} />}
            {action.shortLabel}
          </button>
        );
      })}
    </div>
  );
};

const CarWashBookings = () => {
  const [bookings, setBookings] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [assignFor, setAssignFor] = useState(null);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [toast, setToast] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const toastTimer = useRef(null);

  const notify = useCallback((message, ok = true) => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, ok });
    toastTimer.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      setError('');
      const [bookingsRes, workersRes] = await Promise.all([
        api.get('/vendor/car-wash/bookings'),
        api.get('/vendor/car-wash/workers'),
      ]);
      const nextBookings = Array.isArray(bookingsRes.data?.data) ? bookingsRes.data.data : [];
      const nextWorkers = Array.isArray(workersRes.data?.data) ? workersRes.data.data : [];
      setBookings(nextBookings);
      setWorkers(nextWorkers);
      setSelectedBooking((current) => (
        current ? nextBookings.find((booking) => String(booking.id) === String(current.id)) || current : null
      ));
      setAssignFor((current) => {
        if (!current) return null;
        const fresh = nextBookings.find((booking) => String(booking.id) === String(current.id));
        return fresh?.status === 'confirmed' ? fresh : null;
      });
      setLastUpdated(new Date());
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not load car wash bookings. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') load({ silent: true });
    };
    const interval = window.setInterval(refreshWhenVisible, 20000);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [load]);

  useEffect(() => {
    const token = getToken();
    const user = getUser();
    if (!token || !user?.id) return undefined;

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
    });
    const refreshBookings = (payload = {}) => {
      load({ silent: true });
      if (payload.booking_code || payload.booking_reference) {
        notify(`Booking ${payload.booking_reference || payload.booking_code} was updated.`);
      }
    };
    const receiveBooking = (payload = {}) => {
      load({ silent: true });
      notify(`New car wash booking ${payload.booking_reference || payload.booking_code || ''} received.`.trim());
    };

    socket.on('connect', () => {
      setSocketConnected(true);
      socket.emit('join-vendor-room', user.id);
    });
    socket.on('disconnect', () => setSocketConnected(false));
    socket.on('connect_error', () => setSocketConnected(false));
    socket.on('car-wash-booking-created', receiveBooking);
    socket.on('car-wash-booking-updated', refreshBookings);
    socket.on('car-wash-booking-status-updated', refreshBookings);

    return () => socket.disconnect();
  }, [load, notify]);

  useEffect(() => {
    if (!assignFor && !selectedBooking && !confirmation) return undefined;
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      if (confirmation) setConfirmation(null);
      else if (assignFor) setAssignFor(null);
      else setSelectedBooking(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [assignFor, confirmation, selectedBooking]);

  const runTransition = useCallback(async (booking, action, { workerId, reason } = {}) => {
    const legalActions = NEXT_ACTIONS[booking.status] || [];
    if (!legalActions.some((candidate) => candidate.to === action.to) || TERMINAL_STATUSES.has(booking.status)) {
      notify('This action is no longer available for the booking.', false);
      await load({ silent: true });
      return;
    }
    if (action.to === 'worker_assigned' && !workerId) {
      notify('Select an available worker first.', false);
      return;
    }
    if (action.to === 'washing' && !booking.worker_id) {
      notify('A worker must be assigned before washing can start.', false);
      return;
    }

    setBusyId(booking.id);
    try {
      const response = await api.patch(`/vendor/car-wash/bookings/${booking.id}/status`, {
        status: action.to,
        ...(workerId ? { worker_id: workerId } : {}),
        ...(String(reason || '').trim() ? { reason: String(reason).trim() } : {}),
      });
      if (!response.data?.success) throw new Error(response.data?.message || 'Booking update failed.');

      const updatedBooking = response.data.data;
      if (updatedBooking) {
        setBookings((current) => current.map((item) => (
          String(item.id) === String(booking.id) ? { ...item, ...updatedBooking } : item
        )));
        setSelectedBooking((current) => (
          current && String(current.id) === String(booking.id) ? { ...current, ...updatedBooking } : current
        ));
      }
      notify(`${bookingReference(booking)} is now ${STATUS_META[action.to]?.label || titleCase(action.to)}.`);
      await load({ silent: true });
    } catch (requestError) {
      notify(requestError.response?.data?.message || requestError.message || 'Booking update failed.', false);
      await load({ silent: true });
    } finally {
      setBusyId(null);
      setAssignFor(null);
      setConfirmation(null);
    }
  }, [load, notify]);

  const handleAction = useCallback((booking, action) => {
    if (action.needsWorker) {
      setAssignFor(booking);
      return;
    }
    if (action.destructive) {
      setConfirmation({ booking, action, reason: '' });
      return;
    }
    runTransition(booking, action);
  }, [runTransition]);

  const selectedFilter = FILTERS.find((filter) => filter.key === statusFilter) || FILTERS[0];
  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return bookings.filter((booking) => {
      if (!selectedFilter.matches(booking.status)) return false;
      if (!query) return true;
      return [
        bookingReference(booking), booking.customer_name, booking.customer_phone,
        booking.vehicle_plate, booking.service_name, booking.worker_name,
      ].some((field) => String(field || '').toLowerCase().includes(query));
    });
  }, [bookings, search, selectedFilter]);

  const counts = useMemo(() => Object.fromEntries(FILTERS.map((filter) => [
    filter.key,
    bookings.filter((booking) => filter.matches(booking.status)).length,
  ])), [bookings]);

  const availableWorkers = workers.filter((worker) => worker.status === 'available');
  const currentSelection = selectedBooking
    ? bookings.find((booking) => String(booking.id) === String(selectedBooking.id)) || selectedBooking
    : null;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 pb-12 font-body">
      <header className="flex flex-col gap-4 rounded-3xl border border-outline-variant/15 bg-gradient-to-br from-white via-white to-blue-50/70 p-5 shadow-sm md:flex-row md:items-center md:justify-between md:p-6">
        <div className="flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-600/20">
            <Droplets size={24} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-headline text-2xl font-bold text-on-surface">Car Wash Bookings</h1>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${
                socketConnected ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-600'
              }`}>
                <span className={`h-1.5 w-1.5 rounded-full ${socketConnected ? 'bg-green-500' : 'bg-slate-400'}`} />
                {socketConnected ? 'Live' : 'Auto refresh'}
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-sm text-on-surface-variant">
              Move each booking through the correct workflow, assign an available worker, and keep customers informed.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 self-start md:self-center">
          {lastUpdated && (
            <span className="hidden text-xs text-on-surface-variant sm:block">
              Updated {new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit' }).format(lastUpdated)}
            </span>
          )}
          <button
            type="button"
            onClick={() => load({ silent: true })}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-outline-variant/20 bg-white px-3.5 py-2.5 text-xs font-bold text-on-surface-variant shadow-sm transition-colors hover:text-on-surface disabled:opacity-50"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-label="Booking summary">
        {FILTERS.map((filter) => {
          const active = statusFilter === filter.key;
          return (
            <button
              key={filter.key}
              type="button"
              onClick={() => setStatusFilter(filter.key)}
              className={`rounded-2xl border p-4 text-left transition-all ${
                active
                  ? 'border-blue-500 bg-blue-50 shadow-sm ring-2 ring-blue-500/10'
                  : 'border-outline-variant/15 bg-surface-container-lowest hover:border-blue-300 hover:bg-blue-50/30'
              }`}
            >
              <p className={`text-2xl font-bold ${active ? 'text-blue-700' : 'text-on-surface'}`}>{counts[filter.key] || 0}</p>
              <p className={`mt-0.5 text-xs font-semibold ${active ? 'text-blue-700' : 'text-on-surface-variant'}`}>{filter.label}</p>
            </button>
          );
        })}
      </section>

      <section className="flex flex-col gap-3 sm:flex-row sm:items-center" aria-label="Booking controls">
        <div className="relative w-full sm:max-w-sm">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search reference, customer, plate or worker"
            aria-label="Search car wash bookings"
            className="w-full rounded-xl border border-outline-variant/20 bg-surface-container-lowest py-2.5 pl-10 pr-3 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <p className="text-xs font-semibold text-on-surface-variant sm:ml-auto">
          Showing {visible.length} of {bookings.length} bookings
        </p>
      </section>

      {error && (
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700" role="alert">
          <span className="flex items-center gap-2"><AlertTriangle size={17} /> {error}</span>
          <button type="button" onClick={() => load()} className="font-bold underline underline-offset-2">Retry</button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-24 font-bold uppercase tracking-widest text-on-surface-variant">
          <Loader2 className="animate-spin" size={19} /> Loading bookings…
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-outline-variant/20 bg-surface-container-lowest py-20 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <Inbox size={27} />
          </div>
          <p className="text-base font-bold text-on-surface">No bookings found</p>
          <p className="mt-1 text-sm text-on-surface-variant">
            {search ? 'Try another search or booking filter.' : 'New customer bookings will appear here automatically.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {visible.map((booking) => {
            const terminal = TERMINAL_STATUSES.has(booking.status);
            return (
              <article key={booking.id} className="group rounded-3xl border border-outline-variant/20 bg-surface-container-lowest p-5 shadow-sm transition-shadow hover:shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant/65">Booking reference</p>
                    <p className="mt-0.5 truncate text-lg font-extrabold tracking-wide text-blue-700">{bookingReference(booking)}</p>
                  </div>
                  <StatusBadge status={booking.status} />
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex gap-3 rounded-2xl bg-surface-container-low/55 p-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm"><User size={17} /></span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-on-surface">{booking.customer_name || 'Customer'}</p>
                      <p className="truncate text-xs text-on-surface-variant">{booking.customer_phone || 'Phone not provided'}</p>
                    </div>
                  </div>
                  <div className="flex gap-3 rounded-2xl bg-surface-container-low/55 p-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-cyan-700 shadow-sm"><Sparkles size={17} /></span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-on-surface">{booking.service_name || 'Car wash service'}</p>
                      <p className="truncate text-xs text-on-surface-variant">
                        {booking.vehicle_type_name || 'Vehicle'}{booking.vehicle_plate ? ` · ${booking.vehicle_plate}` : ''}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-on-surface-variant">
                  <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} /> {formatScheduledDate(booking.scheduled_date, booking.scheduled_time)}</span>
                  <span className="inline-flex items-center gap-1.5"><UserCheck size={14} /> {booking.worker_name || 'Worker unassigned'}</span>
                  <span className="inline-flex items-center gap-1.5 font-bold text-green-700"><Banknote size={14} /> {money(booking.total_price)}</span>
                  <PaymentBadge status={booking.payment_status} />
                </div>

                <div className="my-4 border-t border-outline-variant/10 pt-4">
                  <CompactProgress booking={booking} />
                </div>

                <div className="flex flex-col gap-3 border-t border-outline-variant/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() => setSelectedBooking(booking)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-900"
                  >
                    View booking details <ChevronRight size={15} />
                  </button>
                  {!terminal && (
                    <ActionButtons booking={booking} busy={busyId === booking.id} onAction={handleAction} />
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {currentSelection && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-sm" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedBooking(null);
        }}>
          <aside className="h-full w-full max-w-2xl overflow-y-auto bg-surface-container-lowest shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="booking-details-title">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-outline-variant/15 bg-white/95 px-5 py-4 backdrop-blur md:px-7">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Booking reference</p>
                <h2 id="booking-details-title" className="mt-0.5 text-xl font-extrabold tracking-wide text-blue-700">{bookingReference(currentSelection)}</h2>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={currentSelection.status} />
                <button type="button" onClick={() => setSelectedBooking(null)} className="rounded-xl p-2 text-on-surface-variant hover:bg-slate-100 hover:text-on-surface" aria-label="Close booking details">
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="space-y-7 p-5 md:p-7">
              <section>
                <h3 className="mb-3 text-sm font-bold text-on-surface">Booking progress</h3>
                <div className="rounded-2xl border border-outline-variant/15 bg-white p-4 shadow-sm">
                  <BookingTimeline booking={currentSelection} />
                </div>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-bold text-on-surface">Customer and schedule</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <InfoItem icon={User} label="Customer" value={currentSelection.customer_name} />
                  <InfoItem icon={Phone} label="Phone" value={currentSelection.customer_phone} />
                  <InfoItem icon={CalendarDays} label="Booking date and time" value={formatScheduledDate(currentSelection.scheduled_date, currentSelection.scheduled_time)} className="sm:col-span-2" />
                  {(currentSelection.service_address || currentSelection.location) && (
                    <InfoItem icon={MapPin} label="Service location" value={currentSelection.service_address || currentSelection.location} className="sm:col-span-2" />
                  )}
                </div>
              </section>

              <section>
                <h3 className="mb-3 text-sm font-bold text-on-surface">Service and vehicle</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <InfoItem icon={Sparkles} label="Service" value={currentSelection.service_name} />
                  <InfoItem icon={UserCheck} label="Assigned worker" value={currentSelection.worker_name || 'Not assigned yet'} />
                  <InfoItem icon={CarFront} label="Vehicle" value={[
                    currentSelection.vehicle_type_name,
                    currentSelection.vehicle_brand,
                    currentSelection.vehicle_model,
                  ].filter(Boolean).join(' · ') || 'Not provided'} />
                  <InfoItem icon={CarFront} label="Plate number" value={currentSelection.vehicle_plate} />
                </div>
                {Array.isArray(currentSelection.addons) && currentSelection.addons.length > 0 && (
                  <div className="mt-3 rounded-2xl border border-outline-variant/15 bg-surface-container-low/45 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/70">Add-ons</p>
                    <div className="mt-2 space-y-2">
                      {currentSelection.addons.map((addon, index) => (
                        <div key={`${addon.name}-${index}`} className="flex items-center justify-between gap-4 text-sm">
                          <span className="font-semibold text-on-surface">{addon.name}</span>
                          <span className="font-bold text-on-surface-variant">{money(addon.price)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <section>
                <h3 className="mb-3 text-sm font-bold text-on-surface">Payment and price</h3>
                <div className="rounded-2xl border border-outline-variant/15 bg-surface-container-low/40 p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <InfoItem icon={CreditCard} label="Payment method" value={titleCase(currentSelection.payment_method, 'Not specified')} />
                    <InfoItem icon={BadgeCheck} label="Payment status" value={<PaymentBadge status={currentSelection.payment_status} />} />
                    {currentSelection.payment_ref && (
                      <InfoItem icon={FileText} label="Transaction reference" value={currentSelection.payment_ref} className="sm:col-span-2" />
                    )}
                  </div>
                  <div className="mt-4 space-y-2 border-t border-outline-variant/15 pt-4 text-sm">
                    <div className="flex justify-between"><span className="text-on-surface-variant">Service</span><span className="font-semibold">{money(currentSelection.base_price)}</span></div>
                    <div className="flex justify-between"><span className="text-on-surface-variant">Vehicle adjustment</span><span className="font-semibold">{money(currentSelection.vehicle_price)}</span></div>
                    <div className="flex justify-between"><span className="text-on-surface-variant">Add-ons</span><span className="font-semibold">{money(currentSelection.addons_price)}</span></div>
                    {Number(currentSelection.discount || 0) > 0 && (
                      <div className="flex justify-between text-green-700"><span>Discount</span><span className="font-semibold">−{money(currentSelection.discount)}</span></div>
                    )}
                    <div className="flex justify-between border-t border-outline-variant/15 pt-3 text-base"><span className="font-bold text-on-surface">Final total</span><span className="font-extrabold text-green-700">{money(currentSelection.total_price)}</span></div>
                  </div>
                </div>
              </section>

              {(currentSelection.notes || currentSelection.status_reason || currentSelection.created_at || currentSelection.completed_at) && (
                <section>
                  <h3 className="mb-3 text-sm font-bold text-on-surface">Additional information</h3>
                  <div className="space-y-3">
                    {currentSelection.status_reason && <InfoItem icon={AlertTriangle} label="Status reason" value={currentSelection.status_reason} />}
                    {currentSelection.notes && <InfoItem icon={FileText} label="Notes" value={<span className="whitespace-pre-line">{currentSelection.notes}</span>} />}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {currentSelection.created_at && <InfoItem icon={Clock3} label="Created" value={formatDateTime(currentSelection.created_at)} />}
                      {currentSelection.completed_at && <InfoItem icon={CheckCircle2} label="Completed" value={formatDateTime(currentSelection.completed_at)} />}
                    </div>
                  </div>
                </section>
              )}

              <div className="sticky bottom-0 -mx-5 flex flex-col gap-3 border-t border-outline-variant/15 bg-white/95 px-5 py-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between md:-mx-7 md:px-7">
                {currentSelection.status === 'payment_failed' ? (
                  <p className="inline-flex items-center gap-2 text-sm font-semibold text-orange-700">
                    <CreditCard size={17} /> Waiting for the customer to retry payment.
                  </p>
                ) : TERMINAL_STATUSES.has(currentSelection.status) ? (
                  <p className="inline-flex items-center gap-2 text-sm font-semibold text-on-surface-variant">
                    <CheckCircle2 size={17} /> This booking is closed and cannot be modified.
                  </p>
                ) : (
                  <ActionButtons booking={currentSelection} busy={busyId === currentSelection.id} onAction={handleAction} />
                )}
                <button type="button" onClick={() => setSelectedBooking(null)} className="rounded-xl px-4 py-2 text-sm font-bold text-on-surface-variant hover:bg-slate-100 hover:text-on-surface">Close</button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {assignFor && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !busyId) setAssignFor(null);
        }}>
          <div className="w-full max-w-lg rounded-3xl border border-outline-variant/20 bg-surface-container-lowest p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="worker-picker-title">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="worker-picker-title" className="font-headline text-xl font-bold text-on-surface">Assign an available worker</h2>
                <p className="mt-1 text-sm text-on-surface-variant">{bookingReference(assignFor)} · {assignFor.service_name || 'Car wash service'}</p>
              </div>
              <button type="button" onClick={() => setAssignFor(null)} disabled={Boolean(busyId)} className="rounded-xl p-2 text-on-surface-variant hover:bg-slate-100" aria-label="Close worker picker"><X size={19} /></button>
            </div>

            <div className="mt-5 max-h-[22rem] space-y-2 overflow-y-auto pr-1">
              {availableWorkers.length === 0 ? (
                <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm font-semibold text-amber-700">
                  No available workers. Add or activate a worker first.
                </p>
              ) : (
                workers.map((worker) => {
                  const available = worker.status === 'available';
                  return (
                    <button
                      key={worker.id}
                      type="button"
                      disabled={!available || busyId === assignFor.id}
                      onClick={() => runTransition(assignFor, { to: 'worker_assigned' }, { workerId: worker.id })}
                      className="flex w-full items-center justify-between gap-4 rounded-2xl border border-outline-variant/20 px-4 py-3 text-left transition-colors enabled:hover:border-violet-400 enabled:hover:bg-violet-50/50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-on-surface">{worker.name}</p>
                        <p className="mt-0.5 truncate text-xs text-on-surface-variant">
                          {worker.phone || 'No phone'} · {Number(worker.completed_jobs || 0)} completed
                        </p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                        available ? 'bg-green-50 text-green-700' : worker.status === 'busy' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {titleCase(worker.status)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-outline-variant/15 pt-4">
              <p className="text-xs font-semibold text-on-surface-variant">{availableWorkers.length} worker{availableWorkers.length === 1 ? '' : 's'} available</p>
              <button type="button" onClick={() => setAssignFor(null)} disabled={Boolean(busyId)} className="rounded-xl px-4 py-2 text-sm font-bold text-on-surface-variant hover:bg-slate-100">Close</button>
            </div>
          </div>
        </div>
      )}

      {confirmation && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !busyId) setConfirmation(null);
        }}>
          <div className="w-full max-w-md rounded-3xl border border-red-100 bg-white p-6 shadow-2xl" role="alertdialog" aria-modal="true" aria-labelledby="confirmation-title">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600"><AlertTriangle size={23} /></div>
            <h2 id="confirmation-title" className="mt-4 text-xl font-bold text-on-surface">
              {confirmation.action.to === 'rejected' ? 'Reject this booking?' : 'Cancel this booking?'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-on-surface-variant">
              {bookingReference(confirmation.booking)} will be closed and no further worker or wash actions will be available.
            </p>
            <label className="mt-4 block">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">Reason (optional)</span>
              <textarea
                value={confirmation.reason}
                maxLength={500}
                rows={3}
                onChange={(event) => setConfirmation((current) => ({ ...current, reason: event.target.value }))}
                placeholder="Add a short reason for the customer"
                className="mt-2 w-full resize-none rounded-2xl border border-outline-variant/25 bg-slate-50 px-3.5 py-3 text-sm focus:border-red-400 focus:outline-none focus:ring-2 focus:ring-red-500/15"
              />
            </label>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" disabled={Boolean(busyId)} onClick={() => setConfirmation(null)} className="rounded-xl px-4 py-2.5 text-sm font-bold text-on-surface-variant hover:bg-slate-100">Keep booking</button>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => runTransition(confirmation.booking, confirmation.action, { reason: confirmation.reason })}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {busyId ? <Loader2 size={15} className="animate-spin" /> : <XCircle size={15} />}
                {confirmation.action.to === 'rejected' ? 'Reject booking' : 'Cancel booking'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className={`fixed bottom-6 right-6 z-[80] flex max-w-sm items-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-bold text-white shadow-2xl ${toast.ok ? 'bg-green-700' : 'bg-red-600'}`} role="status">
          {toast.ok ? <CheckCircle2 size={17} /> : <AlertTriangle size={17} />}
          {toast.message}
        </div>
      )}
    </div>
  );
};

export default CarWashBookings;
