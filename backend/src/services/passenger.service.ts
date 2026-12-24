import {
  findPassengerById,
  searchPassengerRoutes,
  SearchRouteRow,
  findRouteDetailsById,
  findRouteStopsByRouteId,
  findRouteSchedulesByRouteId,
  findPassengerBuses,
  BusListRow,
  findPassengerBusById,
  findBusSchedulesByBusId,
  BusScheduleRow,
  findPassengerTrips,
  findPassengerTripTrackingById,
  findLatestTrustedGpsPing,
  mapGpsPingRowToPoint,
} from '../repositories/passenger.repository';
import {
  PassengerProfile,
  PassengerFoundationStatus,
  RouteSearchResult,
  SearchRoutesResponseData,
  RouteDetailsData,
  StopPoint,
  BusDetails,
  RouteScheduleDetails,
  RouteSegmentContext,
  BusListItem,
  BusListingData,
  BusDetailsData,
  BusScheduleDetails,
  RouteDetails,
  TripListingData,
  TripLiveTrackingData,
  TrackingStatus,
  GpsLocationPoint,
} from '../types/passenger.types';
import {
  validateSearchRoutes,
  validateRouteDetailsParams,
  validateBusListingQuery,
  validateBusDetailsParams,
  validateTripListingQuery,
  validateTripTrackingParams,
} from '../validators/passenger.validator';
import { getIndiaOperatingDate, toIsoUtc } from '../utils/date.util';
import { AppError } from '../middleware/errorHandler';

/**
 * BusConnect – Passenger Service (Foundation, Search & Route Details)
 * Encapsulates business logic for passenger module operations.
 */

export class PassengerService {
  /**
   * Retrieves complete details of a specific route, including public operator info,
   * active buses, ordered route stops, active schedules, and optional segment context.
   */
  public static async getRouteDetails(routeIdParam: any, rawQuery: any): Promise<RouteDetailsData> {
    const validation = validateRouteDetailsParams(routeIdParam, rawQuery);
    if (!validation.isValid || !validation.sanitized) {
      const error: AppError = new Error(validation.errors.join('; '));
      error.statusCode = 400;
      throw error;
    }

    const { routeId, source, destination, date } = validation.sanitized;

    // 1. Fetch route & operator details
    const routeRow = await findRouteDetailsById(routeId);
    if (!routeRow) {
      const error: AppError = new Error('Route not found');
      error.statusCode = 404;
      throw error;
    }

    if (routeRow.route_is_active === 0) {
      const error: AppError = new Error('Route not found or inactive');
      error.statusCode = 404;
      throw error;
    }

    if (routeRow.operator_status !== 'approved') {
      const error: AppError = new Error('Route not found or operator unavailable');
      error.statusCode = 404;
      throw error;
    }

    // 2. Fetch all ordered active route stops
    const stopRows = await findRouteStopsByRouteId(routeId);
    const stops: StopPoint[] = stopRows.map((sr) => ({
      id: sr.stop_id,
      name: sr.stop_name,
      city: sr.stop_city,
      landmark: sr.stop_landmark || null,
      latitude: parseFloat(String(sr.stop_latitude)),
      longitude: parseFloat(String(sr.stop_longitude)),
      stopOrder: Number(sr.stop_order),
      distanceFromOriginKm: parseFloat(String(sr.distance_from_origin_km || 0)),
      estimatedMinutesFromOrigin: Number(sr.estimated_minutes_from_origin || 0),
    }));

    // 3. Resolve India operating date & weekday
    let operatingDate: string;
    let dayOfWeek: string;

    if (date) {
      const [y, m, d] = date.split('-').map(Number);
      const refDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
      const info = getIndiaOperatingDate(refDate);
      operatingDate = date;
      dayOfWeek = info.dayOfWeek;
    } else {
      const info = getIndiaOperatingDate();
      operatingDate = info.operatingDate;
      dayOfWeek = info.dayOfWeek;
    }

    // 4. Fetch active schedules & active buses for operating date
    const scheduleRows = await findRouteSchedulesByRouteId(routeId, operatingDate, dayOfWeek);
    const busMap = new Map<number, BusDetails>();

    const schedules: RouteScheduleDetails[] = scheduleRows.map((sRow) => {
      const operatingDays = typeof sRow.operating_days === 'string'
        ? sRow.operating_days.split(',').map((d: string) => d.trim()).filter(Boolean)
        : Array.isArray(sRow.operating_days)
          ? sRow.operating_days
          : [];

      const validFrom = sRow.valid_from instanceof Date
        ? sRow.valid_from.toISOString().substring(0, 10)
        : String(sRow.valid_from).substring(0, 10);

      const validUntil = sRow.valid_until
        ? sRow.valid_until instanceof Date
          ? sRow.valid_until.toISOString().substring(0, 10)
          : String(sRow.valid_until).substring(0, 10)
        : null;

      const bus: BusDetails = {
        id: sRow.bus_id,
        registrationNumber: sRow.bus_registration_number,
        busType: sRow.bus_type,
        manufacturer: sRow.bus_manufacturer || null,
        model: sRow.bus_model || null,
        totalSeats: Number(sRow.bus_total_seats),
      };

      if (!busMap.has(bus.id)) {
        busMap.set(bus.id, bus);
      }

      return {
        id: sRow.schedule_id,
        departureTime: String(sRow.departure_time),
        expectedArrivalTime: String(sRow.expected_arrival_time),
        operatingDays,
        validFrom,
        validUntil,
        bus,
      };
    });

    const buses = Array.from(busMap.values());

    // 5. Compute optional search segment context if source and destination provided
    let segment: RouteSegmentContext | null = null;

    if (source && destination) {
      const sInput = source.toLowerCase();
      const dInput = destination.toLowerCase();

      const matchingOrigins = stops.filter(
        (s) =>
          String(s.id) === source ||
          s.name.toLowerCase().includes(sInput) ||
          s.city.toLowerCase() === sInput ||
          s.city.toLowerCase().includes(sInput)
      );

      const matchingDests = stops.filter(
        (d) =>
          String(d.id) === destination ||
          d.name.toLowerCase().includes(dInput) ||
          d.city.toLowerCase() === dInput ||
          d.city.toLowerCase().includes(dInput)
      );

      if (matchingOrigins.length === 0) {
        const error: AppError = new Error('Source stop does not belong to this route');
        error.statusCode = 400;
        throw error;
      }

      if (matchingDests.length === 0) {
        const error: AppError = new Error('Destination stop does not belong to this route');
        error.statusCode = 400;
        throw error;
      }

      // Pick earliest valid origin-destination stop pair where stop_order increases
      let bestPair: { origin: StopPoint; dest: StopPoint } | null = null;
      for (const o of matchingOrigins) {
        for (const d of matchingDests) {
          if (o.stopOrder < d.stopOrder) {
            if (
              !bestPair ||
              o.stopOrder < bestPair.origin.stopOrder ||
              (o.stopOrder === bestPair.origin.stopOrder && d.stopOrder < bestPair.dest.stopOrder)
            ) {
              bestPair = { origin: o, dest: d };
            }
          }
        }
      }

      if (!bestPair) {
        const error: AppError = new Error(
          'Reverse-direction or invalid segment is not allowed on this route'
        );
        error.statusCode = 400;
        throw error;
      }

      const dist = Math.round((bestPair.dest.distanceFromOriginKm - bestPair.origin.distanceFromOriginKm) * 100) / 100;
      const mins = bestPair.dest.estimatedMinutesFromOrigin - bestPair.origin.estimatedMinutesFromOrigin;

      segment = {
        boardingStop: bestPair.origin,
        alightingStop: bestPair.dest,
        distanceKm: dist >= 0 ? dist : 0,
        estimatedMinutes: mins >= 0 ? mins : 0,
      };
    }

    return {
      route: {
        id: routeRow.route_id,
        name: routeRow.route_name,
        code: routeRow.route_code || null,
        originCity: routeRow.route_origin_city,
        destinationCity: routeRow.route_destination_city,
        totalDistanceKm:
          routeRow.route_total_distance_km !== null
            ? parseFloat(String(routeRow.route_total_distance_km))
            : null,
        estimatedDurationMinutes:
          routeRow.route_estimated_duration_minutes !== null
            ? Number(routeRow.route_estimated_duration_minutes)
            : null,
        isActive: routeRow.route_is_active === 1,
      },
      operator: {
        id: routeRow.operator_id,
        name: routeRow.operator_name,
        code: routeRow.operator_code,
      },
      buses,
      stops,
      schedules,
      operatingContext: {
        operatingDate,
        dayOfWeek,
      },
      segment,
    };
  }

  /**
   * Searches for active routes, buses, and operating schedules between source and destination stops.
   */
  public static async searchRoutes(rawQuery: any): Promise<SearchRoutesResponseData> {

    const validation = validateSearchRoutes(rawQuery);
    if (!validation.isValid || !validation.sanitized) {
      const error: AppError = new Error(validation.errors.join('; '));
      error.statusCode = 400;
      throw error;
    }

    const { source, destination, page, limit, date } = validation.sanitized;

    let operatingDate: string;
    let dayOfWeek: string;

    if (date) {
      const [y, m, d] = date.split('-').map(Number);
      const refDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
      const info = getIndiaOperatingDate(refDate);
      operatingDate = date;
      dayOfWeek = info.dayOfWeek;
    } else {
      const info = getIndiaOperatingDate();
      operatingDate = info.operatingDate;
      dayOfWeek = info.dayOfWeek;
    }

    const { rows, total } = await searchPassengerRoutes(
      source,
      destination,
      operatingDate,
      dayOfWeek,
      page,
      limit
    );

    const results: RouteSearchResult[] = rows.map((row: SearchRouteRow): RouteSearchResult => {
      const operatingDays = typeof row.operating_days === 'string'
        ? row.operating_days.split(',').map((d: string) => d.trim()).filter(Boolean)
        : Array.isArray(row.operating_days)
          ? row.operating_days
          : [];

      const originDist = parseFloat(String(row.origin_distance_km || 0));
      const destDist = parseFloat(String(row.destination_distance_km || 0));
      const segmentDistanceKm = Math.round((destDist - originDist) * 100) / 100;

      const originMins = Number(row.origin_estimated_minutes || 0);
      const destMins = Number(row.destination_estimated_minutes || 0);
      const segmentMins = destMins - originMins;

      return {
        schedule: {
          id: row.schedule_id,
          departureTime: String(row.departure_time),
          expectedArrivalTime: String(row.expected_arrival_time),
          operatingDays,
        },
        route: {
          id: row.route_id,
          name: row.route_name,
          code: row.route_code || null,
          originCity: row.route_origin_city,
          destinationCity: row.route_destination_city,
          totalDistanceKm: row.route_total_distance_km !== null ? parseFloat(String(row.route_total_distance_km)) : null,
          estimatedDurationMinutes: row.route_estimated_duration_minutes !== null ? Number(row.route_estimated_duration_minutes) : null,
        },
        operator: {
          id: row.operator_id,
          name: row.operator_name,
          code: row.operator_code,
        },
        bus: {
          id: row.bus_id,
          registrationNumber: row.bus_registration_number,
          busType: row.bus_type,
          manufacturer: row.bus_manufacturer || null,
          model: row.bus_model || null,
          totalSeats: Number(row.bus_total_seats),
        },
        boardingStop: {
          id: row.origin_stop_id,
          name: row.origin_stop_name,
          city: row.origin_stop_city,
          landmark: row.origin_stop_landmark || null,
          latitude: parseFloat(String(row.origin_stop_latitude)),
          longitude: parseFloat(String(row.origin_stop_longitude)),
          stopOrder: Number(row.origin_stop_order),
          distanceFromOriginKm: originDist,
          estimatedMinutesFromOrigin: originMins,
        },
        alightingStop: {
          id: row.destination_stop_id,
          name: row.destination_stop_name,
          city: row.destination_stop_city,
          landmark: row.destination_stop_landmark || null,
          latitude: parseFloat(String(row.destination_stop_latitude)),
          longitude: parseFloat(String(row.destination_stop_longitude)),
          stopOrder: Number(row.destination_stop_order),
          distanceFromOriginKm: destDist,
          estimatedMinutesFromOrigin: destMins,
        },
        segment: {
          distanceKm: segmentDistanceKm >= 0 ? segmentDistanceKm : 0,
          estimatedMinutes: segmentMins >= 0 ? segmentMins : 0,
        },
      };
    });

    const totalPages = Math.ceil(total / limit);

    return {
      search: {
        source,
        destination,
        operatingDate,
        dayOfWeek,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      results,
    };
  }

  /**
   * Retrieves verified passenger profile and validates active status.
   */
  public static async getProfile(userId: number): Promise<PassengerProfile> {
    const profile = await findPassengerById(userId);

    if (!profile) {
      const error: AppError = new Error('Passenger profile not found or user is not a passenger');
      error.statusCode = 404;
      throw error;
    }

    if (!profile.isActive) {
      const error: AppError = new Error('Your passenger account has been deactivated');
      error.statusCode = 403;
      throw error;
    }

    return profile;
  }

  /**
   * Retrieves active buses with at least one eligible schedule on the operating date,
   * supporting filtering by operatorId, busType, search keyword, and pagination.
   */
  public static async getBuses(rawQuery: any): Promise<BusListingData> {
    const validation = validateBusListingQuery(rawQuery);
    if (!validation.isValid || !validation.sanitized) {
      const error: AppError = new Error(validation.errors.join('; '));
      error.statusCode = 400;
      throw error;
    }

    const { operatorId, busType, search, page, limit, date } = validation.sanitized;

    let operatingDate: string;
    let dayOfWeek: string;

    if (date) {
      const [y, m, d] = date.split('-').map(Number);
      const refDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
      const info = getIndiaOperatingDate(refDate);
      operatingDate = date;
      dayOfWeek = info.dayOfWeek;
    } else {
      const info = getIndiaOperatingDate();
      operatingDate = info.operatingDate;
      dayOfWeek = info.dayOfWeek;
    }

    const { rows, total } = await findPassengerBuses({
      operatorId,
      busType,
      search,
      operatingDate,
      dayOfWeek,
      page,
      limit,
    });

    const buses: BusListItem[] = rows.map((r: BusListRow): BusListItem => ({
      id: r.bus_id,
      registrationNumber: r.bus_registration_number,
      busType: r.bus_type,
      manufacturer: r.bus_manufacturer || null,
      model: r.bus_model || null,
      totalSeats: Number(r.bus_total_seats),
      operator: {
        id: r.operator_id,
        name: r.operator_name,
        code: r.operator_code,
      },
    }));

    const totalPages = Math.ceil(total / limit);

    return {
      operatingContext: {
        operatingDate,
        dayOfWeek,
      },
      filters: {
        operatorId: operatorId ?? null,
        busType: busType ?? null,
        search: search ?? null,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      buses,
    };
  }

  /**
   * Retrieves public details of a specific bus, its public operator summary,
   * distinct active routes, and active schedules operating on the requested date.
   * Returns generic 404 if bus is inactive, operator is unapproved, or no active schedules exist.
   */
  public static async getBusDetails(busIdParam: any, rawQuery: any): Promise<BusDetailsData> {
    const validation = validateBusDetailsParams(busIdParam, rawQuery);
    if (!validation.isValid || !validation.sanitized) {
      const error: AppError = new Error(validation.errors.join('; '));
      error.statusCode = 400;
      throw error;
    }

    const { busId, date } = validation.sanitized;

    // 1. Fetch bus & operator details
    const busRow = await findPassengerBusById(busId);
    if (!busRow) {
      const error: AppError = new Error('Bus not found');
      error.statusCode = 404;
      throw error;
    }

    if (busRow.bus_is_active === 0) {
      const error: AppError = new Error('Bus not found or inactive');
      error.statusCode = 404;
      throw error;
    }

    if (busRow.operator_status !== 'approved') {
      const error: AppError = new Error('Bus not found or operator unavailable');
      error.statusCode = 404;
      throw error;
    }

    // 2. Resolve India operating date & weekday
    let operatingDate: string;
    let dayOfWeek: string;

    if (date) {
      const [y, m, d] = date.split('-').map(Number);
      const refDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
      const info = getIndiaOperatingDate(refDate);
      operatingDate = date;
      dayOfWeek = info.dayOfWeek;
    } else {
      const info = getIndiaOperatingDate();
      operatingDate = info.operatingDate;
      dayOfWeek = info.dayOfWeek;
    }

    // 3. Fetch eligible schedules & routes
    const scheduleRows = await findBusSchedulesByBusId(
      busId,
      busRow.operator_id,
      operatingDate,
      dayOfWeek
    );

    if (scheduleRows.length === 0) {
      const error: AppError = new Error('Bus not found or has no active schedules on this date');
      error.statusCode = 404;
      throw error;
    }

    // 4. Deduplicate distinct routes
    const routeMap = new Map<number, RouteDetails>();
    for (const row of scheduleRows) {
      if (!routeMap.has(row.route_id)) {
        routeMap.set(row.route_id, {
          id: row.route_id,
          name: row.route_name,
          code: row.route_code || null,
          originCity: row.route_origin_city,
          destinationCity: row.route_destination_city,
          totalDistanceKm:
            row.route_total_distance_km !== null
              ? parseFloat(String(row.route_total_distance_km))
              : null,
          estimatedDurationMinutes:
            row.route_estimated_duration_minutes !== null
              ? Number(row.route_estimated_duration_minutes)
              : null,
        });
      }
    }
    const routes = Array.from(routeMap.values());

    // 5. Map schedules
    const schedules: BusScheduleDetails[] = scheduleRows.map((sRow) => {
      const operatingDays = typeof sRow.operating_days === 'string'
        ? sRow.operating_days.split(',').map((d: string) => d.trim()).filter(Boolean)
        : Array.isArray(sRow.operating_days)
          ? sRow.operating_days
          : [];

      const validFrom = sRow.valid_from instanceof Date
        ? sRow.valid_from.toISOString().substring(0, 10)
        : String(sRow.valid_from).substring(0, 10);

      const validUntil = sRow.valid_until
        ? sRow.valid_until instanceof Date
          ? sRow.valid_until.toISOString().substring(0, 10)
          : String(sRow.valid_until).substring(0, 10)
        : null;

      return {
        id: sRow.schedule_id,
        routeId: sRow.route_id,
        departureTime: String(sRow.departure_time),
        expectedArrivalTime: String(sRow.expected_arrival_time),
        operatingDays,
        validFrom,
        validUntil,
      };
    });

    return {
      bus: {
        id: busRow.bus_id,
        registrationNumber: busRow.bus_registration_number,
        busType: busRow.bus_type,
        manufacturer: busRow.bus_manufacturer || null,
        model: busRow.bus_model || null,
        totalSeats: Number(busRow.bus_total_seats),
      },
      operator: {
        id: busRow.operator_id,
        name: busRow.operator_name,
        code: busRow.operator_code,
      },
      operatingContext: {
        operatingDate,
        dayOfWeek,
      },
      routes,
      schedules,
    };
  }

  /**
   * Returns passenger module status and authenticated passenger identity.
   */
  public static async getFoundationStatus(userId: number): Promise<PassengerFoundationStatus> {
    const profile = await this.getProfile(userId);

    return {
      module: 'passenger',
      status: 'active',
      version: '1.0.0',
      passenger: {
        id: profile.id,
        name: profile.name,
        email: profile.email,
        phone: profile.phone,
        role: 'passenger',
      },
      endpoints: {
        search: '/api/passenger/search',
        routes: '/api/passenger/routes/:id',
        stops: '/api/passenger/stops',
        tracking: '/api/passenger/trips/:id/live',
        favourites: '/api/passenger/favourites',
        reports: '/api/passenger/reports',
        notifications: '/api/passenger/notifications',
      },
    };
  }

  // ============================================================================
  // Stage 3 Step 5: Passenger Trip Status & Live Tracking Service
  // ============================================================================

  /** LIVE freshness threshold in milliseconds. Age <= 120,000ms = LIVE; > 120,000ms = OFFLINE. */
  private static readonly LIVE_THRESHOLD_MS = 120_000;

  /** LIVE freshness threshold in seconds (for documentation/compatibility). */
  private static readonly LIVE_THRESHOLD_SECONDS = 120;

  /** Future GPS tolerance in seconds. Pings up to 5s in the future are tolerated. */
  private static readonly GPS_FUTURE_TOLERANCE_SECONDS = 5;

  /**
   * Retrieves passenger-visible trip records for the operating date with optional filters.
   * Resolves India operating date when date is omitted.
   */
  public static async getTrips(rawQuery: any): Promise<TripListingData> {
    const validation = validateTripListingQuery(rawQuery);
    if (!validation.isValid || !validation.sanitized) {
      const error: AppError = new Error(validation.errors.join('; '));
      error.statusCode = 400;
      throw error;
    }

    const { date, routeId, busId, status, source, destination, page, limit } =
      validation.sanitized;

    // Resolve India operating date & weekday
    let operatingDate: string;
    let dayOfWeek: string;

    if (date) {
      const [y, m, d] = date.split('-').map(Number);
      const refDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
      const info = getIndiaOperatingDate(refDate);
      operatingDate = date;
      dayOfWeek = info.dayOfWeek;
    } else {
      const info = getIndiaOperatingDate();
      operatingDate = info.operatingDate;
      dayOfWeek = info.dayOfWeek;
    }

    const { trips, total } = await findPassengerTrips({
      operatingDate,
      routeId,
      busId,
      status,
      source,
      destination,
      page,
      limit,
    });

    const totalPages = Math.ceil(total / limit);

    return {
      operatingContext: {
        operatingDate,
        dayOfWeek,
      },
      filters: {
        date: operatingDate,
        routeId: routeId ?? null,
        busId: busId ?? null,
        status: status ?? null,
        source: source ?? null,
        destination: destination ?? null,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      trips,
    };
  }

  /**
   * Retrieves live tracking data for a specific trip.
   * Determines tracking status based on trip status and GPS freshness.
   * Enforces future-timestamp security: cutoffUtc = nowUtc + 5s.
   *
   * @param nowUtc  Optional injectable UTC timestamp for deterministic testing.
   *                Defaults to the current server time when omitted.
   */
  public static async getTripLiveTracking(
    tripIdParam: any,
    nowUtc?: Date
  ): Promise<TripLiveTrackingData> {
    const validation = validateTripTrackingParams(tripIdParam);
    if (!validation.isValid || !validation.sanitized) {
      const error: AppError = new Error(validation.errors.join('; '));
      error.statusCode = 400;
      throw error;
    }

    const { tripId } = validation.sanitized;

    // 1. Fetch trip tracking context (eligibility enforced inside repository)
    const ctx = await findPassengerTripTrackingById(tripId);
    if (!ctx) {
      const error: AppError = new Error('Trip not found');
      error.statusCode = 404;
      throw error;
    }

    const tripStatus = ctx.trip.status;

    // 2. Determine tracking status for non-running trips (no GPS call needed)
    if (tripStatus === 'scheduled') {
      return {
        trip: ctx.trip,
        tracking: {
          trackingStatus: 'NOT_STARTED',
          isLive: false,
          lastPingAgeSeconds: null,
          location: null,
        },
        route: ctx.route,
        bus: ctx.bus,
        operator: ctx.operator,
      };
    }

    if (tripStatus === 'completed') {
      return {
        trip: ctx.trip,
        tracking: {
          trackingStatus: 'COMPLETED',
          isLive: false,
          lastPingAgeSeconds: null,
          location: null,
        },
        route: ctx.route,
        bus: ctx.bus,
        operator: ctx.operator,
      };
    }

    if (tripStatus === 'cancelled') {
      return {
        trip: ctx.trip,
        tracking: {
          trackingStatus: 'CANCELLED',
          isLive: false,
          lastPingAgeSeconds: null,
          location: null,
        },
        route: ctx.route,
        bus: ctx.bus,
        operator: ctx.operator,
      };
    }

    // 3. Trip is in_progress: fetch latest trusted GPS ping
    const now = nowUtc || new Date();
    const cutoffMs = now.getTime() + PassengerService.GPS_FUTURE_TOLERANCE_SECONDS * 1000;
    const cutoffDate = new Date(cutoffMs);

    const gpsPing = await findLatestTrustedGpsPing(tripId, cutoffDate);

    if (!gpsPing) {
      return {
        trip: ctx.trip,
        tracking: {
          trackingStatus: 'UNAVAILABLE',
          isLive: false,
          lastPingAgeSeconds: null,
          location: null,
        },
        route: ctx.route,
        bus: ctx.bus,
        operator: ctx.operator,
      };
    }

    // 4. Calculate ping age in seconds
    const recordedAtStr = toIsoUtc(gpsPing.recorded_at);
    const recordedAtMs = recordedAtStr ? new Date(recordedAtStr).getTime() : NaN;

    if (isNaN(recordedAtMs)) {
      // Cannot parse recorded_at → treat as UNAVAILABLE
      return {
        trip: ctx.trip,
        tracking: {
          trackingStatus: 'UNAVAILABLE',
          isLive: false,
          lastPingAgeSeconds: null,
          location: null,
        },
        route: ctx.route,
        bus: ctx.bus,
        operator: ctx.operator,
      };
    }

    const ageMs = now.getTime() - recordedAtMs;

    // 5. Determine LIVE vs OFFLINE comparing exact millisecond difference against 120,000 ms
    let trackingStatus: TrackingStatus;
    let isLive: boolean;

    if (ageMs <= PassengerService.LIVE_THRESHOLD_MS) {
      trackingStatus = 'LIVE';
      isLive = true;
    } else {
      trackingStatus = 'OFFLINE';
      isLive = false;
    }

    // Preserve existing API response contract for lastPingAgeSeconds (integer seconds):
    // Clamp negative age (0–5s future tolerance) to 0; floor positive age in seconds.
    const lastPingAgeSeconds = ageMs < 0 ? 0 : Math.floor(ageMs / 1000);

    const location: GpsLocationPoint = mapGpsPingRowToPoint(gpsPing);

    return {
      trip: ctx.trip,
      tracking: {
        trackingStatus,
        isLive,
        lastPingAgeSeconds,
        location,
      },
      route: ctx.route,
      bus: ctx.bus,
      operator: ctx.operator,
    };
  }
}
