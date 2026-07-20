import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users, Plus, Search, RefreshCw, Loader2, Pencil, Trash2, Inbox, X,
  Phone, Mail, Briefcase, CheckCircle2, AlertTriangle, Power,
} from 'lucide-react';
import api from '../../utils/api';

const STATUS_META = {
  available: { label: 'Available', cls: 'bg-green-100 text-green-700' },
  busy: { label: 'Busy', cls: 'bg-amber-100 text-amber-700' },
  offline: { label: 'Offline', cls: 'bg-slate-100 text-slate-600' },
};

const EMPTY_FORM = { name: '', phone: '', email: '', photo: '', status: 'available' };

const CarWashWorkers = () => {
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [toast, setToast] = useState(null);

  const notify = (message, ok = true) => {
    setToast({ message, ok });
    setTimeout(() => setToast(null), 4000);
  };

  const load = useCallback(async () => {
    try {
      setError('');
      // includeInactive so deactivated workers stay manageable here.
      const res = await api.get('/vendor/car-wash/workers?includeInactive=true');
      if (res.data?.success) setWorkers(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load workers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setShowForm(true);
  };

  const openEdit = (worker) => {
    setEditing(worker);
    setForm({
      name: worker.name || '',
      phone: worker.phone || '',
      email: worker.email || '',
      photo: worker.photo || '',
      status: worker.status || 'available',
    });
    setFieldErrors({});
    setShowForm(true);
  };

  const validate = () => {
    const errors = {};
    if (!form.name.trim()) errors.name = 'Worker name is required.';
    const digits = form.phone.replace(/\D/g, '');
    if (!digits) errors.phone = 'Phone number is required.';
    else if (digits.length < 7 || digits.length > 15) errors.phone = 'Enter a valid phone number.';
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errors.email = 'Enter a valid email address.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const save = async () => {
    if (!validate() || saving) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        photo: form.photo.trim() || null,
        status: form.status,
      };
      const res = editing
        ? await api.put(`/vendor/car-wash/workers/${editing.id}`, payload)
        : await api.post('/vendor/car-wash/workers', payload);
      if (res.data?.success) {
        notify(editing ? 'Worker updated.' : 'Worker added.');
        setShowForm(false);
        await load();
      }
    } catch (err) {
      const data = err.response?.data;
      if (data?.errors) setFieldErrors(data.errors);
      notify(data?.message || 'Could not save the worker.', false);
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (worker, status) => {
    setBusyId(worker.id);
    try {
      const res = await api.put(`/vendor/car-wash/workers/${worker.id}`, { status });
      if (res.data?.success) {
        notify(`${worker.name} is now ${status}.`);
        await load();
      }
    } catch (err) {
      notify(err.response?.data?.message || 'Could not change status.', false);
    } finally {
      setBusyId(null);
    }
  };

  const setActive = async (worker, isActive) => {
    setBusyId(worker.id);
    try {
      const res = await api.put(`/vendor/car-wash/workers/${worker.id}`, { is_active: isActive });
      if (res.data?.success) {
        notify(`${worker.name} ${isActive ? 'reactivated' : 'deactivated'}.`);
        await load();
      }
    } catch (err) {
      notify(err.response?.data?.message || 'Could not change activation.', false);
    } finally {
      setBusyId(null);
    }
  };

  const doDelete = async () => {
    if (!confirmDelete) return;
    setBusyId(confirmDelete.id);
    try {
      const res = await api.delete(`/vendor/car-wash/workers/${confirmDelete.id}`);
      notify(res.data?.message || 'Worker removed.');
      setConfirmDelete(null);
      await load();
    } catch (err) {
      notify(err.response?.data?.message || 'Could not remove the worker.', false);
      setConfirmDelete(null);
    } finally {
      setBusyId(null);
    }
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workers.filter((w) => {
      if (statusFilter === 'inactive' && w.is_active) return false;
      if (statusFilter !== 'all' && statusFilter !== 'inactive') {
        if (!w.is_active || w.status !== statusFilter) return false;
      }
      if (!q) return true;
      return [w.name, w.phone, w.email].some((f) => String(f || '').toLowerCase().includes(q));
    });
  }, [workers, search, statusFilter]);

  const field = (key, label, props = {}) => (
    <div className="space-y-1.5">
      <label className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
        {label} {props.required && <span className="text-red-500">*</span>}
      </label>
      <input
        type={props.type || 'text'}
        value={form[key]}
        placeholder={props.placeholder}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className={`w-full px-3 py-2.5 rounded-xl bg-surface-container-low border text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
          fieldErrors[key] ? 'border-red-400' : 'border-outline-variant/20'
        }`}
      />
      {fieldErrors[key] && <p className="text-[11px] font-bold text-red-600">{fieldErrors[key]}</p>}
    </div>
  );

  return (
    <div className="font-body max-w-[1400px] mx-auto pb-12 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-violet-600 text-white flex items-center justify-center shadow-lg shadow-violet-600/20">
            <Users size={22} />
          </div>
          <div>
            <h1 className="text-2xl font-bold font-headline text-on-surface">Car Wash Workers</h1>
            <p className="text-sm text-on-surface-variant">
              Your wash team — only these workers can be assigned to your bookings.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-outline-variant/20 bg-surface-container-lowest text-on-surface-variant hover:text-on-surface text-xs font-bold transition-colors"
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-bold shadow-lg shadow-violet-600/25 hover:bg-violet-700 transition-colors"
          >
            <Plus size={16} /> Add Worker
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="flex flex-wrap gap-2 p-1 rounded-2xl bg-surface-container-low border border-outline-variant/10 w-fit">
          {[
            { key: 'all', label: 'All' },
            { key: 'available', label: 'Available' },
            { key: 'busy', label: 'Busy' },
            { key: 'offline', label: 'Offline' },
            { key: 'inactive', label: 'Inactive' },
          ].map((f) => (
            <button
              key={f.key}
              onClick={() => setStatusFilter(f.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === f.key ? 'bg-violet-600 text-white shadow' : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative sm:ml-auto">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, email…"
            className="pl-9 pr-3 py-2 w-full sm:w-64 rounded-xl bg-surface-container-lowest border border-outline-variant/20 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30"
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
          <Loader2 className="animate-spin" size={18} /> Loading workers…
        </div>
      ) : workers.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-sm py-16 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-violet-50 text-violet-600 flex items-center justify-center mb-4">
            <Inbox size={26} />
          </div>
          <p className="text-base font-bold text-on-surface">No workers created yet. Add your first worker.</p>
          <p className="text-sm text-on-surface-variant mt-1 mb-5">
            You need at least one worker before you can assign a booking.
          </p>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-bold hover:bg-violet-700"
          >
            <Plus size={16} /> Add Worker
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-sm py-16 text-center">
          <p className="text-sm font-bold text-on-surface-variant">No workers match your filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visible.map((w) => {
            const meta = STATUS_META[w.status] || STATUS_META.offline;
            const inactive = !w.is_active;
            return (
              <div
                key={w.id}
                className={`bg-surface-container-lowest rounded-2xl border shadow-sm p-5 space-y-3 ${
                  inactive ? 'border-outline-variant/20 opacity-70' : 'border-outline-variant/20'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-violet-50 text-violet-600 flex items-center justify-center font-bold text-lg shrink-0">
                    {String(w.name || '?').charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-on-surface truncate">{w.name}</p>
                    <p className="text-xs text-on-surface-variant inline-flex items-center gap-1 mt-0.5">
                      <Phone size={11} /> {w.phone || '—'}
                    </p>
                    {w.email && (
                      <p className="text-xs text-on-surface-variant inline-flex items-center gap-1">
                        <Mail size={11} /> {w.email}
                      </p>
                    )}
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase whitespace-nowrap ${
                    inactive ? 'bg-slate-200 text-slate-700' : meta.cls
                  }`}>
                    {inactive ? 'Inactive' : meta.label}
                  </span>
                </div>

                <div className="flex items-center gap-4 text-xs text-on-surface-variant">
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase size={13} /> {w.assigned_jobs || 0} active
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={13} /> {w.completed_jobs || 0} completed
                  </span>
                </div>

                {w.current_booking_code && (
                  <p className="text-xs font-bold text-violet-700 bg-violet-50 rounded-lg px-3 py-2">
                    On booking {w.current_booking_code}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    onClick={() => openEdit(w)}
                    disabled={busyId === w.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant/25 text-xs font-bold text-on-surface hover:bg-surface-container-high disabled:opacity-50"
                  >
                    <Pencil size={13} /> Edit
                  </button>
                  {!inactive && w.status !== 'busy' && (
                    <button
                      onClick={() => setStatus(w, w.status === 'available' ? 'offline' : 'available')}
                      disabled={busyId === w.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant/25 text-xs font-bold text-on-surface hover:bg-surface-container-high disabled:opacity-50"
                    >
                      {w.status === 'available' ? 'Set offline' : 'Set available'}
                    </button>
                  )}
                  <button
                    onClick={() => setActive(w, inactive)}
                    disabled={busyId === w.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant/25 text-xs font-bold text-on-surface hover:bg-surface-container-high disabled:opacity-50"
                  >
                    <Power size={13} /> {inactive ? 'Reactivate' : 'Deactivate'}
                  </button>
                  {!inactive && (
                    <button
                      onClick={() => setConfirmDelete(w)}
                      disabled={busyId === w.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 size={13} /> Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-surface-container-lowest border border-outline-variant/20 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-outline-variant/15">
              <h2 className="font-headline text-xl font-bold text-on-surface">
                {editing ? 'Edit worker' : 'Add worker'}
              </h2>
              <button onClick={() => setShowForm(false)} className="p-1 rounded-full text-on-surface-variant hover:bg-surface-container-high">
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {field('name', 'Full name', { required: true, placeholder: 'e.g. Ali Hassan' })}
              {field('phone', 'Phone', { required: true, placeholder: '61xxxxxxx' })}
              {field('email', 'Email (optional)', { type: 'email', placeholder: 'name@example.com' })}
              {field('photo', 'Photo URL (optional)', { placeholder: 'https://…' })}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/20 text-sm"
                >
                  <option value="available">Available</option>
                  <option value="offline">Offline</option>
                  {editing?.status === 'busy' && <option value="busy">Busy (on a job)</option>}
                </select>
                {fieldErrors.status && <p className="text-[11px] font-bold text-red-600">{fieldErrors.status}</p>}
              </div>
            </div>
            <div className="flex justify-end gap-3 p-6 border-t border-outline-variant/15">
              <button onClick={() => setShowForm(false)} className="px-5 py-2.5 rounded-xl text-sm font-bold text-on-surface-variant hover:text-on-surface">
                Cancel
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-bold hover:bg-violet-700 disabled:opacity-50"
              >
                {saving && <Loader2 size={15} className="animate-spin" />}
                {editing ? 'Save changes' : 'Add worker'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-surface-container-lowest border border-outline-variant/20 shadow-2xl p-6">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={22} />
              </div>
              <div>
                <h2 className="font-headline text-lg font-bold text-on-surface">Remove {confirmDelete.name}?</h2>
                <p className="text-sm text-on-surface-variant mt-1">
                  They’ll be deactivated and removed from the roster, keeping their job history.
                  A worker on an active booking can’t be removed.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <button onClick={() => setConfirmDelete(null)} className="px-5 py-2.5 rounded-xl text-sm font-bold text-on-surface-variant hover:text-on-surface">
                Keep worker
              </button>
              <button
                onClick={doDelete}
                disabled={busyId === confirmDelete.id}
                className="px-5 py-2.5 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 disabled:opacity-50"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-2xl shadow-2xl text-sm font-bold text-white ${toast.ok ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.message}
        </div>
      )}
    </div>
  );
};

export default CarWashWorkers;
