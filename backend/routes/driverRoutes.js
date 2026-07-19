const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const DriverController = require('../controllers/driverController');
const { authenticateToken, authorizeRole } = require('../middlewares/authMiddleware');

// Multer Config
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/drivers/');
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'driver-' + uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ 
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

// Public routes
router.post('/login', DriverController.login);

// Protected routes — driver role only
router.use(authenticateToken);
router.use(authorizeRole('driver'));

router.post('/upload-profile-image', upload.single('image'), DriverController.uploadProfileImage);
router.get('/profile', DriverController.getProfile);
router.get('/stats', DriverController.getDashboardStats);
router.get('/deliveries', DriverController.getDeliveries);
router.get('/deliveries/:id', DriverController.getDeliveryDetails);
router.get('/earnings', DriverController.getEarnings);
router.get('/transactions', DriverController.getTransactions);
router.patch('/deliveries/:id/status', DriverController.updateDeliveryStatus);
router.patch('/deliveries/:id/accept', DriverController.acceptDelivery);
router.patch('/deliveries/:id/reject', DriverController.rejectDelivery);
router.patch('/deliveries/:id/pickup', DriverController.pickupDelivery);
router.patch('/delivery/:id/pickup', DriverController.pickupDelivery);
router.patch('/deliveries/:id/on-the-way', DriverController.onTheWayDelivery);
router.patch('/deliveries/:id/delivered', DriverController.deliveredDelivery);
router.patch('/deliveries/:id/failed', DriverController.failedDelivery);
router.patch('/deliveries/:id/location', DriverController.updateLiveLocation);
router.patch('/location', DriverController.updateLiveLocationGlobal);
router.put('/location', DriverController.updateLiveLocationGlobal);
router.patch('/deliveries/:id/arrived', DriverController.markArrived);
router.post('/deliveries/:id/verify-code', DriverController.verifyCode);
router.post('/deliveries/:id/upload-proof', DriverController.uploadProof);
router.patch('/online-status', DriverController.toggleOnlineStatus);

module.exports = router;
