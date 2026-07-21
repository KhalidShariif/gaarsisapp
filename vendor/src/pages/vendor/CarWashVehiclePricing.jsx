import { useCallback, useEffect, useState } from 'react';
import { Loader2, Car, RefreshCw } from 'lucide-react';
import api from '../../utils/api';

// The 7 standard vehicle types. A type is "enabled" when a row exists for the
// vendor; toggling on creates it, toggling off deletes it, and the price is the
// per-type surcharge applied on top of the base service price.
const STANDARD_TYPES = ['Sedan', 'SUV', 'Pickup', 'Van', 'Bus', 'Truck', 'Motorcycle'];

const CarWashVehiclePricing = ({ onToast }) => {
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);
  const [drafts, setDrafts] = useState({}); // name -> price string being edited

  const load = useCallback(async () => {
    try {
      setError('');
      const res = await api.get('/vendor/car-wash/vehicle-types');
      if (res.data?.success) setTypes(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load vehicle types.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const rowFor = (name) =>
    types.find((t) => String(t.name).toLowerCase() === name.toLowerCase()) || null;

  const enable = async (name) => {
    setBusy(name);
    try {
      const res = await api.post('/vendor/car-wash/vehicle-types', { name, extra_price: 0 });
      if (res.data?.success) { onToast?.(`${name} enabled.`); await load(); }
    } catch (err) {
      onToast?.(err.response?.data?.message || 'Could not enable type.', false);
    } finally { setBusy(null); }
  };

  const disable = async (row) => {
    setBusy(row.name);
    try {
      await api.delete(`/vendor/car-wash/vehicle-types/${row.id}`);
      onToast?.(`${row.name} disabled.`);
      await load();
    } catch (err) {
      onToast?.(err.response?.data?.message || 'Could not disable type.', false);
    } finally { setBusy(null); }
  };

  const savePrice = async (row, name) => {
    const raw = drafts[name];
    if (raw === undefined) return;
    const price = Number(raw);
    if (!Number.isFinite(price)) { onToast?.('Enter a valid price adjustment.', false); return; }
    setBusy(name);
    try {
      const res = await api.put(`/vendor/car-wash/vehicle-types/${row.id}`, { extra_price: price });
      if (res.data?.success) {
        onToast?.(`${name} price adjustment saved.`);
        setDrafts((d) => { const n = { ...d }; delete n[name]; return n; });
        await load();
      }
    } catch (err) {
      onToast?.(err.response?.data?.message || 'Could not save price.', false);
    } finally { setBusy(null); }
  };

  // Vendor-created custom types not in the standard list still show up.
  const customTypes = types.filter(
    (t) => !STANDARD_TYPES.some((s) => s.toLowerCase() === String(t.name).toLowerCase())
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-on-surface-variant font-bold uppercase tracking-widest gap-2">
        <Loader2 className="animate-spin" size={18} /> Loading vehicle types…
      </div>
    );
  }

  const renderRow = (name, row) => {
    const enabled = Boolean(row);
    const draft = drafts[name];
    const priceValue = draft !== undefined ? draft : (row ? String(row.extra_price) : '0');
    return (
      <div
        key={name}
        className={`flex items-center gap-3 p-4 rounded-2xl border ${
          enabled ? 'border-blue-200 bg-blue-50/30' : 'border-outline-variant/20 bg-surface-container-lowest'
        }`}
      >
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${enabled ? 'bg-blue-600 text-white' : 'bg-surface-container-low text-on-surface-variant'}`}>
          <Car size={18} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-on-surface">{name}</p>
          <p className="text-[11px] text-on-surface-variant">
            {enabled ? 'Customers can pick this vehicle type' : 'Disabled — hidden from customers'}
          </p>
        </div>

        {enabled && (
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-on-surface-variant">+$</span>
            <input
              type="number"
              step="0.01"
              value={priceValue}
              onChange={(e) => setDrafts((d) => ({ ...d, [name]: e.target.value }))}
              className="w-20 px-2 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant/25 text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
            {draft !== undefined && (
              <button
                onClick={() => savePrice(row, name)}
                disabled={busy === name}
                className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-50"
              >
                Save
              </button>
            )}
          </div>
        )}

        <button
          onClick={() => (enabled ? disable(row) : enable(name))}
          disabled={busy === name}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-50 ${
            enabled
              ? 'text-red-600 hover:bg-red-50'
              : 'bg-blue-600 text-white hover:bg-blue-700'
          }`}
        >
          {busy === name ? <Loader2 size={13} className="animate-spin" /> : enabled ? 'Disable' : 'Enable'}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-on-surface-variant">
          Enable the vehicle types you serve and set a price surcharge for each (larger vehicles usually cost more).
          Base price + this surcharge + add-ons = the customer’s total.
        </p>
        <button
          onClick={load}
          className="shrink-0 inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-outline-variant/20 bg-surface-container-lowest text-on-surface-variant hover:text-on-surface text-xs font-bold transition-colors"
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm font-bold text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {STANDARD_TYPES.map((name) => renderRow(name, rowFor(name)))}
        {customTypes.map((row) => renderRow(row.name, row))}
      </div>
    </div>
  );
};

export default CarWashVehiclePricing;
