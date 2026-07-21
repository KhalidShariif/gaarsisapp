import React, { useCallback, useEffect, useState } from 'react';
import api from '../../utils/api';
import { Landmark, Loader2, CheckCircle2, XCircle, Clock, Users } from 'lucide-react';

const money = (v) => `$${Number(v || 0).toFixed(2)}`;

const STATUS = {
  requested: { label: 'Pending confirmation', cls: 'bg-amber-100 text-amber-700', Icon: Clock },
  confirmed: { label: 'Paid', cls: 'bg-emerald-100 text-emerald-700', Icon: CheckCircle2 },
  rejected: { label: 'Rejected', cls: 'bg-rose-100 text-rose-700', Icon: XCircle },
  cancelled: { label: 'Cancelled', cls: 'bg-slate-200 text-slate-600', Icon: XCircle },
};

const AdminSettlements = () => {
  const [overview, setOverview] = useState(null);
  const [settlements, setSettlements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [filter, setFilter] = useState('requested');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [o, s] = await Promise.all([
        api.get('/admin/settlements/overview'),
        api.get('/admin/settlements', { params: filter === 'all' ? {} : { status: filter } }),
      ]);
      setOverview(o.data?.data || null);
      setSettlements(s.data?.data || []);
    } catch (e) {
      setErr(e.response?.data?.message || 'Could not load settlements.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  const act = async (id, action) => {
    let reason = '';
    if (action === 'reject') {
      reason = window.prompt('Why is this settlement being rejected?') || '';
      if (reason.trim().length < 3) return;
    } else if (!window.confirm('Confirm you have received this payment? The vendor balance will be marked paid.')) {
      return;
    }
    setBusyId(id); setErr(''); setMsg('');
    try {
      const { data } = await api.patch(`/admin/settlements/${id}/${action}`,
        action === 'reject' ? { reason } : { admin_notes: 'Confirmed by admin.' });
      setMsg(data?.message || 'Done.');
      await load();
    } catch (e) {
      setErr(e.response?.data?.message || 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto py-4 space-y-6">
      <div>
        <h2 className="font-headline text-3xl font-black tracking-tight text-on-surface dark:text-white">
          Vendor Settlements
        </h2>
        <p className="mt-1 font-medium text-on-surface-variant">
          Commission owed by each vendor, and confirmation of payments received.
        </p>
      </div>

      {err && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{err}</div>}
      {msg && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{msg}</div>}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-on-surface-variant">
          <Loader2 className="animate-spin" size={18} /> Loading…
        </div>
      ) : (
        <>
          <section className="rounded-3xl border border-outline-variant/15 bg-surface-container-lowest p-6">
            <div className="mb-4 flex items-center gap-2">
              <Users size={18} className="text-primary" />
              <h3 className="font-headline text-lg font-black text-on-surface">Vendor positions</h3>
              {overview?.pending_requests > 0 && (
                <span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-700">
                  {overview.pending_requests} awaiting confirmation
                </span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-widest text-on-surface-variant">
                    <th className="py-2 pr-4">Vendor</th><th className="py-2 pr-4">Gross sales</th>
                    <th className="py-2 pr-4">Commission</th><th className="py-2 pr-4">Vendor net</th>
                    <th className="py-2 pr-4">Due</th><th className="py-2 pr-4">Awaiting</th><th className="py-2 pr-4">Paid</th>
                  </tr>
                </thead>
                <tbody>
                  {(overview?.vendors || []).map((v) => (
                    <tr key={v.vendor_id} className="border-t border-outline-variant/10">
                      <td className="py-3 pr-4 font-bold">{v.vendor_name}</td>
                      <td className="py-3 pr-4">{money(v.gross_sales)}</td>
                      <td className="py-3 pr-4">{money(v.commission_total)}</td>
                      <td className="py-3 pr-4">{money(v.net_earnings)}</td>
                      <td className="py-3 pr-4 font-black text-amber-700">{money(v.amount_due)}</td>
                      <td className="py-3 pr-4">{money(v.awaiting_confirmation)}</td>
                      <td className="py-3 pr-4 text-emerald-700">{money(v.amount_paid)}</td>
                    </tr>
                  ))}
                  {(overview?.vendors || []).length === 0 && (
                    <tr><td colSpan={7} className="py-8 text-center text-on-surface-variant">No vendor activity yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-3xl border border-outline-variant/15 bg-surface-container-lowest p-6">
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <Landmark size={18} className="text-primary" />
              <h3 className="font-headline text-lg font-black text-on-surface">Settlement requests</h3>
              <div className="ml-auto flex gap-2">
                {['requested', 'confirmed', 'rejected', 'all'].map((f) => (
                  <button
                    key={f} onClick={() => setFilter(f)}
                    className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${
                      filter === f ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >{f}</button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-widest text-on-surface-variant">
                    <th className="py-2 pr-4">Reference</th><th className="py-2 pr-4">Vendor</th>
                    <th className="py-2 pr-4">Date</th><th className="py-2 pr-4">Method</th>
                    <th className="py-2 pr-4">Ref no.</th><th className="py-2 pr-4">Orders</th>
                    <th className="py-2 pr-4">Amount</th><th className="py-2 pr-4">Status</th><th />
                  </tr>
                </thead>
                <tbody>
                  {settlements.map((s) => {
                    const meta = STATUS[s.status] || STATUS.cancelled;
                    return (
                      <tr key={s.id} className="border-t border-outline-variant/10">
                        <td className="py-3 pr-4 font-bold">{s.settlement_reference}</td>
                        <td className="py-3 pr-4">{s.business_name || s.vendor_name}</td>
                        <td className="py-3 pr-4">{s.settlement_date || '—'}</td>
                        <td className="py-3 pr-4 capitalize">{String(s.payment_method).replace('_', ' ')}</td>
                        <td className="py-3 pr-4 text-on-surface-variant">{s.external_reference || '—'}</td>
                        <td className="py-3 pr-4">{s.order_count}</td>
                        <td className="py-3 pr-4 font-black">{money(s.amount)}</td>
                        <td className="py-3 pr-4">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold ${meta.cls}`}>
                            <meta.Icon size={12} /> {meta.label}
                          </span>
                          {s.confirmed_by_name && (
                            <div className="text-[10px] text-on-surface-variant">by {s.confirmed_by_name}</div>
                          )}
                        </td>
                        <td className="py-3">
                          {s.status === 'requested' && (
                            <div className="flex gap-2">
                              <button disabled={busyId === s.id} onClick={() => act(s.id, 'confirm')}
                                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
                                Confirm
                              </button>
                              <button disabled={busyId === s.id} onClick={() => act(s.id, 'reject')}
                                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
                                Reject
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {settlements.length === 0 && (
                    <tr><td colSpan={9} className="py-8 text-center text-on-surface-variant">No settlements in this view.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};

export default AdminSettlements;
