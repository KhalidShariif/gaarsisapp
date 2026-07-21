import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Car, Clock, Loader2, ChevronRight, ClipboardList } from 'lucide-react';
import api from '../../utils/api';
import { statusMeta, fmtDate, fmtTime, money } from './workerStatus';

const TABS = [
  { key: 'assigned', label: 'Assigned' },
  { key: 'today', label: 'Today' },
  { key: 'pending', label: 'Pending' },
  { key: 'active', label: 'Active' },
  { key: 'completed', label: 'Completed' },
];

const StatCard = ({ label, value, tone }) => (
  <div className={`rounded-2xl border p-3 ${tone}`}>
    <p className="text-2xl font-black leading-none">{value}</p>
    <p className="mt-1 text-[11px] font-bold uppercase tracking-wider opacity-70">{label}</p>
  </div>
);

const WorkerDashboard = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState('assigned');
  const [stats, setStats] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    try {
      const { data } = await api.get('/worker/stats');
      setStats(data?.data || null);
    } catch {
      /* stats are non-critical */
    }
  }, []);

  const loadJobs = useCallback(async (filter) => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/worker/jobs', { params: { filter } });
      setJobs(Array.isArray(data?.data) ? data.data : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load your jobs.');
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadStats(); }, [loadStats]);
  useEffect(() => { loadJobs(tab); }, [tab, loadJobs]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-headline text-2xl font-black tracking-tight text-on-surface">My Jobs</h1>
        <p className="text-sm font-medium text-on-surface-variant">
          Only jobs assigned to you are shown here.
        </p>
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Today" value={stats.today} tone="border-primary/20 bg-primary/5 text-primary" />
          <StatCard label="Pending" value={stats.pending} tone="border-amber-500/20 bg-amber-500/5 text-amber-600" />
          <StatCard label="Active" value={stats.active} tone="border-sky-500/20 bg-sky-500/5 text-sky-600" />
          <StatCard label="Completed" value={stats.completed} tone="border-emerald-500/20 bg-emerald-500/5 text-emerald-600" />
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              tab === t.key
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-on-surface-variant">
          <Loader2 size={18} className="animate-spin" /> Loading jobs…
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-semibold text-rose-700">
          {error}
        </div>
      ) : jobs.length === 0 ? (
        <div className="rounded-2xl border border-outline-variant/15 bg-surface-container-lowest p-10 text-center">
          <ClipboardList size={32} className="mx-auto mb-3 text-on-surface-variant/40" />
          <p className="font-bold text-on-surface">No jobs here</p>
          <p className="mt-1 text-sm text-on-surface-variant">
            Nothing in “{TABS.find((t) => t.key === tab)?.label}” right now.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => {
            const meta = statusMeta(job.status);
            return (
              <button
                key={job.id}
                onClick={() => navigate(`/worker/jobs/${job.id}`)}
                className="flex w-full items-center gap-3 rounded-2xl border border-outline-variant/15 bg-surface-container-lowest p-4 text-left transition-all hover:border-primary/30 hover:shadow-md"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Car size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-bold text-on-surface">{job.customer_name}</p>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}>
                      {meta.label}
                    </span>
                  </div>
                  <p className="truncate text-sm text-on-surface-variant">
                    {job.service_name || 'Car wash'}
                    {job.vehicle_type_name ? ` • ${job.vehicle_type_name}` : ''}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-on-surface-variant/80">
                    <Clock size={12} />
                    {fmtDate(job.scheduled_date)} {fmtTime(job.scheduled_time)} • {money(job.total_price)}
                  </p>
                </div>
                <ChevronRight size={18} className="shrink-0 text-on-surface-variant/50" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default WorkerDashboard;
