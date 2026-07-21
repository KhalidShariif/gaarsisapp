import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Loader2, User, Car, Sparkles, MapPin, StickyNote, Calendar, CheckCircle2,
} from 'lucide-react';
import api from '../../utils/api';
import { statusMeta, nextAction, fmtDate, fmtTime, money } from './workerStatus';

const Row = ({ icon: Icon, label, value }) =>
  value ? (
    <div className="flex gap-3 py-2.5">
      <Icon size={16} className="mt-0.5 shrink-0 text-on-surface-variant/60" />
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant/70">{label}</p>
        <p className="font-semibold text-on-surface">{value}</p>
      </div>
    </div>
  ) : null;

const Section = ({ title, children }) => (
  <div className="rounded-2xl border border-outline-variant/15 bg-surface-container-lowest p-4">
    <p className="mb-1 text-xs font-black uppercase tracking-widest text-on-surface-variant">{title}</p>
    <div className="divide-y divide-outline-variant/10">{children}</div>
  </div>
);

const WorkerJobDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/worker/jobs/${id}`);
      setJob(data?.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'This job is not available.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const runAction = async (endpoint) => {
    setActing(true);
    setError('');
    setNotice('');
    try {
      const { data } = await api.patch(`/worker/jobs/${id}/${endpoint}`);
      setJob((prev) => ({ ...prev, ...(data?.data || {}) }));
      setNotice('Job updated.');
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'That action is not allowed right now.');
    } finally {
      setActing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-on-surface-variant">
        <Loader2 size={18} className="animate-spin" /> Loading job…
      </div>
    );
  }

  if (!job) {
    return (
      <div className="space-y-4">
        <button onClick={() => navigate('/worker')} className="flex items-center gap-2 text-sm font-bold text-primary">
          <ArrowLeft size={16} /> Back to my jobs
        </button>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-semibold text-rose-700">
          {error || 'Job not found or not assigned to you.'}
        </div>
      </div>
    );
  }

  const meta = statusMeta(job.status);
  const action = nextAction(job);
  const vehicle = [job.vehicle_brand, job.vehicle_model, job.vehicle_color]
    .filter(Boolean).join(' • ');

  return (
    <div className="space-y-4">
      <button onClick={() => navigate('/worker')} className="flex items-center gap-2 text-sm font-bold text-primary">
        <ArrowLeft size={16} /> Back to my jobs
      </button>

      <div className="rounded-2xl border border-outline-variant/15 bg-surface-container-lowest p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
              {job.booking_code}
            </p>
            <h1 className="font-headline text-xl font-black text-on-surface">
              {job.service_name || 'Car wash'}
            </h1>
          </div>
          <span className={`shrink-0 rounded-full border px-3 py-1 text-xs font-bold ${meta.badge}`}>
            {meta.label}
          </span>
        </div>
        <p className="mt-2 text-2xl font-black text-primary">{money(job.total_price)}</p>
      </div>

      {(error || notice) && (
        <div
          className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${
            error
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          {error || notice}
        </div>
      )}

      <Section title="Booking details">
        <Row icon={User} label="Customer" value={job.customer_name} />
        <Row icon={User} label="Phone" value={job.customer_phone} />
        <Row icon={Calendar} label="Date & time"
             value={`${fmtDate(job.scheduled_date)} ${fmtTime(job.scheduled_time)}`.trim()} />
        <Row icon={MapPin} label="Service location" value={job.service_address} />
      </Section>

      <Section title="Vehicle">
        <Row icon={Car} label="Type" value={job.vehicle_type_name} />
        <Row icon={Car} label="Vehicle" value={vehicle} />
        <Row icon={Car} label="Plate" value={job.vehicle_plate} />
      </Section>

      {Array.isArray(job.addons) && job.addons.length > 0 && (
        <Section title="Add-ons">
          {job.addons.map((a, i) => (
            <div key={i} className="flex items-center justify-between py-2.5">
              <span className="flex items-center gap-2 font-semibold text-on-surface">
                <Sparkles size={14} className="text-primary" /> {a.name}
              </span>
              <span className="font-bold text-on-surface-variant">{money(a.price)}</span>
            </div>
          ))}
        </Section>
      )}

      {job.notes && (
        <Section title="Notes">
          <Row icon={StickyNote} label="Customer notes" value={job.notes} />
        </Section>
      )}

      {/* The single valid next step — workers can never confirm, reassign,
          reprice or cancel a booking. */}
      {action ? (
        <button
          disabled={acting}
          onClick={() => runAction(action.endpoint)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-4 text-sm font-black text-on-primary shadow-lg shadow-primary/20 transition-all active:scale-[0.99] disabled:opacity-50"
        >
          {acting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
          {acting ? 'Working…' : action.label}
        </button>
      ) : job.status === 'completed' ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 py-4 text-sm font-black text-emerald-700">
          <CheckCircle2 size={16} /> Job completed
        </div>
      ) : null}
    </div>
  );
};

export default WorkerJobDetail;
