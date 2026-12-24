import { Request, Response, NextFunction } from 'express';
import { PassengerService } from '../services/passenger.service';

/**
 * BusConnect – Passenger Controller (Foundation)
 * Handles HTTP requests for passenger endpoints.
 */

/**
 * GET /api/passenger/buses
 * Retrieves active buses with eligible schedules on the operating date, supporting filters and pagination.
 */
export async function getPassengerBuses(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const busData = await PassengerService.getBuses(req.query);

    res.status(200).json({
      status: 'success',
      data: busData,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/passenger/buses/:id
 * Retrieves public details of a specific bus, its operator, distinct routes, and active schedules on the operating date.
 */
export async function getPassengerBusDetails(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const busDetails = await PassengerService.getBusDetails(req.params.id, req.query);

    res.status(200).json({
      status: 'success',
      data: busDetails,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/passenger/routes/:id
 * Retrieves complete route details including operator, buses, ordered stops, schedules, and optional segment context.
 */
export async function getPassengerRouteDetails(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const routeData = await PassengerService.getRouteDetails(req.params.id, req.query);

    res.status(200).json({
      status: 'success',
      data: routeData,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/passenger/search
 * Searches for active routes, buses, and schedules between source and destination stops.
 */
export async function searchPassengerRoutes(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const searchData = await PassengerService.searchRoutes(req.query);

    res.status(200).json({
      status: 'success',
      data: searchData,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/passenger/status
 * Returns passenger module foundation status and authenticated passenger identity.
 */
export async function getPassengerStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const statusData = await PassengerService.getFoundationStatus(userId);

    res.status(200).json({
      status: 'success',
      data: statusData,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/passenger/profile
 * Returns authenticated passenger profile.
 */
export async function getPassengerProfile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const userId = req.user!.id;
    const profile = await PassengerService.getProfile(userId);

    res.status(200).json({
      status: 'success',
      data: {
        profile,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/passenger/trips
 * Retrieves passenger-visible trip records for the operating date with optional filters and pagination.
 */
export async function getPassengerTrips(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const tripData = await PassengerService.getTrips(req.query);

    res.status(200).json({
      status: 'success',
      data: tripData,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/passenger/trips/:id/live
 * Retrieves live tracking data and trip status for a specific trip.
 */
export async function getPassengerTripLiveTracking(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const trackingData = await PassengerService.getTripLiveTracking(req.params.id);

    res.status(200).json({
      status: 'success',
      data: trackingData,
    });
  } catch (error) {
    next(error);
  }
}
