import { Router } from 'express';
import healthRoutes from './health.routes';
import authRoutes from './auth.routes';
import passengerRoutes from './passenger.routes';

const router = Router();

// Register sub-routers
router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/passenger', passengerRoutes);

export default router;
