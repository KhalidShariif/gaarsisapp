import React from 'react';
import { Outlet, useNavigate, NavLink } from 'react-router-dom';
import { LogOut, LayoutGrid, KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getUser } from '../../utils/auth';
import BrandLogo from '../shared/BrandLogo';

// Dedicated shell for the Car Wash Worker app. Deliberately minimal — a worker
// only ever sees their own jobs and their account, never any vendor controls.
const WorkerLayout = () => {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const worker = getUser() || {};
  const name =
    `${worker.first_name || ''} ${worker.last_name || ''}`.trim() ||
    worker.name ||
    'Worker';

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const navClass = ({ isActive }) =>
    `flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
      isActive
        ? 'bg-primary/10 text-primary'
        : 'text-on-surface-variant hover:bg-surface-container-high'
    }`;

  return (
    <div className="min-h-screen bg-surface-container font-body">
      <header className="sticky top-0 z-20 border-b border-outline-variant/10 bg-surface-container-lowest/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" showName={false} />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight text-on-surface">{name}</p>
              <p className="truncate text-xs text-on-surface-variant">
                {worker.vendor_business_name || 'Car Wash Worker'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <NavLink to="/worker" end className={navClass} title="My Jobs">
              <LayoutGrid size={18} />
            </NavLink>
            <NavLink to="/worker/change-password" className={navClass} title="Change Password">
              <KeyRound size={18} />
            </NavLink>
            <button
              onClick={handleLogout}
              title="Log out"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-on-surface-variant hover:bg-rose-500/10 hover:text-rose-500"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-5">
        <Outlet />
      </main>
    </div>
  );
};

export default WorkerLayout;
