import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Lock,
  Mail,
  MapPin,
  Phone,
  Upload,
  Store,
  User,
  AlertTriangle,
  X,
} from 'lucide-react';
import api from '../../utils/api';

const DocumentPicker = ({ id, label, file, onChange, hint }) => (
  <div className="space-y-2">
    <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1" htmlFor={id}>
      {label}
    </label>
    <label
      htmlFor={id}
      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-outline-variant/10 bg-surface-container-low px-4 py-4 transition-all hover:border-primary/30 hover:bg-surface-container-low/80"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Upload size={18} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-on-surface">
            {file?.name || `Upload ${label}`}
          </p>
          <p className="text-[11px] text-on-surface-variant">{hint}</p>
        </div>
      </div>
      <span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">
        {file ? 'Replace' : 'Choose'}
      </span>
    </label>
    <input
      accept=".pdf,.png,.jpg,.jpeg"
      className="hidden"
      id={id}
      onChange={onChange}
      type="file"
    />
  </div>
);

const formatList = (items = []) => {
  const filtered = items.filter(Boolean);
  if (filtered.length === 0) return '';
  if (filtered.length === 1) return filtered[0];
  if (filtered.length === 2) return `${filtered[0]} and ${filtered[1]}`;
  return `${filtered.slice(0, -1).join(', ')}, and ${filtered[filtered.length - 1]}`;
};

const Register = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    contact_name: '',
    address: '',
    nira_id_document: null,
    government_patent_document: null,
    passport_document: null,
    waafi_merchant_uid: '',
    waafi_api_user_id: '',
    waafi_api_key: '',
    business_types: []
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.id]: e.target.value });
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    setFormData((prev) => ({ ...prev, [e.target.id]: file }));
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    const waafiMerchantUid = String(formData.waafi_merchant_uid || '').trim();
    const waafiApiUserId = String(formData.waafi_api_user_id || '').trim();
    const waafiApiKey = String(formData.waafi_api_key || '').trim();
    const hasAnyWaafiField = Boolean(waafiMerchantUid || waafiApiUserId || waafiApiKey);
    const hasAllWaafiFields = Boolean(waafiMerchantUid && waafiApiUserId && waafiApiKey);

    const missingFields = [];
    if (!formData.name) missingFields.push('Vendor Name');
    if (!formData.contact_name) missingFields.push('Owner Name');
    if (!formData.address) missingFields.push('Location');
    if (!formData.email) missingFields.push('Email Address');
    if (!formData.phone) missingFields.push('Phone Number');
    if (!formData.password) missingFields.push('Password');
    if (!formData.nira_id_document) missingFields.push('NIRA ID Document');
    if (!formData.government_patent_document) missingFields.push('Government Patent Document');
    if (!formData.passport_document) missingFields.push('Passport Document');
    if (formData.business_types.length === 0) missingFields.push('at least one business type');
    if (hasAnyWaafiField && !hasAllWaafiFields) {
      const waafiMissing = [];
      if (!waafiMerchantUid) waafiMissing.push('Merchant UID');
      if (!waafiApiUserId) waafiMissing.push('API User ID');
      if (!waafiApiKey) waafiMissing.push('API Key');
      missingFields.push(`Hurmood credentials (${formatList(waafiMissing)})`);
    }

    if (missingFields.length > 0) {
      setError(`Please complete the following: ${formatList(missingFields)}.`);
      return;
    }

    setLoading(true);

    try {
      const payload = new FormData();
      payload.append('name', formData.name);
      payload.append('email', formData.email);
      payload.append('password', formData.password);
      payload.append('phone', formData.phone);
      payload.append('contact_name', formData.contact_name);
      payload.append('address', formData.address);
      payload.append('business_types', JSON.stringify(formData.business_types));
      payload.append('nira_id_document', formData.nira_id_document);
      payload.append('government_patent_document', formData.government_patent_document);
      payload.append('passport_document', formData.passport_document);
      if (hasAllWaafiFields) {
        payload.append('waafi_merchant_uid', waafiMerchantUid);
        payload.append('waafi_api_user_id', waafiApiUserId);
        payload.append('waafi_api_key', waafiApiKey);
        payload.append('waafi_enabled', '1');
      } else {
        payload.append('waafi_enabled', '0');
      }

      await api.post('/vendor/register', payload);
      navigate('/login');
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-container font-body px-4 py-8 lg:py-12 flex items-center justify-center">
      {error && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-surface-container-lowest border border-outline-variant/20 shadow-2xl overflow-hidden">
            <div className="flex items-start gap-4 p-6">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
                <AlertTriangle size={24} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold text-on-surface">Registration Error</p>
                <p className="mt-2 text-sm leading-relaxed text-on-surface-variant font-medium">
                  {error}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setError('')}
                className="rounded-full p-1 text-on-surface-variant hover:bg-surface-container-high"
                aria-label="Close popup"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="border-t border-outline-variant/10 bg-surface-container-low px-6 py-4 flex justify-end">
              <button
                type="button"
                onClick={() => setError('')}
                className="rounded-2xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary hover:bg-primary-dim transition-colors"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="w-full max-w-5xl">
        {/* Top Visual Accent */}
        <div className="flex justify-center mb-8">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-primary rounded-2xl flex items-center justify-center text-on-primary shadow-lg shadow-primary/20">
              <LayoutDashboard size={24} strokeWidth={2.4} aria-hidden="true" />
            </div>
            <span className="font-headline text-3xl font-extrabold tracking-tight text-on-surface">VendorPortal</span>
          </div>
        </div>

        {/* Main Register Card */}
        <div className="bg-surface-container-lowest rounded-[32px] p-6 md:p-8 lg:p-10 shadow-2xl shadow-black/5 relative overflow-hidden border border-outline-variant/10">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full -mr-16 -mt-16 blur-3xl"></div>

          <header className="mb-8 relative z-10 max-w-2xl">
            <h1 className="font-headline text-3xl font-bold text-on-surface mb-2">Create Account</h1>
            <p className="text-on-surface-variant font-medium text-sm">Join the vendor network.</p>
          </header>

          <form onSubmit={handleRegister} className="relative z-10">
            <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
              <div className="space-y-5">
                <div className="space-y-2">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1" htmlFor="name">Vendor Name</label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-on-surface-variant">
                      <Store size={20} aria-hidden="true" />
                    </div>
                    <input
                      className="block w-full pl-12 pr-4 py-3.5 bg-surface-container-low border border-outline-variant/10 rounded-2xl text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-medium"
                      id="name"
                      placeholder="Global Fuels"
                      value={formData.name}
                      onChange={handleChange}
                      required
                      type="text"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1" htmlFor="contact_name">Owner Name</label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-on-surface-variant">
                      <User size={20} aria-hidden="true" />
                    </div>
                    <input
                      className="block w-full pl-12 pr-4 py-3.5 bg-surface-container-low border border-outline-variant/10 rounded-2xl text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-medium"
                      id="contact_name"
                      placeholder="Abdirahman Ali"
                      value={formData.contact_name}
                      onChange={handleChange}
                      required
                      type="text"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1" htmlFor="address">Location</label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-on-surface-variant">
                      <MapPin size={20} aria-hidden="true" />
                    </div>
                    <input
                      className="block w-full pl-12 pr-4 py-3.5 bg-surface-container-low border border-outline-variant/10 rounded-2xl text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-medium"
                      id="address"
                      placeholder="Mogadishu, Somalia"
                      value={formData.address}
                      onChange={handleChange}
                      required
                      type="text"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1" htmlFor="email">Email Address</label>
                    <div className="relative group">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-on-surface-variant">
                        <Mail size={20} aria-hidden="true" />
                      </div>
                      <input
                        className="block w-full pl-12 pr-4 py-3.5 bg-surface-container-low border border-outline-variant/10 rounded-2xl text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-medium"
                        id="email"
                        autoComplete="email"
                        placeholder="admin@vendor.com"
                        value={formData.email}
                        onChange={handleChange}
                        required
                        type="email"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1" htmlFor="phone">Phone Number</label>
                    <div className="relative group">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-on-surface-variant">
                        <Phone size={20} aria-hidden="true" />
                      </div>
                      <input
                        className="block w-full pl-12 pr-4 py-3.5 bg-surface-container-low border border-outline-variant/10 rounded-2xl text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-medium"
                        id="phone"
                        placeholder="+252 610 000 000"
                        value={formData.phone}
                        onChange={handleChange}
                        required
                        type="text"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1" htmlFor="password">Password</label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-on-surface-variant">
                      <Lock size={20} aria-hidden="true" />
                    </div>
                    <input
                      className="block w-full pl-12 pr-4 py-3.5 bg-surface-container-low border border-outline-variant/10 rounded-2xl text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-medium"
                      id="password"
                      placeholder="••••••••"
                      value={formData.password}
                      onChange={handleChange}
                      required
                      type="password"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-5">
                <DocumentPicker
                  id="nira_id_document"
                  label="NIRA ID Document"
                  file={formData.nira_id_document}
                  onChange={handleFileChange}
                  hint="Upload a clear photo or PDF of the NIRA ID."
                />

                <DocumentPicker
                  id="government_patent_document"
                  label="Government Patent Document"
                  file={formData.government_patent_document}
                  onChange={handleFileChange}
                  hint="Upload the business license or patent document."
                />

                <DocumentPicker
                  id="passport_document"
                  label="Owner Passport Document"
                  file={formData.passport_document}
                  onChange={handleFileChange}
                  hint="Upload a clear photo or PDF of the owner passport."
                />

                <div className="space-y-4 rounded-2xl border border-outline-variant/10 bg-surface-container-low p-4">
                  <div>
                    <p className="text-sm font-semibold text-on-surface">Hurmood Payment Credentials</p>
                    <p className="text-[11px] text-on-surface-variant">
                      Optional during registration. If you add one value, enter all three so the account can be enabled later without errors.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1" htmlFor="waafi_merchant_uid">
                        Merchant UID
                      </label>
                      <input
                        className="block w-full px-4 py-3.5 bg-surface-container-low border border-outline-variant/10 rounded-2xl text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-medium"
                        id="waafi_merchant_uid"
                        placeholder="HURMOOD_MERCHANT_UID"
                        value={formData.waafi_merchant_uid}
                        onChange={handleChange}
                        type="text"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1" htmlFor="waafi_api_user_id">
                        API User ID
                      </label>
                      <input
                        className="block w-full px-4 py-3.5 bg-surface-container-low border border-outline-variant/10 rounded-2xl text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-medium"
                        id="waafi_api_user_id"
                        placeholder="HURMOOD_API_USER_ID"
                        value={formData.waafi_api_user_id}
                        onChange={handleChange}
                        type="text"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1" htmlFor="waafi_api_key">
                      API Key
                    </label>
                    <input
                      className="block w-full px-4 py-3.5 bg-surface-container-low border border-outline-variant/10 rounded-2xl text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-medium"
                      id="waafi_api_key"
                      placeholder="HURMOOD_API_KEY"
                      value={formData.waafi_api_key}
                      onChange={handleChange}
                      type="password"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1">Business Types</label>
                  <div className="grid gap-2 p-4 bg-surface-container-low border border-outline-variant/10 rounded-2xl">
                    {['Petrol Station', 'Gas Depot', 'Spare Parts Shop', 'Car Wash'].map(type => (
                      <label key={type} className="flex items-center gap-2 text-sm text-on-surface cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={formData.business_types.includes(type)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setFormData({...formData, business_types: [...formData.business_types, type]});
                            } else {
                              setFormData({...formData, business_types: formData.business_types.filter(t => t !== type)});
                            }
                          }}
                          className="rounded border-outline-variant/30 text-primary focus:ring-primary focus:ring-offset-surface bg-surface-container-high"
                        />
                        {type}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-primary/15 bg-primary/5 p-4">
                  <p className="text-sm font-semibold text-on-surface mb-1">Admin review required</p>
                  <p className="text-sm text-on-surface-variant">
                    Your account will stay pending until an admin verifies the uploaded documents.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button
                disabled={loading}
                className="w-full sm:w-auto flex justify-center py-4 px-8 rounded-2xl shadow-lg shadow-primary/20 text-sm font-bold text-on-primary bg-primary hover:bg-primary-dim transition-all active:scale-[0.98] disabled:opacity-50"
                type="submit"
              >
                {loading ? 'Registering...' : 'Register'}
              </button>

              <p className="text-center sm:text-right text-sm font-medium text-on-surface-variant">
                Already have an account? <Link to="/login" className="text-primary hover:underline font-bold">Sign in</Link>
              </p>
            </div>
          </form>
        </div>
      </div>

      {/* Background Decorative */}
      <div className="fixed inset-0 -z-10 opacity-5 pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-transparent"></div>
      </div>
    </div>
  );
};

export default Register;
