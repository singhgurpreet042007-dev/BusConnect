import { Request, Response } from 'express';
import {
  validatePassengerRegister,
  validateLogin,
  validateUpdateProfile,
  validateChangePassword,
} from '../validators/auth.validator';
import {
  findUserByEmail,
  findUserById,
  createPassenger,
  updateUserProfile,
  updateUserPassword,
} from '../repositories/user.repository';
import { hashPassword, comparePassword } from '../utils/password.util';
import { signAuthToken } from '../utils/jwt.util';

// Pre-computed dummy hash to equalize response times against user enumeration timing attacks
const DUMMY_HASH = '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890abcdefghijklmnopqr';

/**
 * Public Passenger Self-Service Registration
 * POST /api/auth/passenger/register
 */
export async function registerPassenger(req: Request, res: Response): Promise<void> {
  const validation = validatePassengerRegister(req.body);
  if (!validation.isValid) {
    res.status(400).json({
      status: 'error',
      statusCode: 400,
      message: validation.errors[0],
      errors: validation.errors,
    });
    return;
  }

  const { name, email, phone, password } = req.body;

  try {
    const existingUser = await findUserByEmail(email);
    if (existingUser) {
      res.status(409).json({
        status: 'error',
        statusCode: 409,
        message: 'An account with this email address already exists',
      });
      return;
    }

    const passwordHash = await hashPassword(password);
    const userId = await createPassenger({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      password_hash: passwordHash,
    });

    const token = signAuthToken({
      sub: userId,
      email: email.trim().toLowerCase(),
      role: 'passenger',
    });

    res.status(201).json({
      status: 'success',
      message: 'Passenger account created successfully',
      data: {
        user: {
          id: userId,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          role: 'passenger',
        },
        token,
      },
    });
  } catch (error: any) {
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: 'Failed to create passenger account',
    });
  }
}

/**
 * Passenger Login Flow
 * POST /api/auth/passenger/login
 */
export async function loginPassenger(req: Request, res: Response): Promise<void> {
  const validation = validateLogin(req.body);
  if (!validation.isValid) {
    res.status(400).json({
      status: 'error',
      statusCode: 400,
      message: validation.errors[0],
      errors: validation.errors,
    });
    return;
  }

  const { email, password } = req.body;

  try {
    const user = await findUserByEmail(email);

    // Guard against non-passenger accounts using passenger portal
    if (!user || user.role !== 'passenger') {
      await comparePassword(password, DUMMY_HASH);
      res.status(401).json({
        status: 'error',
        statusCode: 401,
        message: 'Invalid email or password',
      });
      return;
    }

    if (user.is_active !== 1) {
      res.status(403).json({
        status: 'error',
        statusCode: 403,
        message: 'Your account has been deactivated. Please contact support.',
      });
      return;
    }

    const isMatch = await comparePassword(password, user.password_hash);
    if (!isMatch) {
      res.status(401).json({
        status: 'error',
        statusCode: 401,
        message: 'Invalid email or password',
      });
      return;
    }

    const token = signAuthToken({
      sub: user.id,
      email: user.email,
      role: 'passenger',
    });

    res.status(200).json({
      status: 'success',
      message: 'Login successful',
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: 'passenger',
        },
        token,
      },
    });
  } catch (error: any) {
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: 'Login failed due to a server error',
    });
  }
}

/**
 * Staff Login Flow (Drivers and Conductors)
 * POST /api/auth/staff/login
 */
export async function loginStaff(req: Request, res: Response): Promise<void> {
  const validation = validateLogin(req.body);
  if (!validation.isValid) {
    res.status(400).json({
      status: 'error',
      statusCode: 400,
      message: validation.errors[0],
      errors: validation.errors,
    });
    return;
  }

  const { email, password } = req.body;

  try {
    const user = await findUserByEmail(email);

    // Guard against non-staff accounts using staff portal
    if (!user || user.role !== 'staff') {
      await comparePassword(password, DUMMY_HASH);
      res.status(401).json({
        status: 'error',
        statusCode: 401,
        message: 'Invalid email or password',
      });
      return;
    }

    if (user.is_active !== 1) {
      res.status(403).json({
        status: 'error',
        statusCode: 403,
        message: 'Your staff account has been deactivated. Please contact your bus operator.',
      });
      return;
    }

    // Real-time operator status check
    if (!user.operator_id || user.operator_status !== 'approved') {
      res.status(403).json({
        status: 'error',
        statusCode: 403,
        message:
          'Your bus operating company is currently suspended or inactive. Staff portal access is disabled.',
      });
      return;
    }

    const isMatch = await comparePassword(password, user.password_hash);
    if (!isMatch) {
      res.status(401).json({
        status: 'error',
        statusCode: 401,
        message: 'Invalid email or password',
      });
      return;
    }

    const token = signAuthToken({
      sub: user.id,
      email: user.email,
      role: 'staff',
      staffTitle: user.staff_title!,
      operatorId: user.operator_id,
    });

    res.status(200).json({
      status: 'success',
      message: 'Staff login successful',
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: 'staff',
          staff_title: user.staff_title,
          operator_id: user.operator_id,
          operator_name: user.operator_name,
        },
        token,
      },
    });
  } catch (error: any) {
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: 'Staff login failed due to a server error',
    });
  }
}

/**
 * Get Authenticated User Profile
 * GET /api/auth/me
 */
export async function getCurrentUser(req: Request, res: Response): Promise<void> {
  try {
    const user = await findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({
        status: 'error',
        statusCode: 404,
        message: 'User profile not found',
      });
      return;
    }

    const profileData: any = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      is_active: user.is_active === 1,
      created_at: user.created_at,
    };

    if (user.role === 'staff') {
      profileData.staff_title = user.staff_title;
      profileData.operator_id = user.operator_id;
      profileData.operator_name = user.operator_name;
      profileData.operator_code = user.operator_code;
    }

    res.status(200).json({
      status: 'success',
      data: {
        user: profileData,
      },
    });
  } catch (error: any) {
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: 'Failed to retrieve profile',
    });
  }
}

/**
 * Update User Profile (Name and Phone)
 * PUT /api/auth/profile
 */
export async function updateProfile(req: Request, res: Response): Promise<void> {
  const validation = validateUpdateProfile(req.body);
  if (!validation.isValid) {
    res.status(400).json({
      status: 'error',
      statusCode: 400,
      message: validation.errors[0],
      errors: validation.errors,
    });
    return;
  }

  const { name, phone } = req.body;

  try {
    await updateUserProfile(req.user!.id, { name, phone });
    const updatedUser = await findUserById(req.user!.id);

    res.status(200).json({
      status: 'success',
      message: 'Profile updated successfully',
      data: {
        user: {
          id: updatedUser!.id,
          name: updatedUser!.name,
          email: updatedUser!.email,
          phone: updatedUser!.phone,
          role: updatedUser!.role,
        },
      },
    });
  } catch (error: any) {
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: 'Failed to update profile',
    });
  }
}

/**
 * Change Password
 * PUT /api/auth/change-password
 */
export async function changePassword(req: Request, res: Response): Promise<void> {
  const validation = validateChangePassword(req.body);
  if (!validation.isValid) {
    res.status(400).json({
      status: 'error',
      statusCode: 400,
      message: validation.errors[0],
      errors: validation.errors,
    });
    return;
  }

  const { current_password, new_password } = req.body;

  try {
    const user = await findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({
        status: 'error',
        statusCode: 404,
        message: 'User account not found',
      });
      return;
    }

    const isMatch = await comparePassword(current_password, user.password_hash);
    if (!isMatch) {
      res.status(401).json({
        status: 'error',
        statusCode: 401,
        message: 'Current password does not match',
      });
      return;
    }

    const newHash = await hashPassword(new_password);
    await updateUserPassword(user.id, newHash);

    res.status(200).json({
      status: 'success',
      message: 'Password changed successfully',
    });
  } catch (error: any) {
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: 'Failed to update password',
    });
  }
}

/**
 * Logout
 * POST /api/auth/logout
 */
export function logout(_req: Request, res: Response): void {
  res.status(200).json({
    status: 'success',
    message: 'Logged out successfully',
  });
}
