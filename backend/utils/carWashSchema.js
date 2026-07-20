const db = require('../config/db');

// ─── Car Wash module schema ───────────────────────────────────────────────────
// A self-contained booking system for Car Wash vendors, fully separate from the
// fuel/gas/spare-parts products+orders tables. Everything is scoped by vendor_id
// so one vendor can never see or touch another vendor's car-wash data.

let carWashSchemaPromise = null;

const STATEMENTS = [
  // Services offered (Exterior Wash, Full Wash, Detailing, VIP Wash, …)
  `CREATE TABLE IF NOT EXISTS car_wash_services (
     id INT AUTO_INCREMENT PRIMARY KEY,
     vendor_id INT NOT NULL,
     name VARCHAR(120) NOT NULL,
     description TEXT DEFAULT NULL,
     base_price DECIMAL(10,2) NOT NULL DEFAULT 0,
     estimated_minutes INT NOT NULL DEFAULT 30,
     image VARCHAR(255) DEFAULT NULL,
     is_available TINYINT(1) NOT NULL DEFAULT 1,
     status ENUM('active','inactive') NOT NULL DEFAULT 'active',
     display_order INT NOT NULL DEFAULT 0,
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
     INDEX idx_cws_vendor (vendor_id),
     CONSTRAINT fk_cws_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // Optional add-ons (Wax Polish, Tire Shine, Vacuum, Ceramic Coating, …)
  `CREATE TABLE IF NOT EXISTS car_wash_addons (
     id INT AUTO_INCREMENT PRIMARY KEY,
     vendor_id INT NOT NULL,
     name VARCHAR(120) NOT NULL,
     price DECIMAL(10,2) NOT NULL DEFAULT 0,
     duration_minutes INT NOT NULL DEFAULT 0,
     is_available TINYINT(1) NOT NULL DEFAULT 1,
     display_order INT NOT NULL DEFAULT 0,
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
     INDEX idx_cwa_vendor (vendor_id),
     CONSTRAINT fk_cwa_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // Vehicle types with a per-type price surcharge (Sedan, SUV, Pickup, Truck, …)
  `CREATE TABLE IF NOT EXISTS car_wash_vehicle_types (
     id INT AUTO_INCREMENT PRIMARY KEY,
     vendor_id INT NOT NULL,
     name VARCHAR(80) NOT NULL,
     extra_price DECIMAL(10,2) NOT NULL DEFAULT 0,
     display_order INT NOT NULL DEFAULT 0,
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
     INDEX idx_cwvt_vendor (vendor_id),
     CONSTRAINT fk_cwvt_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // Workers who perform washes
  `CREATE TABLE IF NOT EXISTS car_wash_workers (
     id INT AUTO_INCREMENT PRIMARY KEY,
     vendor_id INT NOT NULL,
     name VARCHAR(120) NOT NULL,
     phone VARCHAR(40) DEFAULT NULL,
     photo VARCHAR(255) DEFAULT NULL,
     status ENUM('available','busy','offline') NOT NULL DEFAULT 'available',
     rating DECIMAL(3,2) NOT NULL DEFAULT 0,
     is_active TINYINT(1) NOT NULL DEFAULT 1,
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
     INDEX idx_cww_vendor (vendor_id),
     CONSTRAINT fk_cww_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // Bookings — the core of the module
  `CREATE TABLE IF NOT EXISTS car_wash_bookings (
     id INT AUTO_INCREMENT PRIMARY KEY,
     vendor_id INT NOT NULL,
     booking_code VARCHAR(30) NOT NULL,
     customer_id INT DEFAULT NULL,
     customer_name VARCHAR(150) NOT NULL,
     customer_phone VARCHAR(40) DEFAULT NULL,
     service_id INT DEFAULT NULL,
     service_name VARCHAR(120) DEFAULT NULL,
     vehicle_type_id INT DEFAULT NULL,
     vehicle_type_name VARCHAR(80) DEFAULT NULL,
     vehicle_plate VARCHAR(40) DEFAULT NULL,
     worker_id INT DEFAULT NULL,
     scheduled_date DATE DEFAULT NULL,
     scheduled_time TIME DEFAULT NULL,
     status ENUM('pending','confirmed','worker_assigned','washing','ready','completed','cancelled')
       NOT NULL DEFAULT 'pending',
     base_price DECIMAL(10,2) NOT NULL DEFAULT 0,
     vehicle_price DECIMAL(10,2) NOT NULL DEFAULT 0,
     addons_price DECIMAL(10,2) NOT NULL DEFAULT 0,
     discount DECIMAL(10,2) NOT NULL DEFAULT 0,
     total_price DECIMAL(10,2) NOT NULL DEFAULT 0,
     payment_status ENUM('unpaid','paid','refunded') NOT NULL DEFAULT 'unpaid',
     rating DECIMAL(3,2) DEFAULT NULL,
     notes TEXT DEFAULT NULL,
     started_at TIMESTAMP NULL DEFAULT NULL,
     completed_at TIMESTAMP NULL DEFAULT NULL,
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
     UNIQUE KEY uq_cwb_code (booking_code),
     INDEX idx_cwb_vendor (vendor_id),
     INDEX idx_cwb_status (vendor_id, status),
     INDEX idx_cwb_date (vendor_id, scheduled_date),
     CONSTRAINT fk_cwb_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE,
     CONSTRAINT fk_cwb_worker FOREIGN KEY (worker_id) REFERENCES car_wash_workers(id) ON DELETE SET NULL,
     CONSTRAINT fk_cwb_service FOREIGN KEY (service_id) REFERENCES car_wash_services(id) ON DELETE SET NULL
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // Waafi payment tracking on bookings (method is always waafi; ref/time come
  // from the provider on success). ADD COLUMN IF NOT EXISTS upgrades existing
  // installations in place.
  `ALTER TABLE car_wash_bookings ADD COLUMN IF NOT EXISTS payment_method VARCHAR(40) NOT NULL DEFAULT 'waafi'`,
  `ALTER TABLE car_wash_bookings ADD COLUMN IF NOT EXISTS payment_ref VARCHAR(120) DEFAULT NULL`,
  `ALTER TABLE car_wash_bookings ADD COLUMN IF NOT EXISTS paid_at TIMESTAMP NULL DEFAULT NULL`,

  // Add-ons chosen on a booking (price/name snapshotted so later edits don't rewrite history)
  `CREATE TABLE IF NOT EXISTS car_wash_booking_addons (
     id INT AUTO_INCREMENT PRIMARY KEY,
     booking_id INT NOT NULL,
     addon_id INT DEFAULT NULL,
     name VARCHAR(120) NOT NULL,
     price DECIMAL(10,2) NOT NULL DEFAULT 0,
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     INDEX idx_cwba_booking (booking_id),
     CONSTRAINT fk_cwba_booking FOREIGN KEY (booking_id) REFERENCES car_wash_bookings(id) ON DELETE CASCADE
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

async function ensureCarWashSchema() {
  if (!carWashSchemaPromise) {
    carWashSchemaPromise = (async () => {
      for (const statement of STATEMENTS) {
        await db.query(statement);
      }
    })().catch((err) => {
      // reset so a later call can retry after a transient failure
      carWashSchemaPromise = null;
      throw err;
    });
  }
  return carWashSchemaPromise;
}

module.exports = { ensureCarWashSchema };
