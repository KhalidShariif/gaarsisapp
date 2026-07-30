import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useVendorModules } from '../hooks/useVendorModules';
import { DashboardLoading } from '../components/vendor/dashboardUi';

/**
 * Route guard that ensures the authenticated vendor owns the required business module.
 * If the vendor does not own the module, access is blocked and they are redirected to /vendor.
 */
export const VendorModuleRouteGuard = ({ moduleCode, requiresDelivery = false }) => {
  const { hasModule, hasAnyDeliveryModule, loading } = useVendorModules();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <DashboardLoading label="Verifying module permissions…" />
      </div>
    );
  }

  let allowed = true;

  if (moduleCode) {
    allowed = hasModule(moduleCode);
  } else if (requiresDelivery) {
    allowed = hasAnyDeliveryModule;
  }

  if (!allowed) {
    console.warn(`[RouteGuard] Access blocked for module: ${moduleCode || 'delivery'}. Redirecting to /vendor.`);
    return <Navigate to="/vendor" replace />;
  }

  return <Outlet />;
};

export default VendorModuleRouteGuard;
