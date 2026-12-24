import { Router } from 'express';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware';
import {
  getPassengerStatus,
  getPassengerProfile,
  searchPassengerRoutes,
  getPassengerRouteDetails,
  getPassengerBuses,
  getPassengerBusDetails,
  getPassengerTrips,
  getPassengerTripLiveTracking,
} from '../controllers/passenger.controller';

const router = Router();

// ============================================================================
// Protected Passenger Foundation Routes
// Authenticated + Authorized strictly for role: 'passenger'
// Staff and Admin are rejected with 403 Forbidden
// ============================================================================

router.use(authenticate);
router.use(authorizeRoles('passenger'));

/**
 * @route   GET /api/passenger/buses
 * @desc    Browse and filter active buses with eligible operating schedules
 * @access  Protected (Passenger Only)
 */
router.get('/buses', getPassengerBuses);

/**
 * @route   GET /api/passenger/buses/:id
 * @desc    Get public details of a specific bus, its operator, distinct routes, and operating schedules
 * @access  Protected (Passenger Only)
 */
router.get('/buses/:id', getPassengerBusDetails);

/**
 * @route   GET /api/passenger/routes/:id
 * @desc    Get complete details of a specific route (operator, buses, stops, schedules, segment)
 * @access  Protected (Passenger Only)
 */
router.get('/routes/:id', getPassengerRouteDetails);

/**
 * @route   GET /api/passenger/search
 * @desc    Search active routes, buses, and schedules by source and destination
 * @access  Protected (Passenger Only)
 */
router.get('/search', searchPassengerRoutes);


/**
 * @route   GET /api/passenger/trips
 * @desc    Browse and filter passenger trips for the operating date with pagination
 * @access  Protected (Passenger Only)
 */
router.get('/trips', getPassengerTrips);

/**
 * @route   GET /api/passenger/trips/:id/live
 * @desc    Get live tracking data and trip status for a specific trip
 * @access  Protected (Passenger Only)
 */
router.get('/trips/:id/live', getPassengerTripLiveTracking);

/**
 * @route   GET /api/passenger/status
 * @desc    Get passenger module status and foundation endpoints
 * @access  Protected (Passenger Only)
 */
router.get('/status', getPassengerStatus);

/**
 * @route   GET /api/passenger/profile
 * @desc    Get authenticated passenger profile
 * @access  Protected (Passenger Only)
 */
router.get('/profile', getPassengerProfile);

export default router;
