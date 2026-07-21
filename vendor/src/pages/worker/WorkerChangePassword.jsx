import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import api from '../../utils/api';

const WorkerChangePassword = () => {
  const navigate = useNavigate();
  const mustChange = localStorage.getItem('worker_must_change_password') === 'true';

  const [form, setForm] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.new_password.length < 6) return setError('New password must be at least 6 characters.');
    if (form.new_password !== form.confirm_password) return setError('The new passwords do not match.');

    setSaving(true);
    try {
      await api.put('/worker/change-password', {
        current_password: form.current_password,
        new_password: form.new_password,
      });
      localStorage.removeItem('worker_must_change_password');
      setDone(true);
      setTimeout(() => navigate('/worker', { replace: true }), 1200);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not change your password.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'block w-full rounded-2xl border border-outline-variant/10 bg-surface-container-low px-4 py-3.5 font-medium text-on-surface placeholder:text-on-surface-variant/40 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="rounded-2xl border border-outline-variant/15 bg-surface-container-lowest p-6">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <KeyRound size={20} />
          </div>
          <div>
            <h1 className="font-headline text-xl font-black text-on-surface">Change Password</h1>
            <p className="text-sm text-on-surface-variant">Keep your account secure.</p>
          </div>
        </div>

        {mustChange && !done && (
          <div className="mb-4 flex gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
            <ShieldCheck size={16} className="mt-0.5 shrink-0" />
            You are using a temporary password. Please set a new one to continue.
          </div>
        )}

        {done ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-center text-sm font-bold text-emerald-700">
            Password updated. Taking you to your jobs…
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {error && (
              <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                {error}
              </p>
            )}
            <div className="space-y-2">
              <label className="block px-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                Current password
              </label>
              <input type="password" required className={inputClass}
                     value={form.current_password} onChange={set('current_password')} />
            </div>
            <div className="space-y-2">
              <label className="block px-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                New password
              </label>
              <input type="password" required className={inputClass}
                     value={form.new_password} onChange={set('new_password')} />
            </div>
            <div className="space-y-2">
              <label className="block px-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                Confirm new password
              </label>
              <input type="password" required className={inputClass}
                     value={form.confirm_password} onChange={set('confirm_password')} />
            </div>
            <button
              type="submit" disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-4 text-sm font-black text-on-primary shadow-lg shadow-primary/20 disabled:opacity-50"
            >
              {saving && <Loader2 size={16} className="animate-spin" />}
              {saving ? 'Saving…' : 'Update password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default WorkerChangePassword;
