import app from './app';
import { config } from './config/env';
import { testConnection, closePool } from './config/database';

const server = app.listen(config.port, async () => {
  console.log(`=======================================================`);
  console.log(`🚀 BusConnect Backend Server is running!`);
  console.log(`📡 URL: http://localhost:${config.port}`);
  console.log(`🩺 System Health Check: http://localhost:${config.port}/api/health`);
  console.log(`🗄️ Database Health Check: http://localhost:${config.port}/api/health/db`);
  console.log(`🌐 Environment: ${config.nodeEnv}`);
  console.log(`📊 Target Database: ${config.db.database} on ${config.db.host}:${config.db.port}`);

  // Test database connection on startup
  const dbHealth = await testConnection();
  if (dbHealth.connected) {
    console.log(`✅ MySQL Database Connected successfully! (Latency: ${dbHealth.latencyMs}ms)`);
  } else {
    console.warn(`⚠️ MySQL Database Connection Notice: ${dbHealth.error}`);
    console.warn(`   Ensure MySQL 8.0 is running and credentials in backend/.env are configured.`);
  }
  console.log(`=======================================================`);
});

// Handle graceful shutdown
const handleShutdown = (signal: string) => {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  server.close(async () => {
    try {
      await closePool();
      console.log('Database connection pool drained and closed.');
    } catch (err) {
      console.error('Error closing database pool:', err);
    }
    console.log('Server process terminated cleanly.');
    process.exit(0);
  });
};

process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));

export default server;
