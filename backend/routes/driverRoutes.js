const express = require('express');
const router = express.Router();
const DriverController = require('../controllers/driverController');
const { authenticateToken, authorizeRole } = require('../middlewares/authMiddleware');
const { secureUpload } = require('../utils/uploadSecurity');

// Previously this uploader had NO type filter at all — any file of any type was
// written to disk under an attacker-chosen extension. Now content-verified.
const upload = secureUpload({
  destination: 'uploads/drivers/',
  prefix: 'driver',
  allowed: ['jpg', 'png', 'webp'],
  maxBytes: 5 * 1024 * 1024,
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

// ─── Delivery Offer routes ──────────────────────────────────────────────────
router.get('/offers/pending', DriverController.getPendingOffers);
router.patch('/offers/:offerId/respond', DriverController.respondToOffer);

// ─── Presence & Heartbeat routes ────────────────────────────────────────────
router.post('/heartbeat', DriverController.heartbeat);
router.post('/logout', DriverController.logout);

module.exports = router;
