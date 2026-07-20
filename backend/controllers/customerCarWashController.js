const db = require('../config/db');
const CustomerModel = require('../models/customerModel');
const NotificationModel = require('../models/notificationModel');
const { ensureCarWashSchema } = require('../utils/carWashSchema');

// ─── Customer-facing Car Wash module ──────────────────────────────────────────
// Customers may only browse APPROVED + ACTIVE car-wash vendors, and may only
// ever read or create bookings that belong to their own customer record.

const CAR_WASH_BUSINESS_TYPE = 'Car Wash';
const VEHICLE_TYPES = ['Sedan', 'SUV', 'Pickup', 'Van', 'Bus', 'Truck', 'Motorcycle'];

const toNum = (v) => Number.parseFloat(v || 0) || 0;

const fail = (res, err) => {
  const status = err.statusCode || 500;
  if (status >= 500) console.error('[CUSTOMER CAR WASH]', err.message);
  res.status(status).json({
    success: false,
    message: status < 500 ? err.message : 'Car wash request failed.',
  });
};

const badRequest = (message) => Object.assign(new Error(message), { statusCode: 400 });

// Resolve the caller's customers.id from their user JWT.
const resolveCustomerId = async (req) => {
  const customer = await CustomerModel.getCustomerIdByUserId(req.user.id);
  if (!customer?.id) {
    throw Object.assign(new Error('Customer profile not found.'), { statusCode: 404 });
  }
  return customer.id;
};

class CustomerCarWashController {
  // ── Nearby / available car wash vendors ────────────────────────────────────
  static async listVendors(req, res) {
    try {
      await ensureCarWashSchema();
      const [rows] = await db.query(
        `SELECT v.id, v.business_name, v.name, v.logo, v.city, v.district, v.address,
                v.latitude, v.longitude, v.is_open, v.opening_time, v.closing_time,
                COALESCE(AVG(r.rating), 0) AS rating,
                COUNT(DISTINCT r.id) AS review_count,
                COUNT(DISTINCT s.id) AS service_count,
                MIN(s.base_price) AS starting_price,
                MIN(s.estimated_minutes) AS min_duration
         FROM vendors v
         JOIN vendor_business_types vbt ON vbt.vendor_id = v.id
         JOIN business_types bt ON bt.id = vbt.business_type_id AND bt.name = ?
         JOIN car_wash_services s
              ON s.vendor_id = v.id AND s.status = 'active' AND s.is_available = 1
         LEFT JOIN vendor_reviews r ON r.vendor_id = v.id
         WHERE v.verification_status = 'verified' AND v.status = 'active'
         GROUP BY v.id
         ORDER BY v.is_open DESC, rating DESC`,
        [CAR_WASH_BUSINESS_TYPE]
      );

      const data = rows.map((v) => ({
        id: v.id,
        business_name: v.business_name || v.name,
        logo: v.logo,
        city: v.city,
        district: v.district,
        address: v.address,
        latitude: v.latitude != null ? toNum(v.latitude) : null,
        longitude: v.longitude != null ? toNum(v.longitude) : null,
        is_open: Boolean(v.is_open),
        opening_time: v.opening_time,
        closing_time: v.closing_time,
        rating: Number(toNum(v.rating).toFixed(2)),
        review_count: Number(v.review_count || 0),
        service_count: Number(v.service_count || 0),
        starting_price: toNum(v.starting_price),
        min_duration: Number(v.min_duration || 0),
      }));

      res.json({ success: true, data });
    } catch (err) { fail(res, err); }
  }

  // ── A vendor's bookable catalogue ──────────────────────────────────────────
  static async getVendorCatalog(req, res) {
    try {
      await ensureCarWashSchema();
      const vendorId = Number.parseInt(req.params.vendorId, 10);
      if (!Number.isInteger(vendorId)) throw badRequest('Invalid vendor.');

      // The vendor must be approved, active and actually a car wash business.
      const [[vendor]] = await db.query(
        `SELECT v.id, v.business_name, v.name, v.logo, v.city, v.address,
                v.is_open, v.opening_time, v.closing_time
         FROM vendors v
         JOIN vendor_business_types vbt ON vbt.vendor_id = v.id
         JOIN business_types bt ON bt.id = vbt.business_type_id AND bt.name = ?
         WHERE v.id = ? AND v.verification_status = 'verified' AND v.status = 'active'`,
        [CAR_WASH_BUSINESS_TYPE, vendorId]
      );
      if (!vendor) {
        throw Object.assign(new Error('Car wash vendor not available.'), { statusCode: 404 });
      }

      // Only active + available items are exposed to customers.
      const [services] = await db.query(
        `SELECT id, name, description, base_price, estimated_minutes, image
         FROM car_wash_services
         WHERE vendor_id = ? AND status = 'active' AND is_available = 1
         ORDER BY display_order ASC, id ASC`,
        [vendorId]
      );
      const [addons] = await db.query(
        `SELECT id, name, price, duration_minutes
         FROM car_wash_addons
         WHERE vendor_id = ? AND is_available = 1
         ORDER BY display_order ASC, id ASC`,
        [vendorId]
      );
      const [vehicleTypes] = await db.query(
        `SELECT id, name, extra_price FROM car_wash_vehicle_types
         WHERE vendor_id = ? ORDER BY display_order ASC, id ASC`,
        [vendorId]
      );

      res.json({
        success: true,
        data: {
          vendor: {
            id: vendor.id,
            business_name: vendor.business_name || vendor.name,
            logo: vendor.logo,
            city: vendor.city,
            address: vendor.address,
            is_open: Boolean(vendor.is_open),
            opening_time: vendor.opening_time,
            closing_time: vendor.closing_time,
          },
          services: services.map((s) => ({
            ...s,
            base_price: toNum(s.base_price),
            estimated_minutes: Number(s.estimated_minutes || 0),
          })),
          addons: addons.map((a) => ({
            ...a, price: toNum(a.price), duration_minutes: Number(a.duration_minutes || 0),
          })),
          vehicle_types: vehicleTypes.map((v) => ({ ...v, extra_price: toNum(v.extra_price) })),
          // Fallback list so the customer can still state a vehicle type when the
          // vendor hasn't configured per-type pricing.
          default_vehicle_types: VEHICLE_TYPES,
        },
      });
    } catch (err) { fail(res, err); }
  }

  // ── Create a booking (all pricing computed server-side) ────────────────────
  static async createBooking(req, res) {
    let conn;
    try {
      await ensureCarWashSchema();
      const customerId = await resolveCustomerId(req);
      const {
        vendor_id, service_id, addon_ids = [], vehicle_type_id,
        vehicle_type_name, vehicle_brand, vehicle_model, vehicle_plate, vehicle_color,
        scheduled_date, scheduled_time, service_address, notes, payment_method,
      } = req.body;

      // ── Validation ───────────────────────────────────────────────────────
      const errors = {};
      if (!Number.isInteger(Number(vendor_id))) errors.vendor_id = 'Select a car wash vendor.';
      if (!Number.isInteger(Number(service_id))) errors.service_id = 'Select a service.';
      if (!String(vehicle_plate || '').trim()) errors.vehicle_plate = 'Plate number is required.';
      else if (String(vehicle_plate).trim().length > 20) errors.vehicle_plate = 'Plate number is too long.';
      if (!String(vehicle_type_name || '').trim() && !vehicle_type_id) {
        errors.vehicle_type = 'Select a vehicle type.';
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(scheduled_date || ''))) {
        errors.scheduled_date = 'Select a valid booking date.';
      }
      if (!/^\d{2}:\d{2}(:\d{2})?$/.test(String(scheduled_time || ''))) {
        errors.scheduled_time = 'Select a valid time slot.';
      }
      if (Object.keys(errors).length === 0) {
        // Reject past dates (compare in server-local date terms).
        const [y, m, d] = scheduled_date.split('-').map(Number);
        const booking = new Date(y, m - 1, d);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (booking < today) errors.scheduled_date = 'You cannot book a date in the past.';
      }
      if (Object.keys(errors).length > 0) {
        return res.status(400).json({ success: false, message: 'Please correct the highlighted fields.', errors });
      }

      conn = await db.getConnection();
      await conn.beginTransaction();

      // Vendor must be approved, active and open for business.
      const [[vendor]] = await conn.query(
        `SELECT v.id, v.business_name, v.name, v.is_open, v.user_id
         FROM vendors v
         JOIN vendor_business_types vbt ON vbt.vendor_id = v.id
         JOIN business_types bt ON bt.id = vbt.business_type_id AND bt.name = ?
         WHERE v.id = ? AND v.verification_status = 'verified' AND v.status = 'active'`,
        [CAR_WASH_BUSINESS_TYPE, vendor_id]
      );
      if (!vendor) throw badRequest('This car wash vendor is not available.');
      if (!vendor.is_open) throw badRequest('This vendor is currently closed and cannot take bookings.');

      // Service must belong to that vendor and be bookable.
      const [[service]] = await conn.query(
        `SELECT * FROM car_wash_services
         WHERE id = ? AND vendor_id = ? AND status = 'active' AND is_available = 1`,
        [service_id, vendor_id]
      );
      if (!service) throw badRequest('That service is no longer available.');

      // Vehicle type pricing (optional).
      let vehicle = null;
      if (vehicle_type_id) {
        const [[v]] = await conn.query(
          'SELECT * FROM car_wash_vehicle_types WHERE id = ? AND vendor_id = ?',
          [vehicle_type_id, vendor_id]
        );
        vehicle = v || null;
      }

      // Add-ons must belong to the same vendor and be available.
      const ids = Array.isArray(addon_ids) ? addon_ids.map(Number).filter(Number.isInteger) : [];
      let addonRows = [];
      if (ids.length > 0) {
        const [rows] = await conn.query(
          `SELECT * FROM car_wash_addons
           WHERE vendor_id = ? AND is_available = 1 AND id IN (${ids.map(() => '?').join(',')})`,
          [vendor_id, ...ids]
        );
        addonRows = rows;
        if (addonRows.length !== ids.length) throw badRequest('One or more add-ons are unavailable.');
      }

      // Duplicate guard: same customer, vendor, service, date and time.
      const [[dupe]] = await conn.query(
        `SELECT id FROM car_wash_bookings
         WHERE customer_id = ? AND vendor_id = ? AND service_id = ?
           AND scheduled_date = ? AND scheduled_time = ?
           AND status NOT IN ('cancelled', 'completed')
         LIMIT 1`,
        [customerId, vendor_id, service_id, scheduled_date, scheduled_time]
      );
      if (dupe) throw badRequest('You already have a booking for this service at that time.');

      // Slot guard: the vendor can't take two bookings in the same slot.
      const [[slotTaken]] = await conn.query(
        `SELECT id FROM car_wash_bookings
         WHERE vendor_id = ? AND scheduled_date = ? AND scheduled_time = ?
           AND status NOT IN ('cancelled', 'completed')
         LIMIT 1`,
        [vendor_id, scheduled_date, scheduled_time]
      );
      if (slotTaken) throw badRequest('That time slot has just been taken. Please pick another.');

      // ── Server-side pricing (client totals are never trusted) ────────────
      const basePrice = toNum(service.base_price);
      const vehiclePrice = vehicle ? toNum(vehicle.extra_price) : 0;
      const addonsPrice = addonRows.reduce((s, a) => s + toNum(a.price), 0);
      const discount = 0; // reserved for future promo codes
      const total = Math.max(0, basePrice + vehiclePrice + addonsPrice - discount);
      const duration = Number(service.estimated_minutes || 0) +
        addonRows.reduce((s, a) => s + Number(a.duration_minutes || 0), 0);

      const bookingCode = `CW-${vendor_id}-${Date.now().toString(36).toUpperCase()}`;
      const vehicleLabel = vehicle?.name || String(vehicle_type_name || '').trim();
      const vehicleDetails = [vehicle_brand, vehicle_model, vehicle_color]
        .map((x) => String(x || '').trim()).filter(Boolean).join(' • ');
      const noteParts = [
        vehicleDetails ? `Vehicle: ${vehicleDetails}` : null,
        service_address ? `Location: ${String(service_address).trim()}` : null,
        String(notes || '').trim() || null,
        payment_method ? `Payment: ${String(payment_method).trim()}` : null,
      ].filter(Boolean);

      const [result] = await conn.query(
        `INSERT INTO car_wash_bookings
           (vendor_id, booking_code, customer_id, customer_name, customer_phone,
            service_id, service_name, vehicle_type_id, vehicle_type_name, vehicle_plate,
            scheduled_date, scheduled_time, status,
            base_price, vehicle_price, addons_price, discount, total_price, payment_status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, 'unpaid', ?)`,
        [
          vendor_id, bookingCode, customerId,
          req.user.username || req.user.name || 'Customer', req.user.phone || null,
          service.id, service.name, vehicle?.id || null, vehicleLabel,
          String(vehicle_plate).trim().toUpperCase(),
          scheduled_date, scheduled_time,
          basePrice, vehiclePrice, addonsPrice, discount, total,
          noteParts.join('\n') || null,
        ]
      );
      const bookingId = result.insertId;

      for (const a of addonRows) {
        await conn.query(
          'INSERT INTO car_wash_booking_addons (booking_id, addon_id, name, price) VALUES (?, ?, ?, ?)',
          [bookingId, a.id, a.name, toNum(a.price)]
        );
      }

      await conn.commit();

      // Notify the vendor (best-effort — never fails the booking).
      const io = req.app.get('io');
      try {
        await db.query(
          `INSERT INTO vendor_notifications (vendor_id, title, message, type)
           VALUES (?, 'New car wash booking', ?, 'car_wash_booking')`,
          [vendor_id, `Booking ${bookingCode} for ${service.name} on ${scheduled_date} at ${scheduled_time}.`]
        );
        if (io) {
          io.to(`vendor-${vendor_id}`).emit('car-wash-booking-created', {
            vendor_id: Number(vendor_id), booking_id: bookingId, booking_code: bookingCode,
          });
        }
      } catch (notifyErr) {
        console.error('[CUSTOMER CAR WASH] vendor notify failed:', notifyErr.message);
      }

      res.status(201).json({
        success: true,
        data: {
          id: bookingId,
          booking_code: bookingCode,
          status: 'pending',
          total_price: total,
          estimated_minutes: duration,
          scheduled_date,
          scheduled_time,
          vendor_name: vendor.business_name || vendor.name,
          service_name: service.name,
        },
      });
    } catch (err) {
      if (conn) { try { await conn.rollback(); } catch (_) { /* already rolled back */ } }
      fail(res, err);
    } finally {
      if (conn) conn.release();
    }
  }

  // ── My bookings ────────────────────────────────────────────────────────────
  static async listBookings(req, res) {
    try {
      await ensureCarWashSchema();
      const customerId = await resolveCustomerId(req);
      const [rows] = await db.query(
        `SELECT b.id, b.booking_code, b.status, b.payment_status, b.total_price,
                b.scheduled_date, b.scheduled_time, b.created_at,
                b.service_name, b.vehicle_type_name, b.vehicle_plate,
                w.name AS worker_name,
                COALESCE(v.business_name, v.name) AS vendor_name, v.logo AS vendor_logo
         FROM car_wash_bookings b
         LEFT JOIN car_wash_workers w ON w.id = b.worker_id
         LEFT JOIN vendors v ON v.id = b.vendor_id
         WHERE b.customer_id = ?
         ORDER BY b.created_at DESC LIMIT 200`,
        [customerId]
      );
      res.json({
        success: true,
        data: rows.map((r) => ({ ...r, total_price: toNum(r.total_price), module: 'car_wash' })),
      });
    } catch (err) { fail(res, err); }
  }

  // ── Single booking (ownership enforced) ────────────────────────────────────
  static async getBooking(req, res) {
    try {
      await ensureCarWashSchema();
      const customerId = await resolveCustomerId(req);
      const bookingId = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(bookingId)) throw badRequest('Invalid booking.');

      const [[booking]] = await db.query(
        `SELECT b.*, w.name AS worker_name, w.phone AS worker_phone,
                COALESCE(v.business_name, v.name) AS vendor_name,
                v.logo AS vendor_logo, v.address AS vendor_address, v.city AS vendor_city
         FROM car_wash_bookings b
         LEFT JOIN car_wash_workers w ON w.id = b.worker_id
         LEFT JOIN vendors v ON v.id = b.vendor_id
         WHERE b.id = ? AND b.customer_id = ?`,
        [bookingId, customerId]
      );
      if (!booking) {
        // Same response whether it doesn't exist or belongs to someone else.
        return res.status(404).json({ success: false, message: 'Booking not found.' });
      }

      const [addons] = await db.query(
        'SELECT name, price FROM car_wash_booking_addons WHERE booking_id = ?',
        [bookingId]
      );

      res.json({
        success: true,
        data: {
          ...booking,
          base_price: toNum(booking.base_price),
          vehicle_price: toNum(booking.vehicle_price),
          addons_price: toNum(booking.addons_price),
          discount: toNum(booking.discount),
          total_price: toNum(booking.total_price),
          addons: addons.map((a) => ({ name: a.name, price: toNum(a.price) })),
          module: 'car_wash',
        },
      });
    } catch (err) { fail(res, err); }
  }

  // ── Customer cancellation (only while still cancellable) ───────────────────
  static async cancelBooking(req, res) {
    try {
      await ensureCarWashSchema();
      const customerId = await resolveCustomerId(req);
      const bookingId = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(bookingId)) throw badRequest('Invalid booking.');

      const [[booking]] = await db.query(
        'SELECT id, status FROM car_wash_bookings WHERE id = ? AND customer_id = ?',
        [bookingId, customerId]
      );
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });

      // Mirrors the vendor-side transition rules: terminal states can't change,
      // and a wash already in progress can't be cancelled by the customer.
      if (!['pending', 'confirmed'].includes(booking.status)) {
        throw badRequest(`A "${booking.status}" booking can no longer be cancelled.`);
      }

      await db.query('UPDATE car_wash_bookings SET status = ? WHERE id = ? AND customer_id = ?',
        ['cancelled', bookingId, customerId]);
      res.json({ success: true, data: { id: bookingId, status: 'cancelled' } });
    } catch (err) { fail(res, err); }
  }
}

module.exports = CustomerCarWashController;
