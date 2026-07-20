// Seeds the standard car-wash catalogue for approved Car Wash vendors that
// don't have one yet. These are REAL, editable vendor rows — a starting point
// the vendor can rename, reprice, disable or delete. Idempotent: a vendor that
// already has services/add-ons/vehicle types is left untouched.
//
//   node seed_car_wash_catalog.js

const db = require('./config/db');
const { ensureCarWashSchema } = require('./utils/carWashSchema');

const SERVICES = [
  { name: 'Exterior Wash', description: 'Full exterior body wash, rinse and dry.', base_price: 5, estimated_minutes: 20 },
  { name: 'Interior Wash', description: 'Interior vacuum, wipe-down and cabin clean.', base_price: 7, estimated_minutes: 30 },
  { name: 'Full Wash', description: 'Complete exterior and interior cleaning.', base_price: 10, estimated_minutes: 45 },
  { name: 'Engine Wash', description: 'Careful engine bay degrease and rinse.', base_price: 12, estimated_minutes: 40 },
  { name: 'Detailing', description: 'Deep clean, polish and paint restoration.', base_price: 25, estimated_minutes: 90 },
  { name: 'VIP Wash', description: 'Premium end-to-end treatment with finishing.', base_price: 35, estimated_minutes: 120 },
];

const ADDONS = [
  { name: 'Wax Polish', price: 4, duration_minutes: 15 },
  { name: 'Tire Shine', price: 2, duration_minutes: 10 },
  { name: 'Vacuum Cleaning', price: 3, duration_minutes: 15 },
  { name: 'Dashboard Cleaning', price: 2, duration_minutes: 10 },
  { name: 'Seat Shampoo', price: 8, duration_minutes: 30 },
  { name: 'Air Freshener', price: 1, duration_minutes: 5 },
  { name: 'Ceramic Coating', price: 30, duration_minutes: 90 },
  { name: 'Underbody Wash', price: 6, duration_minutes: 20 },
];

// Larger vehicles cost more to wash.
const VEHICLE_TYPES = [
  { name: 'Sedan', extra_price: 0 },
  { name: 'SUV', extra_price: 2 },
  { name: 'Pickup', extra_price: 3 },
  { name: 'Van', extra_price: 4 },
  { name: 'Bus', extra_price: 8 },
  { name: 'Truck', extra_price: 10 },
  { name: 'Motorcycle', extra_price: -2 },
];

(async () => {
  try {
    await ensureCarWashSchema();

    const [vendors] = await db.query(
      `SELECT v.id, COALESCE(v.business_name, v.name) AS name
       FROM vendors v
       JOIN vendor_business_types vbt ON vbt.vendor_id = v.id
       JOIN business_types bt ON bt.id = vbt.business_type_id AND bt.name = 'Car Wash'
       WHERE v.verification_status = 'verified' AND v.status = 'active'`
    );

    if (vendors.length === 0) {
      console.log('No approved Car Wash vendors found — nothing to seed.');
      process.exit(0);
    }

    for (const vendor of vendors) {
      const [[svc]] = await db.query(
        'SELECT COUNT(*) AS n FROM car_wash_services WHERE vendor_id = ?', [vendor.id]);
      const [[add]] = await db.query(
        'SELECT COUNT(*) AS n FROM car_wash_addons WHERE vendor_id = ?', [vendor.id]);
      const [[veh]] = await db.query(
        'SELECT COUNT(*) AS n FROM car_wash_vehicle_types WHERE vendor_id = ?', [vendor.id]);

      if (Number(svc.n) === 0) {
        for (const [i, s] of SERVICES.entries()) {
          await db.query(
            `INSERT INTO car_wash_services
               (vendor_id, name, description, base_price, estimated_minutes, display_order)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [vendor.id, s.name, s.description, s.base_price, s.estimated_minutes, i]
          );
        }
        console.log(`  + ${SERVICES.length} services -> vendor ${vendor.id} (${vendor.name})`);
      }

      if (Number(add.n) === 0) {
        for (const [i, a] of ADDONS.entries()) {
          await db.query(
            `INSERT INTO car_wash_addons (vendor_id, name, price, duration_minutes, display_order)
             VALUES (?, ?, ?, ?, ?)`,
            [vendor.id, a.name, a.price, a.duration_minutes, i]
          );
        }
        console.log(`  + ${ADDONS.length} add-ons -> vendor ${vendor.id}`);
      }

      if (Number(veh.n) === 0) {
        for (const [i, v] of VEHICLE_TYPES.entries()) {
          await db.query(
            `INSERT INTO car_wash_vehicle_types (vendor_id, name, extra_price, display_order)
             VALUES (?, ?, ?, ?)`,
            [vendor.id, v.name, v.extra_price, i]
          );
        }
        console.log(`  + ${VEHICLE_TYPES.length} vehicle types -> vendor ${vendor.id}`);
      }
    }

    console.log('Car wash catalogue seeding complete.');
    process.exit(0);
  } catch (err) {
    console.error('Seeding failed:', err.message);
    process.exit(1);
  }
})();
