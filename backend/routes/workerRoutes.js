const express = require('express');
const router = express.Router();
const WorkerController = require('../controllers/workerController');
const { authenticateToken, authorizeRole } = require('../middlewares/authMiddleware');

// Every route here requires a valid Car Wash Worker token. Delivery drivers,
// vendors and admins are rejected with 403 by authorizeRole.
router.use(authenticateToken);
router.use(authorizeRole('car_wash_worker'));

router.get('/profile', WorkerController.getProfile);
router.get('/stats', WorkerController.getStats);
router.get('/jobs', WorkerController.getJobs);
router.get('/jobs/:id', WorkerController.getJob);

// Status workflow — the only mutations a worker is allowed to make.
router.patch('/jobs/:id/accept', WorkerController.acceptJob);
router.patch('/jobs/:id/start', WorkerController.startJob);
router.patch('/jobs/:id/ready', WorkerController.readyJob);
router.patch('/jobs/:id/complete', WorkerController.completeJob);

router.put('/change-password', WorkerController.changePassword);

module.exports = router;
