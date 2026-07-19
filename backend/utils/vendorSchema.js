const db = require('../config/db');

let vendorSchemaPromise = null;

async function ensureVendorSchema() {
  if (!vendorSchemaPromise) {
    vendorSchemaPromise = (async () => {
      const statements = [
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS city VARCHAR(100) DEFAULT NULL`,
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS district VARCHAR(100) DEFAULT NULL`,
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS verification_status ENUM('pending','verified','rejected','suspended') DEFAULT 'pending'`,
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS is_open BOOLEAN DEFAULT true`,
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS opening_time TIME DEFAULT '06:00:00'`,
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS closing_time TIME DEFAULT '23:00:00'`,
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS is_online BOOLEAN DEFAULT true`,
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'active'`,
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS nira_id VARCHAR(100) DEFAULT NULL`,
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS government_patent VARCHAR(255) DEFAULT NULL`,
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS passport_number VARCHAR(255) DEFAULT NULL`,
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS waafi_merchant_uid VARCHAR(120) DEFAULT NULL`,
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS waafi_api_user_id VARCHAR(120) DEFAULT NULL`,
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS waafi_api_key TEXT DEFAULT NULL`,
        `ALTER TABLE vendors ADD COLUMN IF NOT EXISTS waafi_enabled TINYINT(1) NOT NULL DEFAULT 0`,
        // AES-GCM ciphertext is longer than the original API key, so legacy
        // VARCHAR(255) installations must be widened before encrypted writes.
        `ALTER TABLE vendors MODIFY COLUMN waafi_api_key TEXT DEFAULT NULL`
      ];

      for (const statement of statements) {
        await db.query(statement);
      }
    })();
  }

  const activePromise = vendorSchemaPromise;

  try {
    return await activePromise;
  } catch (error) {
    // Do not permanently cache a transient MySQL/DDL failure. Without this,
    // every later vendor login in the same backend process reuses the same
    // rejected promise while admin login continues to work normally.
    if (vendorSchemaPromise === activePromise) {
      vendorSchemaPromise = null;
    }
    throw error;
  }
}

module.exports = {
  ensureVendorSchema,
};
