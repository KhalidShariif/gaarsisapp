import React, { useState, useMemo, useCallback } from 'react';
import {
  FileBarChart, Calendar, Layers, Download, Printer, FileSpreadsheet, FileText,
  Loader2, Search, ChevronLeft, ChevronRight, ArrowUpDown, Inbox, Building2, PlayCircle,
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts';
import api from '../../utils/api';
import { useVendorProfile } from '../../hooks/useVendorProfile';
import { getVendorDisplayName, getVendorLogoUrl } from '../../utils/vendorIdentity';
import { hasBusinessType, resolveBusinessTypes } from '../../utils/businessType';
import { exportCsv, exportExcel, exportPdf, printReport } from '../../utils/reportExport';

// ── Report catalogue (mirrors the backend engine) ────────────────────────────
const REPORT_GROUPS = [
  {
    group: 'Financial',
    items: [
      { key: 'revenue', label: 'Revenue Report' },
      { key: 'expense', label: 'Expense Report' },
      { key: 'profit_loss', label: 'Profit & Loss Report' },
      { key: 'commission', label: 'Commission Report' },
    ],
  },
  {
    group: 'Sales & Orders',
    items: [
      { key: 'sales', label: 'Sales Report' },
      { key: 'orders', label: 'Orders Report' },
      { key: 'petrol_sales', label: 'Petrol Sales Report', module: 'petrol' },
      { key: 'gas_sales', label: 'Gas Sales Report', module: 'gas' },
      { key: 'spare_parts_sales', label: 'Spare Parts Sales Report', module: 'spare_parts' },
      { key: 'car_wash', label: 'Car Wash Report', module: 'car_wash' },
    ],
  },
  {
    group: 'Operations',
    items: [
      { key: 'inventory', label: 'Inventory Report' },
      { key: 'purchase', label: 'Purchase Report' },
      { key: 'delivery', label: 'Delivery Report' },
      { key: 'driver', label: 'Driver Report' },
    ],
  },
  {
    group: 'People',
    items: [
      { key: 'customer', label: 'Customer Report' },
      { key: 'supplier', label: 'Supplier Report' },
      { key: 'employee_performance', label: 'Employee Performance Report' },
    ],
  },
];

const MODULE_OPTIONS = [
  { key: 'car_wash', label: 'Car Wash', businessType: 'Car Wash' },
  { key: 'petrol', label: 'Petrol Station', businessType: 'Petrol Station' },
  { key: 'gas', label: 'Gas Depot', businessType: 'Gas Depot' },
  { key: 'spare_parts', label: 'Spare Parts Shop', businessType: 'Spare Parts Shop' },
];

const FORMATS = [
  { key: 'pdf', label: 'PDF', icon: FileText },
  { key: 'excel', label: 'Excel', icon: FileSpreadsheet },
  { key: 'csv', label: 'CSV', icon: Download },
  { key: 'print', label: 'Print', icon: Printer },
];

// ── Date-range presets ───────────────────────────────────────────────────────
// Format as YYYY-MM-DD in LOCAL time. Using toISOString() here would convert
// local midnight to UTC and shift the date back a day in any timezone ahead of UTC.
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const buildRange = (preset) => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = new Date(today);
  switch (preset) {
    case 'today': return { from: iso(today), to: iso(today) };
    case 'yesterday': {
      start.setDate(start.getDate() - 1);
      return { from: iso(start), to: iso(start) };
    }
    case 'last7': start.setDate(start.getDate() - 6); return { from: iso(start), to: iso(today) };
    case 'last30': start.setDate(start.getDate() - 29); return { from: iso(start), to: iso(today) };
    case 'this_month':
      return { from: iso(new Date(today.getFullYear(), today.getMonth(), 1)), to: iso(today) };
    case 'last_month': {
      const first = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const last = new Date(today.getFullYear(), today.getMonth(), 0);
      return { from: iso(first), to: iso(last) };
    }
    case 'this_year':
      return { from: iso(new Date(today.getFullYear(), 0, 1)), to: iso(today) };
    default: return null;
  }
};

const RANGE_PRESETS = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'last7', label: 'Last 7 Days' },
  { key: 'last30', label: 'Last 30 Days' },
  { key: 'this_month', label: 'This Month' },
  { key: 'last_month', label: 'Last Month' },
  { key: 'this_year', label: 'This Year' },
  { key: 'custom', label: 'Custom Range' },
];

const money = (n) => `$${Number(n || 0).toFixed(2)}`;
const fmt = (value, type) => {
  if (value === null || value === undefined || value === '') return '—';
  if (type === 'money') return money(value);
  if (type === 'number') return Number(value).toLocaleString();
  if (type === 'date') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString();
  }
  return String(value);
};

const SUMMARY_CARDS = [
  { key: 'total_orders', label: 'Total Orders', type: 'number' },
  { key: 'completed_orders', label: 'Completed', type: 'number' },
  { key: 'cancelled_orders', label: 'Cancelled', type: 'number' },
  { key: 'pending_orders', label: 'Pending', type: 'number' },
  { key: 'revenue', label: 'Revenue', type: 'money' },
  { key: 'expenses', label: 'Expenses', type: 'money' },
  { key: 'net_profit', label: 'Net Profit', type: 'money' },
  { key: 'commission', label: 'Commission', type: 'money' },
  { key: 'inventory_value', label: 'Inventory Value', type: 'money' },
  { key: 'customers', label: 'Customers', type: 'number' },
];

const PAGE_SIZE = 15;

const ReportGenerator = () => {
  const { vendor } = useVendorProfile();
  const [user] = useState(() => JSON.parse(localStorage.getItem('vendor_user') || 'null'));
  const businessTypes = resolveBusinessTypes(vendor, user);
  const availableModules = MODULE_OPTIONS.filter((m) => hasBusinessType(businessTypes, m.businessType));

  // Filters
  const [reportType, setReportType] = useState('');
  const [rangePreset, setRangePreset] = useState('');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [moduleKey, setModuleKey] = useState('all');
  const [format, setFormat] = useState('pdf');

  // Result
  const [report, setReport] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  // Table state
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ key: null, dir: 'asc' });
  const [page, setPage] = useState(1);

  const selectedReport = useMemo(
    () => REPORT_GROUPS.flatMap((g) => g.items).find((i) => i.key === reportType) || null,
    [reportType]
  );

  const resolvedRange = useMemo(() => {
    if (!rangePreset) return null;
    if (rangePreset === 'custom') {
      return customFrom && customTo && customFrom <= customTo ? { from: customFrom, to: customTo } : null;
    }
    return buildRange(rangePreset);
  }, [rangePreset, customFrom, customTo]);

  // Generate stays disabled until every required filter is valid.
  const canGenerate = Boolean(reportType && resolvedRange && format) && !generating;

  const handleGenerate = useCallback(async () => {
    if (!canGenerate) return;
    setGenerating(true);
    setError('');
    setReport(null);
    setPage(1);
    setSearch('');
    setSort({ key: null, dir: 'asc' });
    try {
      const effectiveModule = selectedReport?.module || moduleKey;
      const res = await api.get('/vendor/reports/generate', {
        params: { type: reportType, from: resolvedRange.from, to: resolvedRange.to, module: effectiveModule },
      });
      if (res.data?.success) setReport(res.data.data);
      else setError(res.data?.message || 'Failed to generate the report.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate the report.');
    } finally {
      setGenerating(false);
    }
  }, [canGenerate, reportType, resolvedRange, moduleKey, selectedReport]);

  // ── Table derivation: search → sort → paginate ─────────────────────────────
  const filteredRows = useMemo(() => {
    if (!report) return [];
    const q = search.trim().toLowerCase();
    if (!q) return report.rows;
    return report.rows.filter((r) =>
      report.columns.some((c) => String(r[c.key] ?? '').toLowerCase().includes(q))
    );
  }, [report, search]);

  const sortedRows = useMemo(() => {
    if (!sort.key) return filteredRows;
    const col = report?.columns.find((c) => c.key === sort.key);
    const numeric = col && (col.type === 'money' || col.type === 'number');
    return [...filteredRows].sort((a, b) => {
      const av = a[sort.key], bv = b[sort.key];
      const cmp = numeric
        ? (Number(av || 0) - Number(bv || 0))
        : String(av ?? '').localeCompare(String(bv ?? ''));
      return sort.dir === 'asc' ? cmp : -cmp;
    });
  }, [filteredRows, sort, report]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = sortedRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // Subtotal for the currently visible (filtered) set
  const visibleTotals = useMemo(() => {
    if (!report) return {};
    const out = {};
    report.columns.forEach((c) => {
      if (c.type === 'money' || c.type === 'number') {
        out[c.key] = sortedRows.reduce((s, r) => s + (Number(r[c.key]) || 0), 0);
      }
    });
    return out;
  }, [report, sortedRows]);

  const toggleSort = (key) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));

  const companyName = getVendorDisplayName(vendor) || 'My Business';
  const generatedBy = user?.name || user?.business_name || companyName;
  const logoUrl = getVendorLogoUrl?.(vendor) || '';

  const handleExport = async () => {
    if (!report) return;
    if (format === 'csv') return exportCsv(report);
    if (format === 'excel') return exportExcel(report);
    if (format === 'print') return printReport();
    return exportPdf(report, {
      companyName,
      vendorInfo: [vendor?.email, vendor?.phone].filter(Boolean).join('  •  '),
      generatedBy,
    });
  };

  return (
    <div className="font-body max-w-[1500px] mx-auto pb-12 space-y-6">
      {/* ── Page header ─────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-600/20">
            <FileBarChart size={22} />
          </div>
          <div>
            <h1 className="text-2xl font-bold font-headline text-on-surface">Report Generator</h1>
            <p className="text-sm text-on-surface-variant">
              Build custom business reports from your live data.
            </p>
          </div>
        </div>
      </div>

      {/* ── Filter panel ────────────────────────────────────────────── */}
      <div className="no-print bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-sm p-5 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Report type */}
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
              <FileBarChart size={13} /> Report Type <span className="text-red-500">*</span>
            </label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/20 text-sm font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            >
              <option value="">Select a report…</option>
              {REPORT_GROUPS.map((g) => (
                <optgroup key={g.group} label={g.group}>
                  {g.items.map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}
                </optgroup>
              ))}
            </select>
          </div>

          {/* Date range */}
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
              <Calendar size={13} /> Date Range <span className="text-red-500">*</span>
            </label>
            <select
              value={rangePreset}
              onChange={(e) => setRangePreset(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/20 text-sm font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            >
              <option value="">Select a period…</option>
              {RANGE_PRESETS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            </select>
          </div>

          {/* Module */}
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
              <Layers size={13} /> Business Module
            </label>
            <select
              value={selectedReport?.module || moduleKey}
              disabled={Boolean(selectedReport?.module)}
              onChange={(e) => setModuleKey(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/20 text-sm font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 disabled:opacity-60"
            >
              <option value="all">All modules combined</option>
              {availableModules.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
            {selectedReport?.module && (
              <p className="text-[10px] text-on-surface-variant">This report is fixed to its own module.</p>
            )}
          </div>

          {/* Format */}
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
              <Download size={13} /> Export Format
            </label>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-surface-container-low border border-outline-variant/20">
              {FORMATS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFormat(f.key)}
                  className={`flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-bold transition-all ${
                    format === f.key ? 'bg-blue-600 text-white shadow' : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <f.icon size={13} /> {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Custom range inputs */}
        {rangePreset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">From</label>
              <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/20 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">To</label>
              <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/20 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
            </div>
            {customFrom && customTo && customFrom > customTo && (
              <p className="text-xs font-bold text-red-600 sm:col-span-2">The start date must be before the end date.</p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            onClick={handleGenerate}
            disabled={!canGenerate}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 text-white font-bold text-sm shadow-lg shadow-blue-600/25 hover:bg-blue-700 active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
          >
            {generating ? <Loader2 size={16} className="animate-spin" /> : <PlayCircle size={16} />}
            {generating ? 'Generating…' : 'Generate Report'}
          </button>

          {report && (
            <button
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-outline-variant/30 bg-surface-container-lowest text-on-surface font-bold text-sm hover:bg-surface-container-high transition-colors"
            >
              <Download size={16} /> Export as {FORMATS.find((f) => f.key === format)?.label}
            </button>
          )}

          {!canGenerate && !generating && (
            <span className="text-xs text-on-surface-variant">
              Select a report type and date range to continue.
            </span>
          )}
        </div>

        {generating && (
          <div className="h-1.5 w-full rounded-full bg-blue-100 overflow-hidden">
            <div className="h-full w-1/3 bg-blue-600 rounded-full animate-[loading_1.2s_ease-in-out_infinite]"
                 style={{ animation: 'reportLoading 1.1s ease-in-out infinite' }} />
          </div>
        )}

        {error && (
          <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm font-bold text-red-700">
            {error}
          </div>
        )}
      </div>

      {/* ── Report output ───────────────────────────────────────────── */}
      {report && (
        <div id="report-output" className="space-y-5">
          {/* Report header */}
          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-sm overflow-hidden">
            <div className="bg-blue-600 text-white px-6 py-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex items-center gap-4">
                {logoUrl ? (
                  <img src={logoUrl} alt="" className="w-12 h-12 rounded-xl object-cover bg-white/10" />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center">
                    <Building2 size={24} />
                  </div>
                )}
                <div>
                  <p className="text-lg font-bold font-headline leading-tight">{companyName}</p>
                  <p className="text-xs opacity-90">
                    {[vendor?.email, vendor?.phone].filter(Boolean).join('  •  ') || 'Vendor account'}
                  </p>
                </div>
              </div>
              <div className="md:text-right">
                <p className="text-lg font-bold font-headline">{report.meta.title}</p>
                <p className="text-xs opacity-90">
                  {report.meta.from} &nbsp;to&nbsp; {report.meta.to}
                </p>
              </div>
            </div>
            <div className="px-6 py-3 grid grid-cols-2 md:grid-cols-4 gap-3 text-[11px] text-on-surface-variant border-b border-outline-variant/20">
              <div><span className="font-bold uppercase tracking-wider">Module:</span> {report.meta.module}</div>
              <div><span className="font-bold uppercase tracking-wider">Generated by:</span> {generatedBy}</div>
              <div><span className="font-bold uppercase tracking-wider">Generated:</span> {new Date(report.meta.generated_at).toLocaleString()}</div>
              <div><span className="font-bold uppercase tracking-wider">Records:</span> {report.meta.row_count}</div>
            </div>
          </div>

          {/* Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {SUMMARY_CARDS.map((c) => (
              <div key={c.key} className="bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/20 shadow-sm">
                <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">{c.label}</p>
                <p className={`text-lg font-bold font-headline mt-1 ${
                  c.key === 'net_profit'
                    ? (Number(report.summary[c.key]) < 0 ? 'text-red-600' : 'text-green-600')
                    : 'text-on-surface'
                }`}>
                  {fmt(report.summary[c.key], c.type)}
                </p>
              </div>
            ))}
          </div>

          {/* Charts */}
          {(report.charts?.revenue?.length > 0 || report.charts?.profit?.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {report.charts.revenue?.length > 0 && (
                <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-sm p-5">
                  <h3 className="text-sm font-bold font-headline text-on-surface mb-4">Revenue Trend</h3>
                  <div className="h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={report.charts.revenue}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                        <YAxis tick={{ fontSize: 11 }} stroke="#94a3b8" />
                        <Tooltip formatter={(v) => money(v)} />
                        <Line type="monotone" dataKey="value" stroke="#16A34A" strokeWidth={3} dot={{ r: 3 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
              {report.charts.profit?.length > 0 && (
                <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-sm p-5">
                  <h3 className="text-sm font-bold font-headline text-on-surface mb-4">Profit Breakdown</h3>
                  <div className="h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={report.charts.profit}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                        <YAxis tick={{ fontSize: 11 }} stroke="#94a3b8" />
                        <Tooltip formatter={(v) => money(v)} />
                        <Bar dataKey="value" fill="#2563EB" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Detail table or empty state */}
          {report.rows.length === 0 ? (
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-sm py-16 text-center">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-4">
                <Inbox size={26} />
              </div>
              <p className="text-base font-bold text-on-surface">No records found for the selected criteria.</p>
              <p className="text-sm text-on-surface-variant mt-1">
                Try a different date range or business module.
              </p>
            </div>
          ) : (
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-sm overflow-hidden">
              <div className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-outline-variant/20">
                <h3 className="text-sm font-bold font-headline text-on-surface">Detailed Records</h3>
                <div className="relative no-print">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                  <input
                    value={search}
                    onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                    placeholder="Search records…"
                    className="pl-9 pr-3 py-2 w-full sm:w-64 rounded-xl bg-surface-container-low border border-outline-variant/20 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low/60 text-xs font-bold text-on-surface-variant uppercase tracking-wider border-b border-outline-variant/20">
                      {report.columns.map((c) => (
                        <th key={c.key} className="py-3 px-4 whitespace-nowrap">
                          <button onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:text-on-surface">
                            {c.label}
                            <ArrowUpDown size={12} className={sort.key === c.key ? 'text-blue-600' : 'opacity-40'} />
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="text-sm text-on-surface divide-y divide-outline-variant/10">
                    {pageRows.map((row, i) => (
                      <tr key={i} className="hover:bg-surface-container-low/30 transition-colors">
                        {report.columns.map((c) => (
                          <td key={c.key} className={`py-3 px-4 whitespace-nowrap ${
                            c.type === 'money' || c.type === 'number' ? 'font-medium' : ''
                          }`}>
                            {fmt(row[c.key], c.type)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    {/* Subtotal reflects the current search/filter */}
                    {search && (
                      <tr className="bg-blue-50/60 text-sm font-bold text-blue-900 border-t border-outline-variant/20">
                        {report.columns.map((c, i) => (
                          <td key={c.key} className="py-3 px-4 whitespace-nowrap">
                            {i === 0 ? `SUBTOTAL (${sortedRows.length})` : (visibleTotals[c.key] !== undefined ? fmt(visibleTotals[c.key], c.type) : '')}
                          </td>
                        ))}
                      </tr>
                    )}
                    <tr className="bg-surface-container-high text-sm font-bold text-on-surface border-t-2 border-outline-variant/30">
                      {report.columns.map((c, i) => (
                        <td key={c.key} className="py-3 px-4 whitespace-nowrap">
                          {i === 0 ? 'TOTAL' : (report.totals[c.key] !== undefined ? fmt(report.totals[c.key], c.type) : '')}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Pagination */}
              <div className="no-print p-4 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-outline-variant/20">
                <p className="text-xs text-on-surface-variant">
                  Showing <strong>{(safePage - 1) * PAGE_SIZE + 1}</strong>–
                  <strong>{Math.min(safePage * PAGE_SIZE, sortedRows.length)}</strong> of{' '}
                  <strong>{sortedRows.length}</strong> records
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    className="p-2 rounded-lg border border-outline-variant/20 disabled:opacity-40 hover:bg-surface-container-high"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="text-xs font-bold text-on-surface-variant px-2">
                    Page {safePage} / {totalPages}
                  </span>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    className="p-2 rounded-lg border border-outline-variant/20 disabled:opacity-40 hover:bg-surface-container-high"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="text-center text-[11px] text-on-surface-variant py-4 border-t border-outline-variant/20">
            {companyName} — {report.meta.title} &nbsp;|&nbsp; Generated{' '}
            {new Date(report.meta.generated_at).toLocaleString()} by {generatedBy}
          </div>
        </div>
      )}
    </div>
  );
};

export default ReportGenerator;
