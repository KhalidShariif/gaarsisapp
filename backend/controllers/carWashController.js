const CarWashModel = require('../models/carWashModel');
const VendorModuleStatsModel = require('../models/vendorModuleStatsModel');
const VendorController = require('./vendorController');

// Resolve the calling vendor's id (JWT is signed with vendors.id; verified in resolveVendorId).
const resolveVendor = (req) => VendorController.resolveVendorId(req);

const fail = (res, err) => {
  const status = err.statusCode || 500;
  console.error('[CAR WASH]', err.message);
  res.status(status).json({ success: false, message: status < 500 ? err.message : 'Car wash request failed.' });
};

class CarWashController {
  // ─── Per-module vendor stats (gas / petrol / spare_parts) ───────────────────
  // Lives here alongside the car-wash dashboard so all business-module dashboard
  // data is served from one place.
  static async getModuleStats(req, res) {
    try {
      const vendorId = await resolveVendor(req);
      const moduleKey = String(req.query.module || '').trim();
      const data = await VendorModuleStatsModel.getModuleStats(vendorId, moduleKey);
      res.json({ success: true, data });
    } catch (err) { fail(res, err); }
  }

  // ─── Dashboard ──────────────────────────────────────────────────────────────
  static async getDashboard(req, res) {
    try {
      const vendorId = await resolveVendor(req);
      const [stats, charts, recent, services, addons, vehicleTypes] = await Promise.all([
        CarWashModel.getDashboardStats(vendorId),
        CarWashModel.getCharts(vendorId),
        CarWashModel.recentBookings(vendorId),
        CarWashModel.listServices(vendorId),
        CarWashModel.listAddons(vendorId),
        CarWashModel.listVehicleTypes(vendorId),
      ]);
      // Car wash has no physical stock — its "inventory" is the sellable catalog.
      res.json({
        success: true,
        data: {
          stats,
          charts,
          recent_bookings: recent,
          inventory: { services, addons, vehicle_types: vehicleTypes },
        },
      });
    } catch (err) { fail(res, err); }
  }

  // ─── Services ─────────────────────────────────────────────────────────────
  static async listServices(req, res) {
    try { res.json({ success: true, data: await CarWashModel.listServices(await resolveVendor(req)) }); }
    catch (err) { fail(res, err); }
  }
  static async createService(req, res) {
    try {
      const vendorId = await resolveVendor(req);
      if (!String(req.body.name || '').trim()) {
        return res.status(400).json({ success: false, message: 'Service name is required.' });
      }
      res.status(201).json({ success: true, data: await CarWashModel.createService(vendorId, req.body) });
    } catch (err) { fail(res, err); }
  }
  static async updateService(req, res) {
    try {
      const updated = await CarWashModel.updateService(await resolveVendor(req), req.params.id, req.body);
      if (!updated) return res.status(404).json({ success: false, message: 'Service not found.' });
      res.json({ success: true, data: updated });
    } catch (err) { fail(res, err); }
  }
  static async deleteService(req, res) {
    try {
      const ok = await CarWashModel.deleteService(await resolveVendor(req), req.params.id);
      if (!ok) return res.status(404).json({ success: false, message: 'Service not found.' });
      res.json({ success: true });
    } catch (err) { fail(res, err); }
  }

  // ─── Add-ons ─────────────────────────────────────────────────────────────
  static async listAddons(req, res) {
    try { res.json({ success: true, data: await CarWashModel.listAddons(await resolveVendor(req)) }); }
    catch (err) { fail(res, err); }
  }
  static async createAddon(req, res) {
    try {
      const vendorId = await resolveVendor(req);
      if (!String(req.body.name || '').trim()) {
        return res.status(400).json({ success: false, message: 'Add-on name is required.' });
      }
      res.status(201).json({ success: true, data: await CarWashModel.createAddon(vendorId, req.body) });
    } catch (err) { fail(res, err); }
  }
  static async updateAddon(req, res) {
    try {
      const updated = await CarWashModel.updateAddon(await resolveVendor(req), req.params.id, req.body);
      if (!updated) return res.status(404).json({ success: false, message: 'Add-on not found.' });
      res.json({ success: true, data: updated });
    } catch (err) { fail(res, err); }
  }
  static async deleteAddon(req, res) {
    try {
      const ok = await CarWashModel.deleteAddon(await resolveVendor(req), req.params.id);
      if (!ok) return res.status(404).json({ success: false, message: 'Add-on not found.' });
      res.json({ success: true });
    } catch (err) { fail(res, err); }
  }

  // ─── Vehicle types ─────────────────────────────────────────────────────────
  static async listVehicleTypes(req, res) {
    try { res.json({ success: true, data: await CarWashModel.listVehicleTypes(await resolveVendor(req)) }); }
    catch (err) { fail(res, err); }
  }
  static async createVehicleType(req, res) {
    try {
      const vendorId = await resolveVendor(req);
      if (!String(req.body.name || '').trim()) {
        return res.status(400).json({ success: false, message: 'Vehicle type name is required.' });
      }
      res.status(201).json({ success: true, data: await CarWashModel.createVehicleType(vendorId, req.body) });
    } catch (err) { fail(res, err); }
  }
  static async updateVehicleType(req, res) {
    try {
      const updated = await CarWashModel.updateVehicleType(await resolveVendor(req), req.params.id, req.body);
      if (!updated) return res.status(404).json({ success: false, message: 'Vehicle type not found.' });
      res.json({ success: true, data: updated });
    } catch (err) { fail(res, err); }
  }
  static async deleteVehicleType(req, res) {
    try {
      const ok = await CarWashModel.deleteVehicleType(await resolveVendor(req), req.params.id);
      if (!ok) return res.status(404).json({ success: false, message: 'Vehicle type not found.' });
      res.json({ success: true });
    } catch (err) { fail(res, err); }
  }

  // ─── Workers ─────────────────────────────────────────────────────────────
  static async listWorkers(req, res) {
    try { res.json({ success: true, data: await CarWashModel.listWorkers(await resolveVendor(req)) }); }
    catch (err) { fail(res, err); }
  }
  static async createWorker(req, res) {
    try {
      const vendorId = await resolveVendor(req);
      if (!String(req.body.name || '').trim()) {
        return res.status(400).json({ success: false, message: 'Worker name is required.' });
      }
      res.status(201).json({ success: true, data: await CarWashModel.createWorker(vendorId, req.body) });
    } catch (err) { fail(res, err); }
  }
  static async updateWorker(req, res) {
    try {
      const updated = await CarWashModel.updateWorker(await resolveVendor(req), req.params.id, req.body);
      if (!updated) return res.status(404).json({ success: false, message: 'Worker not found.' });
      res.json({ success: true, data: updated });
    } catch (err) { fail(res, err); }
  }
  static async deleteWorker(req, res) {
    try {
      const ok = await CarWashModel.deleteWorker(await resolveVendor(req), req.params.id);
      if (!ok) return res.status(404).json({ success: false, message: 'Worker not found.' });
      res.json({ success: true });
    } catch (err) { fail(res, err); }
  }

  // ─── Bookings ─────────────────────────────────────────────────────────────
  static async listBookings(req, res) {
    try {
      const vendorId = await resolveVendor(req);
      const data = await CarWashModel.listBookings(vendorId, {
        status: req.query.status, date: req.query.date, search: req.query.search,
      });
      res.json({ success: true, data });
    } catch (err) { fail(res, err); }
  }
  static async createBooking(req, res) {
    try {
      const vendorId = await resolveVendor(req);
      if (!String(req.body.customer_name || '').trim() && !req.body.customer_id) {
        return res.status(400).json({ success: false, message: 'Customer name is required.' });
      }
      const booking = await CarWashModel.createBooking(vendorId, req.body);
      res.status(201).json({ success: true, data: booking });
    } catch (err) { fail(res, err); }
  }
  static async updateBookingStatus(req, res) {
    try {
      const vendorId = await resolveVendor(req);
      const nextStatus = String(req.body.status || '').trim();
      const result = await CarWashModel.transitionBooking(vendorId, req.params.id, nextStatus, {
        workerId: req.body.worker_id,
      });
      if (result.error === 'not_found') {
        return res.status(404).json({ success: false, message: 'Booking not found.' });
      }
      if (result.error === 'illegal_transition') {
        return res.status(409).json({
          success: false,
          message: `Cannot change a "${result.from}" booking to "${result.to}".`,
        });
      }
      res.json({ success: true, data: result.booking });
    } catch (err) { fail(res, err); }
  }
}

module.exports = CarWashController;
