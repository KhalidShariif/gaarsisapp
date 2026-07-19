import React, { useEffect, useState, useCallback } from 'react';
import {
  CalendarClock, ClipboardList, Clock3, CheckCircle2, XCircle, Loader2, Users,
  UserCheck, Banknote, Timer, Star, Sparkles, Droplets
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts';
import api from '../../utils/api';
import {
  StatCard, ChartCard, TableCard, DashboardLoading, DashboardError,
  ModuleHeader, AvailabilityBadge, money, num, dayLabel, BLUE, GREEN,
} from './dashboardUi';

const STATUS_COLORS = {
  pending: '#F59E0B', confirmed: '#2563EB', worker_assigned: '#6366F1',
  washing: '#0EA5E9', ready: '#14B8A6', completed: '#16A34A', cancelled: '#EF4444',
};
const STATUS_LABELS = {
  pending: 'Pending', confirmed: 'Confirmed', worker_assigned: 'Worker Assigned',
  washing: 'Washing', ready: 'Ready', completed: 'Completed', cancelled: 'Cancelled',
};

const StatusBadge = ({ status }) => (
  <span
    className="px-2.5 py-1 font-semibold text-[10px] rounded-full uppercase tracking-wide"
    style={{ backgroundColor: `${STATUS_COLORS[status] || '#64748B'}1a`, color: STATUS_COLORS[status] || '#64748B' }}
  >
    {STATUS_LABELS[status] || status}
  </span>
);

const CarWashDashboard = ({ businessTypes = [], embedded = false }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await api.get('/vendor/car-wash/dashboard');
      if (res.data?.success) setData(res.data.data);
      else setError('Failed to load car wash dashboard.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load car wash dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <DashboardLoading label="Loading Car Wash dashboard…" />;
  if (error) return <DashboardError message={error} onRetry={load} />;

  const { stats, charts, recent_bookings: recent } = data;
  const inventory = data.inventory || { services: [], addons: [], vehicle_types: [] };

  return (
    <section className="space-y-6">
      <ModuleHeader
        icon={Droplets}
        title="Car Wash Dashboard"
        subtitle="Bookings, workers, and revenue for your car wash business."
        onRefresh={load}
        accent="bg-blue-600 shadow-blue-600/20"
      />

      {/* Booking stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        <StatCard icon={ClipboardList} tone="slate" label="Total Bookings" value={num(stats.total_bookings)} />
        <StatCard icon={CalendarClock} tone="blue" label="Today" value={num(stats.today_bookings)} sub="Created today" />
        <StatCard icon={Clock3} tone="amber" label="Pending" value={num(stats.pending_bookings)} />
        <StatCard icon={CheckCircle2} tone="blue" label="Confirmed" value={num(stats.confirmed_bookings)} />
        <StatCard icon={Loader2} tone="sky" label="In Progress" value={num(stats.in_progress_jobs)} sub="Assigned / washing" />
        <StatCard icon={CheckCircle2} tone="green" label="Completed" value={num(stats.completed_jobs)} />
        <StatCard icon={XCircle} tone="red" label="Cancelled" value={num(stats.cancelled_jobs)} />
      </div>

      {/* Workers + revenue + service quality */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        <StatCard icon={Users} tone="indigo" label="Active Workers" value={num(stats.active_workers)} />
        <StatCard icon={UserCheck} tone="green" label="Available" value={num(stats.available_workers)} />
        <StatCard icon={Loader2} tone="amber" label="Busy" value={num(stats.busy_workers)} />
        <StatCard icon={Banknote} tone="green" label="Revenue Today" value={money(stats.revenue_today)} />
        <StatCard icon={Banknote} tone="blue" label="Weekly Revenue" value={money(stats.revenue_week)} />
        <StatCard icon={Banknote} tone="indigo" label="Monthly Revenue" value={money(stats.revenue_month)} />
        <StatCard icon={Timer} tone="sky" label="Avg Service Time" value={`${stats.avg_service_minutes}m`} />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard icon={Banknote} tone="green" label="Total Revenue" value={money(stats.revenue_total)} sub="All completed" />
        <StatCard icon={Star} tone="amber" label="Satisfaction" value={`${stats.satisfaction_rating || 0} / 5`} sub="Avg rating" />
        <StatCard icon={Sparkles} tone="blue" label="Services" value={num(stats.total_services)} sub="In catalog" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title="Daily Bookings (last 7 days)" empty={!charts.daily.length}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.daily}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
              <XAxis dataKey="day" tickFormatter={dayLabel} tick={{ fontSize: 11 }} stroke="#94a3b8" />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94a3b8" />
              <Tooltip labelFormatter={dayLabel} />
              <Bar dataKey="bookings" fill={BLUE} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Weekly Revenue (completed)" empty={!charts.daily.length}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={charts.daily}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
              <XAxis dataKey="day" tickFormatter={dayLabel} tick={{ fontSize: 11 }} stroke="#94a3b8" />
              <YAxis tick={{ fontSize: 11 }} stroke="#94a3b8" />
              <Tooltip labelFormatter={dayLabel} formatter={(v) => money(v)} />
              <Line type="monotone" dataKey="revenue" stroke={GREEN} strokeWidth={3} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Service Popularity" empty={!charts.service_popularity.length}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.service_popularity} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" horizontal={false} />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94a3b8" />
              <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 11 }} stroke="#94a3b8" />
              <Tooltip />
              <Bar dataKey="count" fill={BLUE} radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Booking Status Distribution" empty={!charts.status_distribution.length}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={charts.status_distribution}
                dataKey="count"
                nameKey="status"
                cx="50%" cy="50%" outerRadius={80}
                label={(e) => STATUS_LABELS[e.status] || e.status}
              >
                {charts.status_distribution.map((entry) => (
                  <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || '#64748B'} />
                ))}
              </Pie>
              <Tooltip formatter={(v, n) => [v, STATUS_LABELS[n] || n]} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Worker Performance (completed jobs)" empty={!charts.worker_performance.length}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.worker_performance}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#94a3b8" />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94a3b8" />
              <Tooltip />
              <Bar dataKey="completed" fill={GREEN} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Car Wash inventory — the sellable catalog (no physical stock for this module) */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold font-headline text-on-surface uppercase tracking-wider">
          Car Wash Inventory
        </h3>

        <TableCard
          title="Services"
          headers={['Service', 'Price', 'Duration', 'Availability', 'Status']}
          emptyLabel="No services in your catalog yet"
          rows={inventory.services.map((s) => (
            <tr key={s.id} className="hover:bg-surface-container-low/30 transition-colors">
              <td className="py-3 px-5 font-medium">
                {s.name}
                {s.description && (
                  <span className="block text-[11px] text-on-surface-variant/70 font-normal">{s.description}</span>
                )}
              </td>
              <td className="py-3 px-5 font-bold">{money(s.base_price)}</td>
              <td className="py-3 px-5">{num(s.estimated_minutes)} min</td>
              <td className="py-3 px-5"><AvailabilityBadge available={Boolean(s.is_available)} /></td>
              <td className="py-3 px-5">
                <span className={`px-2.5 py-1 font-semibold text-[10px] rounded-full uppercase tracking-wide ${
                  s.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'
                }`}>
                  {s.status}
                </span>
              </td>
            </tr>
          ))}
        />

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <TableCard
            title="Add-ons"
            headers={['Add-on', 'Price', 'Duration', 'Availability']}
            emptyLabel="No add-ons yet"
            rows={inventory.addons.map((a) => (
              <tr key={a.id} className="hover:bg-surface-container-low/30 transition-colors">
                <td className="py-3 px-5 font-medium">{a.name}</td>
                <td className="py-3 px-5 font-bold">{money(a.price)}</td>
                <td className="py-3 px-5">{num(a.duration_minutes)} min</td>
                <td className="py-3 px-5"><AvailabilityBadge available={Boolean(a.is_available)} /></td>
              </tr>
            ))}
          />

          <TableCard
            title="Vehicle Type Pricing"
            headers={['Vehicle Type', 'Extra Price']}
            emptyLabel="No vehicle types configured"
            rows={inventory.vehicle_types.map((v) => (
              <tr key={v.id} className="hover:bg-surface-container-low/30 transition-colors">
                <td className="py-3 px-5 font-medium">{v.name}</td>
                <td className="py-3 px-5 font-bold">+{money(v.extra_price)}</td>
              </tr>
            ))}
          />
        </div>
      </div>

      {/* Tables */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <TableCard
          title="Recent Bookings"
          headers={['Booking', 'Customer', 'Service', 'Worker', 'Total', 'Status']}
          emptyLabel="No bookings yet"
          rows={recent.map((b) => (
            <tr key={b.id} className="hover:bg-surface-container-low/30 transition-colors">
              <td className="py-3 px-5 font-bold text-blue-700">{b.booking_code}</td>
              <td className="py-3 px-5">{b.customer_name}</td>
              <td className="py-3 px-5">{b.service_name || '—'}</td>
              <td className="py-3 px-5">{b.worker_name || <span className="text-on-surface-variant/50">Unassigned</span>}</td>
              <td className="py-3 px-5 font-bold">{money(b.total_price)}</td>
              <td className="py-3 px-5"><StatusBadge status={b.status} /></td>
            </tr>
          ))}
        />

        <TableCard
          title="Recent Payments"
          headers={['Booking', 'Customer', 'Amount', 'Payment']}
          emptyLabel="No payments yet"
          rows={recent.map((b) => (
            <tr key={`pay-${b.id}`} className="hover:bg-surface-container-low/30 transition-colors">
              <td className="py-3 px-5 font-bold text-blue-700">{b.booking_code}</td>
              <td className="py-3 px-5">{b.customer_name}</td>
              <td className="py-3 px-5 font-bold">{money(b.total_price)}</td>
              <td className="py-3 px-5">
                <span className={`px-2.5 py-1 font-semibold text-[10px] rounded-full uppercase tracking-wide ${
                  b.payment_status === 'paid' ? 'bg-green-100 text-green-700'
                    : b.payment_status === 'refunded' ? 'bg-slate-100 text-slate-600'
                    : 'bg-amber-100 text-amber-700'
                }`}>
                  {b.payment_status || 'unpaid'}
                </span>
              </td>
            </tr>
          ))}
        />
      </div>
    </section>
  );
};

export default CarWashDashboard;
