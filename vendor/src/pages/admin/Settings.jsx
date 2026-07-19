import React from 'react';
import api from '../../utils/api';
import {
  Save,
  RefreshCw,
  Shield,
  Bell,
  Percent,
  Globe,
  CreditCard,
  Mail,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  Store,
  Server,
  Clock,
  CheckCircle2
} from 'lucide-react';
import { useToast, Toggle, PageLoader } from '../../components/admin/ui';

const SettingGroup = ({ title, description, children }) => (
  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
    <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
      <h4 className="font-bold text-slate-900 dark:text-white">{title}</h4>
      <p className="text-xs text-slate-500 mt-1">{description}</p>
    </div>
    <div className="p-6 space-y-6">
      {children}
    </div>
  </div>
);

const SettingItem = ({ label, description, children, icon: Icon }) => (
  <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
    <div className="flex items-start gap-4 max-w-md">
      {Icon && (
        <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-400 mt-1">
          <Icon size={20} />
        </div>
      )}
      <div>
        <p className="text-sm font-bold text-slate-900 dark:text-white">{label}</p>
        <p className="text-xs text-slate-500 mt-1">{description}</p>
      </div>
    </div>
    <div className="flex-shrink-0">
      {children}
    </div>
  </div>
);

const defaultWaafiForm = {
  merchantUid: '',
  apiUserId: '',
  apiKey: '',
  enabled: false,
  apiKeySet: false,
  apiKeyEncrypted: false,
  apiKeyUsable: false,
  configured: false,
  apiEndpoint: 'https://api.waafipay.net/asm',
  timeoutMs: 30000,
};

const asBoolean = (value) => (
  value === true || value === 1 || String(value).toLowerCase() === 'true' || String(value) === '1'
);

const normalizeWaafiSettings = (payload = {}) => {
  const source = payload?.settings || payload?.data || payload || {};
  const merchantUid = source.waafi_merchant_uid ?? source.merchant_uid ?? source.merchantUid ?? '';
  const apiUserId = source.waafi_api_user_id ?? source.api_user_id ?? source.apiUserId ?? '';
  const apiKeySet = asBoolean(
    source.waafi_api_key_set ?? source.api_key_set ?? source.has_api_key ?? source.apiKeySet
  );
  const apiKeyEncrypted = asBoolean(
    source.waafi_api_key_encrypted ?? source.api_key_encrypted ?? source.apiKeyEncrypted
  );
  const apiKeyUsableValue = source.waafi_api_key_usable ?? source.api_key_usable ?? source.apiKeyUsable;
  const apiKeyUsable = apiKeyUsableValue === undefined ? apiKeySet : asBoolean(apiKeyUsableValue);
  const enabled = asBoolean(source.waafi_enabled ?? source.enabled);
  const configuredValue = source.configured ?? source.is_configured;

  return {
    merchantUid: String(merchantUid || ''),
    apiUserId: String(apiUserId || ''),
    apiKey: '',
    enabled,
    apiKeySet,
    apiKeyEncrypted,
    apiKeyUsable,
    configured: configuredValue === undefined
      ? Boolean(merchantUid && apiUserId && apiKeySet)
      : asBoolean(configuredValue),
    apiEndpoint: String(
      source.api_endpoint ?? source.api_url ?? source.hurmood_api_url ?? defaultWaafiForm.apiEndpoint
    ),
    timeoutMs: Number(
      source.timeout_ms ?? source.hurmood_timeout_ms ?? source.api_timeout_ms ?? defaultWaafiForm.timeoutMs
    ) || defaultWaafiForm.timeoutMs,
  };
};

const SettingsPage = () => {
  const toast = useToast();
  const [settings, setSettings] = React.useState({
    app_name: 'FuelDirect',
    support_email: 'support@fueldirect.com',
    payout_frequency: 'weekly',
    min_payout_amount: '50',
    tax_rate: '10',
    session_timeout: '1 Hour',
    two_factor_auth: 'false',
    email_notifications: 'true',
    browser_push: 'true'
  });
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState('general');
  const [vendors, setVendors] = React.useState([]);
  const [vendorsLoading, setVendorsLoading] = React.useState(true);
  const [vendorsError, setVendorsError] = React.useState('');
  const [selectedVendorId, setSelectedVendorId] = React.useState('');
  const [waafiForm, setWaafiForm] = React.useState(defaultWaafiForm);
  const [waafiLoading, setWaafiLoading] = React.useState(false);
  const [waafiSaving, setWaafiSaving] = React.useState(false);
  const [waafiError, setWaafiError] = React.useState('');
  const [waafiLoadFailed, setWaafiLoadFailed] = React.useState(false);
  const [showWaafiApiKey, setShowWaafiApiKey] = React.useState(false);
  const waafiRequestIdRef = React.useRef(0);

  const fetchSettings = React.useCallback(async () => {
    try {
      const response = await api.get('/admin/settings');
      const data = response.data;
      setSettings(prev => {
        const settingsObj = { ...prev };
        data.forEach(s => settingsObj[s.setting_key] = s.setting_value);
        return settingsObj;
      });
    } catch (err) {
      console.error('Failed to fetch settings', err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const fetchVendors = React.useCallback(async () => {
    setVendorsLoading(true);
    setVendorsError('');

    try {
      const response = await api.get('/admin/vendors');
      const payload = response.data;
      const rows = Array.isArray(payload)
        ? payload
        : (Array.isArray(payload?.vendors) ? payload.vendors : (Array.isArray(payload?.data) ? payload.data : []));

      setVendors(rows);
      setSelectedVendorId((currentId) => {
        if (currentId && rows.some((vendor) => String(vendor.id) === String(currentId))) {
          return String(currentId);
        }
        return rows[0]?.id !== undefined ? String(rows[0].id) : '';
      });
    } catch (err) {
      setVendors([]);
      setSelectedVendorId('');
      setVendorsError(err.response?.data?.message || 'Failed to load vendors.');
    } finally {
      setVendorsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchVendors();
  }, [fetchVendors]);

  const loadWaafiSettings = React.useCallback(async (vendorId) => {
    const requestId = ++waafiRequestIdRef.current;

    if (!vendorId) {
      setWaafiForm(defaultWaafiForm);
      setWaafiError('');
      setWaafiLoadFailed(false);
      setWaafiLoading(false);
      return false;
    }

    setWaafiLoading(true);
    setWaafiError('');
    setWaafiLoadFailed(false);
    setWaafiForm(defaultWaafiForm);
    setShowWaafiApiKey(false);

    try {
      const response = await api.get(`/admin/vendors/${vendorId}/waafi-settings`);
      if (requestId !== waafiRequestIdRef.current) return false;
      setWaafiForm(normalizeWaafiSettings(response.data));
      setWaafiLoadFailed(false);
      return true;
    } catch (err) {
      if (requestId !== waafiRequestIdRef.current) return false;
      setWaafiError(err.response?.data?.message || 'Failed to load WaafiPay credentials.');
      setWaafiLoadFailed(true);
      return false;
    } finally {
      if (requestId === waafiRequestIdRef.current) {
        setWaafiLoading(false);
      }
    }
  }, []);

  React.useEffect(() => {
    loadWaafiSettings(selectedVendorId);
  }, [loadWaafiSettings, selectedVendorId]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.post('/admin/settings', { settings });
      toast.success('Settings saved successfully.');
      fetchSettings();
    } catch (err) {
      console.error('Save error', err);
      toast.error(err.response?.data?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const updateSetting = (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const handleVendorSelection = (event) => {
    waafiRequestIdRef.current += 1;
    setSelectedVendorId(event.target.value);
    setWaafiForm(defaultWaafiForm);
    setWaafiError('');
    setWaafiLoadFailed(false);
    setShowWaafiApiKey(false);
  };

  const updateWaafiField = (key, value) => {
    setWaafiForm((current) => ({ ...current, [key]: value }));
  };

  const handleWaafiSave = async () => {
    if (!selectedVendorId) {
      toast.error('Select a vendor before saving WaafiPay credentials.');
      return;
    }

    const merchantUid = waafiForm.merchantUid.trim();
    const apiUserId = waafiForm.apiUserId.trim();
    const apiKey = waafiForm.apiKey.trim();

    if (waafiForm.enabled && (!merchantUid || !apiUserId || (!apiKey && !waafiForm.apiKeyUsable))) {
      toast.error('Complete the Merchant UID, API User ID, and API Key before enabling WaafiPay.');
      return;
    }

    const payload = {
      waafi_merchant_uid: merchantUid,
      waafi_api_user_id: apiUserId,
      waafi_enabled: Boolean(waafiForm.enabled),
    };

    if (apiKey) payload.waafi_api_key = apiKey;

    setWaafiSaving(true);
    setWaafiError('');

    try {
      await api.put(`/admin/vendors/${selectedVendorId}/waafi-settings`, payload);
      setWaafiForm((current) => ({ ...current, apiKey: '' }));
      setShowWaafiApiKey(false);
      const refreshed = await loadWaafiSettings(selectedVendorId);
      toast.success(refreshed
        ? 'WaafiPay credentials saved securely.'
        : 'WaafiPay credentials were saved. Retry the status refresh.');
    } catch (err) {
      const message = err.response?.data?.message || 'Failed to save WaafiPay credentials.';
      setWaafiError(message);
      toast.error(message);
    } finally {
      setWaafiSaving(false);
    }
  };

  if (loading) return <PageLoader label="Loading configuration..." />;

  const tabs = [
    { id: 'general', label: 'General', icon: Globe },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'notifications', label: 'Notifications', icon: Bell },
  ];

  return (
    <div className="space-y-10">
      <div className="flex items-center justify-between">
        <div className="flex gap-6">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`pb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider transition-all relative ${
                activeTab === tab.id ? 'text-primary-600 border-b-2 border-primary-600' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <tab.icon size={16} />
              {tab.label}
            </button>
          ))}
        </div>
        <button 
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-6 py-2 bg-primary-600 text-white font-bold rounded-lg shadow-md hover:bg-primary-700 transition-all text-sm uppercase tracking-wider disabled:opacity-50"
        >
          {saving ? <RefreshCw className="animate-spin" size={18} /> : <Save size={18} />}
          {saving ? 'Syncing...' : 'Save'}
        </button>
      </div>

      <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
        {activeTab === 'general' && (
          <SettingGroup title="General Configuration" description="Manage your platform's basic identity and contact information.">
            <SettingItem 
              label="Application Name" 
              description="The name of your platform displayed in the admin panel and customer emails."
              icon={Globe}
            >
              <input 
                type="text" 
                value={settings.app_name} 
                onChange={(e) => updateSetting('app_name', e.target.value)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-4 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-primary-500 w-64 transition-colors"
              />
            </SettingItem>
            <SettingItem 
              label="Support Email" 
              description="This email will be used for all customer support inquiries and system notifications."
              icon={Mail}
            >
              <input 
                type="email" 
                value={settings.support_email} 
                onChange={(e) => updateSetting('support_email', e.target.value)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-4 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-primary-500 w-64 transition-colors"
              />
            </SettingItem>
          </SettingGroup>
        )}

        {activeTab === 'payments' && (
          <>
          <SettingGroup title="Payment & Payouts" description="Configure commission, currency, tax rates, and vendor payout schedules.">
            <SettingItem
              label="Admin Commission (%)"
              description="Platform commission taken from each delivered order. Applied to order totals, vendor net sales, and reports."
              icon={Percent}
            >
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={settings.commission_rate ?? ''}
                  onChange={(e) => updateSetting('commission_rate', e.target.value)}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg pl-4 pr-8 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-primary-500 w-64 transition-colors"
                  placeholder="2"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 text-sm font-bold">%</span>
              </div>
            </SettingItem>
            <SettingItem
              label="Payout Frequency"
              description="How often vendors are automatically paid for their completed orders."
              icon={RefreshCw}
            >
              <select 
                value={settings.payout_frequency} 
                onChange={(e) => updateSetting('payout_frequency', e.target.value)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-4 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-primary-500 w-64 transition-colors cursor-pointer"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="biweekly">Bi-weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </SettingItem>
            <SettingItem 
              label="Minimum Payout" 
              description="The minimum balance a vendor must have before a payout is initiated."
              icon={CreditCard}
            >
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 text-sm font-bold">$</span>
                <input 
                  type="number" 
                  value={settings.min_payout_amount} 
                  onChange={(e) => updateSetting('min_payout_amount', e.target.value)}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg pl-8 pr-4 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-primary-500 w-64 transition-colors"
                />
              </div>
            </SettingItem>
            <SettingItem
              label="Platform Tax Rate (%)"
              description="Percentage taken from each transaction as platform service fee."
              icon={Percent}
            >
              <input 
                type="number" 
                step="0.1"
                value={settings.tax_rate} 
                onChange={(e) => updateSetting('tax_rate', e.target.value)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-4 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-primary-500 w-64 transition-colors"
              />
            </SettingItem>
          </SettingGroup>
          <SettingGroup
            title="Hurmood / WaafiPay"
            description="Manage each vendor's WaafiPay merchant credentials. API keys are write-only and are never shown after saving."
          >
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
              <div className="w-full max-w-xl">
                <label
                  htmlFor="waafi-vendor"
                  className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2"
                >
                  <Store size={15} />
                  Vendor
                </label>
                <div className="flex gap-2">
                  <select
                    id="waafi-vendor"
                    value={selectedVendorId}
                    onChange={handleVendorSelection}
                    disabled={vendorsLoading || waafiSaving || vendors.length === 0}
                    className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-primary-500 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {vendors.length === 0 && (
                      <option value="">{vendorsLoading ? 'Loading vendors...' : 'No vendors available'}</option>
                    )}
                    {vendors.map((vendor) => (
                      <option key={vendor.id} value={String(vendor.id)}>
                        {vendor.display_name || vendor.business_name || vendor.name || `Vendor #${vendor.id}`}
                        {vendor.email ? ` — ${vendor.email}` : ''}
                      </option>
                    ))}
                  </select>
                  {vendorsError && (
                    <button
                      type="button"
                      onClick={fetchVendors}
                      disabled={vendorsLoading}
                      className="inline-flex items-center gap-2 px-4 py-2.5 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                    >
                      <RefreshCw size={15} className={vendorsLoading ? 'animate-spin' : ''} />
                      Retry
                    </button>
                  )}
                </div>
                {vendorsError && <p className="mt-2 text-xs font-medium text-danger">{vendorsError}</p>}
              </div>

              {selectedVendorId && !waafiLoading && !waafiError && (
                <span
                  className={`inline-flex self-start lg:self-auto items-center gap-2 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider ${
                    waafiForm.configured
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900'
                  }`}
                >
                  <CheckCircle2 size={14} />
                  {waafiForm.configured ? 'Configured' : 'Setup incomplete'}
                </span>
              )}
            </div>

            {selectedVendorId && waafiError && !waafiLoading && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-4 py-3">
                <p className="text-xs font-medium text-danger">{waafiError}</p>
                <button
                  type="button"
                  onClick={() => loadWaafiSettings(selectedVendorId)}
                  className="inline-flex items-center gap-2 self-start text-xs font-bold text-danger hover:underline"
                >
                  <RefreshCw size={14} />
                  Try again
                </button>
              </div>
            )}

            {selectedVendorId && !waafiLoadFailed && (
              <fieldset disabled={waafiLoading || waafiSaving} className="space-y-6 disabled:opacity-70">
                {waafiLoading ? (
                  <div className="flex items-center justify-center gap-3 py-12 text-sm font-semibold text-slate-500">
                    <RefreshCw size={18} className="animate-spin" />
                    Loading vendor credentials...
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      <div>
                        <label htmlFor="waafi-merchant-uid" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                          Merchant UID
                        </label>
                        <div className="relative">
                          <Store size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            id="waafi-merchant-uid"
                            type="text"
                            value={waafiForm.merchantUid}
                            onChange={(event) => updateWaafiField('merchantUid', event.target.value)}
                            placeholder="HURMOOD_MERCHANT_UID"
                            autoComplete="off"
                            spellCheck={false}
                            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-primary-500 transition-colors"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="waafi-api-user-id" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                          API User ID
                        </label>
                        <div className="relative">
                          <Shield size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            id="waafi-api-user-id"
                            type="text"
                            value={waafiForm.apiUserId}
                            onChange={(event) => updateWaafiField('apiUserId', event.target.value)}
                            placeholder="HURMOOD_API_USER_ID"
                            autoComplete="off"
                            spellCheck={false}
                            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-primary-500 transition-colors"
                          />
                        </div>
                      </div>

                      <div className="lg:col-span-2">
                        <div className="flex items-center justify-between gap-3 mb-2">
                          <label htmlFor="waafi-api-key" className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            API Key
                          </label>
                          {waafiForm.apiKeySet && (
                            <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider ${
                              waafiForm.apiKeyUsable && waafiForm.apiKeyEncrypted
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : (waafiForm.apiKeyUsable ? 'text-amber-600 dark:text-amber-400' : 'text-danger')
                            }`}>
                              {waafiForm.apiKeyUsable ? <CheckCircle2 size={13} /> : <KeyRound size={13} />}
                              {waafiForm.apiKeyUsable && waafiForm.apiKeyEncrypted
                                ? 'Key securely stored'
                                : (waafiForm.apiKeyUsable ? 'Legacy key — save to encrypt' : 'Key unreadable — replace it')}
                            </span>
                          )}
                        </div>
                        <div className="relative">
                          <KeyRound size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            id="waafi-api-key"
                            type={showWaafiApiKey ? 'text' : 'password'}
                            value={waafiForm.apiKey}
                            onChange={(event) => updateWaafiField('apiKey', event.target.value)}
                            placeholder={waafiForm.apiKeySet ? 'Leave blank to keep the current API key' : 'Enter HURMOOD_API_KEY'}
                            autoComplete="new-password"
                            spellCheck={false}
                            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg pl-10 pr-12 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-primary-500 transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => setShowWaafiApiKey((visible) => !visible)}
                            aria-label={showWaafiApiKey ? 'Hide API key' : 'Show API key'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded transition-colors"
                          >
                            {showWaafiApiKey ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                        </div>
                        <p className="mt-2 text-[11px] text-slate-500">
                          The saved key cannot be viewed again. Leave this field blank to preserve the current key.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-4">
                      <div>
                        <label htmlFor="waafi-api-endpoint" className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                          <Server size={14} />
                          API Endpoint
                        </label>
                        <input
                          id="waafi-api-endpoint"
                          type="text"
                          value={waafiForm.apiEndpoint}
                          readOnly
                          aria-readonly="true"
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-600 dark:text-slate-300 cursor-not-allowed"
                        />
                      </div>
                      <div>
                        <label htmlFor="waafi-timeout" className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                          <Clock size={14} />
                          Request Timeout
                        </label>
                        <input
                          id="waafi-timeout"
                          type="text"
                          value={`${waafiForm.timeoutMs} ms`}
                          readOnly
                          aria-readonly="true"
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-600 dark:text-slate-300 cursor-not-allowed"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pt-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">Enable WaafiPay</p>
                        <p className="text-xs text-slate-500 mt-1">Allow this vendor's customer payments to use these credentials.</p>
                      </div>
                      <Toggle
                        label="Enable WaafiPay for this vendor"
                        checked={waafiForm.enabled}
                        onChange={(value) => updateWaafiField('enabled', value)}
                      />
                    </div>

                    <div className="flex justify-end pt-5 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={handleWaafiSave}
                        disabled={waafiSaving || waafiLoading || !selectedVendorId}
                        className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-primary-600 text-white font-bold rounded-lg shadow-md hover:bg-primary-700 transition-colors text-xs uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {waafiSaving ? <RefreshCw size={17} className="animate-spin" /> : <Save size={17} />}
                        {waafiSaving ? 'Saving Credentials...' : 'Save Credentials'}
                      </button>
                    </div>
                  </>
                )}
              </fieldset>
            )}

            {!vendorsLoading && vendors.length === 0 && !vendorsError && (
              <div className="py-8 text-center">
                <Store size={28} className="mx-auto text-slate-400 mb-3" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No vendors found</p>
                <p className="text-xs text-slate-500 mt-1">Create a vendor before configuring WaafiPay credentials.</p>
              </div>
            )}
          </SettingGroup>
          </>
        )}

        {activeTab === 'security' && (
          <SettingGroup title="Security & Access" description="Control administrative access and security protocols.">
            <SettingItem 
              label="Admin Session Timeout" 
              description="Inactivity duration before an admin is automatically logged out."
              icon={Lock}
            >
              <select 
                value={settings.session_timeout}
                onChange={(e) => updateSetting('session_timeout', e.target.value)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-4 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-primary-500 w-64 transition-colors cursor-pointer"
              >
                <option>30 Minutes</option>
                <option>1 Hour</option>
                <option>4 Hours</option>
                <option>8 Hours</option>
              </select>
            </SettingItem>
            <SettingItem 
              label="Two-Factor Authentication" 
              description="Require an additional verification step for all administrative logins."
              icon={Shield}
            >
              <Toggle
                label="Two-Factor Authentication"
                checked={settings.two_factor_auth === 'true'}
                onChange={(v) => updateSetting('two_factor_auth', String(v))}
              />
            </SettingItem>
          </SettingGroup>
        )}

        {activeTab === 'notifications' && (
          <SettingGroup title="System Notifications" description="Configure how the system sends alerts to users and admins.">
            <SettingItem 
              label="Email Notifications" 
              description="Send automated emails for orders, payouts, and system alerts."
              icon={Mail}
            >
              <Toggle
                label="Email Notifications"
                checked={settings.email_notifications === 'true'}
                onChange={(v) => updateSetting('email_notifications', String(v))}
              />
            </SettingItem>
            <SettingItem 
              label="Browser Push Alerts" 
              description="Show real-time notifications even when the dashboard is in the background."
              icon={Bell}
            >
              <Toggle
                label="Browser Push Alerts"
                checked={settings.browser_push === 'true'}
                onChange={(v) => updateSetting('browser_push', String(v))}
              />
            </SettingItem>
          </SettingGroup>
        )}
      </div>
    </div>
  );
};

export default SettingsPage;
