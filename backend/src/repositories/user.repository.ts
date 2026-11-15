import { RowDataPacket, ResultSetHeader } from 'mysql2';
import db from '../config/database';

export interface UserRecord {
  id: number;
  operator_id: number | null;
  name: string;
  email: string;
  phone: string;
  password_hash: string;
  role: 'passenger' | 'staff' | 'admin';
  staff_title: 'driver' | 'conductor' | null;
  is_active: number;
  created_at: string;
  updated_at: string;
  operator_name?: string | null;
  operator_code?: string | null;
  operator_status?: 'pending' | 'approved' | 'rejected' | 'suspended' | null;
}

export interface OperatorRecord {
  id: number;
  name: string;
  operator_code: string;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
}

/**
 * Finds a user by their email address, including associated operator metadata.
 */
export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const query = `
    SELECT 
      u.id,
      u.operator_id,
      u.name,
      u.email,
      u.phone,
      u.password_hash,
      u.role,
      u.staff_title,
      u.is_active,
      u.created_at,
      u.updated_at,
      o.name AS operator_name,
      o.operator_code AS operator_code,
      o.status AS operator_status
    FROM users u
    LEFT JOIN operators o ON u.operator_id = o.id
    WHERE u.email = ?
    LIMIT 1;
  `;

  const [rows] = await db.query<RowDataPacket[]>(query, [email.toLowerCase().trim()]);
  if (!rows || rows.length === 0) {
    return null;
  }
  return rows[0] as UserRecord;
}

/**
 * Finds a user by primary key ID, including associated operator metadata.
 */
export async function findUserById(id: number): Promise<UserRecord | null> {
  const query = `
    SELECT 
      u.id,
      u.operator_id,
      u.name,
      u.email,
      u.phone,
      u.password_hash,
      u.role,
      u.staff_title,
      u.is_active,
      u.created_at,
      u.updated_at,
      o.name AS operator_name,
      o.operator_code AS operator_code,
      o.status AS operator_status
    FROM users u
    LEFT JOIN operators o ON u.operator_id = o.id
    WHERE u.id = ?
    LIMIT 1;
  `;

  const [rows] = await db.query<RowDataPacket[]>(query, [id]);
  if (!rows || rows.length === 0) {
    return null;
  }
  return rows[0] as UserRecord;
}

/**
 * Inserts a new passenger account.
 * Follows chk_user_role_attributes (operator_id = NULL, staff_title = NULL).
 */
export async function createPassenger(data: {
  name: string;
  email: string;
  phone: string;
  password_hash: string;
}): Promise<number> {
  const query = `
    INSERT INTO users (
      name, email, phone, password_hash, role, operator_id, staff_title, is_active
    ) VALUES (?, ?, ?, ?, 'passenger', NULL, NULL, 1);
  `;

  const [result] = await db.query<ResultSetHeader>(query, [
    data.name.trim(),
    data.email.toLowerCase().trim(),
    data.phone.trim(),
    data.password_hash,
  ]);

  return result.insertId;
}

/**
 * Inserts a new staff account (driver or conductor) linked to an operator.
 * Follows chk_user_role_attributes (operator_id NOT NULL, staff_title NOT NULL).
 */
export async function createStaff(data: {
  operator_id: number;
  name: string;
  email: string;
  phone: string;
  password_hash: string;
  staff_title: 'driver' | 'conductor';
}): Promise<number> {
  const query = `
    INSERT INTO users (
      operator_id, name, email, phone, password_hash, role, staff_title, is_active
    ) VALUES (?, ?, ?, ?, ?, 'staff', ?, 1);
  `;

  const [result] = await db.query<ResultSetHeader>(query, [
    data.operator_id,
    data.name.trim(),
    data.email.toLowerCase().trim(),
    data.phone.trim(),
    data.password_hash,
    data.staff_title.toLowerCase().trim(),
  ]);

  return result.insertId;
}

/**
 * Updates a user's editable profile fields (name, phone).
 */
export async function updateUserProfile(
  id: number,
  updates: { name?: string; phone?: string }
): Promise<void> {
  const setClauses: string[] = [];
  const values: any[] = [];

  if (updates.name !== undefined) {
    setClauses.push('name = ?');
    values.push(updates.name.trim());
  }

  if (updates.phone !== undefined) {
    setClauses.push('phone = ?');
    values.push(updates.phone.trim());
  }

  if (setClauses.length === 0) {
    return;
  }

  values.push(id);
  const query = `UPDATE users SET ${setClauses.join(', ')} WHERE id = ?;`;
  await db.query(query, values);
}

/**
 * Updates a user's password hash.
 */
export async function updateUserPassword(id: number, passwordHash: string): Promise<void> {
  const query = `UPDATE users SET password_hash = ? WHERE id = ?;`;
  await db.query(query, [passwordHash, id]);
}

/**
 * Finds an operator by its primary key ID.
 */
export async function findOperatorById(id: number): Promise<OperatorRecord | null> {
  const query = `SELECT id, name, operator_code, status FROM operators WHERE id = ? LIMIT 1;`;
  const [rows] = await db.query<RowDataPacket[]>(query, [id]);
  if (!rows || rows.length === 0) {
    return null;
  }
  return rows[0] as OperatorRecord;
}

/**
 * Finds an operator by its unique code.
 */
export async function findOperatorByCode(code: string): Promise<OperatorRecord | null> {
  const query = `SELECT id, name, operator_code, status FROM operators WHERE operator_code = ? LIMIT 1;`;
  const [rows] = await db.query<RowDataPacket[]>(query, [code.trim()]);
  if (!rows || rows.length === 0) {
    return null;
  }
  return rows[0] as OperatorRecord;
}
