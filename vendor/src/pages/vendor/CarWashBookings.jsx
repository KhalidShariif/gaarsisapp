import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Droplets, Search, RefreshCw, Loader2, CheckCircle2, UserPlus, Play,
  Flag, Check, XCircle, Inbox,
} from 'lucide-react';
import api from '../../utils/api';

// Vendor-side Car Wash bookings: live list + legal status transitions.
//   pending → confirmed → worker_assigned → washing → ready → completed
//   (cancel allowed until washing starts; backend enforces the state machine)
const STATUS_META = {
  pending: { label: 'Pending', color: '#F59E0B' },
  confirmed: { label: 'Confirmed', color: '#2563EB' },
  worker_assigned: { label: 'Worker Assigned', color: '#6366F1' },
  washing: { label: 'Washing', color: '#0EA5E9' },
  ready: { label: 'Ready', color: '#14B8A6' },
  completed: { label: 'Completed', color: '#16A34A' },
  cancelled: { label: 'Cancelled', color: '#EF4444' },
};

const NEXT_ACTIONS = {
  pending: [
    { to: 'confirmed', label: 'Confirm', icon: CheckCircle2, tone: 'bg-blue-600 hover:bg-blue-700' },
    { to: 'cancelled', label: 'Cancel', icon: XCircle, tone: 'bg-red-500 hover:bg-red-600' },
  ],
  confirmed: [
    { to: 'worker_assigned', label: 'Assign Worker', icon: UserPlus, tone: 'bg-indigo-600 hover:bg-indigo-700', needsWorker: true },
    { to: 'cancelled', label: 'Cancel', icon: XCircle, tone: 'bg-red-500 hover:bg-red-600' },
  ],
  worker_assigned: [
    { to: 'washing', label: 'Start Washing', icon: Play, tone: 'bg-sky-600 hover:bg-sky-700' },
    { to: 'cancelled', label: 'Cancel', icon: XCircle, tone: 'bg-red-500 hover:bg-red-600' },
  ],
  washing: [
    { to: 'ready', label: 'Mark Ready', icon: Flag, tone: 'bg-teal-600 hover:bg-teal-700' },
  ],
  ready: [
    { to: 'completed', label: 'Complete', icon: Check, tone: 'bg-green-600 hover:bg-green-700' },
  ],
};

const money = (n) => `$${Number(n || 0).toFixed(2)}`;

const StatusBadge = ({ status }) => {
  const meta = STATUS_META[status] || { label: status, color: '#64748B' };
  return (
    <span
      className="px-2.5 py-1 font-semibold text-[10px] rounded-full uppercase tracking-wide whitespace-nowrap"
      style={{ backgroundColor: `${meta.color}1a`, color: meta.color }}
    >
      {meta.label}
    </span>
  );
};

const CarWashBookings = () => {
  const [bookings, setBookings] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [assignFor, setAssignFor] = useState(null); // booking pending worker pick
  const [toast, setToast] = useState(null);

  const notify = (message, ok = true) => {
    setToast({ message, ok });
    setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    try {
      setError('');
      const [bookingsRes, workersRes] = await Promise.all([
        api.get('/vendor/car-wash/bookings'),
        api.get('/vendor/car-wash/workers'),
      ]);
      if (bookingsRes.data?.success) setBookings(bookingsRes.data.data);
      if (workersRes.data?.success) setWorkers(workersRes.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, 20000); // keep the queue fresh
    return () => clearInterval(interval);
  }, [load]);

  const transition = async (booking, action, workerId) => {
    if (busyId) return;
    setBusyId(booking.id);
    try {
      const res = await api.patch(`/vendor/car-wash/bookings/${booking.id}/status`, {
        status: action.to,
        worker_id: workerId,
      });
      if (res.data?.success) {
        notify(`Booking ${booking.booking_code} → ${STATUS_META[action.to]?.label || action.to}`);
        await load();
      } else {
        notify(res.data?.message || 'Update failed.', false);
      }
    } catch (err) {
      notify(err.response?.data?.message || 'Update failed.', false);
    } finally {
      setBusyId(null);
      setAssignFor(null);
    }
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return [b.booking_code, b.customer_name, b.vehicle_plate, b.service_name]
        .some((f) => String(f || '').toLowerCase().includes(q));
    });
  }, [bookings, statusFilter, search]);

  return (
    <div className="font-body max-w-[1400px] mx-auto pb-12 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/20">
            <Droplets size={22} />
          </div>
          <div>
            <h1 className="text-2xl font-bold font-headline text-on-surface">Car Wash Bookings</h1>
            <p className="text-sm text-on-surface-variant">Confirm bookings, assign workers, and run each wash to completion.</p>
          </div>
        </div>
        <button
          onClick={load}
          className="self-start inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-outline-variant/20 bg-surface-container-lowest text-on-surface-variant hover:text-on-surface text-xs font-bold transition-colors"
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="flex flex-wrap gap-2 p-1 rounded-2xl bg-surface-container-low border border-outline-variant/10 w-fit">
          {['all', ...Object.keys(STATUS_META)].map((key) => (
            <button
              key={key}
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === key
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {key === 'all' ? 'All' : STATUS_META[key].label}
            </button>
          ))}
        </div>
        <div className="relative sm:ml-auto">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code, customer, plate…"
            className="pl-9 pr-3 py-2 w-full sm:w-64 rounded-xl bg-surface-container-lowest border border-outline-variant/20 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm font-bold text-red-700 flex items-center justify-between">
          {error}
          <button onClick={load} className="underline">Retry</button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-on-surface-variant font-bold uppercase tracking-widest gap-2">
          <Loader2 className="animate-spin" size={18} /> Loading bookings…
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-sm py-16 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-4">
            <Inbox size={26} />
          </div>
          <p className="text-base font-bold text-on-surface">No bookings found</p>
          <p className="text-sm text-on-surface-variant mt-1">New customer bookings will appear here automatically.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visible.map((b) => (
            <div key={b.id} className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-sm p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-blue-700">{b.booking_code}</p>
                  <p className="text-sm font-bold text-on-surface mt-0.5">{b.service_name || 'Service'}</p>
                  <p className="text-xs text-on-surface-variant">
                    {b.customer_name} • {b.vehicle_type_name || 'Vehicle'} {b.vehicle_plate ? `(${b.vehicle_plate})` : ''}
                  </p>
                </div>
                <StatusBadge status={b.status} />
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-on-surface-variant">
                <span>📅 {String(b.scheduled_date || '').split('T')[0]} {b.scheduled_time || ''}</span>
                <span>👷 {b.worker_name || 'Unassigned'}</span>
                <span className="font-bold text-green-700">{money(b.total_price)}</span>
                <span className="uppercase">{b.payment_status}</span>
              </div>

              {b.notes && (
                <p className="text-xs text-on-surface-variant bg-surface-container-low rounded-xl px-3 py-2 whitespace-pre-line">{b.notes}</p>
              )}

              {(NEXT_ACTIONS[b.status] || []).length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {NEXT_ACTIONS[b.status].map((action) => (
                    <button
                      key={action.to}
                      disabled={busyId === b.id}
                      onClick={() =>
                        action.needsWorker ? setAssignFor(b) : transition(b, action)
                      }
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white text-xs font-bold transition-colors disabled:opacity-50 ${action.tone}`}
                    >
                      {busyId === b.id
                        ? <Loader2 size={13} className="animate-spin" />
                        : <action.icon size={13} />}
                      {action.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Worker picker */}
      {assignFor && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-surface-container-lowest border border-outline-variant/20 shadow-2xl p-6">
            <h2 className="font-headline text-xl font-bold text-on-surface mb-1">Assign a worker</h2>
            <p className="text-sm text-on-surface-variant mb-4">
              Booking {assignFor.booking_code} — {assignFor.service_name}
            </p>
            {workers.length === 0 ? (
              <p className="text-sm font-bold text-amber-700 bg-amber-50 rounded-xl px-4 py-3">
                No workers yet. Add workers first, then assign this booking.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {workers.map((w) => (
                  <button
                    key={w.id}
                    disabled={busyId === assignFor.id}
                    onClick={() =>
                      transition(assignFor, { to: 'worker_assigned' }, w.id)
                    }
                    className="w-full flex items-center justify-between px-4 py-3 rounded-2xl border border-outline-variant/20 hover:border-blue-400 hover:bg-blue-50/40 transition-colors text-left disabled:opacity-50"
                  >
                    <div>
                      <p className="text-sm font-bold text-on-surface">{w.name}</p>
                      <p className="text-xs text-on-surface-variant">
                        {w.phone || 'No phone'} • {w.completed_jobs || 0} completed
                      </p>
                    </div>
                    <span
                      className="px-2 py-1 rounded-full text-[10px] font-bold uppercase"
                      style={{
                        backgroundColor: w.status === 'available' ? '#16A34A1a' : '#F59E0B1a',
                        color: w.status === 'available' ? '#16A34A' : '#F59E0B',
                      }}
                    >
                      {w.status}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex justify-end pt-4">
              <button
                onClick={() => setAssignFor(null)}
                className="px-5 py-2.5 rounded-2xl text-sm font-bold text-on-surface-variant hover:text-on-surface"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-2xl shadow-2xl text-sm font-bold text-white ${
            toast.ok ? 'bg-green-600' : 'bg-red-600'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
};

export default CarWashBookings;
