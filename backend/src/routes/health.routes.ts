import { Router } from 'express';
import { getHealthStatus, getDatabaseHealth } from '../controllers/health.controller';

const router = Router();

/**
 * @route   GET /api/health
 * @desc    Get overall system health and database connectivity
 * @access  Public
 */
router.get('/', getHealthStatus);

/**
 * @route   GET /api/health/db
 * @desc    Dedicated database connectivity and latency health check
 * @access  Public
 */
router.get('/db', getDatabaseHealth);

export default router;
