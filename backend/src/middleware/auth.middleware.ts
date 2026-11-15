import { Request, Response, NextFunction } from 'express';
import { verifyAuthToken } from '../utils/jwt.util';
import { findUserById } from '../repositories/user.repository';
import '../types/auth.types';

/**
 * Authenticates incoming HTTP requests using Bearer JWT tokens.
 * Enforces real-time account status and operator suspension checks in the database.
 */
export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      status: 'error',
      statusCode: 401,
      message: 'Authentication required. Missing or malformed Authorization header.',
    });
    return;
  }

  const token = authHeader.split(' ')[1];

  let payload;
  try {
    payload = verifyAuthToken(token);
  } catch (error: any) {
    res.status(401).json({
      status: 'error',
      statusCode: 401,
      message:
        error.name === 'TokenExpiredError'
          ? 'Session token has expired. Please log in again.'
          : 'Invalid authentication token.',
    });
    return;
  }

  // Real-time database verification to enforce immediate account & operator suspensions
  try {
    const user = await findUserById(payload.sub);

    if (!user) {
      res.status(401).json({
        status: 'error',
        statusCode: 401,
        message: 'User account no longer exists.',
      });
      return;
    }

    if (user.is_active !== 1) {
      res.status(403).json({
        status: 'error',
        statusCode: 403,
        message: 'Your account has been deactivated. Please contact support or your operator.',
      });
      return;
    }

    // Strict operator suspension check for staff accounts
    if (user.role === 'staff') {
      if (!user.operator_id || user.operator_status !== 'approved') {
        res.status(403).json({
          status: 'error',
          statusCode: 403,
          message:
            'Bus operator company is suspended or inactive. Access to staff services is currently disabled.',
        });
        return;
      }
    }

    // Attach validated identity to request
    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      staffTitle: user.staff_title,
      operatorId: user.operator_id,
      operatorName: user.operator_name,
    };

    next();
  } catch (error: any) {
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: 'Internal server error while verifying session',
    });
  }
}

/**
 * Restricts access to specific user roles (e.g. 'passenger', 'staff').
 */
export function authorizeRoles(...allowedRoles: ('passenger' | 'staff' | 'admin')[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        status: 'error',
        statusCode: 401,
        message: 'Authentication required.',
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        status: 'error',
        statusCode: 403,
        message: `Access denied. Requires one of the following roles: ${allowedRoles.join(', ')}`,
      });
      return;
    }

    next();
  };
}
