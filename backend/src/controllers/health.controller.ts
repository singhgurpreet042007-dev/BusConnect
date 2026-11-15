import { Request, Response } from 'express';
import { testConnection } from '../config/database';

/**
 * Controller to provide general system health status.
 * Returns server uptime, environment, and current database status.
 */
export const getHealthStatus = async (_req: Request, res: Response): Promise<void> => {
  const dbHealth = await testConnection();

  const isHealthy = dbHealth.connected;
  const statusCode = isHealthy ? 200 : 503;

  res.status(statusCode).json({
    status: isHealthy ? 'ok' : 'degraded',
    service: 'BusConnect Backend API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    environment: process.env.NODE_ENV || 'development',
    database: {
      status: dbHealth.connected ? 'connected' : 'disconnected',
      database: dbHealth.database,
      host: dbHealth.host,
      port: dbHealth.port,
      ...(dbHealth.latencyMs !== undefined && { latencyMs: dbHealth.latencyMs }),
      ...(dbHealth.error && { error: dbHealth.error }),
    },
  });
};

/**
 * Dedicated controller to verify database connectivity.
 * Endpoint: GET /api/health/db
 */
export const getDatabaseHealth = async (_req: Request, res: Response): Promise<void> => {
  const dbHealth = await testConnection();

  if (dbHealth.connected) {
    res.status(200).json({
      status: 'connected',
      service: 'MySQL 8.0 Database',
      database: dbHealth.database,
      host: dbHealth.host,
      port: dbHealth.port,
      latencyMs: dbHealth.latencyMs,
      timestamp: new Date().toISOString(),
    });
  } else {
    res.status(503).json({
      status: 'disconnected',
      service: 'MySQL 8.0 Database',
      database: dbHealth.database,
      host: dbHealth.host,
      port: dbHealth.port,
      error: dbHealth.error,
      timestamp: new Date().toISOString(),
    });
  }
};
