import { useCallback, useEffect, useState } from 'react';
import api from '../utils/api';
import { useVendorProfile } from './useVendorProfile';

export const NORMALIZE_CODE = (input) => {
  const s = String(input || '').trim().toLowerCase();
  if (s.includes('car') || s.includes('wash') || s.includes('service')) return 'car_services';
  if (s.includes('petrol') || s.includes('diesel') || s.includes('fuel') || s.includes('station')) return 'petrol_diesel';
  if (s.includes('gas') || s.includes('lpg') || s.includes('depot') || s.includes('cylinder')) return 'gas_cylinder';
  if (s.includes('spare') || s.includes('part') || s.includes('shop')) return 'spare_parts';
  return null;
};

export const DISPLAY_NAMES = {
  car_services: 'Car Services',
  petrol_diesel: 'Petrol Station',
  gas_cylinder: 'Gas Depot',
  spare_parts: 'Spare Parts',
};

export const useVendorModules = () => {
  const { vendor, loading: profileLoading } = useVendorProfile();
  const vendorId = vendor?.id || null;

  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchModules = useCallback(async () => {
    if (!localStorage.getItem('vendor_token')) {
      setModules([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const res = await api.get('/vendor/modules');
      let rawList = res.data?.modules || [];

      // If backend returned nested structure, extract active modules
      if (!Array.isArray(rawList) && res.data?.data?.modules) {
        rawList = res.data.data.modules.filter((m) => m.is_active);
      }

      // Normalize modules list
      const normalized = (Array.isArray(rawList) ? rawList : [])
        .map((item) => {
          const rawName = item.name || item.code || item;
          const code = NORMALIZE_CODE(rawName);
          if (!code) return null;
          return {
            code,
            name: DISPLAY_NAMES[code] || item.name || code,
            status: item.status || 'active',
          };
        })
        .filter(Boolean);

      // Deduplicate by code
      const uniqueMap = new Map();
      normalized.forEach((m) => {
        if (!uniqueMap.has(m.code)) {
          uniqueMap.set(m.code, m);
        }
      });

      setModules(Array.from(uniqueMap.values()));
    } catch (err) {
      console.error('[useVendorModules] Failed to fetch vendor modules:', err);
      setError(err.message || 'Failed to load vendor modules');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchModules();
  }, [vendorId, fetchModules]);

  const activeModules = modules.map((m) => m.code);

  const hasModule = useCallback(
    (moduleCode) => {
      const code = NORMALIZE_CODE(moduleCode);
      if (!code) return false;
      return activeModules.includes(code);
    },
    [activeModules]
  );

  const hasAnyDeliveryModule =
    hasModule('petrol_diesel') || hasModule('gas_cylinder') || hasModule('spare_parts');

  return {
    modules,
    activeModules,
    hasModule,
    hasAnyDeliveryModule,
    loading: loading || profileLoading,
    error,
    refreshModules: fetchModules,
    vendorId,
  };
};
