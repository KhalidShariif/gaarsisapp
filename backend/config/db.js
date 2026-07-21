const mysql = require('mysql2/promise');
require('dotenv').config();

// The business timezone is pinned explicitly rather than inherited from the host
// OS locale, so timestamps mean the same thing on every machine the app runs on.
//
// Existing rows were written while both Node and MySQL sat at UTC+03:00 (the
// host locale), so '+03:00' is the value that PRESERVES their meaning. Changing
// it would silently reinterpret every historical timestamp — this is not a
// cosmetic setting.
const DB_TIMEZONE = process.env.DB_TIMEZONE || '+03:00';

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'deliveryapp',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  // Pins how mysql2 converts DATETIME <-> JS Date in both directions.
  timezone: DB_TIMEZONE,
});

// Pin the MySQL session timezone too, so NOW()/CURRENT_TIMESTAMP evaluated on
// the server agree with the driver's conversion regardless of MySQL's global tz.
pool.on('connection', (connection) => {
  connection.query(`SET time_zone = '${DB_TIMEZONE}'`, (err) => {
    if (err) console.error('[DB] Could not pin session time_zone:', err.message);
  });
});

module.exports = pool;
