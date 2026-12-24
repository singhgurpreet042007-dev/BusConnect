import { RowDataPacket } from 'mysql2/promise';
import { db } from '../config/database';
import {
  PassengerProfile,
  TripStatus,
  TripCurrentStop,
  TripRouteSummary,
  TripBusSummary,
  TripListItem,
  TripTrackingEntity,
  GpsLocationPoint,
  OperatorSummary,
} from '../types/passenger.types';
import { toIsoUtc } from '../utils/date.util';

/**
 * BusConnect – Passenger Repository (Foundation)
 * Handles data access for passenger module using parameterized SQL queries.
 */

export interface PassengerUserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: 'passenger';
  is_active: number;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface SearchRouteRow extends RowDataPacket {
  schedule_id: number;
  departure_time: string;
  expected_arrival_time: string;
  operating_days: string;

  route_id: number;
  route_name: string;
  route_code: string | null;
  route_origin_city: string;
  route_destination_city: string;
  route_total_distance_km: string | number | null;
  route_estimated_duration_minutes: number | null;

  operator_id: number;
  operator_name: string;
  operator_code: string;

  bus_id: number;
  bus_registration_number: string;
  bus_type: string;
  bus_manufacturer: string | null;
  bus_model: string | null;
  bus_total_seats: number;

  origin_stop_id: number;
  origin_stop_name: string;
  origin_stop_city: string;
  origin_stop_landmark: string | null;
  origin_stop_latitude: string | number;
  origin_stop_longitude: string | number;
  origin_stop_order: number;
  origin_distance_km: string | number;
  origin_estimated_minutes: number;

  destination_stop_id: number;
  destination_stop_name: string;
  destination_stop_city: string;
  destination_stop_landmark: string | null;
  destination_stop_latitude: string | number;
  destination_stop_longitude: string | number;
  destination_stop_order: number;
  destination_distance_km: string | number;
  destination_estimated_minutes: number;
}

/**
 * Escapes SQL LIKE wildcards (%, _) and backslashes to prevent wildcards injection.
 */
export function escapeLike(str: string): string {
  return str.replace(/[\\%_]/g, '\\$&');
}

/**
 * Executes passenger search query selecting the earliest valid stop-pair per route,
 * joining approved operators, active routes, active buses, and valid active schedules.
 */
export async function searchPassengerRoutes(
  source: string,
  destination: string,
  operatingDate: string,
  dayOfWeek: string,
  page: number,
  limit: number
): Promise<{ rows: SearchRouteRow[]; total: number }> {
  const patternFrom = `%${escapeLike(source)}%`;
  const patternTo = `%${escapeLike(destination)}%`;
  const offset = (page - 1) * limit;

  const dataQuery = `
    WITH RoutePairs AS (
      SELECT
        r.id AS route_id,
        rs_from.stop_id AS origin_stop_id,
        rs_from.stop_order AS origin_stop_order,
        rs_from.distance_from_origin_km AS origin_distance_km,
        rs_from.estimated_minutes_from_origin AS origin_estimated_minutes,
        bs_from.name AS origin_stop_name,
        bs_from.city AS origin_stop_city,
        bs_from.landmark AS origin_stop_landmark,
        bs_from.latitude AS origin_stop_latitude,
        bs_from.longitude AS origin_stop_longitude,
        
        rs_to.stop_id AS destination_stop_id,
        rs_to.stop_order AS destination_stop_order,
        rs_to.distance_from_origin_km AS destination_distance_km,
        rs_to.estimated_minutes_from_origin AS destination_estimated_minutes,
        bs_to.name AS destination_stop_name,
        bs_to.city AS destination_stop_city,
        bs_to.landmark AS destination_stop_landmark,
        bs_to.latitude AS destination_stop_latitude,
        bs_to.longitude AS destination_stop_longitude,
        
        ROW_NUMBER() OVER (
          PARTITION BY r.id
          ORDER BY rs_from.stop_order ASC, rs_to.stop_order ASC
        ) AS stop_pair_rank
      FROM routes r
      JOIN route_stops rs_from ON rs_from.route_id = r.id
      JOIN bus_stops bs_from ON rs_from.stop_id = bs_from.id AND bs_from.is_active = 1
      JOIN route_stops rs_to ON rs_to.route_id = r.id
      JOIN bus_stops bs_to ON rs_to.stop_id = bs_to.id AND bs_to.is_active = 1
      WHERE r.is_active = 1
        AND rs_from.stop_order < rs_to.stop_order
        AND rs_to.distance_from_origin_km >= rs_from.distance_from_origin_km
        AND rs_to.estimated_minutes_from_origin >= rs_from.estimated_minutes_from_origin
        AND (bs_from.name LIKE ? ESCAPE '\\\\' OR bs_from.city LIKE ? ESCAPE '\\\\')
        AND (bs_to.name LIKE ? ESCAPE '\\\\' OR bs_to.city LIKE ? ESCAPE '\\\\')
    )
    SELECT
      s.id AS schedule_id,
      s.departure_time,
      s.expected_arrival_time,
      s.operating_days,
      
      r.id AS route_id,
      r.name AS route_name,
      r.code AS route_code,
      r.origin_city AS route_origin_city,
      r.destination_city AS route_destination_city,
      r.total_distance_km AS route_total_distance_km,
      r.estimated_duration_minutes AS route_estimated_duration_minutes,
      
      o.id AS operator_id,
      o.name AS operator_name,
      o.operator_code,
      
      b.id AS bus_id,
      b.registration_number AS bus_registration_number,
      b.bus_type,
      b.manufacturer AS bus_manufacturer,
      b.model AS bus_model,
      b.total_seats AS bus_total_seats,
      
      rp.origin_stop_id,
      rp.origin_stop_name,
      rp.origin_stop_city,
      rp.origin_stop_landmark,
      rp.origin_stop_latitude,
      rp.origin_stop_longitude,
      rp.origin_stop_order,
      rp.origin_distance_km,
      rp.origin_estimated_minutes,
      
      rp.destination_stop_id,
      rp.destination_stop_name,
      rp.destination_stop_city,
      rp.destination_stop_landmark,
      rp.destination_stop_latitude,
      rp.destination_stop_longitude,
      rp.destination_stop_order,
      rp.destination_distance_km,
      rp.destination_estimated_minutes
    FROM RoutePairs rp
    JOIN routes r ON r.id = rp.route_id
    JOIN operators o ON o.id = r.operator_id AND o.status = 'approved'
    JOIN schedules s ON s.route_id = r.id AND s.operator_id = r.operator_id AND s.is_active = 1
    JOIN buses b ON b.id = s.bus_id AND b.operator_id = s.operator_id AND b.is_active = 1
    WHERE rp.stop_pair_rank = 1
      AND s.valid_from <= ?
      AND (s.valid_until IS NULL OR s.valid_until >= ?)
      AND FIND_IN_SET(?, s.operating_days) > 0
    ORDER BY s.departure_time ASC, s.id ASC
    LIMIT ? OFFSET ?;
  `;

  const countQuery = `
    WITH RoutePairs AS (
      SELECT
        r.id AS route_id,
        ROW_NUMBER() OVER (
          PARTITION BY r.id
          ORDER BY rs_from.stop_order ASC, rs_to.stop_order ASC
        ) AS stop_pair_rank
      FROM routes r
      JOIN route_stops rs_from ON rs_from.route_id = r.id
      JOIN bus_stops bs_from ON rs_from.stop_id = bs_from.id AND bs_from.is_active = 1
      JOIN route_stops rs_to ON rs_to.route_id = r.id
      JOIN bus_stops bs_to ON rs_to.stop_id = bs_to.id AND bs_to.is_active = 1
      WHERE r.is_active = 1
        AND rs_from.stop_order < rs_to.stop_order
        AND rs_to.distance_from_origin_km >= rs_from.distance_from_origin_km
        AND rs_to.estimated_minutes_from_origin >= rs_from.estimated_minutes_from_origin
        AND (bs_from.name LIKE ? ESCAPE '\\\\' OR bs_from.city LIKE ? ESCAPE '\\\\')
        AND (bs_to.name LIKE ? ESCAPE '\\\\' OR bs_to.city LIKE ? ESCAPE '\\\\')
    )
    SELECT COUNT(*) AS total
    FROM RoutePairs rp
    JOIN routes r ON r.id = rp.route_id
    JOIN operators o ON o.id = r.operator_id AND o.status = 'approved'
    JOIN schedules s ON s.route_id = r.id AND s.operator_id = r.operator_id AND s.is_active = 1
    JOIN buses b ON b.id = s.bus_id AND b.operator_id = s.operator_id AND b.is_active = 1
    WHERE rp.stop_pair_rank = 1
      AND s.valid_from <= ?
      AND (s.valid_until IS NULL OR s.valid_until >= ?)
      AND FIND_IN_SET(?, s.operating_days) > 0;
  `;

  const dataParams = [
    patternFrom,
    patternFrom,
    patternTo,
    patternTo,
    operatingDate,
    operatingDate,
    dayOfWeek,
    limit,
    offset,
  ];

  const countParams = [
    patternFrom,
    patternFrom,
    patternTo,
    patternTo,
    operatingDate,
    operatingDate,
    dayOfWeek,
  ];

  const [dataRows] = await db.query<SearchRouteRow[]>(dataQuery, dataParams);
  const [countRows] = await db.query<any[]>(countQuery, countParams);

  const total = Number(countRows[0]?.total || 0);

  return {
    rows: dataRows,
    total,
  };
}


/**
 * Retrieves a verified passenger profile by user ID.
 * Strictly checks role = 'passenger' and uses parameterized query.
 */
export async function findPassengerById(userId: number): Promise<PassengerProfile | null> {
  const query = `
    SELECT 
      id,
      name,
      email,
      phone,
      role,
      is_active,
      created_at,
      updated_at
    FROM users
    WHERE id = ? AND role = 'passenger'
    LIMIT 1;
  `;

  const [rows] = await db.execute<PassengerUserRow[]>(query, [userId]);

  if (rows.length === 0) {
    return null;
  }

  const user = rows[0];
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: 'passenger',
    isActive: user.is_active === 1,
    createdAt: toIsoUtc(user.created_at) || '',
    updatedAt: toIsoUtc(user.updated_at) || '',
  };
}

export interface RouteDetailsRow extends RowDataPacket {
  route_id: number;
  route_name: string;
  route_code: string | null;
  route_origin_city: string;
  route_destination_city: string;
  route_total_distance_km: string | number | null;
  route_estimated_duration_minutes: number | null;
  route_is_active: number;

  operator_id: number;
  operator_name: string;
  operator_code: string;
  operator_status: string;
}

export interface RouteStopDetailRow extends RowDataPacket {
  route_stop_id: number;
  stop_id: number;
  stop_name: string;
  stop_city: string;
  stop_landmark: string | null;
  stop_latitude: string | number;
  stop_longitude: string | number;
  stop_order: number;
  distance_from_origin_km: string | number;
  estimated_minutes_from_origin: number;
  stop_is_active: number;
}

export interface RouteScheduleDetailRow extends RowDataPacket {
  schedule_id: number;
  departure_time: string;
  expected_arrival_time: string;
  operating_days: string;
  valid_from: Date | string;
  valid_until: Date | string | null;
  schedule_is_active: number;

  bus_id: number;
  bus_registration_number: string;
  bus_type: string;
  bus_manufacturer: string | null;
  bus_model: string | null;
  bus_total_seats: number;
  bus_is_active: number;
}

/**
 * Retrieves route and public operator information by route ID.
 */
export async function findRouteDetailsById(routeId: number): Promise<RouteDetailsRow | null> {
  const query = `
    SELECT
      r.id AS route_id,
      r.name AS route_name,
      r.code AS route_code,
      r.origin_city AS route_origin_city,
      r.destination_city AS route_destination_city,
      r.total_distance_km AS route_total_distance_km,
      r.estimated_duration_minutes AS route_estimated_duration_minutes,
      r.is_active AS route_is_active,
      o.id AS operator_id,
      o.name AS operator_name,
      o.operator_code,
      o.status AS operator_status
    FROM routes r
    JOIN operators o ON r.operator_id = o.id
    WHERE r.id = ?
    LIMIT 1;
  `;

  const [rows] = await db.query<RouteDetailsRow[]>(query, [routeId]);
  return rows.length > 0 ? rows[0] : null;
}

/**
 * Retrieves ordered active stops belonging to a route.
 */
export async function findRouteStopsByRouteId(routeId: number): Promise<RouteStopDetailRow[]> {
  const query = `
    SELECT
      rs.id AS route_stop_id,
      rs.stop_order,
      rs.distance_from_origin_km,
      rs.estimated_minutes_from_origin,
      bs.id AS stop_id,
      bs.name AS stop_name,
      bs.city AS stop_city,
      bs.landmark AS stop_landmark,
      bs.latitude AS stop_latitude,
      bs.longitude AS stop_longitude,
      bs.is_active AS stop_is_active
    FROM route_stops rs
    JOIN bus_stops bs ON rs.stop_id = bs.id
    WHERE rs.route_id = ? AND bs.is_active = 1
    ORDER BY rs.stop_order ASC;
  `;

  const [rows] = await db.query<RouteStopDetailRow[]>(query, [routeId]);
  return rows;
}

/**
 * Retrieves active schedules and active buses for a route operating on a given date/weekday.
 */
export async function findRouteSchedulesByRouteId(
  routeId: number,
  operatingDate: string,
  dayOfWeek: string
): Promise<RouteScheduleDetailRow[]> {
  const query = `
    SELECT
      s.id AS schedule_id,
      s.departure_time,
      s.expected_arrival_time,
      s.operating_days,
      s.valid_from,
      s.valid_until,
      s.is_active AS schedule_is_active,
      b.id AS bus_id,
      b.registration_number AS bus_registration_number,
      b.bus_type,
      b.manufacturer AS bus_manufacturer,
      b.model AS bus_model,
      b.total_seats AS bus_total_seats,
      b.is_active AS bus_is_active
    FROM schedules s
    JOIN buses b ON s.bus_id = b.id AND b.operator_id = s.operator_id
    WHERE s.route_id = ?
      AND s.is_active = 1
      AND b.is_active = 1
      AND s.valid_from <= ?
      AND (s.valid_until IS NULL OR s.valid_until >= ?)
      AND FIND_IN_SET(?, s.operating_days) > 0
    ORDER BY s.departure_time ASC, s.id ASC;
  `;

  const [rows] = await db.query<RouteScheduleDetailRow[]>(query, [
    routeId,
    operatingDate,
    operatingDate,
    dayOfWeek,
  ]);
  return rows;
}

// ============================================================================
// Stage 3 Step 4: Passenger Bus Discovery Repository Functions
// ============================================================================

export interface BusListRow extends RowDataPacket {
  bus_id: number;
  bus_registration_number: string;
  bus_type: string;
  bus_manufacturer: string | null;
  bus_model: string | null;
  bus_total_seats: number;
  operator_id: number;
  operator_name: string;
  operator_code: string;
}

export interface BusDetailEntityRow extends RowDataPacket {
  bus_id: number;
  bus_registration_number: string;
  bus_type: string;
  bus_manufacturer: string | null;
  bus_model: string | null;
  bus_total_seats: number;
  bus_is_active: number;
  operator_id: number;
  operator_name: string;
  operator_code: string;
  operator_status: string;
}

export interface BusScheduleRow extends RowDataPacket {
  schedule_id: number;
  departure_time: string;
  expected_arrival_time: string;
  operating_days: string;
  valid_from: Date | string;
  valid_until: Date | string | null;
  route_id: number;
  route_name: string;
  route_code: string | null;
  route_origin_city: string;
  route_destination_city: string;
  route_total_distance_km: string | number | null;
  route_estimated_duration_minutes: number | null;
}

/**
 * Retrieves active buses belonging to approved operators that have at least one eligible
 * active schedule on the requested operating date, matching optional filters.
 * Uses EXISTS semi-join to prevent duplicate bus rows from multiple schedules.
 */
export async function findPassengerBuses(filters: {
  operatorId?: number;
  busType?: string;
  search?: string;
  operatingDate: string;
  dayOfWeek: string;
  page: number;
  limit: number;
}): Promise<{ rows: BusListRow[]; total: number }> {
  const whereClauses: string[] = [
    'b.is_active = 1',
    "o.status = 'approved'",
    `EXISTS (
      SELECT 1
      FROM schedules s
      JOIN routes r ON s.route_id = r.id AND r.operator_id = b.operator_id
      WHERE s.bus_id = b.id
        AND s.operator_id = b.operator_id
        AND s.is_active = 1
        AND r.is_active = 1
        AND s.valid_from <= ?
        AND (s.valid_until IS NULL OR s.valid_until >= ?)
        AND FIND_IN_SET(?, s.operating_days) > 0
    )`,
  ];

  const baseParams: any[] = [
    filters.operatingDate,
    filters.operatingDate,
    filters.dayOfWeek,
  ];

  if (filters.operatorId !== undefined) {
    whereClauses.push('b.operator_id = ?');
    baseParams.push(filters.operatorId);
  }

  if (filters.busType !== undefined) {
    whereClauses.push("b.bus_type LIKE ? ESCAPE '\\\\'");
    baseParams.push(`%${escapeLike(filters.busType)}%`);
  }

  if (filters.search !== undefined) {
    whereClauses.push("(b.registration_number LIKE ? ESCAPE '\\\\' OR b.model LIKE ? ESCAPE '\\\\')");
    const searchPattern = `%${escapeLike(filters.search)}%`;
    baseParams.push(searchPattern, searchPattern);
  }

  const whereSql = whereClauses.join(' AND ');

  const dataQuery = `
    SELECT
      b.id AS bus_id,
      b.registration_number AS bus_registration_number,
      b.bus_type,
      b.manufacturer AS bus_manufacturer,
      b.model AS bus_model,
      b.total_seats AS bus_total_seats,
      o.id AS operator_id,
      o.name AS operator_name,
      o.operator_code
    FROM buses b
    JOIN operators o ON b.operator_id = o.id
    WHERE ${whereSql}
    ORDER BY b.registration_number ASC, b.id ASC
    LIMIT ? OFFSET ?;
  `;

  const countQuery = `
    SELECT COUNT(*) AS total
    FROM buses b
    JOIN operators o ON b.operator_id = o.id
    WHERE ${whereSql};
  `;

  const offset = (filters.page - 1) * filters.limit;
  const dataParams = [...baseParams, filters.limit, offset];
  const countParams = [...baseParams];

  const [dataRows] = await db.query<BusListRow[]>(dataQuery, dataParams);
  const [countRows] = await db.query<any[]>(countQuery, countParams);

  const total = Number(countRows[0]?.total || 0);

  return {
    rows: dataRows,
    total,
  };
}

/**
 * Retrieves bus entity and public operator summary by bus ID.
 */
export async function findPassengerBusById(busId: number): Promise<BusDetailEntityRow | null> {
  const query = `
    SELECT
      b.id AS bus_id,
      b.registration_number AS bus_registration_number,
      b.bus_type,
      b.manufacturer AS bus_manufacturer,
      b.model AS bus_model,
      b.total_seats AS bus_total_seats,
      b.is_active AS bus_is_active,
      o.id AS operator_id,
      o.name AS operator_name,
      o.operator_code,
      o.status AS operator_status
    FROM buses b
    JOIN operators o ON b.operator_id = o.id
    WHERE b.id = ?
    LIMIT 1;
  `;

  const [rows] = await db.query<BusDetailEntityRow[]>(query, [busId]);
  return rows.length > 0 ? rows[0] : null;
}

/**
 * Retrieves eligible active schedules and associated active routes for a bus on a given operating date.
 */
export async function findBusSchedulesByBusId(
  busId: number,
  operatorId: number,
  operatingDate: string,
  dayOfWeek: string
): Promise<BusScheduleRow[]> {
  const query = `
    SELECT
      s.id AS schedule_id,
      s.departure_time,
      s.expected_arrival_time,
      s.operating_days,
      s.valid_from,
      s.valid_until,
      r.id AS route_id,
      r.name AS route_name,
      r.code AS route_code,
      r.origin_city AS route_origin_city,
      r.destination_city AS route_destination_city,
      r.total_distance_km AS route_total_distance_km,
      r.estimated_duration_minutes AS route_estimated_duration_minutes
    FROM schedules s
    JOIN routes r ON s.route_id = r.id AND r.operator_id = s.operator_id
    WHERE s.bus_id = ?
      AND s.operator_id = ?
      AND s.is_active = 1
      AND r.is_active = 1
      AND s.valid_from <= ?
      AND (s.valid_until IS NULL OR s.valid_until >= ?)
      AND FIND_IN_SET(?, s.operating_days) > 0
    ORDER BY s.departure_time ASC, s.id ASC;
  `;

  const [rows] = await db.query<BusScheduleRow[]>(query, [
    busId,
    operatorId,
    operatingDate,
    operatingDate,
    dayOfWeek,
  ]);
  return rows;
}

// ============================================================================
// Stage 3 Step 5: Passenger Trip Status & Live Tracking Repository
// ============================================================================

export interface TripListRow extends RowDataPacket {
  trip_id: number;
  trip_date: string;
  trip_status: TripStatus;
  scheduled_departure: Date | string;
  actual_departure: Date | string | null;
  scheduled_arrival: Date | string;
  actual_arrival: Date | string | null;
  delay_minutes: number;
  cancellation_reason: string | null;

  current_stop_id: number | null;
  current_stop_name: string | null;
  current_stop_city: string | null;
  current_stop_order: number | null;

  route_id: number;
  route_name: string;
  route_code: string | null;
  route_origin_city: string;
  route_destination_city: string;
  route_total_distance_km: string | number | null;
  route_estimated_duration_minutes: number | null;

  bus_id: number;
  bus_registration_number: string;
  bus_type: string;
  bus_manufacturer: string | null;
  bus_model: string | null;
  bus_total_seats: number;

  operator_id: number;
  operator_name: string;
  operator_code: string;
}

export interface TripTrackingRow extends RowDataPacket {
  trip_id: number;
  trip_date: string;
  trip_status: TripStatus;
  scheduled_departure: Date | string;
  actual_departure: Date | string | null;
  scheduled_arrival: Date | string;
  actual_arrival: Date | string | null;
  delay_minutes: number;
  cancellation_reason: string | null;

  current_stop_id: number | null;
  current_stop_name: string | null;
  current_stop_city: string | null;
  current_stop_order: number | null;

  route_id: number;
  route_name: string;
  route_code: string | null;
  route_origin_city: string;
  route_destination_city: string;
  route_total_distance_km: string | number | null;
  route_estimated_duration_minutes: number | null;

  bus_id: number;
  bus_registration_number: string;
  bus_type: string;
  bus_manufacturer: string | null;
  bus_model: string | null;
  bus_total_seats: number;

  operator_id: number;
  operator_name: string;
  operator_code: string;
}

export interface GpsPingRow extends RowDataPacket {
  latitude: number | string;
  longitude: number | string;
  speed_kmh: number | string | null;
  heading_degrees: number | string | null;
  accuracy_meters: number | string | null;
  recorded_at: Date | string;
}

export interface FindPassengerTripsFilters {
  operatingDate: string;
  routeId?: number;
  busId?: number;
  status?: TripStatus;
  source?: string;
  destination?: string;
  page: number;
  limit: number;
}

export interface TripTrackingContext {
  trip: TripTrackingEntity;
  route: TripRouteSummary;
  bus: TripBusSummary;
  operator: OperatorSummary;
  raw?: TripTrackingRow;
}

/**
 * Maps a database TripListRow to a passenger-facing TripListItem.
 */
export function mapTripListRowToItem(row: TripListRow): TripListItem {
  const currentStop: TripCurrentStop | null =
    row.current_stop_id !== null &&
    row.current_stop_name !== null &&
    row.current_stop_city !== null &&
    row.current_stop_order !== null
      ? {
          id: Number(row.current_stop_id),
          name: row.current_stop_name,
          city: row.current_stop_city,
          stopOrder: Number(row.current_stop_order),
        }
      : null;

  return {
    id: Number(row.trip_id),
    tripDate: String(row.trip_date),
    status: row.trip_status,
    departure: {
      scheduled: toIsoUtc(row.scheduled_departure) || '',
      actual: toIsoUtc(row.actual_departure),
    },
    arrival: {
      scheduled: toIsoUtc(row.scheduled_arrival) || '',
      actual: toIsoUtc(row.actual_arrival),
    },
    delayMinutes: Number(row.delay_minutes || 0),
    cancellationReason: row.cancellation_reason || null,
    currentStop,
    route: {
      id: Number(row.route_id),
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
    },
    bus: {
      id: Number(row.bus_id),
      registrationNumber: row.bus_registration_number,
      busType: row.bus_type,
      totalSeats: Number(row.bus_total_seats),
      manufacturer: row.bus_manufacturer || null,
      model: row.bus_model || null,
    },
    operator: {
      id: Number(row.operator_id),
      name: row.operator_name,
      code: row.operator_code,
    },
  };
}

/**
 * Maps a database TripTrackingRow to a TripTrackingContext structure.
 */
export function mapTripTrackingRowToContext(row: TripTrackingRow): TripTrackingContext {
  const currentStop: TripCurrentStop | null =
    row.current_stop_id !== null &&
    row.current_stop_name !== null &&
    row.current_stop_city !== null &&
    row.current_stop_order !== null
      ? {
          id: Number(row.current_stop_id),
          name: row.current_stop_name,
          city: row.current_stop_city,
          stopOrder: Number(row.current_stop_order),
        }
      : null;

  return {
    trip: {
      id: Number(row.trip_id),
      tripDate: String(row.trip_date),
      status: row.trip_status,
      departure: {
        scheduled: toIsoUtc(row.scheduled_departure) || '',
        actual: toIsoUtc(row.actual_departure),
      },
      arrival: {
        scheduled: toIsoUtc(row.scheduled_arrival) || '',
        actual: toIsoUtc(row.actual_arrival),
      },
      delayMinutes: Number(row.delay_minutes || 0),
      cancellationReason: row.cancellation_reason || null,
      currentStop,
    },
    route: {
      id: Number(row.route_id),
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
    },
    bus: {
      id: Number(row.bus_id),
      registrationNumber: row.bus_registration_number,
      busType: row.bus_type,
      totalSeats: Number(row.bus_total_seats),
      manufacturer: row.bus_manufacturer || null,
      model: row.bus_model || null,
    },
    operator: {
      id: Number(row.operator_id),
      name: row.operator_name,
      code: row.operator_code,
    },
    raw: row,
  };
}

/**
 * Maps a GpsPingRow to a clean GpsLocationPoint DTO.
 */
export function mapGpsPingRowToPoint(row: GpsPingRow): GpsLocationPoint {
  return {
    latitude: parseFloat(String(row.latitude)),
    longitude: parseFloat(String(row.longitude)),
    speedKmh: row.speed_kmh !== null ? parseFloat(String(row.speed_kmh)) : null,
    headingDegrees: row.heading_degrees !== null ? parseFloat(String(row.heading_degrees)) : null,
    accuracyMeters: row.accuracy_meters !== null ? parseFloat(String(row.accuracy_meters)) : null,
    recordedAt: toIsoUtc(row.recorded_at) || String(row.recorded_at),
  };
}

/**
 * Retrieves passenger-visible trip records matching operating date and optional filters.
 * Only returns trips with approved operator, active bus, and active route belonging to the same operator.
 * Ad hoc trips (schedule_id = NULL) remain discoverable.
 * Supports directional source/destination filtering without row duplication.
 */
export async function findPassengerTrips(filters: FindPassengerTripsFilters): Promise<{
  trips: TripListItem[];
  rows: TripListRow[];
  total: number;
}> {
  const whereClauses: string[] = [
    't.trip_date = ?',
    "o.status = 'approved'",
    'b.is_active = 1',
    'r.is_active = 1',
  ];

  const baseParams: any[] = [filters.operatingDate];

  if (filters.routeId !== undefined) {
    whereClauses.push('t.route_id = ?');
    baseParams.push(filters.routeId);
  }

  if (filters.busId !== undefined) {
    whereClauses.push('t.bus_id = ?');
    baseParams.push(filters.busId);
  }

  if (filters.status !== undefined) {
    whereClauses.push('t.status = ?');
    baseParams.push(filters.status);
  }

  if (filters.source && filters.destination) {
    whereClauses.push(`EXISTS (
      SELECT 1
      FROM route_stops rs_from
      JOIN bus_stops bs_from ON rs_from.stop_id = bs_from.id AND bs_from.is_active = 1
      JOIN route_stops rs_to ON rs_to.route_id = rs_from.route_id
      JOIN bus_stops bs_to ON rs_to.stop_id = bs_to.id AND bs_to.is_active = 1
      WHERE rs_from.route_id = t.route_id
        AND rs_from.stop_order < rs_to.stop_order
        AND (bs_from.name LIKE ? ESCAPE '\\\\' OR bs_from.city LIKE ? ESCAPE '\\\\')
        AND (bs_to.name LIKE ? ESCAPE '\\\\' OR bs_to.city LIKE ? ESCAPE '\\\\')
    )`);
    const patternFrom = `%${escapeLike(filters.source)}%`;
    const patternTo = `%${escapeLike(filters.destination)}%`;
    baseParams.push(patternFrom, patternFrom, patternTo, patternTo);
  }

  const whereSql = whereClauses.join(' AND ');

  const dataQuery = `
    SELECT
      t.id AS trip_id,
      DATE_FORMAT(t.trip_date, '%Y-%m-%d') AS trip_date,
      t.status AS trip_status,
      t.scheduled_departure,
      t.actual_departure,
      t.scheduled_arrival,
      t.actual_arrival,
      t.delay_minutes,
      t.cancellation_reason,

      bs_curr.id AS current_stop_id,
      bs_curr.name AS current_stop_name,
      bs_curr.city AS current_stop_city,
      rs_curr.stop_order AS current_stop_order,

      r.id AS route_id,
      r.name AS route_name,
      r.code AS route_code,
      r.origin_city AS route_origin_city,
      r.destination_city AS route_destination_city,
      r.total_distance_km AS route_total_distance_km,
      r.estimated_duration_minutes AS route_estimated_duration_minutes,

      b.id AS bus_id,
      b.registration_number AS bus_registration_number,
      b.bus_type,
      b.manufacturer AS bus_manufacturer,
      b.model AS bus_model,
      b.total_seats AS bus_total_seats,

      o.id AS operator_id,
      o.name AS operator_name,
      o.operator_code
    FROM trips t
    JOIN operators o ON t.operator_id = o.id
    JOIN buses b ON t.bus_id = b.id AND b.operator_id = t.operator_id
    JOIN routes r ON t.route_id = r.id AND r.operator_id = t.operator_id
    LEFT JOIN route_stops rs_curr ON rs_curr.route_id = t.route_id AND rs_curr.stop_id = t.current_stop_id
    LEFT JOIN bus_stops bs_curr ON bs_curr.id = rs_curr.stop_id AND bs_curr.is_active = 1
    WHERE ${whereSql}
    ORDER BY t.scheduled_departure ASC, t.id ASC
    LIMIT ? OFFSET ?;
  `;

  const countQuery = `
    SELECT COUNT(*) AS total
    FROM trips t
    JOIN operators o ON t.operator_id = o.id
    JOIN buses b ON t.bus_id = b.id AND b.operator_id = t.operator_id
    JOIN routes r ON t.route_id = r.id AND r.operator_id = t.operator_id
    WHERE ${whereSql};
  `;

  const offset = (filters.page - 1) * filters.limit;
  const dataParams = [...baseParams, filters.limit, offset];
  const countParams = [...baseParams];

  const [dataRows] = await db.query<TripListRow[]>(dataQuery, dataParams);
  const [countRows] = await db.query<RowDataPacket[]>(countQuery, countParams);

  const total = Number(countRows[0]?.total || 0);
  const trips = dataRows.map(mapTripListRowToItem);

  return {
    trips,
    rows: dataRows,
    total,
  };
}

/**
 * Retrieves trip details and public entity context for live tracking.
 * Returns null if the trip does not exist or fails public eligibility (inactive bus/route, unapproved operator).
 * Validates current stop route membership and active status.
 */
export async function findPassengerTripTrackingById(
  tripId: number
): Promise<TripTrackingContext | null> {
  const query = `
    SELECT
      t.id AS trip_id,
      DATE_FORMAT(t.trip_date, '%Y-%m-%d') AS trip_date,
      t.status AS trip_status,
      t.scheduled_departure,
      t.actual_departure,
      t.scheduled_arrival,
      t.actual_arrival,
      t.delay_minutes,
      t.cancellation_reason,

      bs_curr.id AS current_stop_id,
      bs_curr.name AS current_stop_name,
      bs_curr.city AS current_stop_city,
      rs_curr.stop_order AS current_stop_order,

      r.id AS route_id,
      r.name AS route_name,
      r.code AS route_code,
      r.origin_city AS route_origin_city,
      r.destination_city AS route_destination_city,
      r.total_distance_km AS route_total_distance_km,
      r.estimated_duration_minutes AS route_estimated_duration_minutes,

      b.id AS bus_id,
      b.registration_number AS bus_registration_number,
      b.bus_type,
      b.manufacturer AS bus_manufacturer,
      b.model AS bus_model,
      b.total_seats AS bus_total_seats,

      o.id AS operator_id,
      o.name AS operator_name,
      o.operator_code
    FROM trips t
    JOIN operators o ON t.operator_id = o.id
    JOIN buses b ON t.bus_id = b.id AND b.operator_id = t.operator_id
    JOIN routes r ON t.route_id = r.id AND r.operator_id = t.operator_id
    LEFT JOIN route_stops rs_curr ON rs_curr.route_id = t.route_id AND rs_curr.stop_id = t.current_stop_id
    LEFT JOIN bus_stops bs_curr ON bs_curr.id = rs_curr.stop_id AND bs_curr.is_active = 1
    WHERE t.id = ?
      AND o.status = 'approved'
      AND b.is_active = 1
      AND r.is_active = 1
    LIMIT 1;
  `;

  const [rows] = await db.query<TripTrackingRow[]>(query, [tripId]);
  if (rows.length === 0) {
    return null;
  }
  return mapTripTrackingRowToContext(rows[0]);
}

/**
 * Retrieves the latest trusted GPS location ping for a trip recorded at or before the cutoff timestamp.
 * Uses index idx_gps_trip_recorded (trip_id, recorded_at DESC).
 * The cutoffUtc parameter is computed by the application server (nowUtc + 5s tolerance).
 */
export async function findLatestTrustedGpsPing(
  tripId: number,
  cutoffUtc: string | Date
): Promise<GpsPingRow | null> {
  const query = `
    SELECT latitude, longitude, speed_kmh, heading_degrees, accuracy_meters, recorded_at
    FROM gps_locations
    WHERE trip_id = ?
      AND recorded_at <= ?
    ORDER BY recorded_at DESC
    LIMIT 1;
  `;

  const [rows] = await db.query<GpsPingRow[]>(query, [tripId, cutoffUtc]);
  return rows.length > 0 ? rows[0] : null;
}


