const db = require('../backend/config/db');
const SubscriptionModel = require('../backend/models/subscriptionModel');

async function testPermissions() {
  console.log('=== VENDOR MODULE PERMISSIONS AUDIT ===\n');

  // Test Vendor 7 (Asma)
  const asmaId = 7;
  const asmaModules = await SubscriptionModel.getVendorModules(asmaId);
  console.log(`Vendor Asma (ID ${asmaId}) modules calculated from DB:`);
  console.log('  module_names:', asmaModules.module_names);
  console.log('  modules:', asmaModules.modules.filter(m => m.is_active).map(m => m.name));

  // Test Vendor 21 (Has)
  const hasId = 21;
  const hasModules = await SubscriptionModel.getVendorModules(hasId);
  console.log(`\nVendor Has (ID ${hasId}) modules calculated from DB:`);
  console.log('  module_names:', hasModules.module_names);
  console.log('  modules:', hasModules.modules.filter(m => m.is_active).map(m => m.name));

  console.log('\n=== TESTING COMPLETE ===');
  process.exit(0);
}

testPermissions().catch((err) => {
  console.error(err);
  process.exit(1);
});
