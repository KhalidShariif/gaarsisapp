import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../utils/api';
import { vRequired, vPositive, vNonNegative, buildErrors } from '../../utils/formValidation';

const FieldErr = ({ msg }) => (msg ? <p className="text-xs font-medium text-red-500 mt-1">{msg}</p> : null);

const PurchasesHistory = () => {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem('vendor_user') || 'null');
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  
  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formData, setFormData] = useState({
    product_id: '',
    supplier_id: '',
    invoice_number: '',
    quantity: 100,
    cost_price: 0,
    selling_price: 0
  });

  useEffect(() => {
    if (user && user.id) {
      fetchPurchases();
      fetchInitialData();
    } else {
      setLoading(false);
    }
  }, []);

  const fetchPurchases = async () => {
    if (!user || !user.id) return;
    try {
      setLoading(true);
      setError('');
      const response = await api.get(`/vendor/purchases?vendorId=${user.id}`);
      setPurchases(response.data || []);
    } catch (err) {
      console.error('Failed to fetch purchases', err);
      setError(err.response?.data?.message || 'Failed to load purchases.');
    } finally {
      setLoading(false);
    }
  };

  const fetchInitialData = async () => {
    if (!user || !user.id) return;
    try {
      const [prodRes, suppRes] = await Promise.all([
        api.get(`/vendor/products?vendorId=${user.id}`),
        api.get(`/vendor/suppliers?vendorId=${user.id}`)
      ]);
      setProducts(prodRes.data || []);
      setSuppliers(suppRes.data || []);
    } catch (err) {
      console.error('Failed to fetch initial data', err);
    }
  };

  const handleLogPurchase = async (e) => {
    e.preventDefault();
    if (!user || !user.id) return;
    
    const errors = buildErrors({
      product_id: vRequired(formData.product_id, 'Product'),
      supplier_id: vRequired(formData.supplier_id, 'Supplier'),
      quantity: vPositive(formData.quantity, 'Quantity'),
      cost_price: vNonNegative(formData.cost_price, 'Cost price'),
      selling_price: vPositive(formData.selling_price, 'Selling price'),
    });
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setMessage('Please correct the highlighted fields.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = { 
        ...formData, 
        vendor_id: user.id,
        quantity: parseFloat(formData.quantity),
        cost_price: parseFloat(formData.cost_price),
        selling_price: parseFloat(formData.selling_price)
      };
      const response = await api.post('/vendor/purchase', payload);
      
      if (response.data.success) {
        setShowModal(false);
        setFormData({
          product_id: '',
          supplier_id: '',
          invoice_number: '',
          quantity: 100,
          cost_price: 0,
          selling_price: 0
        });
        fetchPurchases();
        setMessage('Success: Purchase logged, stock increased, and profit metrics updated!');
        setTimeout(() => setMessage(''), 5000);
      } else {
        const errMsg = response.data?.message || 'The server rejected the transaction.';
        console.error('[DEBUG] Server Rejected Purchase:', errMsg);
        setMessage(`Error: ${errMsg}`);
      }
    } catch (err) {
      console.error('CRITICAL: Procurement Network/Execution Error:', err);
      if (err.response?.data?.errors) setFieldErrors(err.response.data.errors);
      setMessage(err.response?.data?.message || 'Network Error: Could not connect to server.');
    } finally {
      setSubmitting(false);
    }
  };

  const totalSpending = purchases.reduce((sum, p) => sum + parseFloat(p.total_amount || 0), 0);
  const totalExpectedProfit = purchases.reduce((sum, p) => sum + parseFloat(p.expected_profit || 0), 0);
  const activeSuppliersCount = [...new Set(purchases.map(p => p.supplier_id))].length;

  const calcTotalCost = (formData.quantity || 0) * (formData.cost_price || 0);
  const calcRevenue = (formData.quantity || 0) * (formData.selling_price || 0);
  const calcProfit = calcRevenue - calcTotalCost;

  const getSupplierName = (supplier) => {
    return supplier.business_name || supplier.name || supplier.email || supplier.contact_person || `Supplier #${supplier.id}`;
  };

  const getSupplierOptionLabel = (supplier) => {
    const name = getSupplierName(supplier);
    const email = supplier.email || supplier.contact_person || '';
    if (email && supplier.phone) return `${name} - ${email} (${supplier.phone})`;
    if (email) return `${name} - ${email}`;
    return supplier.phone ? `${name} (${supplier.phone})` : name;
  };

  if (!user || !user.id) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="bg-red-50 border border-red-200 rounded-xl p-8 text-center max-w-md">
          <div className="text-4xl mb-4">🔐</div>
          <h2 className="text-xl font-bold text-red-700 mb-2">Authentication Required</h2>
          <p className="text-red-600 mb-4">Please log in to view your purchase history.</p>
          <button onClick={() => window.location.href = '/login'} className="bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700">Go to Login</button>
        </div>
      </div>
    );
  }

  if (!loading && error) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-8 text-center max-w-md">
          <div className="text-4xl mb-4">⚠️</div>
          <h2 className="text-xl font-bold text-yellow-700 mb-2">Error Loading Purchases</h2>
          <p className="text-yellow-600 mb-4">{error}</p>
          <button onClick={fetchPurchases} className="bg-yellow-600 text-white px-6 py-2 rounded-lg hover:bg-yellow-700">Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto py-4 space-y-10">
      {/* Page Header Section */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h2 className="text-3xl font-bold font-headline tracking-tight text-on-surface">Supplier Purchases</h2>
          <p className="text-on-surface-variant mt-1 font-medium">Track and manage inbound inventory from your supplier network.</p>
          {message && (
            <div className={`mt-4 p-4 rounded-xl text-sm font-bold animate-fade-in ${message.includes('Error') || message.includes('Selection Required') || message.includes('Invalid Input') ? 'bg-red-100 text-red-700 border border-red-200' : 'bg-green-100 text-green-700 border border-green-200'}`}>
              {message}
            </div>
          )}
        </div>
        <button 
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 bg-primary hover:bg-primary-dim text-on-primary px-6 py-3 rounded-xl font-bold shadow-md transition-all active:scale-95"
        >
          <span className="material-symbols-outlined">add</span>
          Log New Purchase
        </button>
      </section>

      {/* Log Purchase Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-xl p-8 shadow-2xl overflow-y-auto max-h-[90vh]">
            <h3 className="text-2xl font-bold mb-6 font-headline">Log New Purchase</h3>
            <form onSubmit={handleLogPurchase} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-[10px] font-bold uppercase mb-2">Select Product</label>
                  <select 
                    required 
                    className="w-full p-3 bg-slate-100 rounded-xl outline-none font-bold"
                    value={formData.product_id}
                    onChange={e => {
                      const prod = products.find(p => p.id == e.target.value);
                      setFormData({...formData, product_id: e.target.value, cost_price: prod?.cost_price || 0, selling_price: prod?.selling_price || 0});
                    }}
                  >
                    <option value="">Choose a product...</option>
                    {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <FieldErr msg={fieldErrors.product_id} />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase mb-2">Select Supplier</label>
                  <select 
                    required 
                    className="w-full p-3 bg-slate-100 rounded-xl outline-none font-bold"
                    value={formData.supplier_id}
                    onChange={e => setFormData({...formData, supplier_id: e.target.value})}
                  >
                    <option value="">Choose a supplier...</option>
                    {suppliers.map(s => <option key={s.id} value={s.id}>{getSupplierOptionLabel(s)}</option>)}
                  </select>
                  <FieldErr msg={fieldErrors.supplier_id} />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase mb-2">Invoice Number</label>
                <input
                  type="text"
                  className="w-full p-3 bg-slate-100 rounded-xl outline-none font-bold"
                  placeholder="INV-0001 or supplier invoice no."
                  value={formData.invoice_number}
                  onChange={e => setFormData({...formData, invoice_number: e.target.value})}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <label className="block text-[10px] font-bold uppercase mb-2">Quantity</label>
                  <input type="number" min="1" className="w-full p-3 bg-slate-100 rounded-xl outline-none font-bold" value={formData.quantity} onChange={e => setFormData({...formData, quantity: e.target.value})} />
                  <FieldErr msg={fieldErrors.quantity} />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase mb-2">Unit Cost ($)</label>
                  <input type="number" step="0.01" min="0" className="w-full p-3 bg-slate-100 rounded-xl outline-none font-bold" value={formData.cost_price} onChange={e => setFormData({...formData, cost_price: e.target.value})} />
                  <FieldErr msg={fieldErrors.cost_price} />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase mb-2">Sell Price ($)</label>
                  <input type="number" step="0.01" min="0.01" className="w-full p-3 bg-slate-100 rounded-xl outline-none font-bold text-green-700" value={formData.selling_price} onChange={e => setFormData({...formData, selling_price: e.target.value})} />
                  <FieldErr msg={fieldErrors.selling_price} />
                </div>
              </div>

              <div className="bg-primary/5 p-6 rounded-2xl border border-primary/10">
                <h4 className="text-xs font-bold uppercase text-primary mb-4">Financial Projections</h4>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total Cost</p>
                    <p className="text-lg font-extrabold text-slate-700">${calcTotalCost.toFixed(2)}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Expected Revenue</p>
                    <p className="text-lg font-extrabold text-slate-700">${calcRevenue.toFixed(2)}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Projected Profit</p>
                    <p className={`text-lg font-extrabold ${calcProfit > 0 ? 'text-green-600' : 'text-red-500'}`}>${calcProfit.toFixed(2)}</p>
                  </div>
                </div>
                {calcProfit <= 0 && formData.product_id && (
                  <div className="mt-4 p-3 bg-red-50 border border-red-100 rounded-xl flex items-center gap-2 text-red-600 text-[10px] font-bold uppercase">
                    <span className="material-symbols-outlined text-sm">warning</span>
                    Loss Warning: Selling price is below or equal to cost price.
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-4">
                <button type="button" onClick={() => setShowModal(false)} className="px-6 py-3 font-bold text-slate-500">Cancel</button>
                <button 
                  type="submit" 
                  disabled={submitting}
                  className={`px-8 py-3 rounded-xl font-bold shadow-lg active:scale-95 transition-all flex items-center gap-2 ${submitting ? 'bg-slate-400 cursor-not-allowed' : 'bg-primary text-white hover:bg-primary-dim'}`}
                >
                  {submitting && <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>}
                  {submitting ? 'Logging Transaction...' : 'Confirm & Log Transaction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* KPI Bento Grid */}
      <section className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {[
          { label: 'Total Spending (MTD)', value: `$${totalSpending.toLocaleString()}`, trend: 'Acquisition Cost', color: 'slate' },
          { label: 'Expected Profit', value: `$${totalExpectedProfit.toLocaleString()}`, trend: 'Projected Earnings', color: 'green' },
          { label: 'Active Suppliers', value: activeSuppliersCount.toString(), trend: 'In Network', color: 'primary' },
          { label: 'Margin Average', value: totalSpending > 0 ? `${((totalExpectedProfit / (totalSpending + totalExpectedProfit)) * 100).toFixed(1)}%` : '0%', trend: 'Efficiency', color: 'primary' }
        ].map((stat, idx) => (
          <div key={idx} className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/10 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-4">{stat.label}</p>
            <h3 className="text-3xl font-extrabold font-headline text-on-surface">{stat.value}</h3>
            <div className={`mt-4 flex items-center gap-1 text-[10px] font-bold ${stat.color === 'green' ? 'text-green-600' : stat.color === 'orange' ? 'text-orange-600' : stat.color === 'slate' ? 'text-slate-500' : 'text-primary'}`}>
              {stat.trend}
            </div>
          </div>
        ))}
      </section>

      {/* Filter & Table Section */}
      <section className="bg-surface-container-lowest rounded-2xl border border-outline-variant/10 shadow-sm overflow-hidden">
        <div className="p-6 flex flex-col md:flex-row items-center justify-between gap-4 bg-surface-container-low/30 border-b border-outline-variant/10">
          <h3 className="text-lg font-bold font-headline text-on-surface">Procurement History</h3>
          <div className="flex items-center gap-3 text-xs font-bold text-on-surface-variant">
            <span>Showing {purchases.length} total purchases</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-surface-container-low/30 border-b border-outline-variant/10">
                <th className="px-8 py-4 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">ID</th>
                <th className="px-6 py-4 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Supplier</th>
                <th className="px-6 py-4 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Invoice</th>
                <th className="px-6 py-4 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Product</th>
                <th className="px-6 py-4 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Date</th>
                <th className="px-6 py-4 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Cost</th>
                <th className="px-6 py-4 text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Exp. Revenue</th>
                <th className="px-8 py-4 text-right text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Exp. Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/5 text-sm font-medium text-on-surface">
              {loading ? (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-on-surface-variant font-bold uppercase tracking-widest">Loading Records...</td>
                </tr>
              ) : purchases.length > 0 ? purchases.map((purchase) => (
                <tr key={purchase.id} className="hover:bg-surface-container-low/30 transition-colors">
                  <td className="px-8 py-5 font-bold text-primary text-[10px]">#PUR-{purchase.id}</td>
                  <td className="px-6 py-5 font-semibold">
                    <div>{purchase.supplier_name}</div>
                    {purchase.supplier_email && (
                      <div className="text-[10px] text-on-surface-variant font-bold mt-1">{purchase.supplier_email}</div>
                    )}
                    {purchase.supplier_phone && (
                      <div className="text-[10px] text-on-surface-variant font-bold mt-1">{purchase.supplier_phone}</div>
                    )}
                  </td>
                  <td className="px-6 py-5 font-bold text-primary">{purchase.invoice_number || '-'}</td>
                  <td className="px-6 py-5 text-on-surface-variant">{purchase.product_name}</td>
                  <td className="px-6 py-5 text-on-surface-variant">{new Date(purchase.purchase_date).toLocaleDateString()}</td>
                  <td className="px-6 py-5 font-bold text-slate-500">${parseFloat(purchase.total_amount).toFixed(2)}</td>
                  <td className="px-6 py-5 font-bold text-slate-700">${parseFloat(purchase.expected_revenue || 0).toFixed(2)}</td>
                  <td className="px-8 py-5 text-right font-bold text-green-600">${parseFloat(purchase.expected_profit || 0).toFixed(2)}</td>
                </tr>
              )) : (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-on-surface-variant font-bold tracking-widest uppercase opacity-50">
                    No Purchases Yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom Insight Card */}
      <section className="bg-primary p-8 rounded-2xl relative overflow-hidden text-on-primary shadow-md flex flex-col md:flex-row items-center gap-8">
        <div className="flex-1 relative z-10">
          <h4 className="text-2xl font-bold font-headline mb-2">Procurement Optimization</h4>
          <p className="text-on-primary/80 leading-relaxed font-medium">Your current procurement flow is now fully synchronized with your backend database for maximum accuracy and transparency.</p>
          <div className="mt-6 flex gap-4">
            <button 
              onClick={() => navigate('/vendor/inventory_management')}
              className="bg-white text-primary px-6 py-2.5 rounded-xl font-bold text-sm shadow-sm hover:bg-slate-50 transition-colors"
            >
              Analyze Stock Levels
            </button>
          </div>
        </div>
        <div className="w-64 h-40 bg-white/10 rounded-2xl overflow-hidden backdrop-blur-sm relative z-10 border border-white/10 flex items-center justify-center">
           <span className="material-symbols-outlined text-[100px] opacity-20">analytics</span>
        </div>
      </section>
    </div>
  );
};

export default PurchasesHistory;
