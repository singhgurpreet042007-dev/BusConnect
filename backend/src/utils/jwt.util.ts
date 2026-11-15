import jwt, { SignOptions } from 'jsonwebtoken';
import { config } from '../config/env';

export interface BaseTokenPayload {
  sub: number;
  email: string;
}

export interface PassengerTokenPayload extends BaseTokenPayload {
  role: 'passenger';
}

export interface StaffTokenPayload extends BaseTokenPayload {
  role: 'staff';
  staffTitle: 'driver' | 'conductor';
  operatorId: number;
}

export type AuthTokenPayload = PassengerTokenPayload | StaffTokenPayload;

/**
 * Signs a JWT with the appropriate user identity, role, and operator claims.
 */
export function signAuthToken(payload: AuthTokenPayload): string {
  const options: SignOptions = {
    expiresIn: config.auth.jwtExpiresIn as any,
  };
  return jwt.sign(payload, config.auth.jwtSecret, options);
}

/**
 * Verifies a JWT token and returns its decoded payload.
 * Throws JsonWebTokenError or TokenExpiredError on failure.
 */
export function verifyAuthToken(token: string): AuthTokenPayload {
  return (jwt.verify(token, config.auth.jwtSecret) as unknown) as AuthTokenPayload;
}
