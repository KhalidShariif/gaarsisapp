/**
 * Centralized Vendor Visibility Utilities for Customer-Facing APIs
 *
 * Enforces customer visibility rules across all APIs:
 * - Vendor is not soft deleted (is_deleted = 0)
 * - Vendor status is not 'deleted'
 * - Vendor is active (is_active = 1)
 * - Vendor is verified by admin (verification_status = 'verified')
 */

function getCustomerVisibleVendorCondition(alias = 'v') {
  const prefix = alias ? `${alias}.` : '';
  return `(
    IFNULL(${prefix}is_deleted, 0) = 0
    AND IFNULL(${prefix}is_active, 1) = 1
    AND LOWER(IFNULL(${prefix}status, 'active')) != 'deleted'
    AND LOWER(IFNULL(${prefix}verification_status, 'verified')) = 'verified'
  )`;
}

function isVendorVisibleToCustomer(vendor) {
  if (!vendor) return false;
  const isDeleted = Boolean(vendor.is_deleted) || String(vendor.status || '').toLowerCase() === 'deleted';
  const isActive = vendor.is_active === undefined ? true : Boolean(vendor.is_active);
  const isVerified = String(vendor.verification_status || 'verified').toLowerCase() === 'verified';
  return !isDeleted && isActive && isVerified;
}

module.exports = {
  getCustomerVisibleVendorCondition,
  isVendorVisibleToCustomer,
};
