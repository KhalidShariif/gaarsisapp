const ReportEngineModel = require('../models/reportEngineModel');
const VendorController = require('./vendorController');

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const parseRange = (query) => {
  const from = String(query.from || '').trim();
  const to = String(query.to || '').trim();
  if (!ISO_DATE.test(from) || !ISO_DATE.test(to)) {
    const err = new Error('A valid from/to date range (YYYY-MM-DD) is required.');
    err.statusCode = 400;
    throw err;
  }
  if (from > to) {
    const err = new Error('The start date must be on or before the end date.');
    err.statusCode = 400;
    throw err;
  }
  return { from, to };
};

const fail = (res, err) => {
  const status = err.statusCode || 500;
  if (status >= 500) console.error('[REPORTS]', err.message);
  res.status(status).json({
    success: false,
    message: status < 500 ? err.message : 'Failed to generate the report.',
  });
};

class ReportController {
  static async listTypes(req, res) {
    res.json({ success: true, data: ReportEngineModel.REPORT_TYPES });
  }

  // Vendor: always scoped to their own business — the vendor id comes from the
  // JWT, never from the query string, so one vendor can't report on another.
  static async vendorGenerate(req, res) {
    try {
      const vendorId = await VendorController.resolveVendorId(req);
      const { from, to } = parseRange(req.query);
      const data = await ReportEngineModel.generate({
        vendorId,
        type: String(req.query.type || '').trim(),
        from,
        to,
        moduleKey: String(req.query.module || 'all').trim(),
      });
      res.json({ success: true, data });
    } catch (err) { fail(res, err); }
  }

  // Admin: may generate a report for ANY vendor by passing ?vendorId=.
  // It is required — every report query is vendor-scoped, so omitting it would
  // silently return an empty report rather than an all-vendor aggregate.
  static async adminGenerate(req, res) {
    try {
      const { from, to } = parseRange(req.query);
      const vendorId = Number.parseInt(req.query.vendorId, 10);
      if (!Number.isInteger(vendorId) || vendorId <= 0) {
        return res.status(400).json({
          success: false,
          message: 'A vendorId is required to generate a vendor report.',
        });
      }
      const data = await ReportEngineModel.generate({
        vendorId,
        type: String(req.query.type || '').trim(),
        from,
        to,
        moduleKey: String(req.query.module || 'all').trim(),
      });
      res.json({ success: true, data });
    } catch (err) { fail(res, err); }
  }
}

module.exports = ReportController;
