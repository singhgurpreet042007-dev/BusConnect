import { db } from '../config/database';
import { PassengerService } from '../services/passenger.service';
import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getIndiaOperatingDate } from '../utils/date.util';
import {
  TripListingData,
  TripLiveTrackingData,
} from '../types/passenger.types';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`  ✔ PASS: ${message}`);
  } else {
    failed++;
    console.error(`  ✘ FAIL: ${message}`);
  }
}

async function run() {
  console.log('================================================================');
  console.log('BusConnect Stage 3 – Step 5.4: Passenger Trip Service Tests');
  console.log('================================================================\n');

  const runId = Date.now();
  const testDate = '2026-12-01'; // A fixed future date for deterministic testing

  // Track fixture IDs for cleanup
  const createdOperatorIds: number[] = [];
  const createdBusIds: number[] = [];
  const createdRouteIds: number[] = [];
  const createdStopIds: number[] = [];
  const createdRouteStopIds: number[] = [];
  const createdTripIds: number[] = [];
  const createdGpsIds: number[] = [];

  try {
    console.log('--- 0. Setup Isolated Test Fixtures ---');

    // Approved Operator
    const [op1Res] = await db.query<ResultSetHeader>(
      `INSERT INTO operators (name, contact_email, contact_phone, registration_number, operator_code, status)
       VALUES (?, ?, ?, ?, ?, 'approved')`,
      [
        `SvcOp1_${runId}`,
        `svcop1_${runId}@test.com`,
        `9901${runId.toString().slice(-6)}`,
        `REG-SVC1-${runId}`,
        `SVC1_${runId.toString().slice(-6)}`,
      ]
    );
    const opId = op1Res.insertId;
    createdOperatorIds.push(opId);

    // Pending Operator
    const [opPendRes] = await db.query<ResultSetHeader>(
      `INSERT INTO operators (name, contact_email, contact_phone, registration_number, operator_code, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [
        `SvcOpPend_${runId}`,
        `svcopend_${runId}@test.com`,
        `9902${runId.toString().slice(-6)}`,
        `REG-SVCP-${runId}`,
        `SVCP_${runId.toString().slice(-6)}`,
      ]
    );
    const opPendId = opPendRes.insertId;
    createdOperatorIds.push(opPendId);

    // Active Bus
    const [bus1Res] = await db.query<ResultSetHeader>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Volvo AC', 'Volvo', '9600', 40, 1)`,
      [opId, `HP-SVC-1-${runId.toString().slice(-8)}`]
    );
    const busId = bus1Res.insertId;
    createdBusIds.push(busId);

    // Inactive Bus
    const [busInacRes] = await db.query<ResultSetHeader>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Standard', 'Tata', 'Starbus', 32, 0)`,
      [opId, `HP-SVC-IN-${runId.toString().slice(-8)}`]
    );
    const busInactiveId = busInacRes.insertId;
    createdBusIds.push(busInactiveId);

    // Active Route
    const [route1Res] = await db.query<ResultSetHeader>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, 'Kangra', 'Shimla', 220.0, 360, 1)`,
      [opId, `SvcRoute1_${runId}`, `SR1_${runId.toString().slice(-6)}`]
    );
    const routeId = route1Res.insertId;
    createdRouteIds.push(routeId);

    // Inactive Route
    const [routeInacRes] = await db.query<ResultSetHeader>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, 'Mandi', 'Shimla', 100.0, 180, 0)`,
      [opId, `SvcRouteInac_${runId}`, `SRI_${runId.toString().slice(-6)}`]
    );
    const routeInactiveId = routeInacRes.insertId;
    createdRouteIds.push(routeInactiveId);

    // Bus Stops
    const [s1Res] = await db.query<ResultSetHeader>(
      `INSERT INTO bus_stops (name, city, latitude, longitude, is_active) VALUES (?, 'Kangra', 32.0998, 76.2691, 1)`,
      [`SvcStopKangra_${runId}`]
    );
    const stopKangraId = s1Res.insertId;
    createdStopIds.push(stopKangraId);

    const [s2Res] = await db.query<ResultSetHeader>(
      `INSERT INTO bus_stops (name, city, latitude, longitude, is_active) VALUES (?, 'Dharamshala', 32.2190, 76.3234, 1)`,
      [`SvcStopDharm_${runId}`]
    );
    const stopDharmId = s2Res.insertId;
    createdStopIds.push(stopDharmId);

    const [s3Res] = await db.query<ResultSetHeader>(
      `INSERT INTO bus_stops (name, city, latitude, longitude, is_active) VALUES (?, 'Shimla', 31.1048, 77.1734, 1)`,
      [`SvcStopShimla_${runId}`]
    );
    const stopShimlaId = s3Res.insertId;
    createdStopIds.push(stopShimlaId);

    // Route Stops
    const [rs1] = await db.query<ResultSetHeader>(
      `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
       VALUES (?, ?, 1, 0.0, 0)`,
      [routeId, stopKangraId]
    );
    createdRouteStopIds.push(rs1.insertId);

    const [rs2] = await db.query<ResultSetHeader>(
      `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
       VALUES (?, ?, 2, 25.0, 45)`,
      [routeId, stopDharmId]
    );
    createdRouteStopIds.push(rs2.insertId);

    const [rs3] = await db.query<ResultSetHeader>(
      `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
       VALUES (?, ?, 3, 220.0, 360)`,
      [routeId, stopShimlaId]
    );
    createdRouteStopIds.push(rs3.insertId);

    // Trips on testDate
    // Trip 1: in_progress, current_stop valid
    const [t1Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, actual_departure, scheduled_arrival, current_stop_id, delay_minutes)
       VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 07:30:00', '2026-12-01 07:35:00', '2026-12-01 13:30:00', ?, 5)`,
      [opId, routeId, busId, testDate, stopDharmId]
    );
    const tripInProgressId = t1Res.insertId;
    createdTripIds.push(tripInProgressId);

    // Trip 2: scheduled
    const [t2Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival)
       VALUES (?, ?, ?, ?, 'scheduled', '2026-12-01 09:00:00', '2026-12-01 15:00:00')`,
      [opId, routeId, busId, testDate]
    );
    const tripScheduledId = t2Res.insertId;
    createdTripIds.push(tripScheduledId);

    // Trip 3: completed
    const [t3Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, actual_departure, scheduled_arrival, actual_arrival)
       VALUES (?, ?, ?, ?, 'completed', '2026-12-01 05:00:00', '2026-12-01 05:00:00', '2026-12-01 11:00:00', '2026-12-01 11:10:00')`,
      [opId, routeId, busId, testDate]
    );
    const tripCompletedId = t3Res.insertId;
    createdTripIds.push(tripCompletedId);

    // Trip 4: cancelled
    const [t4Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival, cancellation_reason)
       VALUES (?, ?, ?, ?, 'cancelled', '2026-12-01 14:00:00', '2026-12-01 20:00:00', 'Weather conditions')`,
      [opId, routeId, busId, testDate]
    );
    const tripCancelledId = t4Res.insertId;
    createdTripIds.push(tripCancelledId);

    // Trip 5: in_progress on inactive bus (ineligible)
    const [t5Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival)
       VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 10:00:00', '2026-12-01 16:00:00')`,
      [opId, routeId, busInactiveId, testDate]
    );
    const tripInactiveBusId = t5Res.insertId;
    createdTripIds.push(tripInactiveBusId);

    // Trip 6: in_progress on inactive route (ineligible)
    const [t6Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival)
       VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 10:00:00', '2026-12-01 16:00:00')`,
      [opId, routeInactiveId, busId, testDate]
    );
    const tripInactiveRouteId = t6Res.insertId;
    createdTripIds.push(tripInactiveRouteId);

    // Trip 7: in_progress, NO GPS pings (UNAVAILABLE)
    const [t7Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, actual_departure, scheduled_arrival)
       VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 11:00:00', '2026-12-01 11:00:00', '2026-12-01 17:00:00')`,
      [opId, routeId, busId, testDate]
    );
    const tripNoGpsId = t7Res.insertId;
    createdTripIds.push(tripNoGpsId);

    // GPS Pings for tripInProgressId
    // We'll test with a fixed "now" of 2026-12-01T08:00:00.000Z

    // Ping A: recorded_at = 08:00:00 (age = 0s → LIVE)
    const [gpsA] = await db.query<ResultSetHeader>(
      `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, heading_degrees, accuracy_meters, recorded_at)
       VALUES (?, 32.11, 76.28, 45.0, 120.0, 5.0, '2026-12-01 08:00:00.000000')`,
      [tripInProgressId]
    );
    createdGpsIds.push(gpsA.insertId);

    // Ping B: recorded_at = 07:58:00 (age = 120s → exactly LIVE threshold)
    const [gpsB] = await db.query<ResultSetHeader>(
      `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, heading_degrees, accuracy_meters, recorded_at)
       VALUES (?, 32.10, 76.27, 40.0, 110.0, 6.0, '2026-12-01 07:58:00.000000')`,
      [tripInProgressId]
    );
    createdGpsIds.push(gpsB.insertId);

    // Ping C: recorded_at = 07:57:59 (age = 121s → OFFLINE)
    const [gpsC] = await db.query<ResultSetHeader>(
      `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, heading_degrees, accuracy_meters, recorded_at)
       VALUES (?, 32.09, 76.26, 35.0, 100.0, 7.0, '2026-12-01 07:57:59.000000')`,
      [tripInProgressId]
    );
    createdGpsIds.push(gpsC.insertId);

    // Ping D: recorded_at = 08:00:03 (3s in future → within 5s tolerance, age clamped to 0)
    const [gpsD] = await db.query<ResultSetHeader>(
      `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, heading_degrees, accuracy_meters, recorded_at)
       VALUES (?, 32.12, 76.29, 50.0, 125.0, 4.0, '2026-12-01 08:00:03.000000')`,
      [tripInProgressId]
    );
    createdGpsIds.push(gpsD.insertId);

    // Ping E: recorded_at = 08:00:30 (30s in future → exceeds tolerance, must NEVER be selected)
    const [gpsE] = await db.query<ResultSetHeader>(
      `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, heading_degrees, accuracy_meters, recorded_at)
       VALUES (?, 88.88, 76.29, 99.0, 0.0, 0.0, '2026-12-01 08:00:30.000000')`,
      [tripInProgressId]
    );
    createdGpsIds.push(gpsE.insertId);

    console.log(`[SETUP] Fixtures initialized for runId ${runId}.\n`);

    // =========================================================================
    // 1. Trip Listing: Default India Operating Date
    // =========================================================================
    console.log('--- 1. Trip Listing: Default India Operating Date ---');
    {
      const indiaDate = getIndiaOperatingDate();
      const res: TripListingData = await PassengerService.getTrips({});
      assert(
        res.operatingContext.operatingDate === indiaDate.operatingDate,
        'Default operatingDate matches India operating date'
      );
      assert(
        res.operatingContext.dayOfWeek === indiaDate.dayOfWeek,
        'Default dayOfWeek matches India weekday'
      );
      assert(res.filters.date === indiaDate.operatingDate, 'filters.date echoes resolved date');
      assert(res.pagination.page === 1, 'Default page is 1');
      assert(res.pagination.limit === 10, 'Default limit is 10');
      assert(Array.isArray(res.trips), 'trips is an array');
    }

    // =========================================================================
    // 2. Trip Listing: Explicit Date Preservation
    // =========================================================================
    console.log('\n--- 2. Trip Listing: Explicit Date Preservation ---');
    {
      const res = await PassengerService.getTrips({ date: testDate });
      assert(res.operatingContext.operatingDate === testDate, 'Explicit date is preserved');
      assert(res.filters.date === testDate, 'filters.date echoes explicit date');

      const tripIds = res.trips.map((t) => t.id);
      assert(tripIds.includes(tripInProgressId), 'Contains in_progress trip');
      assert(tripIds.includes(tripScheduledId), 'Contains scheduled trip');
      assert(tripIds.includes(tripCompletedId), 'Contains completed trip');
      assert(tripIds.includes(tripCancelledId), 'Contains cancelled trip');
      assert(!tripIds.includes(tripInactiveBusId), 'Excludes inactive bus trip');
      assert(!tripIds.includes(tripInactiveRouteId), 'Excludes inactive route trip');
    }

    // =========================================================================
    // 3. Trip Listing: Filters Forwarding
    // =========================================================================
    console.log('\n--- 3. Trip Listing: Filters Forwarding ---');
    {
      const statusRes = await PassengerService.getTrips({ date: testDate, status: 'scheduled' });
      assert(
        statusRes.trips.every((t) => t.status === 'scheduled'),
        'Status filter: all trips are scheduled'
      );
      assert(statusRes.filters.status === 'scheduled', 'filters.status echoes "scheduled"');

      const routeRes = await PassengerService.getTrips({ date: testDate, routeId: String(routeId) });
      assert(
        routeRes.trips.every((t) => t.route.id === routeId),
        'routeId filter: all trips match routeId'
      );
      assert(routeRes.filters.routeId === routeId, 'filters.routeId echoes correct value');

      const busRes = await PassengerService.getTrips({ date: testDate, busId: String(busId) });
      assert(
        busRes.trips.every((t) => t.bus.id === busId),
        'busId filter: all trips match busId'
      );
      assert(busRes.filters.busId === busId, 'filters.busId echoes correct value');

      // Source/destination forwarding
      const srcDestRes = await PassengerService.getTrips({
        date: testDate,
        source: 'Kangra',
        destination: 'Shimla',
      });
      assert(srcDestRes.filters.source === 'Kangra', 'filters.source echoes "Kangra"');
      assert(srcDestRes.filters.destination === 'Shimla', 'filters.destination echoes "Shimla"');
    }

    // =========================================================================
    // 4. Trip Listing: Pagination Forwarding
    // =========================================================================
    console.log('\n--- 4. Trip Listing: Pagination Forwarding ---');
    {
      const p1 = await PassengerService.getTrips({ date: testDate, page: '1', limit: '2' });
      assert(p1.pagination.page === 1, 'Page 1 echoed');
      assert(p1.pagination.limit === 2, 'Limit 2 echoed');
      assert(p1.trips.length <= 2, 'Page 1 has at most 2 trips');
      assert(p1.pagination.total >= 4, 'Total includes all eligible trips');
      assert(
        p1.pagination.totalPages === Math.ceil(p1.pagination.total / 2),
        'totalPages correctly computed'
      );
    }

    // =========================================================================
    // 5. Trip Listing: Validation Error
    // =========================================================================
    console.log('\n--- 5. Trip Listing: Validation Error ---');
    {
      let errorCaught = false;
      try {
        await PassengerService.getTrips({ date: '2026-02-31' });
      } catch (err: any) {
        errorCaught = true;
        assert(err.statusCode === 400, 'Invalid date throws 400');
      }
      assert(errorCaught, 'Validation error was thrown');
    }

    // =========================================================================
    // 6. Live Tracking: Scheduled → NOT_STARTED
    // =========================================================================
    console.log('\n--- 6. Live Tracking: Scheduled → NOT_STARTED ---');
    {
      const res: TripLiveTrackingData = await PassengerService.getTripLiveTracking(
        String(tripScheduledId)
      );
      assert(res.tracking.trackingStatus === 'NOT_STARTED', 'Scheduled trip → NOT_STARTED');
      assert(res.tracking.isLive === false, 'NOT_STARTED: isLive is false');
      assert(res.tracking.lastPingAgeSeconds === null, 'NOT_STARTED: lastPingAgeSeconds is null');
      assert(res.tracking.location === null, 'NOT_STARTED: location is null');
      assert(res.trip.id === tripScheduledId, 'Trip ID matches');
      assert(res.route.id === routeId, 'Route ID matches');
      assert(res.bus.id === busId, 'Bus ID matches');
      assert(res.operator.id === opId, 'Operator ID matches');
    }

    // =========================================================================
    // 7. Live Tracking: Completed → COMPLETED
    // =========================================================================
    console.log('\n--- 7. Live Tracking: Completed → COMPLETED ---');
    {
      const res = await PassengerService.getTripLiveTracking(String(tripCompletedId));
      assert(res.tracking.trackingStatus === 'COMPLETED', 'Completed trip → COMPLETED');
      assert(res.tracking.isLive === false, 'COMPLETED: isLive is false');
      assert(res.tracking.lastPingAgeSeconds === null, 'COMPLETED: lastPingAgeSeconds is null');
      assert(res.tracking.location === null, 'COMPLETED: location is null');
    }

    // =========================================================================
    // 8. Live Tracking: Cancelled → CANCELLED
    // =========================================================================
    console.log('\n--- 8. Live Tracking: Cancelled → CANCELLED ---');
    {
      const res = await PassengerService.getTripLiveTracking(String(tripCancelledId));
      assert(res.tracking.trackingStatus === 'CANCELLED', 'Cancelled trip → CANCELLED');
      assert(res.tracking.isLive === false, 'CANCELLED: isLive is false');
      assert(res.tracking.lastPingAgeSeconds === null, 'CANCELLED: lastPingAgeSeconds is null');
      assert(res.tracking.location === null, 'CANCELLED: location is null');
      assert(
        res.trip.cancellationReason === 'Weather conditions',
        'Cancellation reason preserved'
      );
    }

    // =========================================================================
    // 9. Live Tracking: In-Progress with No GPS → UNAVAILABLE
    // =========================================================================
    console.log('\n--- 9. Live Tracking: In-Progress No GPS → UNAVAILABLE ---');
    {
      // tripNoGpsId has no GPS pings at all
      const now = new Date('2026-12-01T12:00:00.000Z');
      const res = await PassengerService.getTripLiveTracking(String(tripNoGpsId), now);
      assert(res.tracking.trackingStatus === 'UNAVAILABLE', 'No GPS → UNAVAILABLE');
      assert(res.tracking.isLive === false, 'UNAVAILABLE: isLive is false');
      assert(res.tracking.lastPingAgeSeconds === null, 'UNAVAILABLE: lastPingAgeSeconds is null');
      assert(res.tracking.location === null, 'UNAVAILABLE: location is null');
    }

    // =========================================================================
    // 10. Live Tracking: GPS age 0 seconds → LIVE
    // =========================================================================
    console.log('\n--- 10. Live Tracking: GPS age 0s → LIVE ---');
    {
      // now = 08:00:00, Ping A recorded_at = 08:00:00 → age = 0s
      const now = new Date('2026-12-01T08:00:00.000Z');
      const res = await PassengerService.getTripLiveTracking(String(tripInProgressId), now);
      // With cutoff = 08:00:05, pings A (08:00:00) and D (08:00:03) are within cutoff.
      // Latest trusted = D at 08:00:03 (3s in future, age clamped to 0)
      assert(res.tracking.trackingStatus === 'LIVE', 'Age 0s (future-clamped) → LIVE');
      assert(res.tracking.isLive === true, 'LIVE: isLive is true');
      assert(res.tracking.lastPingAgeSeconds === 0, 'Age clamped to 0 for 3s future ping');
      assert(res.tracking.location !== null, 'LIVE: location is not null');
      assert(res.tracking.location!.latitude === 32.12, 'Location is Ping D (32.12)');
      assert(res.tracking.location!.longitude === 76.29, 'Location is Ping D (76.29)');
      assert(res.tracking.location!.speedKmh === 50.0, 'Speed from Ping D');
      assert(
        Boolean(res.tracking.location!.recordedAt.endsWith('Z')),
        'recordedAt is ISO UTC'
      );
    }

    // =========================================================================
    // 11. Live Tracking: GPS Freshness Boundaries (120,000ms / 120,001ms / 120,500ms)
    // =========================================================================
    console.log('\n--- 11. Live Tracking: GPS Freshness Boundaries (120,000ms / 120,001ms / 120,500ms) ---');
    {
      // Create a trip specifically for boundary testing
      const [tExact] = await db.query<ResultSetHeader>(
        `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, actual_departure, scheduled_arrival)
         VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 06:00:00', '2026-12-01 06:00:00', '2026-12-01 12:00:00')`,
        [opId, routeId, busId, testDate]
      );
      const tripExact120Id = tExact.insertId;
      createdTripIds.push(tripExact120Id);

      // Single ping at 07:58:00.000000 exactly
      const [gpsExact] = await db.query<ResultSetHeader>(
        `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, recorded_at)
         VALUES (?, 32.20, 76.35, 55.0, '2026-12-01 07:58:00.000000')`,
        [tripExact120Id]
      );
      createdGpsIds.push(gpsExact.insertId);

      // 11a: now = 08:00:00.000Z, age = exactly 120,000 ms → LIVE
      const now120000 = new Date('2026-12-01T08:00:00.000Z');
      const res120000 = await PassengerService.getTripLiveTracking(String(tripExact120Id), now120000);
      assert(res120000.tracking.trackingStatus === 'LIVE', 'Exactly 120,000ms → LIVE');
      assert(res120000.tracking.isLive === true, 'LIVE at boundary (120,000ms)');
      assert(res120000.tracking.lastPingAgeSeconds === 120, 'Age is exactly 120 seconds');
      assert(res120000.tracking.location !== null, 'Location present for LIVE');
      assert(res120000.tracking.location!.latitude === 32.2, 'Correct latitude');

      // 11b: now = 08:00:00.001Z, age = exactly 120,001 ms → OFFLINE
      const now120001 = new Date('2026-12-01T08:00:00.001Z');
      const res120001 = await PassengerService.getTripLiveTracking(String(tripExact120Id), now120001);
      assert(res120001.tracking.trackingStatus === 'OFFLINE', '120,001ms → OFFLINE');
      assert(res120001.tracking.isLive === false, 'OFFLINE at 120,001ms');
      assert(res120001.tracking.lastPingAgeSeconds === 120, 'Age floored to 120 seconds (contract preserved)');
      assert(res120001.tracking.location !== null, 'OFFLINE still has location');

      // 11c: now = 08:00:00.500Z, age = exactly 120,500 ms → OFFLINE
      const now120500 = new Date('2026-12-01T08:00:00.500Z');
      const res120500 = await PassengerService.getTripLiveTracking(String(tripExact120Id), now120500);
      assert(res120500.tracking.trackingStatus === 'OFFLINE', '120,500ms → OFFLINE');
      assert(res120500.tracking.isLive === false, 'OFFLINE at 120,500ms');
      assert(res120500.tracking.lastPingAgeSeconds === 120, 'Age floored to 120 seconds (contract preserved)');
      assert(res120500.tracking.location !== null, 'OFFLINE still has location');
    }

    // =========================================================================
    // 12. Live Tracking: GPS age > 120s → OFFLINE
    // =========================================================================
    console.log('\n--- 12. Live Tracking: GPS age > 120s → OFFLINE ---');
    {
      // Create a trip with a single old ping
      const [tOffline] = await db.query<ResultSetHeader>(
        `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, actual_departure, scheduled_arrival)
         VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 06:00:00', '2026-12-01 06:00:00', '2026-12-01 12:00:00')`,
        [opId, routeId, busId, testDate]
      );
      const tripOfflineId = tOffline.insertId;
      createdTripIds.push(tripOfflineId);

      // Ping at 07:57:59, now = 08:00:00, age = 121s
      const [gpsOff] = await db.query<ResultSetHeader>(
        `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, recorded_at)
         VALUES (?, 32.08, 76.25, 30.0, '2026-12-01 07:57:59.000000')`,
        [tripOfflineId]
      );
      createdGpsIds.push(gpsOff.insertId);

      const now = new Date('2026-12-01T08:00:00.000Z');
      const res = await PassengerService.getTripLiveTracking(String(tripOfflineId), now);
      assert(res.tracking.trackingStatus === 'OFFLINE', 'Age 121s → OFFLINE');
      assert(res.tracking.isLive === false, 'OFFLINE: isLive is false');
      assert(res.tracking.lastPingAgeSeconds === 121, 'Age is 121');
      assert(res.tracking.location !== null, 'OFFLINE still has last known location');
      assert(res.tracking.location!.latitude === 32.08, 'Correct last known latitude');
    }

    // =========================================================================
    // 13. Live Tracking: Future Ping 0–5s → LIVE with Age Clamped to 0
    // =========================================================================
    console.log('\n--- 13. Future Ping 0–5s → LIVE (age clamped to 0) ---');
    {
      // Create trip with a ping 4s in future
      const [tFuture] = await db.query<ResultSetHeader>(
        `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, actual_departure, scheduled_arrival)
         VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 06:00:00', '2026-12-01 06:00:00', '2026-12-01 12:00:00')`,
        [opId, routeId, busId, testDate]
      );
      const tripFuture5Id = tFuture.insertId;
      createdTripIds.push(tripFuture5Id);

      // Ping at 08:00:04 (4s in future of now = 08:00:00)
      const [gpsFuture] = await db.query<ResultSetHeader>(
        `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, recorded_at)
         VALUES (?, 32.15, 76.32, 48.0, '2026-12-01 08:00:04.000000')`,
        [tripFuture5Id]
      );
      createdGpsIds.push(gpsFuture.insertId);

      const now = new Date('2026-12-01T08:00:00.000Z');
      const res = await PassengerService.getTripLiveTracking(String(tripFuture5Id), now);
      assert(res.tracking.trackingStatus === 'LIVE', 'Future 4s → LIVE');
      assert(res.tracking.lastPingAgeSeconds === 0, 'Future within 5s → age clamped to 0');
      assert(res.tracking.location !== null, 'Location present');
      assert(res.tracking.location!.latitude === 32.15, 'Correct future-tolerance latitude');

      // 13b: Exactly 5 seconds in future (08:00:05.000000 with now = 08:00:00.000Z)
      const [tExact5] = await db.query<ResultSetHeader>(
        `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, actual_departure, scheduled_arrival)
         VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 06:00:00', '2026-12-01 06:00:00', '2026-12-01 12:00:00')`,
        [opId, routeId, busId, testDate]
      );
      const tripExact5Id = tExact5.insertId;
      createdTripIds.push(tripExact5Id);

      const [gpsExact5] = await db.query<ResultSetHeader>(
        `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, recorded_at)
         VALUES (?, 32.18, 76.34, 49.0, '2026-12-01 08:00:05.000000')`,
        [tripExact5Id]
      );
      createdGpsIds.push(gpsExact5.insertId);

      const resExact5 = await PassengerService.getTripLiveTracking(String(tripExact5Id), now);
      assert(resExact5.tracking.trackingStatus === 'LIVE', 'Exactly 5s future → LIVE');
      assert(resExact5.tracking.isLive === true, 'LIVE at future 5s boundary');
      assert(resExact5.tracking.lastPingAgeSeconds === 0, 'Exactly 5s future → age clamped to 0');
      assert(resExact5.tracking.location !== null, 'Location present for exactly 5s future');
      assert(resExact5.tracking.location!.latitude === 32.18, 'Correct latitude for 5s future');
    }

    // =========================================================================
    // 14. Live Tracking: Future Ping > 5s → Filtered Out, Fallback
    // =========================================================================
    console.log('\n--- 14. Future Ping > 5s → Filtered Out ---');
    {
      // 14a: Create trip with ONLY a rogue future ping (30s ahead)
      const [tRogue] = await db.query<ResultSetHeader>(
        `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, actual_departure, scheduled_arrival)
         VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 06:00:00', '2026-12-01 06:00:00', '2026-12-01 12:00:00')`,
        [opId, routeId, busId, testDate]
      );
      const tripRogueOnlyId = tRogue.insertId;
      createdTripIds.push(tripRogueOnlyId);

      // Only ping: 30s in the future
      const [gpsRogue] = await db.query<ResultSetHeader>(
        `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, recorded_at)
         VALUES (?, 88.88, 76.29, 99.0, '2026-12-01 08:00:30.000000')`,
        [tripRogueOnlyId]
      );
      createdGpsIds.push(gpsRogue.insertId);

      const now = new Date('2026-12-01T08:00:00.000Z');
      const res = await PassengerService.getTripLiveTracking(String(tripRogueOnlyId), now);
      assert(res.tracking.trackingStatus === 'UNAVAILABLE', 'Only rogue future ping (30s) → UNAVAILABLE');
      assert(res.tracking.isLive === false, 'Not LIVE');
      assert(res.tracking.location === null, 'No location exposed');
      assert(res.tracking.lastPingAgeSeconds === null, 'No ping age');

      // 14b: Boundary test: ping 5,001 ms in the future (08:00:05.001000)
      const [tBoundaryFuture] = await db.query<ResultSetHeader>(
        `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, actual_departure, scheduled_arrival)
         VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 06:00:00', '2026-12-01 06:00:00', '2026-12-01 12:00:00')`,
        [opId, routeId, busId, testDate]
      );
      const tripBoundaryFutureId = tBoundaryFuture.insertId;
      createdTripIds.push(tripBoundaryFutureId);

      const [gpsBoundaryFuture] = await db.query<ResultSetHeader>(
        `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, recorded_at)
         VALUES (?, 32.19, 76.33, 45.0, '2026-12-01 08:00:05.001000')`,
        [tripBoundaryFutureId]
      );
      createdGpsIds.push(gpsBoundaryFuture.insertId);

      const resBoundaryFuture = await PassengerService.getTripLiveTracking(String(tripBoundaryFutureId), now);
      assert(resBoundaryFuture.tracking.trackingStatus === 'UNAVAILABLE', 'Future ping > 5s (5,001ms) → UNAVAILABLE');
      assert(resBoundaryFuture.tracking.isLive === false, 'Not LIVE for 5,001ms future ping');
      assert(resBoundaryFuture.tracking.location === null, 'Location null for 5,001ms future ping');
      assert(resBoundaryFuture.tracking.lastPingAgeSeconds === null, 'Ping age null for 5,001ms future ping');
    }

    // =========================================================================
    // 15. Live Tracking: Mixed Future Pings – Latest Trusted Selected
    // =========================================================================
    console.log('\n--- 15. Mixed Future Pings – Latest Trusted Selected ---');
    {
      // tripInProgressId has pings A(08:00:00), B(07:58:00), C(07:57:59), D(08:00:03), E(08:00:30)
      // now = 08:00:00, cutoff = 08:00:05
      // E (08:00:30) filtered out. Latest trusted = D (08:00:03), age clamped to 0
      const now = new Date('2026-12-01T08:00:00.000Z');
      const res = await PassengerService.getTripLiveTracking(String(tripInProgressId), now);
      assert(res.tracking.trackingStatus === 'LIVE', 'Mixed: latest trusted Ping D → LIVE');
      assert(
        res.tracking.location!.latitude !== 88.88,
        'Rogue ping E (88.88) is NEVER exposed'
      );
      assert(
        res.tracking.location!.latitude === 32.12,
        'Latest trusted is Ping D (32.12)'
      );
    }

    // =========================================================================
    // 16. Live Tracking: Missing/Ineligible Trip → 404
    // =========================================================================
    console.log('\n--- 16. Missing/Ineligible Trip → 404 ---');
    {
      // Non-existent trip
      let errorCaught = false;
      try {
        await PassengerService.getTripLiveTracking('999999999');
      } catch (err: any) {
        errorCaught = true;
        assert(err.statusCode === 404, 'Non-existent trip → 404');
        assert(err.message === 'Trip not found', 'Error message matches');
      }
      assert(errorCaught, '404 error thrown for non-existent trip');

      // Inactive bus trip
      errorCaught = false;
      try {
        await PassengerService.getTripLiveTracking(String(tripInactiveBusId));
      } catch (err: any) {
        errorCaught = true;
        assert(err.statusCode === 404, 'Inactive bus trip → 404');
      }
      assert(errorCaught, '404 error thrown for inactive bus trip');

      // Inactive route trip
      errorCaught = false;
      try {
        await PassengerService.getTripLiveTracking(String(tripInactiveRouteId));
      } catch (err: any) {
        errorCaught = true;
        assert(err.statusCode === 404, 'Inactive route trip → 404');
      }
      assert(errorCaught, '404 error thrown for inactive route trip');
    }

    // =========================================================================
    // 17. Live Tracking: Validation Error → 400
    // =========================================================================
    console.log('\n--- 17. Live Tracking: Validation Error → 400 ---');
    {
      let errorCaught = false;
      try {
        await PassengerService.getTripLiveTracking('abc');
      } catch (err: any) {
        errorCaught = true;
        assert(err.statusCode === 400, 'Invalid trip ID → 400');
      }
      assert(errorCaught, '400 error thrown for invalid ID');

      errorCaught = false;
      try {
        await PassengerService.getTripLiveTracking('0');
      } catch (err: any) {
        errorCaught = true;
        assert(err.statusCode === 400, 'Trip ID 0 → 400');
      }
      assert(errorCaught, '400 error thrown for trip ID 0');
    }

    // =========================================================================
    // 18. No Private Data in Response
    // =========================================================================
    console.log('\n--- 18. No Private Data in Response ---');
    {
      const now = new Date('2026-12-01T08:00:00.000Z');
      const res = await PassengerService.getTripLiveTracking(String(tripInProgressId), now);
      const json = JSON.stringify(res);
      assert(!json.includes('chassis_number'), 'No chassis_number exposed');
      assert(!json.includes('fitness_expiry'), 'No fitness_expiry exposed');
      assert(!json.includes('insurance_expiry'), 'No insurance_expiry exposed');
      assert(!json.includes('contact_phone'), 'No contact_phone exposed');
      assert(!json.includes('contact_email'), 'No contact_email exposed');
      assert(!json.includes('password_hash'), 'No password_hash exposed');
      assert(!json.includes('"eta"'), 'No ETA field');
      assert(!json.includes('"staff"'), 'No staff field');
      assert(!json.includes('"driver"'), 'No driver field');
      assert(!json.includes('"fare"'), 'No fare field');
      assert(!json.includes('"occupancy"'), 'No occupancy field');
    }

    // =========================================================================
    // 19. UTC Timestamp & Microsecond Preservation
    // =========================================================================
    console.log('\n--- 19. UTC Timestamp & Microsecond Preservation ---');
    {
      // Create a trip and GPS with microsecond precision
      const [tMicro] = await db.query<ResultSetHeader>(
        `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, actual_departure, scheduled_arrival)
         VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 06:00:00', '2026-12-01 06:00:00', '2026-12-01 12:00:00')`,
        [opId, routeId, busId, testDate]
      );
      const tripMicroId = tMicro.insertId;
      createdTripIds.push(tripMicroId);

      const [gpsMicro] = await db.query<ResultSetHeader>(
        `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, recorded_at)
         VALUES (?, 32.30, 76.40, 60.0, '2026-12-01 07:59:58.123456')`,
        [tripMicroId]
      );
      createdGpsIds.push(gpsMicro.insertId);

      const now = new Date('2026-12-01T08:00:00.000Z');
      const res = await PassengerService.getTripLiveTracking(String(tripMicroId), now);
      assert(res.tracking.trackingStatus === 'LIVE', 'Microsecond ping → LIVE');
      assert(
        res.tracking.location!.recordedAt.includes('07:59:58'),
        'recordedAt preserves time'
      );
      assert(
        Boolean(res.tracking.location!.recordedAt.endsWith('Z')),
        'recordedAt ends with Z'
      );
      assert(
        Boolean(res.trip.departure.scheduled.endsWith('Z')),
        'Scheduled departure ends with Z'
      );
    }

    // =========================================================================
    // 20. Non-Running Trips: No GPS Call Verification
    // =========================================================================
    console.log('\n--- 20. Non-Running Trips: No GPS Exposure ---');
    {
      // Add GPS pings to scheduledTrip — they must NEVER appear in the response
      const [gpsSched] = await db.query<ResultSetHeader>(
        `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, recorded_at)
         VALUES (?, 32.50, 76.50, 70.0, '2026-12-01 09:00:00.000000')`,
        [tripScheduledId]
      );
      createdGpsIds.push(gpsSched.insertId);

      const now = new Date('2026-12-01T09:00:01.000Z');
      const res = await PassengerService.getTripLiveTracking(String(tripScheduledId), now);
      assert(res.tracking.trackingStatus === 'NOT_STARTED', 'Scheduled with GPS → still NOT_STARTED');
      assert(res.tracking.location === null, 'No GPS location exposed for scheduled trip');
      assert(res.tracking.lastPingAgeSeconds === null, 'No ping age for scheduled trip');
    }

  } catch (error) {
    console.error('Test execution error:', error);
    failed++;
  } finally {
    console.log('\n--- [TEARDOWN] Cleaning up test fixtures ---');
    try {
      if (createdGpsIds.length > 0) {
        await db.query(`DELETE FROM gps_locations WHERE id IN (?)`, [createdGpsIds]);
      }
      if (createdTripIds.length > 0) {
        await db.query(`DELETE FROM trips WHERE id IN (?)`, [createdTripIds]);
      }
      if (createdRouteStopIds.length > 0) {
        await db.query(`DELETE FROM route_stops WHERE id IN (?)`, [createdRouteStopIds]);
      }
      if (createdStopIds.length > 0) {
        await db.query(`DELETE FROM bus_stops WHERE id IN (?)`, [createdStopIds]);
      }
      if (createdRouteIds.length > 0) {
        await db.query(`DELETE FROM routes WHERE id IN (?)`, [createdRouteIds]);
      }
      if (createdBusIds.length > 0) {
        await db.query(`DELETE FROM buses WHERE id IN (?)`, [createdBusIds]);
      }
      if (createdOperatorIds.length > 0) {
        await db.query(`DELETE FROM operators WHERE id IN (?)`, [createdOperatorIds]);
      }
      console.log('  ✔ All test fixtures cleaned up successfully.');
    } catch (cleanupErr) {
      console.error('Cleanup error:', cleanupErr);
    }
  }

  console.log(`\n========================================`);
  console.log(`Total Assertions: ${passed + failed}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`========================================`);

  if (failed > 0) {
    process.exit(1);
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
