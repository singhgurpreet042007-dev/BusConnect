import { Router } from 'express';
import {
  registerPassenger,
  loginPassenger,
  loginStaff,
  getCurrentUser,
  updateProfile,
  changePassword,
  logout,
} from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

// ============================================================================
// Public Authentication Flows
// ============================================================================

/**
 * @route   POST /api/auth/passenger/register
 * @desc    Public self-service passenger registration
 * @access  Public
 */
router.post('/passenger/register', registerPassenger);

/**
 * @route   POST /api/auth/passenger/login
 * @desc    Dedicated login for passenger accounts
 * @access  Public
 */
router.post('/passenger/login', loginPassenger);

/**
 * @route   POST /api/auth/staff/login
 * @desc    Dedicated login for bus operating staff (drivers/conductors)
 * @access  Public
 */
router.post('/staff/login', loginStaff);

// ============================================================================
// Protected Account Management Endpoints
// ============================================================================

/**
 * @route   GET /api/auth/me
 * @desc    Get currently authenticated user profile
 * @access  Authenticated (Passenger / Staff)
 */
router.get('/me', authenticate, getCurrentUser);

/**
 * @route   PUT /api/auth/profile
 * @desc    Update authenticated user profile (name, phone)
 * @access  Authenticated (Passenger / Staff)
 */
router.put('/profile', authenticate, updateProfile);

/**
 * @route   PUT /api/auth/change-password
 * @desc    Change password with current password verification
 * @access  Authenticated (Passenger / Staff)
 */
router.put('/change-password', authenticate, changePassword);

/**
 * @route   POST /api/auth/logout
 * @desc    Invalidate client-side session
 * @access  Authenticated (Passenger / Staff)
 */
router.post('/logout', authenticate, logout);

export default router;
