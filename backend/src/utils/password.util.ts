import bcrypt from 'bcryptjs';
import { config } from '../config/env';

/**
 * Hashes a plaintext password using bcrypt with configured salt rounds.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(config.auth.bcryptSaltRounds);
  return bcrypt.hash(password, salt);
}

/**
 * Compares a plaintext password against a stored bcrypt hash.
 * Timing-safe comparison.
 */
export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
