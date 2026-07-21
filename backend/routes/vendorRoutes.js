const express = require('express');
const router = express.Router();
const VendorController = require('../controllers/vendorController');
const CarWashController = require('../controllers/carWashController');
const ReportController = require('../controllers/reportController');
const { authenticateToken, authorizeRole } = require('../middlewares/authMiddleware');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Multer Config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/products/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'product-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) return cb(null, true);
    cb(new Error('Only JPEG, JPG, PNG and WebP images are allowed'));
  }
});

fs.mkdirSync('uploads/vendor-logos/', { recursive: true });
fs.mkdirSync('uploads/vendor-documents/', { recursive: true });

const logoStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/vendor-logos/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'logo-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const uploadLogo = multer({ 
  storage: logoStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) return cb(null, true);
    cb(new Error('Only JPEG, JPG, PNG and WebP images are allowed'));
  }
});

const documentStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/vendor-documents/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname || '').toLowerCase() || '.pdf';
    cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
  }
});

const uploadDocuments = multer({
  storage: documentStorage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit per document
  fileFilter: (req, file, cb) => {
    const allowedTypes = /pdf|jpeg|jpg|png/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = /application\/pdf|image\/jpeg|image\/jpg|image\/png/.test(file.mimetype);
    if (extname && mimetype) return cb(null, true);
    cb(new Error('Only PDF, JPEG, JPG, and PNG documents are allowed'));
  }
});

// Public routes
router.get('/categories', VendorController.getCategories);
router.post('/login', VendorController.login);
router.post('/forgot-password', VendorController.forgotPassword);
router.post(
  '/register',
  uploadDocuments.fields([
    { name: 'nira_id_document', maxCount: 1 },
    { name: 'government_patent_document', maxCount: 1 },
    { name: 'passport_document', maxCount: 1 },
  ]),
  VendorController.register
);

// Protected routes — vendor role only
router.use(authenticateToken);
router.use(authorizeRole('vendor'));

router.get('/products', VendorController.getProducts);
router.post('/products', upload.single('image'), VendorController.createProduct);
router.put('/products/:id', upload.single('image'), VendorController.updateProduct);
router.delete('/products/:id', VendorController.deleteProduct);
router.get('/orders', VendorController.getOrders);
router.get('/stats', VendorController.getDashboardStats);
router.get('/notifications', VendorController.getNotifications);
router.patch('/notifications/:id/read', VendorController.markNotificationRead);
router.patch('/orders/:id/accept', VendorController.acceptOrder);
router.put('/orders/:id/status', VendorController.updateOrderStatus);
router.get('/suppliers', VendorController.getSuppliers);
router.post('/suppliers', VendorController.createSupplier);
router.delete('/suppliers/:id', VendorController.deleteSupplier);
router.get('/purchases', VendorController.getPurchases);
router.get('/inventory', VendorController.getInventory);
router.get('/deliveries/tracking', VendorController.getDeliveriesTracking);
router.get('/deliveries', VendorController.getDeliveries);
// Report generator (must be declared before the fixed-period report routes)
router.get('/reports/types', ReportController.listTypes);
router.get('/reports/generate', ReportController.vendorGenerate);

router.get('/reports/daily', VendorController.getDailyReport);
router.get('/reports/weekly', VendorController.getWeeklyReport);
router.get('/reports/monthly', VendorController.getMonthlyReport);
router.get('/reports/yearly', VendorController.getYearlyReport);
router.get('/reports', VendorController.getReports);
router.get('/reviews', VendorController.getReviews);
router.get('/offers', VendorController.getOffers);
router.post('/offers', VendorController.createOffer);
router.put('/offers/:id', VendorController.updateOffer);
router.delete('/offers/:id', VendorController.deleteOffer);
router.post('/purchase', VendorController.createPurchase);
router.get('/profile', VendorController.getProfile);
router.put('/profile/:vendorId', VendorController.updateProfile);
router.get('/settings', VendorController.getSettings);
router.put('/settings', VendorController.updateSettings);
router.put('/security/password', VendorController.updatePassword);

router.post('/upload-logo', uploadLogo.single('logo'), VendorController.uploadLogo);

// Driver management
router.get('/drivers', VendorController.getDrivers);
router.post('/drivers', VendorController.createDriver);
router.put('/drivers/:id', VendorController.updateDriver);
router.post('/orders/:orderId/assign-driver', VendorController.assignDriver);
router.get('/orders/:orderId/rejections', VendorController.getOrderRejections);
router.get('/sales/summary', VendorController.getSalesSummary);
router.get('/commissions', VendorController.getCommissions);
router.get('/lpg-monitoring', VendorController.getLpgMonitoring);
router.put('/lpg-monitoring/customers/:customerId', VendorController.updateCustomerLpgLevel);

// Delivery Zones
router.post('/delivery-zones', VendorController.createDeliveryZone);
router.get('/delivery-zones', VendorController.getDeliveryZones);
router.put('/delivery-zones/:id', VendorController.updateDeliveryZone);
router.delete('/delivery-zones/:id', VendorController.deleteDeliveryZone);

// ─── Per-business-module dashboard stats (gas / petrol / spare_parts) ─────────
router.get('/module-stats', CarWashController.getModuleStats);

// ─── Car Wash module (separate booking system for Car Wash vendors) ───────────
router.get('/car-wash/dashboard', CarWashController.getDashboard);

router.get('/car-wash/services', CarWashController.listServices);
router.post('/car-wash/services', CarWashController.createService);
router.put('/car-wash/services/:id', CarWashController.updateService);
router.delete('/car-wash/services/:id', CarWashController.deleteService);

router.get('/car-wash/addons', CarWashController.listAddons);
router.post('/car-wash/addons', CarWashController.createAddon);
router.put('/car-wash/addons/:id', CarWashController.updateAddon);
router.delete('/car-wash/addons/:id', CarWashController.deleteAddon);

router.get('/car-wash/vehicle-types', CarWashController.listVehicleTypes);
router.post('/car-wash/vehicle-types', CarWashController.createVehicleType);
router.put('/car-wash/vehicle-types/:id', CarWashController.updateVehicleType);
router.delete('/car-wash/vehicle-types/:id', CarWashController.deleteVehicleType);

router.get('/car-wash/workers', CarWashController.listWorkers);
router.post('/car-wash/workers/upload-photo', uploadLogo.single('photo'), CarWashController.uploadWorkerPhoto);
router.post('/car-wash/workers', CarWashController.createWorker);
router.put('/car-wash/workers/:id', CarWashController.updateWorker);
router.post('/car-wash/workers/:id/reset-password', CarWashController.resetWorkerPassword);
router.patch('/car-wash/workers/:id/login-access', CarWashController.setWorkerLoginAccess);
router.delete('/car-wash/workers/:id', CarWashController.deleteWorker);

router.get('/car-wash/bookings', CarWashController.listBookings);
router.post('/car-wash/bookings', CarWashController.createBooking);
router.patch('/car-wash/bookings/:id/status', CarWashController.updateBookingStatus);

module.exports = router;
