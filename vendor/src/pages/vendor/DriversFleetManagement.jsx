import React, { useEffect, useMemo, useRef, useState } from 'react';
import { vRequired, vEmail, vPhone, buildErrors } from '../../utils/formValidation';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Mail,
  Phone,
  ShieldCheck,
  Truck,
  Users,
  X,
} from 'lucide-react';
import api from '../../utils/api';

const emptyForm = {
  first_name: '',
  last_name: '',
  email: '',
  username: '',
  phone: '',
  password: '',
  vehicle_type: 'Motorcycle',
  plate_number: '',
  address: '',
  dob: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
  guardian_name: '',
  guardian_phone: '',
  sponsor_name: '',
  sponsor_phone: '',
  sponsor_address: '',
};

const vehicleOptions = [
  'Motorcycle',
  'TukTuk',
  'Pickup Truck',
  'Fuel Tanker (Small)',
];

const DriversFleetManagement = () => {
  const user = JSON.parse(localStorage.getItem('vendor_user') || 'null');
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingDriver, setEditingDriver] = useState(null);
  const [message, setMessage] = useState({ text: '', type: '' });
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const DriverFieldErr = ({ msg }) => (msg ? <p className="text-xs font-medium text-red-500 mt-1">{msg}</p> : null);

  const validateDriver = () => {
    const errors = buildErrors({
      first_name: vRequired(formData.first_name, 'First name'),
      email: vEmail(formData.email),
      phone: vPhone(formData.phone, false),
    });
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };
  const [formData, setFormData] = useState(emptyForm);
  const flashTimerRef = useRef(null);

  const flash = (text, type = 'success') => {
    setMessage({ text, type });
    if (flashTimerRef.current) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setMessage({ text: '', type: '' });
    }, 4500);
  };

  const fetchDrivers = async () => {
    if (!user?.id) return;
    try {
      setLoading(true);
      setError('');
      const response = await api.get(`/vendor/drivers?vendorId=${user.id}`);
      setDrivers(response.data || []);
    } catch (err) {
      console.error('Failed to fetch drivers', err);
      setError(err.response?.data?.message || 'Failed to load drivers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.id) {
      fetchDrivers();
    } else {
      setLoading(false);
    }
  }, []);

  const stats = useMemo(() => {
    const online = drivers.filter((driver) => Number(driver.is_online) === 1).length;
    const busy = drivers.filter((driver) => String(driver.status || '').toLowerCase() === 'busy').length;
    return { total: drivers.length, online, busy };
  }, [drivers]);

  const handleInputChange = (e) => {
    if (formError) setFormError('');
    setFormData((current) => ({ ...current, [e.target.name]: e.target.value }));
  };

  const openCreateModal = () => {
    setEditingDriver(null);
    setFormError('');
    setFormData(emptyForm);
    setShowModal(true);
  };

  const openEditModal = (driver) => {
    setEditingDriver(driver);
    setFormError('');
    setFormData({
      first_name: driver.first_name || '',
      last_name: driver.last_name || '',
      email: driver.email || '',
      username: driver.username || '',
      phone: driver.phone || '',
      password: '',
      vehicle_type: driver.vehicle_type || 'Motorcycle',
      plate_number: driver.plate_number || driver.license_number || '',
      address: driver.address || '',
      dob: driver.dob ? String(driver.dob).slice(0, 10) : '',
      emergency_contact_name: driver.emergency_contact_name || '',
      emergency_contact_phone: driver.emergency_contact_phone || '',
      guardian_name: driver.guardian_name || '',
      guardian_phone: driver.guardian_phone || '',
      sponsor_name: driver.guarantor_name || driver.sponsor_name || '',
      sponsor_phone: driver.guarantor_phone || driver.sponsor_phone || '',
      sponsor_address: driver.guarantor_address || driver.sponsor_address || '',
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingDriver(null);
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user?.id) return;
    if (!validateDriver()) return;

    setSubmitting(true);
    try {
      setFormError('');
      const payload = { ...formData, vendor_id: user.id };
      if (editingDriver && !String(payload.password || '').trim()) {
        delete payload.password;
      }
      const response = editingDriver
        ? await api.put(`/vendor/drivers/${editingDriver.id}`, payload)
        : await api.post('/vendor/drivers', payload);

      if (response.data?.success) {
        closeModal();
        setFormData(emptyForm);
        fetchDrivers();

        const temporaryPassword = response.data.initialPassword;
        flash(
          editingDriver
            ? 'Driver updated successfully.'
            : temporaryPassword
              ? `Driver onboarded successfully. Temporary password: ${temporaryPassword}`
              : 'Driver onboarded successfully. Credentials sent via email.',
          'success'
        );
      } else {
        flash(response.data?.message || 'Failed to save driver.', 'error');
      }
    } catch (err) {
      console.error('Driver save error', err);
      if (err.response?.data?.errors) setFieldErrors(err.response.data.errors);
      setFormError(err.response?.data?.message || 'Failed to save driver. Please check the inputs.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user?.id) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="bg-red-50 border border-red-200 rounded-xl p-8 text-center max-w-md">
          <div className="flex justify-center mb-4 text-red-600">
            <ShieldCheck size={40} />
          </div>
          <h2 className="text-xl font-bold text-red-700 mb-2">Authentication Required</h2>
          <p className="text-red-600 mb-4">Please log in to manage your driver fleet.</p>
          <button onClick={() => { window.location.href = '/login'; }} className="bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700">
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  if (!loading && error) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-8 text-center max-w-md">
          <div className="flex justify-center mb-4 text-yellow-600">
            <AlertTriangle size={40} />
          </div>
          <h2 className="text-xl font-bold text-yellow-700 mb-2">Error Loading Drivers</h2>
          <p className="text-yellow-600 mb-4">{error}</p>
          <button onClick={fetchDrivers} className="bg-yellow-600 text-white px-6 py-2 rounded-lg hover:bg-yellow-700">
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto py-4 space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h2 className="text-3xl font-bold font-headline text-on-surface tracking-tight">Delivery Personnel</h2>
          <p className="text-on-surface-variant max-w-lg leading-relaxed font-medium">
            Oversee your fleet, keep driver profiles organized, and onboard new drivers with a cleaner form.
          </p>
          {message.text && (
            <div
              className={`mt-4 p-4 rounded-xl text-sm font-bold ${
                message.type === 'success'
                  ? 'bg-green-100 text-green-700'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              {message.text}
            </div>
          )}
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 px-6 py-3 bg-primary hover:bg-primary-dim text-on-primary rounded-xl font-bold shadow-sm transition-all shadow-primary-container"
        >
          <Users size={18} />
          Onboard New Driver
        </button>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/10 p-5 shadow-sm">
          <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest mb-3">Total Drivers</p>
          <h3 className="text-3xl font-black text-on-surface">{stats.total}</h3>
        </div>
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/10 p-5 shadow-sm">
          <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest mb-3">Online Now</p>
          <h3 className="text-3xl font-black text-on-surface">{stats.online}</h3>
        </div>
        <div className="bg-primary rounded-2xl border border-primary/20 p-5 shadow-md text-on-primary">
          <p className="text-[10px] font-bold text-on-primary/70 uppercase tracking-widest mb-3">Busy Fleet</p>
          <h3 className="text-3xl font-black">{stats.busy}</h3>
        </div>
      </section>

      <section className="bg-surface-container-lowest rounded-2xl border border-outline-variant/10 shadow-sm overflow-hidden">
        <div className="px-8 py-6 border-b border-outline-variant/5 bg-surface-container-low/50 flex justify-between items-center gap-4">
          <div>
            <h3 className="text-lg font-headline font-bold text-on-surface">Personnel Fleet</h3>
            <p className="text-xs text-on-surface-variant mt-1">Driver list and quick editing access.</p>
          </div>
          <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
            {loading ? 'Loading...' : `${drivers.length} records`}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-surface-container-low/50">
                <th className="px-8 py-4 text-[10px] uppercase font-bold text-on-surface-variant">Driver</th>
                <th className="px-8 py-4 text-[10px] uppercase font-bold text-on-surface-variant">Contact</th>
                <th className="px-8 py-4 text-[10px] uppercase font-bold text-on-surface-variant">Vehicle</th>
                <th className="px-8 py-4 text-[10px] uppercase font-bold text-on-surface-variant">Status</th>
                <th className="px-8 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/5 text-sm">
              {drivers.length > 0 ? drivers.map((driver) => (
                <tr key={driver.id} className="hover:bg-surface-container-low/30 transition-colors">
                  <td className="px-8 py-5">
                    <div className="font-bold text-on-surface">
                      {driver.first_name} {driver.last_name}
                    </div>
                    <div className="text-xs text-on-surface-variant">@{driver.username || 'N/A'}</div>
                  </td>
                  <td className="px-8 py-5">
                    <div className="flex items-center gap-2 text-on-surface">
                      <Phone size={14} />
                      {driver.phone || 'N/A'}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-on-surface-variant mt-1">
                      <Mail size={14} />
                      {driver.email || 'N/A'}
                    </div>
                  </td>
                  <td className="px-8 py-5">
                    <div className="flex items-center gap-2 text-on-surface font-medium">
                      <Truck size={14} />
                      {driver.vehicle_type || 'N/A'}
                    </div>
                    <div className="text-xs text-on-surface-variant mt-1">
                      {driver.license_number || 'No Plate'}
                    </div>
                  </td>
                  <td className="px-8 py-5">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${driver.is_online ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>
                      {driver.is_online ? 'Online' : 'Offline'}
                    </span>
                  </td>
                  <td className="px-8 py-5 text-right">
                    <button onClick={() => openEditModal(driver)} className="text-primary hover:underline font-bold text-xs inline-flex items-center gap-1">
                      <CheckCircle2 size={14} />
                      Edit
                    </button>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan="5" className="py-12 text-center text-on-surface-variant font-bold tracking-widest uppercase opacity-50">
                    {loading ? 'Loading Drivers...' : 'No Drivers Onboarded'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-surface-container-lowest w-full max-w-6xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[calc(100vh-2rem)] animate-fade-in-up border border-outline-variant/10">
            <div className="px-8 py-5 bg-gradient-to-r from-primary to-primary-dim text-on-primary flex justify-between items-center shrink-0">
              <div>
                <h3 className="text-xl font-headline font-bold">
                  {editingDriver ? 'Edit Driver Profile' : 'Onboard New Driver'}
                </h3>
                <p className="text-sm text-on-primary/75 mt-1">
                  {editingDriver
                    ? 'Update the driver record with a cleaner layout.'
                    : 'Capture identity, vehicle, and emergency contact details in one flow.'}
                </p>
              </div>
              <button onClick={closeModal} className="p-2 rounded-full hover:bg-white/20 transition-colors">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="p-6 space-y-6 overflow-y-auto">
              {formError && (
                <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <section className="space-y-5 rounded-3xl bg-white border border-outline-variant/10 p-6 shadow-sm">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-on-surface-variant mb-2">Identity</p>
                    <h4 className="text-lg font-bold text-on-surface">Driver details</h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">First Name</label>
                      <input name="first_name" value={formData.first_name} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" placeholder="e.g. Abdi" />
                      <DriverFieldErr msg={fieldErrors.first_name} />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Last Name</label>
                      <input required name="last_name" value={formData.last_name} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" placeholder="e.g. Farah" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Username</label>
                      <input required name="username" value={formData.username} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" placeholder="abdi_driver" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Email Address</label>
                      <input type="email" name="email" value={formData.email} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" placeholder="driver@fueldirect.com" />
                      <DriverFieldErr msg={fieldErrors.email} />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Delivery Password</label>
                    <input
                      name="password"
                      type="password"
                      minLength={6}
                      value={formData.password}
                      onChange={handleInputChange}
                      className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none"
                      placeholder={editingDriver ? 'Leave blank to keep current password' : 'Optional, auto-generated if blank'}
                    />
                    <p className="text-[11px] font-semibold text-on-surface-variant">
                      {editingDriver
                        ? 'Enter a new password only when you want to reset this driver login.'
                        : 'If blank, the system creates a secure temporary password.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Phone Number</label>
                      <input name="phone" value={formData.phone} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" placeholder="+252 ..." />
                      <DriverFieldErr msg={fieldErrors.phone} />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Date of Birth</label>
                      <input required type="date" name="dob" value={formData.dob} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Personal Address</label>
                    <input required name="address" value={formData.address} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" placeholder="e.g. Wadajir, Mogadishu" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Vehicle Type</label>
                      <select name="vehicle_type" value={formData.vehicle_type} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none">
                        {vehicleOptions.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Plate Number</label>
                      <input name="plate_number" value={formData.plate_number} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" placeholder="ABC-1234" />
                    </div>
                  </div>
                </section>

                <section className="space-y-5 rounded-3xl bg-white border border-outline-variant/10 p-6 shadow-sm">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-on-surface-variant mb-2">Support</p>
                    <h4 className="text-lg font-bold text-on-surface">Emergency and sponsor contacts</h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Emergency Contact Name</label>
                      <input required name="emergency_contact_name" value={formData.emergency_contact_name} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Emergency Contact Phone</label>
                      <input required name="emergency_contact_phone" value={formData.emergency_contact_phone} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Guardian Name</label>
                      <input required name="guardian_name" value={formData.guardian_name} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Guardian Phone</label>
                      <input required name="guardian_phone" value={formData.guardian_phone} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Sponsor Name</label>
                      <input required name="sponsor_name" value={formData.sponsor_name} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Sponsor Phone</label>
                      <input required name="sponsor_phone" value={formData.sponsor_phone} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Sponsor Address</label>
                    <input required name="sponsor_address" value={formData.sponsor_address} onChange={handleInputChange} className="w-full bg-surface-container-high px-4 py-3 rounded-xl border-none focus:ring-2 focus:ring-primary outline-none" />
                  </div>

                  <div className="rounded-2xl bg-primary-container/40 p-4 border border-primary-container">
                    <div className="flex items-start gap-3">
                      <CalendarDays size={18} className="text-primary-dim mt-0.5" />
                      <div>
                        <p className="text-sm font-bold text-on-surface">Driver onboarding note</p>
                        <p className="text-sm text-on-surface-variant mt-1">
                          {editingDriver
                            ? 'Updating this record keeps the existing account intact.'
                            : 'A random initial password will be emailed securely to the driver.'}
                        </p>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
              </div>

              <div className="shrink-0 border-t border-outline-variant/10 bg-white px-6 py-4 flex justify-end gap-4">
                <button type="button" onClick={closeModal} className="px-8 py-3 text-slate-600 dark:text-slate-400 font-bold text-sm hover:text-slate-900 dark:text-white transition-colors">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="px-10 py-3 bg-primary text-white font-bold rounded-2xl shadow-lg shadow-primary-600/20 hover:bg-primary-dim transition-all disabled:opacity-50">
                  {submitting ? 'Saving...' : (editingDriver ? 'Save Driver Changes' : 'Complete Driver Onboarding')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DriversFleetManagement;
