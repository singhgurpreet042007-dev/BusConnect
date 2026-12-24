import mysql, { Pool, PoolOptions } from 'mysql2/promise';
import { config } from './env';

/**
 * MySQL 8.0 Connection Pool Configuration
 * Utilizing mysql2/promise for async/await execution and non-blocking I/O.
 */
const poolOptions: PoolOptions = {
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  timezone: 'Z',
  waitForConnections: true,
  connectionLimit: config.db.connectionLimit,
  queueLimit: config.db.queueLimit,
  charset: 'utf8mb4',
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
};

// Create the thread-safe connection pool
export const db: Pool = mysql.createPool(poolOptions);

export interface DatabaseHealthResult {
  connected: boolean;
  database: string;
  host: string;
  port: number;
  latencyMs?: number;
  error?: string;
}

/**
 * Validates database connectivity by borrowing a connection from the pool
 * and executing a lightweight ping query (`SELECT 1 AS ping`).
 */
export async function testConnection(): Promise<DatabaseHealthResult> {
  const startTime = Date.now();
  try {
    const connection = await db.getConnection();
    try {
      await connection.query('SELECT 1 AS ping');
      const latencyMs = Date.now() - startTime;
      return {
        connected: true,
        database: config.db.database,
        host: config.db.host,
        port: config.db.port,
        latencyMs,
      };
    } finally {
      connection.release();
    }
  } catch (error: any) {
    const errorMessage = error?.message?.trim()
      ? (error.code ? `[${error.code}] ${error.message}` : error.message)
      : (error?.code ? `[${error.code}] Unable to connect to MySQL server at ${config.db.host}:${config.db.port}` : 'Database connection failed');

    return {
      connected: false,
      database: config.db.database,
      host: config.db.host,
      port: config.db.port,
      error: errorMessage,
    };
  }
}

/**
 * Gracefully terminates all pool connections.
 */
export async function closePool(): Promise<void> {
  await db.end();
}

export default db;
