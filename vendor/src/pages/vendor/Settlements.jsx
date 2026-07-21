import React, { useCallback, useEffect, useState } from 'react';
import api from '../../utils/api';
import { Wallet, Send, Loader2, CheckCircle2, XCircle, Clock, FileText } from 'lucide-react';

const money = (v) => `$${Number(v || 0).toFixed(2)}`;

const STATUS = {
  requested: { label: 'Awaiting admin confirmation', cls: 'bg-amber-100 text-amber-700', Icon: Clock },
  confirmed: { label: 'Paid', cls: 'bg-emerald-100 text-emerald-700', Icon: CheckCircle2 },
  rejected: { label: 'Rejected', cls: 'bg-rose-100 text-rose-700', Icon: XCircle },
  cancelled: { label: 'Cancelled', cls: 'bg-slate-200 text-slate-600', Icon: XCircle },
};

const Stat = ({ label, value, tone = '' }) => (
  <div className={`rounded-2xl border border-outline-variant/15 bg-surface-container-lowest p-4 ${tone}`}>
    <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">{label}</p>
    <p className="mt-1 text-2xl font-black text-on-surface">{value}</p>
  </div>
);

const VendorSettlements = () => {
  const [balance, setBalance] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [form, setForm] = useState({ payment_method: 'cash', external_reference: '', notes: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [b, h] = await Promise.all([
        api.get('/vendor/settlements/balance'),
        api.get('/vendor/settlements'),
      ]);
      setBalance(b.data?.data || null);
      setHistory(h.data?.data || []);
    } catch (e) {
      setErr(e.response?.data?.message || 'Could not load your settlement position.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true); setErr(''); setMsg('');
    try {
      const { data } = await api.post('/vendor/settlements', form);
      setMsg(`Settlement ${data?.data?.settlement_reference} submitted. Awaiting admin confirmation.`);
      setForm({ payment_method: 'cash', external_reference: '', notes: '' });
      await load();
    } catch (e) {
      setErr(e.response?.data?.message || 'Could not submit the settlement.');
    } finally {
      setSubmitting(false);
    }
  };

  const cancel = async (id) => {
    if (!window.confirm('Cancel this settlement request? The balance returns to your account.')) return;
    try {
      await api.patch(`/vendor/settlements/${id}/cancel`, { reason: 'Cancelled by vendor.' });
      await load();
    } catch (e) {
      setErr(e.response?.data?.message || 'Could not cancel.');
    }
  };

  if (loading) {
    return <div className="flex items-center gap-2 py-20 justify-center text-on-surface-variant">
      <Loader2 className="animate-spin" size={18} /> Loading settlement…</div>;
  }

  const due = Number(balance?.amount_due || 0);

  return (
    <div className="max-w-6xl mx-auto py-4 space-y-6">
      <div>
        <h2 className="font-headline text-3xl font-black tracking-tight text-on-surface">Settlement</h2>
        <p className="mt-1 font-medium text-on-surface-variant">
          Commission you owe the platform, and your payment history. Figures come from completed orders.
        </p>
      </div>

      {err && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{err}</div>}
      {msg && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{msg}</div>}

      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Stat label="Gross sales" value={money(balance?.gross_sales)} />
        <Stat label="Your net earnings" value={money(balance?.net_earnings)} />
        <Stat label="Amount due now" value={money(balance?.amount_due)} tone="ring-2 ring-primary/30" />
        <Stat label="Awaiting confirmation" value={money(balance?.amount_awaiting_confirmation)} />
        <Stat label="Total paid" value={money(balance?.amount_paid)} />
      </section>

      <section className="rounded-3xl border border-outline-variant/15 bg-surface-container-lowest p-6">
        <div className="mb-4 flex items-center gap-2">
          <Wallet size={18} className="text-primary" />
          <h3 className="font-headline text-lg font-black text-on-surface">Submit a settlement</h3>
        </div>
        {due <= 0 ? (
          <p className="rounded-2xl bg-surface-container px-4 py-6 text-center text-sm font-semibold text-on-surface-variant">
            Nothing outstanding to settle right now.
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-on-surface-variant">
              This will settle <span className="font-black text-on-surface">{money(due)}</span> across{' '}
              {balance?.unsettled_orders} order(s). The amount is taken from the ledger — it cannot be edited.
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Payment method</label>
                <select
                  className="w-full rounded-xl bg-surface-container p-3 font-bold outline-none"
                  value={form.payment_method}
                  onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                >
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank transfer</option>
                  <option value="waafi">Waafi / EVC</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="mb-2 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Reference (receipt no.)</label>
                <input
                  className="w-full rounded-xl bg-surface-container p-3 font-bold outline-none"
                  placeholder="e.g. CASH-REC-0042"
                  value={form.external_reference}
                  onChange={(e) => setForm({ ...form, external_reference: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="mb-2 block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Notes</label>
              <textarea
                rows={2}
                className="w-full rounded-xl bg-surface-container p-3 font-medium outline-none"
                placeholder="Who the cash was handed to, when, etc."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
            <button
              type="submit" disabled={submitting}
              className="flex items-center gap-2 rounded-2xl bg-primary px-6 py-3 text-sm font-black text-on-primary disabled:opacity-50"
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              Submit {money(due)} settlement
            </button>
          </form>
        )}
      </section>

      <section className="rounded-3xl border border-outline-variant/15 bg-surface-container-lowest p-6">
        <div className="mb-4 flex items-center gap-2">
          <FileText size={18} className="text-primary" />
          <h3 className="font-headline text-lg font-black text-on-surface">Payment history</h3>
        </div>
        {history.length === 0 ? (
          <p className="py-8 text-center text-sm font-semibold text-on-surface-variant">No settlements yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-widest text-on-surface-variant">
                  <th className="py-2 pr-4">Reference</th><th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Method</th><th className="py-2 pr-4">Orders</th>
                  <th className="py-2 pr-4">Amount</th><th className="py-2 pr-4">Status</th><th />
                </tr>
              </thead>
              <tbody>
                {history.map((s) => {
                  const meta = STATUS[s.status] || STATUS.cancelled;
                  return (
                    <tr key={s.id} className="border-t border-outline-variant/10">
                      <td className="py-3 pr-4 font-bold">{s.settlement_reference}</td>
                      <td className="py-3 pr-4">{s.settlement_date || '—'}</td>
                      <td className="py-3 pr-4 capitalize">{String(s.payment_method).replace('_', ' ')}</td>
                      <td className="py-3 pr-4">{s.order_count}</td>
                      <td className="py-3 pr-4 font-black">{money(s.amount)}</td>
                      <td className="py-3 pr-4">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold ${meta.cls}`}>
                          <meta.Icon size={12} /> {meta.label}
                        </span>
                        {s.confirmed_by_name && (
                          <span className="ml-2 text-[10px] text-on-surface-variant">by {s.confirmed_by_name}</span>
                        )}
                      </td>
                      <td className="py-3">
                        {s.status === 'requested' && (
                          <button onClick={() => cancel(s.id)} className="text-xs font-bold text-rose-600 hover:underline">Cancel</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default VendorSettlements;
