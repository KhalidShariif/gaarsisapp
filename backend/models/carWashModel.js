const db = require('../config/db');
const { ensureCarWashSchema } = require('../utils/carWashSchema');

// Legal booking status transitions. A booking may only move along these edges.
const STATUS_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['worker_assigned', 'cancelled'],
  worker_assigned: ['washing', 'cancelled'],
  washing: ['ready', 'cancelled'],
  ready: ['completed'],
  completed: [],
  cancelled: [],
};

const ACTIVE_STATUSES = ['pending', 'confirmed', 'worker_assigned', 'washing', 'ready'];

const toNum = (v) => Number.parseFloat(v || 0) || 0;

const CarWashModel = {
  STATUS_TRANSITIONS,

  canTransition(from, to) {
    return (STATUS_TRANSITIONS[from] || []).includes(to);
  },

  // ─── Services ───────────────────────────────────────────────────────────────
  async listServices(vendorId) {
    await ensureCarWashSchema();
    const [rows] = await db.query(
      'SELECT * FROM car_wash_services WHERE vendor_id = ? ORDER BY display_order ASC, id ASC',
      [vendorId]
    );
    return rows;
  },

  async createService(vendorId, data) {
    await ensureCarWashSchema();
    const [res] = await db.query(
      `INSERT INTO car_wash_services
         (vendor_id, name, description, base_price, estimated_minutes, image, is_available, status, display_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        vendorId,
        data.name,
        data.description || null,
        toNum(data.base_price),
        parseInt(data.estimated_minutes, 10) || 30,
        data.image || null,
        data.is_available === false || data.is_available === 0 ? 0 : 1,
        data.status === 'inactive' ? 'inactive' : 'active',
        parseInt(data.display_order, 10) || 0,
      ]
    );
    return this.getService(vendorId, res.insertId);
  },

  async getService(vendorId, id) {
    const [rows] = await db.query(
      'SELECT * FROM car_wash_services WHERE id = ? AND vendor_id = ?',
      [id, vendorId]
    );
    return rows[0] || null;
  },

  async updateService(vendorId, id, data) {
    await ensureCarWashSchema();
    const existing = await this.getService(vendorId, id);
    if (!existing) return null;
    await db.query(
      `UPDATE car_wash_services SET
         name = ?, description = ?, base_price = ?, estimated_minutes = ?, image = ?,
         is_available = ?, status = ?, display_order = ?
       WHERE id = ? AND vendor_id = ?`,
      [
        data.name ?? existing.name,
        data.description ?? existing.description,
        data.base_price != null ? toNum(data.base_price) : existing.base_price,
        data.estimated_minutes != null ? parseInt(data.estimated_minutes, 10) : existing.estimated_minutes,
        data.image ?? existing.image,
        data.is_available != null ? (data.is_available ? 1 : 0) : existing.is_available,
        data.status ?? existing.status,
        data.display_order != null ? parseInt(data.display_order, 10) : existing.display_order,
        id, vendorId,
      ]
    );
    return this.getService(vendorId, id);
  },

  async deleteService(vendorId, id) {
    const [res] = await db.query(
      'DELETE FROM car_wash_services WHERE id = ? AND vendor_id = ?',
      [id, vendorId]
    );
    return res.affectedRows > 0;
  },

  // ─── Add-ons ────────────────────────────────────────────────────────────────
  async listAddons(vendorId) {
    await ensureCarWashSchema();
    const [rows] = await db.query(
      'SELECT * FROM car_wash_addons WHERE vendor_id = ? ORDER BY display_order ASC, id ASC',
      [vendorId]
    );
    return rows;
  },

  async createAddon(vendorId, data) {
    await ensureCarWashSchema();
    const [res] = await db.query(
      `INSERT INTO car_wash_addons (vendor_id, name, price, duration_minutes, is_available, display_order)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        vendorId, data.name, toNum(data.price),
        parseInt(data.duration_minutes, 10) || 0,
        data.is_available === false || data.is_available === 0 ? 0 : 1,
        parseInt(data.display_order, 10) || 0,
      ]
    );
    const [rows] = await db.query('SELECT * FROM car_wash_addons WHERE id = ?', [res.insertId]);
    return rows[0];
  },

  async updateAddon(vendorId, id, data) {
    await ensureCarWashSchema();
    const [existingRows] = await db.query(
      'SELECT * FROM car_wash_addons WHERE id = ? AND vendor_id = ?', [id, vendorId]);
    const existing = existingRows[0];
    if (!existing) return null;
    await db.query(
      `UPDATE car_wash_addons SET name = ?, price = ?, duration_minutes = ?, is_available = ?, display_order = ?
       WHERE id = ? AND vendor_id = ?`,
      [
        data.name ?? existing.name,
        data.price != null ? toNum(data.price) : existing.price,
        data.duration_minutes != null ? parseInt(data.duration_minutes, 10) : existing.duration_minutes,
        data.is_available != null ? (data.is_available ? 1 : 0) : existing.is_available,
        data.display_order != null ? parseInt(data.display_order, 10) : existing.display_order,
        id, vendorId,
      ]
    );
    const [rows] = await db.query('SELECT * FROM car_wash_addons WHERE id = ?', [id]);
    return rows[0];
  },

  async deleteAddon(vendorId, id) {
    const [res] = await db.query('DELETE FROM car_wash_addons WHERE id = ? AND vendor_id = ?', [id, vendorId]);
    return res.affectedRows > 0;
  },

  // ─── Vehicle types ──────────────────────────────────────────────────────────
  async listVehicleTypes(vendorId) {
    await ensureCarWashSchema();
    const [rows] = await db.query(
      'SELECT * FROM car_wash_vehicle_types WHERE vendor_id = ? ORDER BY display_order ASC, id ASC',
      [vendorId]
    );
    return rows;
  },

  async createVehicleType(vendorId, data) {
    await ensureCarWashSchema();
    const [res] = await db.query(
      'INSERT INTO car_wash_vehicle_types (vendor_id, name, extra_price, display_order) VALUES (?, ?, ?, ?)',
      [vendorId, data.name, toNum(data.extra_price), parseInt(data.display_order, 10) || 0]
    );
    const [rows] = await db.query('SELECT * FROM car_wash_vehicle_types WHERE id = ?', [res.insertId]);
    return rows[0];
  },

  async updateVehicleType(vendorId, id, data) {
    await ensureCarWashSchema();
    const [existingRows] = await db.query(
      'SELECT * FROM car_wash_vehicle_types WHERE id = ? AND vendor_id = ?', [id, vendorId]);
    const existing = existingRows[0];
    if (!existing) return null;
    await db.query(
      'UPDATE car_wash_vehicle_types SET name = ?, extra_price = ?, display_order = ? WHERE id = ? AND vendor_id = ?',
      [
        data.name ?? existing.name,
        data.extra_price != null ? toNum(data.extra_price) : existing.extra_price,
        data.display_order != null ? parseInt(data.display_order, 10) : existing.display_order,
        id, vendorId,
      ]
    );
    const [rows] = await db.query('SELECT * FROM car_wash_vehicle_types WHERE id = ?', [id]);
    return rows[0];
  },

  async deleteVehicleType(vendorId, id) {
    const [res] = await db.query('DELETE FROM car_wash_vehicle_types WHERE id = ? AND vendor_id = ?', [id, vendorId]);
    return res.affectedRows > 0;
  },

  // ─── Workers ────────────────────────────────────────────────────────────────
  async listWorkers(vendorId) {
    await ensureCarWashSchema();
    const [rows] = await db.query(
      `SELECT w.*,
        (SELECT COUNT(*) FROM car_wash_bookings b
           WHERE b.worker_id = w.id AND b.status IN ('worker_assigned','washing','ready')) AS assigned_jobs,
        (SELECT COUNT(*) FROM car_wash_bookings b
           WHERE b.worker_id = w.id AND b.status = 'completed') AS completed_jobs
       FROM car_wash_workers w
       WHERE w.vendor_id = ? AND w.is_active = 1
       ORDER BY w.name ASC`,
      [vendorId]
    );
    return rows;
  },

  async createWorker(vendorId, data) {
    await ensureCarWashSchema();
    const [res] = await db.query(
      `INSERT INTO car_wash_workers (vendor_id, name, phone, photo, status, rating)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        vendorId, data.name, data.phone || null, data.photo || null,
        ['available', 'busy', 'offline'].includes(data.status) ? data.status : 'available',
        toNum(data.rating),
      ]
    );
    const [rows] = await db.query('SELECT * FROM car_wash_workers WHERE id = ?', [res.insertId]);
    return rows[0];
  },

  async updateWorker(vendorId, id, data) {
    await ensureCarWashSchema();
    const [existingRows] = await db.query(
      'SELECT * FROM car_wash_workers WHERE id = ? AND vendor_id = ?', [id, vendorId]);
    const existing = existingRows[0];
    if (!existing) return null;
    await db.query(
      'UPDATE car_wash_workers SET name = ?, phone = ?, photo = ?, status = ?, rating = ? WHERE id = ? AND vendor_id = ?',
      [
        data.name ?? existing.name,
        data.phone ?? existing.phone,
        data.photo ?? existing.photo,
        ['available', 'busy', 'offline'].includes(data.status) ? data.status : existing.status,
        data.rating != null ? toNum(data.rating) : existing.rating,
        id, vendorId,
      ]
    );
    const [rows] = await db.query('SELECT * FROM car_wash_workers WHERE id = ?', [id]);
    return rows[0];
  },

  async deleteWorker(vendorId, id) {
    // Soft-delete to preserve booking history (worker_id is SET NULL on hard delete anyway).
    const [res] = await db.query(
      'UPDATE car_wash_workers SET is_active = 0 WHERE id = ? AND vendor_id = ?', [id, vendorId]);
    return res.affectedRows > 0;
  },

  // ─── Bookings ───────────────────────────────────────────────────────────────
  async listBookings(vendorId, { status, date, search } = {}) {
    await ensureCarWashSchema();
    const clauses = ['b.vendor_id = ?'];
    const params = [vendorId];
    if (status && status !== 'all') { clauses.push('b.status = ?'); params.push(status); }
    if (date) { clauses.push('b.scheduled_date = ?'); params.push(date); }
    if (search) {
      clauses.push('(b.customer_name LIKE ? OR b.vehicle_plate LIKE ? OR b.booking_code LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    const [rows] = await db.query(
      `SELECT b.*, w.name AS worker_name
       FROM car_wash_bookings b
       LEFT JOIN car_wash_workers w ON w.id = b.worker_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY b.created_at DESC
       LIMIT 500`,
      params
    );
    if (rows.length === 0) return rows;
    const ids = rows.map((r) => r.id);
    const [addons] = await db.query(
      `SELECT booking_id, name, price FROM car_wash_booking_addons WHERE booking_id IN (${ids.map(() => '?').join(',')})`,
      ids
    );
    const byBooking = new Map();
    addons.forEach((a) => {
      if (!byBooking.has(a.booking_id)) byBooking.set(a.booking_id, []);
      byBooking.get(a.booking_id).push({ name: a.name, price: toNum(a.price) });
    });
    return rows.map((r) => ({ ...r, addons: byBooking.get(r.id) || [] }));
  },

  async createBooking(vendorId, data) {
    await ensureCarWashSchema();
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Re-price from DB — never trust client-supplied totals.
      let service = null;
      if (data.service_id) {
        const [s] = await conn.query(
          'SELECT * FROM car_wash_services WHERE id = ? AND vendor_id = ?', [data.service_id, vendorId]);
        service = s[0] || null;
      }
      let vehicle = null;
      if (data.vehicle_type_id) {
        const [v] = await conn.query(
          'SELECT * FROM car_wash_vehicle_types WHERE id = ? AND vendor_id = ?', [data.vehicle_type_id, vendorId]);
        vehicle = v[0] || null;
      }
      const basePrice = service ? toNum(service.base_price) : toNum(data.base_price);
      const vehiclePrice = vehicle ? toNum(vehicle.extra_price) : 0;

      const addonIds = Array.isArray(data.addon_ids) ? data.addon_ids.filter(Boolean) : [];
      let addonRows = [];
      if (addonIds.length > 0) {
        const [a] = await conn.query(
          `SELECT * FROM car_wash_addons WHERE vendor_id = ? AND id IN (${addonIds.map(() => '?').join(',')})`,
          [vendorId, ...addonIds]
        );
        addonRows = a;
      }
      const addonsPrice = addonRows.reduce((sum, a) => sum + toNum(a.price), 0);
      const discount = toNum(data.discount);
      const total = Math.max(0, basePrice + vehiclePrice + addonsPrice - discount);

      const bookingCode = `CW-${vendorId}-${Date.now().toString(36).toUpperCase()}`;

      const [res] = await conn.query(
        `INSERT INTO car_wash_bookings
           (vendor_id, booking_code, customer_id, customer_name, customer_phone,
            service_id, service_name, vehicle_type_id, vehicle_type_name, vehicle_plate,
            worker_id, scheduled_date, scheduled_time, status,
            base_price, vehicle_price, addons_price, discount, total_price, payment_status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          vendorId, bookingCode, data.customer_id || null,
          data.customer_name || 'Walk-in customer', data.customer_phone || null,
          service?.id || null, service?.name || data.service_name || null,
          vehicle?.id || null, vehicle?.name || data.vehicle_type_name || null,
          data.vehicle_plate || null,
          data.worker_id || null, data.scheduled_date || null, data.scheduled_time || null,
          data.worker_id ? 'worker_assigned' : 'pending',
          basePrice, vehiclePrice, addonsPrice, discount, total,
          ['unpaid', 'paid', 'refunded'].includes(data.payment_status) ? data.payment_status : 'unpaid',
          data.notes || null,
        ]
      );
      const bookingId = res.insertId;

      for (const a of addonRows) {
        await conn.query(
          'INSERT INTO car_wash_booking_addons (booking_id, addon_id, name, price) VALUES (?, ?, ?, ?)',
          [bookingId, a.id, a.name, toNum(a.price)]
        );
      }
      if (data.worker_id) {
        await conn.query(
          'UPDATE car_wash_workers SET status = ? WHERE id = ? AND vendor_id = ?', ['busy', data.worker_id, vendorId]);
      }

      await conn.commit();
      const [rows] = await db.query('SELECT * FROM car_wash_bookings WHERE id = ?', [bookingId]);
      return rows[0];
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  async transitionBooking(vendorId, id, nextStatus, { workerId } = {}) {
    await ensureCarWashSchema();
    const [rows] = await db.query(
      'SELECT * FROM car_wash_bookings WHERE id = ? AND vendor_id = ?', [id, vendorId]);
    const booking = rows[0];
    if (!booking) return { error: 'not_found' };
    if (!this.canTransition(booking.status, nextStatus)) {
      return { error: 'illegal_transition', from: booking.status, to: nextStatus };
    }

    const fields = ['status = ?'];
    const params = [nextStatus];

    // Assigning a worker as part of confirm→worker_assigned
    if (nextStatus === 'worker_assigned' && workerId) {
      fields.push('worker_id = ?');
      params.push(workerId);
      await db.query('UPDATE car_wash_workers SET status = ? WHERE id = ? AND vendor_id = ?',
        ['busy', workerId, vendorId]);
    }
    if (nextStatus === 'washing') { fields.push('started_at = NOW()'); }
    if (nextStatus === 'completed') {
      fields.push('completed_at = NOW()');
      if (booking.worker_id) {
        await db.query('UPDATE car_wash_workers SET status = ? WHERE id = ? AND vendor_id = ?',
          ['available', booking.worker_id, vendorId]);
      }
    }
    if (nextStatus === 'cancelled' && booking.worker_id) {
      await db.query('UPDATE car_wash_workers SET status = ? WHERE id = ? AND vendor_id = ?',
        ['available', booking.worker_id, vendorId]);
    }

    params.push(id, vendorId);
    await db.query(`UPDATE car_wash_bookings SET ${fields.join(', ')} WHERE id = ? AND vendor_id = ?`, params);
    const [updated] = await db.query('SELECT * FROM car_wash_bookings WHERE id = ?', [id]);
    return { booking: updated[0] };
  },

  // ─── Dashboard stats + charts (all from real booking data) ────────────────────
  async getDashboardStats(vendorId) {
    await ensureCarWashSchema();

    const [[counts]] = await db.query(
      `SELECT
         COUNT(*) AS total_bookings,
         SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) AS today_bookings,
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_bookings,
         SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed_bookings,
         SUM(CASE WHEN status IN ('worker_assigned','washing') THEN 1 ELSE 0 END) AS in_progress_jobs,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_jobs,
         SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_jobs,
         COALESCE(AVG(CASE WHEN status = 'completed' AND started_at IS NOT NULL AND completed_at IS NOT NULL
                      THEN TIMESTAMPDIFF(MINUTE, started_at, completed_at) END), 0) AS avg_service_minutes,
         COALESCE(AVG(CASE WHEN rating IS NOT NULL THEN rating END), 0) AS satisfaction_rating
       FROM car_wash_bookings WHERE vendor_id = ?`,
      [vendorId]
    );

    const [[revenue]] = await db.query(
      `SELECT
         COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() THEN total_price ELSE 0 END), 0) AS revenue_today,
         COALESCE(SUM(CASE WHEN created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY) THEN total_price ELSE 0 END), 0) AS revenue_week,
         COALESCE(SUM(CASE WHEN created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY) THEN total_price ELSE 0 END), 0) AS revenue_month,
         COALESCE(SUM(total_price), 0) AS revenue_total
       FROM car_wash_bookings
       WHERE vendor_id = ? AND status = 'completed'`,
      [vendorId]
    );

    const [[workers]] = await db.query(
      `SELECT
         COUNT(*) AS active_workers,
         SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END) AS available_workers,
         SUM(CASE WHEN status = 'busy' THEN 1 ELSE 0 END) AS busy_workers
       FROM car_wash_workers WHERE vendor_id = ? AND is_active = 1`,
      [vendorId]
    );

    const [[services]] = await db.query(
      'SELECT COUNT(*) AS total_services FROM car_wash_services WHERE vendor_id = ?', [vendorId]);

    return {
      total_bookings: Number(counts.total_bookings || 0),
      today_bookings: Number(counts.today_bookings || 0),
      pending_bookings: Number(counts.pending_bookings || 0),
      confirmed_bookings: Number(counts.confirmed_bookings || 0),
      in_progress_jobs: Number(counts.in_progress_jobs || 0),
      completed_jobs: Number(counts.completed_jobs || 0),
      cancelled_jobs: Number(counts.cancelled_jobs || 0),
      avg_service_minutes: Math.round(Number(counts.avg_service_minutes || 0)),
      satisfaction_rating: Number(Number(counts.satisfaction_rating || 0).toFixed(2)),
      revenue_today: toNum(revenue.revenue_today),
      revenue_week: toNum(revenue.revenue_week),
      revenue_month: toNum(revenue.revenue_month),
      revenue_total: toNum(revenue.revenue_total),
      active_workers: Number(workers.active_workers || 0),
      available_workers: Number(workers.available_workers || 0),
      busy_workers: Number(workers.busy_workers || 0),
      total_services: Number(services.total_services || 0),
    };
  },

  async getCharts(vendorId) {
    await ensureCarWashSchema();

    // Daily bookings + revenue (last 7 days)
    const [daily] = await db.query(
      `SELECT DATE(created_at) AS day,
              COUNT(*) AS bookings,
              COALESCE(SUM(CASE WHEN status = 'completed' THEN total_price ELSE 0 END), 0) AS revenue
       FROM car_wash_bookings
       WHERE vendor_id = ? AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
       GROUP BY DATE(created_at) ORDER BY day ASC`,
      [vendorId]
    );

    // Service popularity
    const [servicePopularity] = await db.query(
      `SELECT COALESCE(service_name, 'Unspecified') AS name, COUNT(*) AS count
       FROM car_wash_bookings WHERE vendor_id = ?
       GROUP BY service_name ORDER BY count DESC LIMIT 8`,
      [vendorId]
    );

    // Worker performance (completed jobs)
    const [workerPerformance] = await db.query(
      `SELECT w.name, COUNT(b.id) AS completed
       FROM car_wash_workers w
       LEFT JOIN car_wash_bookings b ON b.worker_id = w.id AND b.status = 'completed'
       WHERE w.vendor_id = ? AND w.is_active = 1
       GROUP BY w.id ORDER BY completed DESC LIMIT 8`,
      [vendorId]
    );

    // Status distribution
    const [statusDistribution] = await db.query(
      `SELECT status, COUNT(*) AS count FROM car_wash_bookings WHERE vendor_id = ? GROUP BY status`,
      [vendorId]
    );

    return {
      daily: daily.map((d) => ({ day: d.day, bookings: Number(d.bookings), revenue: toNum(d.revenue) })),
      service_popularity: servicePopularity.map((s) => ({ name: s.name, count: Number(s.count) })),
      worker_performance: workerPerformance.map((w) => ({ name: w.name, completed: Number(w.completed) })),
      status_distribution: statusDistribution.map((s) => ({ status: s.status, count: Number(s.count) })),
    };
  },

  async recentBookings(vendorId, limit = 8) {
    await ensureCarWashSchema();
    const [rows] = await db.query(
      `SELECT b.id, b.booking_code, b.customer_name, b.service_name, b.vehicle_plate,
              b.status, b.total_price, b.payment_status, b.created_at, w.name AS worker_name
       FROM car_wash_bookings b
       LEFT JOIN car_wash_workers w ON w.id = b.worker_id
       WHERE b.vendor_id = ?
       ORDER BY b.created_at DESC LIMIT ?`,
      [vendorId, limit]
    );
    return rows;
  },
};

module.exports = CarWashModel;
