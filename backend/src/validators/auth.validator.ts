export interface ValidationResult {
  isValid: boolean;
  errors: string[];
}

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PHONE_REGEX = /^\+?[0-9]{10,15}$/;
const PASSWORD_COMPLEXITY_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{8,72}$/;

/**
 * Validates public passenger registration input.
 */
export function validatePassengerRegister(data: any): ValidationResult {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    return { isValid: false, errors: ['Request body must be a valid JSON object'] };
  }

  const { name, email, phone, password } = data;

  if (!name || typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
    errors.push('Name must be between 2 and 100 characters');
  }

  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim()) || email.trim().length > 100) {
    errors.push('A valid email address is required (maximum 100 characters)');
  }

  if (!phone || typeof phone !== 'string' || !PHONE_REGEX.test(phone.replace(/[\s-]/g, ''))) {
    errors.push('A valid phone number is required (10 to 15 digits)');
  }

  if (!password || typeof password !== 'string' || !PASSWORD_COMPLEXITY_REGEX.test(password)) {
    errors.push('Password must be 8-72 characters long and include at least one uppercase letter, one lowercase letter, one digit, and one special character');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validates login input for either passenger or staff portal.
 */
export function validateLogin(data: any): ValidationResult {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    return { isValid: false, errors: ['Request body must be a valid JSON object'] };
  }

  const { email, password } = data;

  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    errors.push('A valid email address is required');
  }

  if (!password || typeof password !== 'string' || password.length === 0) {
    errors.push('Password is required');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validates profile update input (name and/or phone).
 */
export function validateUpdateProfile(data: any): ValidationResult {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    return { isValid: false, errors: ['Request body must be a valid JSON object'] };
  }

  const { name, phone } = data;

  if (name !== undefined) {
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
      errors.push('Name must be between 2 and 100 characters');
    }
  }

  if (phone !== undefined) {
    if (typeof phone !== 'string' || !PHONE_REGEX.test(phone.replace(/[\s-]/g, ''))) {
      errors.push('A valid phone number is required (10 to 15 digits)');
    }
  }

  if (name === undefined && phone === undefined) {
    errors.push('At least one field (name or phone) must be provided for update');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validates password change input.
 */
export function validateChangePassword(data: any): ValidationResult {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    return { isValid: false, errors: ['Request body must be a valid JSON object'] };
  }

  const { current_password, new_password } = data;

  if (!current_password || typeof current_password !== 'string') {
    errors.push('Current password is required');
  }

  if (!new_password || typeof new_password !== 'string' || !PASSWORD_COMPLEXITY_REGEX.test(new_password)) {
    errors.push('New password must be 8-72 characters long and include at least one uppercase letter, one lowercase letter, one digit, and one special character');
  }

  if (current_password && new_password && current_password === new_password) {
    errors.push('New password cannot be the same as current password');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validates staff provisioning input used by the secure CLI onboarding tool.
 */
export function validateStaffProvision(data: any): ValidationResult {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    return { isValid: false, errors: ['Staff data must be a valid JSON object'] };
  }

  const { operator_id, name, email, phone, password, staff_title } = data;

  if (!operator_id || typeof operator_id !== 'number' || operator_id <= 0) {
    errors.push('A valid numeric operator_id is required');
  }

  if (!name || typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
    errors.push('Name must be between 2 and 100 characters');
  }

  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim()) || email.trim().length > 100) {
    errors.push('A valid email address is required (maximum 100 characters)');
  }

  if (!phone || typeof phone !== 'string' || !PHONE_REGEX.test(phone.replace(/[\s-]/g, ''))) {
    errors.push('A valid phone number is required (10 to 15 digits)');
  }

  if (!password || typeof password !== 'string' || password.length < 8) {
    errors.push('Password must be at least 8 characters long');
  }

  const normalizedTitle = typeof staff_title === 'string' ? staff_title.trim().toLowerCase() : '';
  if (normalizedTitle !== 'driver' && normalizedTitle !== 'conductor') {
    errors.push("Staff title must be either 'driver' or 'conductor'");
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}
