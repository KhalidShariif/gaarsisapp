import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { LayoutDashboard, Lock, Mail, ShieldCheck, ArrowRight, AlertTriangle, X, Eye, EyeOff } from 'lucide-react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { roleHome } from '../../utils/auth';

const Login = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [pendingPopup, setPendingPopup] = useState('');
  const [loading, setLoading] = useState(false);

  // Forgot-password (vendor only)
  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  useEffect(() => {
    if (!error) return undefined;
    const timer = window.setTimeout(() => setError(''), 5000);
    return () => window.clearTimeout(timer);
  }, [error]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setPendingPopup('');

    try {
      const response = await api.post('/auth/staff/login', { email, password });
      const data = response.data;
      const signedInUser = data.user || data.vendor;
      const mustChangePassword = Boolean(data.must_change_password);
      const resolvedRole = String(data.role || '').trim().toLowerCase();

      if (resolvedRole !== 'admin' && resolvedRole !== 'vendor') {
        throw new Error('The login response did not include a valid staff role.');
      }

      // Single app: persist the session and route in-place (no cross-port handoff).
      login({ token: data.token, role: resolvedRole, user: signedInUser, mustChangePassword });

      if (resolvedRole === 'vendor' && mustChangePassword) {
        localStorage.setItem('vendor_settings_tab', 'security');
        navigate('/vendor/settings', { replace: true });
      } else {
        navigate(roleHome(resolvedRole), { replace: true });
      }
    } catch (err) {
      const status = err.response?.status;
      const code = String(err.response?.data?.code || '').trim();
      const backendMessage = String(err.response?.data?.message || '').trim();
      if (status === 403 && (code === 'PENDING_VENDOR_VERIFICATION' || /pending|approval|activate|rejected|suspended/i.test(backendMessage))) {
        setPendingPopup(backendMessage || 'Your account has not been approved yet. Please wait until it is approved.');
      } else {
        setError(backendMessage || 'Login failed. Please check your credentials.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setResetLoading(true);
    setResetMessage('');
    try {
      const response = await api.post('/vendor/forgot-password', { email: resetEmail || email });
      setResetMessage(response.data?.message || 'Temporary password sent to your email.');
    } catch (err) {
      const adminPhone = err.response?.data?.adminPhone || '0613345902';
      const fallbackMessage = err.response?.data?.message || '';
      setResetMessage(
        fallbackMessage
          ? (fallbackMessage.includes(adminPhone) ? fallbackMessage : `${fallbackMessage} Admin number: ${adminPhone}.`)
          : `Failed to send reset email. Contact admin: ${adminPhone}.`
      );
    } finally {
      setResetLoading(false);
    }
  };

  const popupTitle = pendingPopup ? 'Account Pending' : 'Login Error';
  const popupMessage = pendingPopup || error;

  return (
    <div className="min-h-screen bg-surface-container font-body flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-[440px]">
        <div className="flex justify-center mb-10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-primary rounded-2xl flex items-center justify-center text-on-primary shadow-lg shadow-primary/20">
              <LayoutDashboard size={24} strokeWidth={2.4} aria-hidden="true" />
            </div>
            <span className="font-headline text-3xl font-extrabold tracking-tight text-on-surface">
              Delivery Suite
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-3xl p-8 md:p-12 shadow-2xl shadow-black/5 relative overflow-hidden border border-outline-variant/10">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full -mr-16 -mt-16 blur-3xl"></div>

          <header className="mb-8 relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-primary mb-4">
              <ShieldCheck size={14} aria-hidden="true" />
              Staff Access
            </div>
            <h1 className="font-headline text-3xl font-bold text-on-surface mb-2">Staff Portal</h1>
            <p className="text-on-surface-variant font-medium text-sm">
              Sign in to your admin or vendor workspace.
            </p>
          </header>

          {/* Role selector — only appears here on the login page */}

          <form onSubmit={handleLogin} className="space-y-6 relative z-10">
            <div className="space-y-2">
              <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1" htmlFor="email">
                Email Address
              </label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-on-surface-variant">
                  <Mail size={20} aria-hidden="true" />
                </div>
                <input
                  className="block w-full pl-12 pr-4 py-3.5 bg-surface-container-low border border-outline-variant/10 rounded-2xl text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-medium"
                  id="email"
                  autoComplete="email"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  type="email"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant" htmlFor="password">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => { setResetEmail(email); setResetMessage(''); setShowReset(true); }}
                  className="text-[10px] font-bold text-primary hover:underline"
                >
                  Vendor forgot password?
                </button>
              </div>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-on-surface-variant">
                  <Lock size={20} aria-hidden="true" />
                </div>
                <input
                  className="block w-full pl-12 pr-12 py-3.5 bg-surface-container-low border border-outline-variant/10 rounded-2xl text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-medium"
                  id="password"
                  placeholder="********"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  type={showPassword ? 'text' : 'password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute inset-y-0 right-0 pr-4 flex items-center text-on-surface-variant hover:text-on-surface"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                disabled={loading}
                className="w-full flex justify-center items-center gap-2 py-4 px-4 rounded-2xl shadow-lg shadow-primary/20 text-sm font-bold text-on-primary bg-primary hover:bg-primary-dim transition-all active:scale-[0.98] disabled:opacity-50"
                type="submit"
              >
                {loading ? 'Signing in...' : 'Sign in'}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-2xl border border-primary/15 bg-primary/5 px-4 py-4 text-center">
              <p className="text-sm font-medium text-on-surface-variant">
                New vendor?{' '}
                <Link to="/register" className="font-bold text-primary hover:underline">
                  Register now
                </Link>
              </p>
              <p className="mt-1 text-xs font-medium text-on-surface-variant/80">
                Create your vendor account and wait for admin approval.
              </p>
            </div>
          </form>

          <footer className="mt-8 pt-6 border-t border-outline-variant/10 text-center relative z-10">
            <p className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">
              Secured Enterprise Access
            </p>
          </footer>
        </div>
      </div>

      {(error || pendingPopup) && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border border-amber-200 bg-surface-container-lowest shadow-2xl overflow-hidden">
            <div className="flex items-start gap-4 p-6">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <AlertTriangle size={24} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold text-on-surface">{popupTitle}</p>
                <p className="mt-2 text-sm leading-relaxed text-on-surface-variant font-medium">{popupMessage}</p>
              </div>
              <button
                type="button"
                onClick={() => { setError(''); setPendingPopup(''); }}
                className="rounded-full p-1 text-on-surface-variant hover:bg-surface-container-high"
                aria-label="Close popup"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="border-t border-outline-variant/10 bg-surface-container-low px-6 py-4 flex justify-end">
              <button
                type="button"
                onClick={() => { setError(''); setPendingPopup(''); }}
                className="rounded-2xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary hover:bg-primary-dim transition-colors"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {showReset && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-surface-container-lowest border border-outline-variant/20 shadow-2xl p-8">
            <h2 className="font-headline text-2xl font-bold text-on-surface mb-2">Reset Vendor Password</h2>
            <p className="text-sm text-on-surface-variant mb-6">
              Enter your vendor email. A temporary password will be sent to that email address.
            </p>
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-on-surface-variant px-1" htmlFor="reset-email">
                  Vendor Email
                </label>
                <input
                  id="reset-email"
                  className="block w-full px-4 py-3.5 bg-surface-container-low border border-outline-variant/10 rounded-2xl text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-medium"
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  required
                  placeholder="vendor@email.com"
                />
              </div>
              {resetMessage && (
                <p className="text-xs font-bold text-primary bg-primary/10 rounded-2xl px-4 py-3">{resetMessage}</p>
              )}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReset(false)}
                  className="px-5 py-3 rounded-2xl text-sm font-bold text-on-surface-variant hover:text-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetLoading}
                  className="px-6 py-3 rounded-2xl text-sm font-bold text-on-primary bg-primary hover:bg-primary-dim disabled:opacity-50"
                >
                  {resetLoading ? 'Sending...' : 'Send Reset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Login;
