const CarWashModel = require('../models/carWashModel');
const {
  notifyCustomerStatus,
  notifyVendor,
} = require('../services/carWashNotificationService');

// The JWT carries both the worker's id and the vendor they belong to. Every
// query below is scoped by these two values, so a worker can only ever touch
// jobs that are (a) theirs and (b) their vendor's.
const getWorkerId = (req) => req.user.worker_id || req.user.id;
const getVendorId = (req) => req.user.vendor_id;

const fail = (res, error, message) => {
  const status = error === 'not_found'
    ? 404
    : error === 'invalid_action'
      ? 400
      : 409; // illegal_transition / not_accepted / already_accepted
  return res.status(status).json({ success: false, code: error, message });
};

class WorkerController {
  static async getProfile(req, res) {
    try {
      const profile = await CarWashModel.getWorkerProfile(getWorkerId(req));
      if (!profile) return res.status(404).json({ success: false, message: 'Worker not found.' });
      res.json({ success: true, data: profile });
    } catch (error) {
      console.error('[WORKER] getProfile', error);
      res.status(500).json({ success: false, message: 'Server error' });
    }
  }

  static async getStats(req, res) {
    try {
      const stats = await CarWashModel.workerStats(getWorkerId(req));
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('[WORKER] getStats', error);
      res.status(500).json({ success: false, message: 'Server error' });
    }
  }

  static async getJobs(req, res) {
    try {
      const filter = String(req.query.filter || 'assigned').toLowerCase();
      const data = await CarWashModel.workerJobs(getWorkerId(req), { filter });
      res.json({ success: true, data });
    } catch (error) {
      console.error('[WORKER] getJobs', error);
      res.status(500).json({ success: false, message: 'Server error' });
    }
  }

  static async getJob(req, res) {
    try {
      const job = await CarWashModel.workerJobDetail(getWorkerId(req), req.params.id);
      if (!job) return res.status(404).json({ success: false, message: 'Job not found or not assigned to you.' });
      res.json({ success: true, data: job });
    } catch (error) {
      console.error('[WORKER] getJob', error);
      res.status(500).json({ success: false, message: 'Server error' });
    }
  }

  static _transition(action) {
    return async (req, res) => {
      try {
        const result = await CarWashModel.workerTransition(
          getWorkerId(req),
          getVendorId(req),
          req.params.id,
          action
        );
        if (result.error) return fail(res, result.error, result.message);

        // Push the update out so the customer's tracking screen and the vendor's
        // queue both reflect the worker's action in real time. Best-effort — a
        // notification failure must never fail the status change itself.
        const io = req.app.get('io');
        if (action !== 'accept') {
          try {
            await notifyCustomerStatus(io, result.booking);
            await notifyVendor(io, result.booking, {
              title: 'Car wash job updated',
              message: `${result.booking.booking_code} is now "${result.booking.status}".`,
              type: 'car_wash_worker_update',
            });
          } catch (notifyError) {
            console.warn('[WORKER] notification failed:', notifyError.message);
          }
        }
        res.json({ success: true, data: result.booking });
      } catch (error) {
        console.error(`[WORKER] transition(${action})`, error);
        res.status(500).json({ success: false, message: 'Server error' });
      }
    };
  }

  static async changePassword(req, res) {
    try {
      const result = await CarWashModel.changeWorkerPassword(
        getWorkerId(req),
        req.body?.current_password,
        req.body?.new_password
      );
      if (result.error) {
        return res.status(400).json({ success: false, code: result.error, message: result.message });
      }
      res.json({ success: true, message: 'Password updated successfully.' });
    } catch (error) {
      console.error('[WORKER] changePassword', error);
      res.status(500).json({ success: false, message: 'Server error' });
    }
  }
}

// Bind the pipeline actions to concrete handlers.
WorkerController.acceptJob = WorkerController._transition('accept');
WorkerController.startJob = WorkerController._transition('start');
WorkerController.readyJob = WorkerController._transition('ready');
WorkerController.completeJob = WorkerController._transition('complete');

module.exports = WorkerController;
