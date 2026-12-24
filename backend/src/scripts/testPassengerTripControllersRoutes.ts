import http from 'http';
import jwt from 'jsonwebtoken';
import { ResultSetHeader } from 'mysql2/promise';
import app from '../app';
import { db } from '../config/database';
import { config } from '../config/env';
import { signAuthToken } from '../utils/jwt.util';
import { getIndiaOperatingDate } from '../utils/date.util';

/**
 * BusConnect – Stage 3 Step 5.5: Passenger Trip Controllers & Routes Test Suite
 * End-to-end HTTP verification of:
 * 1. GET /api/passenger/trips
 * 2. GET /api/passenger/trips/:id/live
 */

async function run() {
  console.log('================================================================');
  console.log('BusConnect Stage 3 – Step 5.5: Passenger Trip Controllers & Routes');
  console.log('================================================================\n');

  // Start HTTP server on an ephemeral port
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;
  console.log(`[SETUP] Test server listening on ${baseUrl}\n`);

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  ✔ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ✖ FAIL: ${testName} ${detail ? `(${detail})` : ''}`);
      failed++;
    }
  }

  // Tracking fixture IDs for guaranteed cleanup
  const createdGpsIds: number[] = [];
  const createdTripIds: number[] = [];
  const createdRouteStopIds: number[] = [];
  const createdStopIds: number[] = [];
  const createdRouteIds: number[] = [];
  const createdBusIds: number[] = [];
  const createdOperatorIds: number[] = [];
  const tempUserIds: number[] = [];

  const runId = Date.now();
  const testDate = '2026-12-01'; // Tuesday

  try {
    // -------------------------------------------------------------------------
    // 0. Setup Test Authentication & Fixtures
    // -------------------------------------------------------------------------
    console.log('--- 0. Setup Test Authentication & Fixtures ---');

    const [passengerRows] = await db.query<any[]>(
      "SELECT id, email, role, is_active FROM users WHERE role = 'passenger' AND is_active = 1 LIMIT 1"
    );
    const [staffRows] = await db.query<any[]>(
      "SELECT id, email, role, staff_title, operator_id, is_active FROM users WHERE role = 'staff' AND is_active = 1 LIMIT 1"
    );

    assert(passengerRows.length > 0, 'Active passenger user exists in database');
    assert(staffRows.length > 0, 'Active staff user exists in database');

    const passengerToken = signAuthToken({
      sub: passengerRows[0].id,
      email: passengerRows[0].email,
      role: 'passenger',
    });

    const staffToken = signAuthToken({
      sub: staffRows[0].id,
      email: staffRows[0].email,
      role: 'staff',
      staffTitle: staffRows[0].staff_title,
      operatorId: staffRows[0].operator_id,
    });

    // Admin user token
    const [adminRows] = await db.query<any[]>(
      "SELECT id, email, role, is_active FROM users WHERE role = 'admin' AND is_active = 1 LIMIT 1"
    );
    let adminToken: string;
    if (adminRows.length > 0) {
      adminToken = jwt.sign(
        { sub: adminRows[0].id, email: adminRows[0].email, role: 'admin' },
        config.auth.jwtSecret,
        { expiresIn: '1h' }
      );
    } else {
      const tempAdminEmail = `admin_trip_${runId}@example.com`;
      const [insertAdmin] = await db.query<ResultSetHeader>(
        `INSERT INTO users (name, email, phone, password_hash, role, is_active)
         VALUES ('Trip Admin', ?, '9800000088', 'dummyhash', 'admin', 1)`,
        [tempAdminEmail]
      );
      tempUserIds.push(insertAdmin.insertId);
      adminToken = jwt.sign(
        { sub: insertAdmin.insertId, email: tempAdminEmail, role: 'admin' },
        config.auth.jwtSecret,
        { expiresIn: '1h' }
      );
    }

    // Deactivated user token
    const tempDeactivatedEmail = `deactivated_trip_${runId}@example.com`;
    const [insertDeactivated] = await db.query<ResultSetHeader>(
      `INSERT INTO users (name, email, phone, password_hash, role, is_active)
       VALUES ('Deactivated User', ?, '9800000089', 'dummyhash', 'passenger', 0)`,
      [tempDeactivatedEmail]
    );
    tempUserIds.push(insertDeactivated.insertId);
    const deactivatedToken = signAuthToken({
      sub: insertDeactivated.insertId,
      email: tempDeactivatedEmail,
      role: 'passenger',
    });

    // 1. Approved Operator
    const [opRes] = await db.query<ResultSetHeader>(
      `INSERT INTO operators (name, contact_email, contact_phone, registration_number, operator_code, status, approved_at)
       VALUES (?, ?, '9811112222', ?, ?, 'approved', NOW())`,
      [
        `TripRoutes Op Approved ${runId}`,
        `op_trip_${runId}@example.com`,
        `REG-TR-${runId}`,
        `OP-TR-${runId}`,
      ]
    );
    const opId = opRes.insertId;
    createdOperatorIds.push(opId);

    // 2. Active Bus
    const [busRes] = await db.query<ResultSetHeader>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Super Deluxe', 'Tata', 'Starbus Ultra', 40, 1)`,
      [opId, `HP-TR-ACT-${runId}`]
    );
    const busId = busRes.insertId;
    createdBusIds.push(busId);

    // 3. Inactive Bus
    const [busInacRes] = await db.query<ResultSetHeader>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Semi-Deluxe', 'Ashok Leyland', 'Viking', 36, 0)`,
      [opId, `HP-TR-INAC-${runId}`]
    );
    const busInactiveId = busInacRes.insertId;
    createdBusIds.push(busInactiveId);

    // 4. Active Route
    const [rtRes] = await db.query<ResultSetHeader>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, 'Kangra', 'Shimla', 220.0, 360, 1)`,
      [opId, `Trip Route Active ${runId}`, `RT-TR-${runId}`]
    );
    const routeId = rtRes.insertId;
    createdRouteIds.push(routeId);

    // 5. Inactive Route
    const [rtInacRes] = await db.query<ResultSetHeader>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, 'Kangra', 'Shimla', 220.0, 360, 0)`,
      [opId, `Trip Route Inactive ${runId}`, `RT-INAC-${runId}`]
    );
    const routeInactiveId = rtInacRes.insertId;
    createdRouteIds.push(routeInactiveId);

    // 6. Bus Stops
    const [s1] = await db.query<ResultSetHeader>(
      `INSERT INTO bus_stops (name, city, latitude, longitude, is_active)
       VALUES (?, 'Kangra', 32.09, 76.26, 1)`,
      [`Kangra Bus Stand ${runId}`]
    );
    const stopKangraId = s1.insertId;
    createdStopIds.push(stopKangraId);

    const [s2] = await db.query<ResultSetHeader>(
      `INSERT INTO bus_stops (name, city, latitude, longitude, is_active)
       VALUES (?, 'Dharamshala', 32.21, 76.32, 1)`,
      [`Dharamshala Chowk ${runId}`]
    );
    const stopDharmId = s2.insertId;
    createdStopIds.push(stopDharmId);

    const [s3] = await db.query<ResultSetHeader>(
      `INSERT INTO bus_stops (name, city, latitude, longitude, is_active)
       VALUES (?, 'Shimla', 31.10, 77.17, 1)`,
      [`Shimla ISBT ${runId}`]
    );
    const stopShimlaId = s3.insertId;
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

    // Trips
    // Trip 1: in_progress with current stop
    const [t1] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, actual_departure, scheduled_arrival, current_stop_id, delay_minutes)
       VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 07:30:00', '2026-12-01 07:35:00', '2026-12-01 13:30:00', ?, 5)`,
      [opId, routeId, busId, testDate, stopDharmId]
    );
    const tripInProgressId = t1.insertId;
    createdTripIds.push(tripInProgressId);

    // Trip 2: scheduled
    const [t2] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival)
       VALUES (?, ?, ?, ?, 'scheduled', '2026-12-01 09:00:00', '2026-12-01 15:00:00')`,
      [opId, routeId, busId, testDate]
    );
    const tripScheduledId = t2.insertId;
    createdTripIds.push(tripScheduledId);

    // Trip 3: completed
    const [t3] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, actual_departure, scheduled_arrival, actual_arrival)
       VALUES (?, ?, ?, ?, 'completed', '2026-12-01 05:00:00', '2026-12-01 05:00:00', '2026-12-01 11:00:00', '2026-12-01 11:10:00')`,
      [opId, routeId, busId, testDate]
    );
    const tripCompletedId = t3.insertId;
    createdTripIds.push(tripCompletedId);

    // Trip 4: cancelled
    const [t4] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival, cancellation_reason)
       VALUES (?, ?, ?, ?, 'cancelled', '2026-12-01 14:00:00', '2026-12-01 20:00:00', 'Landslide on route')`,
      [opId, routeId, busId, testDate]
    );
    const tripCancelledId = t4.insertId;
    createdTripIds.push(tripCancelledId);

    // Trip 5: in_progress on inactive bus (ineligible)
    const [t5] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival)
       VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 10:00:00', '2026-12-01 16:00:00')`,
      [opId, routeId, busInactiveId, testDate]
    );
    const tripInactiveBusId = t5.insertId;
    createdTripIds.push(tripInactiveBusId);

    // Trip 6: in_progress on inactive route (ineligible)
    const [t6] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival)
       VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 10:00:00', '2026-12-01 16:00:00')`,
      [opId, routeInactiveId, busId, testDate]
    );
    const tripInactiveRouteId = t6.insertId;
    createdTripIds.push(tripInactiveRouteId);

    // Trip 7: in_progress with no GPS pings
    const [t7] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (operator_id, route_id, bus_id, trip_date, status, scheduled_departure, actual_departure, scheduled_arrival)
       VALUES (?, ?, ?, ?, 'in_progress', '2026-12-01 11:00:00', '2026-12-01 11:00:00', '2026-12-01 17:00:00')`,
      [opId, routeId, busId, testDate]
    );
    const tripNoGpsId = t7.insertId;
    createdTripIds.push(tripNoGpsId);

    // Live GPS Ping for Trip 1 (fresh ping recorded recently)
    // We'll use a dynamic timestamp that is fresh right now
    const nowUtcStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const [gps1] = await db.query<ResultSetHeader>(
      `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, heading_degrees, accuracy_meters, recorded_at)
       VALUES (?, 32.12, 76.29, 45.0, 115.0, 5.0, ?)`,
      [tripInProgressId, nowUtcStr]
    );
    createdGpsIds.push(gps1.insertId);

    console.log(`[SETUP] All fixtures initialized successfully for runId ${runId}.\n`);

    // =========================================================================
    // PART 1: Security & RBAC Enforcement on GET /api/passenger/trips
    // =========================================================================
    console.log('--- 1. Security & RBAC: GET /api/passenger/trips ---');
    {
      // 1.1 Unauthenticated request -> 401
      const resUnauth = await fetch(`${baseUrl}/api/passenger/trips`);
      const bodyUnauth = await resUnauth.json();
      assert(resUnauth.status === 401, 'Unauthenticated /trips returns HTTP 401');
      assert(bodyUnauth.status === 'error', 'Unauthenticated response status is "error"');

      // 1.2 Staff token -> 403 Forbidden
      const resStaff = await fetch(`${baseUrl}/api/passenger/trips`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const bodyStaff = await resStaff.json();
      assert(resStaff.status === 403, 'Staff token on /trips returns HTTP 403');
      assert(bodyStaff.status === 'error', 'Staff response status is "error"');

      // 1.3 Admin token -> 403 Forbidden
      const resAdmin = await fetch(`${baseUrl}/api/passenger/trips`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const bodyAdmin = await resAdmin.json();
      assert(resAdmin.status === 403, 'Admin token on /trips returns HTTP 403');
      assert(bodyAdmin.status === 'error', 'Admin response status is "error"');

      // 1.4 Deactivated user -> 403 Forbidden
      const resDeact = await fetch(`${baseUrl}/api/passenger/trips`, {
        headers: { Authorization: `Bearer ${deactivatedToken}` },
      });
      const bodyDeact = await resDeact.json();
      assert(resDeact.status === 403, 'Deactivated passenger on /trips returns HTTP 403');
      assert(bodyDeact.status === 'error', 'Deactivated response status is "error"');
    }

    // =========================================================================
    // PART 2: Security & RBAC Enforcement on GET /api/passenger/trips/:id/live
    // =========================================================================
    console.log('\n--- 2. Security & RBAC: GET /api/passenger/trips/:id/live ---');
    {
      const liveUrl = `${baseUrl}/api/passenger/trips/${tripInProgressId}/live`;

      // 2.1 Unauthenticated request -> 401
      const resUnauth = await fetch(liveUrl);
      const bodyUnauth = await resUnauth.json();
      assert(resUnauth.status === 401, 'Unauthenticated /live returns HTTP 401');
      assert(bodyUnauth.status === 'error', 'Unauthenticated response status is "error"');

      // 2.2 Staff token -> 403 Forbidden
      const resStaff = await fetch(liveUrl, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const bodyStaff = await resStaff.json();
      assert(resStaff.status === 403, 'Staff token on /live returns HTTP 403');
      assert(bodyStaff.status === 'error', 'Staff response status is "error"');

      // 2.3 Admin token -> 403 Forbidden
      const resAdmin = await fetch(liveUrl, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const bodyAdmin = await resAdmin.json();
      assert(resAdmin.status === 403, 'Admin token on /live returns HTTP 403');
      assert(bodyAdmin.status === 'error', 'Admin response status is "error"');

      // 2.4 Deactivated user -> 403 Forbidden
      const resDeact = await fetch(liveUrl, {
        headers: { Authorization: `Bearer ${deactivatedToken}` },
      });
      const bodyDeact = await resDeact.json();
      assert(resDeact.status === 403, 'Deactivated passenger on /live returns HTTP 403');
      assert(bodyDeact.status === 'error', 'Deactivated response status is "error"');
    }

    // =========================================================================
    // PART 3: Trip Listing: Happy Path & Contract Conformance
    // =========================================================================
    console.log('\n--- 3. Trip Listing: Happy Path & Contract Conformance ---');
    {
      // 3.1 Default query (no params) -> Uses India operating date
      const resDefault = await fetch(`${baseUrl}/api/passenger/trips`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      const bodyDefault = await resDefault.json();

      assert(resDefault.status === 200, 'GET /trips returns HTTP 200');
      assert(bodyDefault.status === 'success', 'Response status is "success"');
      assert(typeof bodyDefault.data === 'object', 'data is an object');
      assert(
        bodyDefault.data.operatingContext?.operatingDate === getIndiaOperatingDate().operatingDate,
        'Default operatingDate matches India operating date'
      );
      assert(
        bodyDefault.data.operatingContext?.dayOfWeek === getIndiaOperatingDate().dayOfWeek,
        'Default dayOfWeek matches India day of week'
      );
      assert(bodyDefault.data.filters.date === getIndiaOperatingDate().operatingDate, 'filters.date echoes resolved date');
      assert(bodyDefault.data.pagination.page === 1, 'Default page is 1');
      assert(bodyDefault.data.pagination.limit === 10, 'Default limit is 10');
      assert(Array.isArray(bodyDefault.data.trips), 'trips is an array');

      // 3.2 Explicit date query matching test fixtures
      const resDate = await fetch(`${baseUrl}/api/passenger/trips?date=${testDate}`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      const bodyDate = await resDate.json();

      assert(resDate.status === 200, 'GET /trips?date=... returns HTTP 200');
      assert(bodyDate.data.filters.date === testDate, 'filters.date echoes explicit date');
      assert(bodyDate.data.operatingContext.operatingDate === testDate, 'operatingContext echoes date');
      assert(bodyDate.data.operatingContext.dayOfWeek === 'tue', 'Day of week is tue');

      const returnedTripIds = bodyDate.data.trips.map((t: any) => t.id);
      assert(returnedTripIds.includes(tripInProgressId), 'Contains in_progress trip');
      assert(returnedTripIds.includes(tripScheduledId), 'Contains scheduled trip');
      assert(returnedTripIds.includes(tripCompletedId), 'Contains completed trip');
      assert(returnedTripIds.includes(tripCancelledId), 'Contains cancelled trip');
      assert(!returnedTripIds.includes(tripInactiveBusId), 'Excludes inactive bus trip');
      assert(!returnedTripIds.includes(tripInactiveRouteId), 'Excludes inactive route trip');

      // Verify TripListItem structure
      const sampleTrip = bodyDate.data.trips.find((t: any) => t.id === tripInProgressId);
      assert(sampleTrip.status === 'in_progress', 'Trip status is in_progress');
      assert(sampleTrip.delayMinutes === 5, 'delayMinutes is 5');
      assert(Boolean(sampleTrip.departure.scheduled.endsWith('Z')), 'scheduled departure is ISO UTC');
      assert(Boolean(sampleTrip.departure.actual?.endsWith('Z')), 'actual departure is ISO UTC');
      assert(sampleTrip.currentStop !== null, 'currentStop is non-null');
      assert(sampleTrip.currentStop.name.includes('Dharamshala'), 'currentStop name is Dharamshala');
      assert(sampleTrip.currentStop.stopOrder === 2, 'currentStop stopOrder is 2');
      assert(sampleTrip.route.id === routeId, 'Route ID matches');
      assert(sampleTrip.bus.id === busId, 'Bus ID matches');
      assert(sampleTrip.operator.id === opId, 'Operator ID matches');
    }

    // =========================================================================
    // PART 4: Trip Listing: Filter Forwarding & Pagination
    // =========================================================================
    console.log('\n--- 4. Trip Listing: Filter Forwarding & Pagination ---');
    {
      // 4.1 Filter by status
      const resStatus = await fetch(
        `${baseUrl}/api/passenger/trips?date=${testDate}&status=scheduled`,
        { headers: { Authorization: `Bearer ${passengerToken}` } }
      );
      const bodyStatus = await resStatus.json();
      assert(resStatus.status === 200, 'Filter status returns HTTP 200');
      assert(bodyStatus.data.filters.status === 'scheduled', 'filters.status echoed');
      assert(
        bodyStatus.data.trips.every((t: any) => t.status === 'scheduled'),
        'All returned trips have status=scheduled'
      );

      // 4.2 Filter by routeId
      const resRoute = await fetch(
        `${baseUrl}/api/passenger/trips?date=${testDate}&routeId=${routeId}`,
        { headers: { Authorization: `Bearer ${passengerToken}` } }
      );
      const bodyRoute = await resRoute.json();
      assert(resRoute.status === 200, 'Filter routeId returns HTTP 200');
      assert(bodyRoute.data.filters.routeId === routeId, 'filters.routeId echoed');
      assert(
        bodyRoute.data.trips.every((t: any) => t.route.id === routeId),
        'All returned trips match routeId'
      );

      // 4.3 Filter by busId
      const resBus = await fetch(
        `${baseUrl}/api/passenger/trips?date=${testDate}&busId=${busId}`,
        { headers: { Authorization: `Bearer ${passengerToken}` } }
      );
      const bodyBus = await resBus.json();
      assert(resBus.status === 200, 'Filter busId returns HTTP 200');
      assert(bodyBus.data.filters.busId === busId, 'filters.busId echoed');
      assert(
        bodyBus.data.trips.every((t: any) => t.bus.id === busId),
        'All returned trips match busId'
      );

      // 4.4 Filter by source & destination
      const resStops = await fetch(
        `${baseUrl}/api/passenger/trips?date=${testDate}&source=Kangra&destination=Shimla`,
        { headers: { Authorization: `Bearer ${passengerToken}` } }
      );
      const bodyStops = await resStops.json();
      assert(resStops.status === 200, 'Filter source/destination returns HTTP 200');
      assert(bodyStops.data.filters.source === 'Kangra', 'filters.source echoed');
      assert(bodyStops.data.filters.destination === 'Shimla', 'filters.destination echoed');

      // 4.5 Pagination forwarding
      const resPage = await fetch(
        `${baseUrl}/api/passenger/trips?date=${testDate}&page=1&limit=2`,
        { headers: { Authorization: `Bearer ${passengerToken}` } }
      );
      const bodyPage = await resPage.json();
      assert(resPage.status === 200, 'Pagination page=1 limit=2 returns HTTP 200');
      assert(bodyPage.data.pagination.page === 1, 'pagination.page is 1');
      assert(bodyPage.data.pagination.limit === 2, 'pagination.limit is 2');
      assert(bodyPage.data.trips.length <= 2, 'Page 1 has at most 2 items');
      assert(bodyPage.data.pagination.total >= 4, 'Total includes all eligible trips');
      assert(bodyPage.data.pagination.totalPages >= 2, 'totalPages calculated correctly');
    }

    // =========================================================================
    // PART 5: Trip Listing: Input Validation (HTTP 400 Errors)
    // =========================================================================
    console.log('\n--- 5. Trip Listing: Input Validation (HTTP 400) ---');
    {
      // 5.1 Invalid date format
      const r1 = await fetch(`${baseUrl}/api/passenger/trips?date=bad-date`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      const b1 = await r1.json();
      assert(r1.status === 400, 'Malformed date returns HTTP 400');
      assert(b1.status === 'error', 'Error status returned');

      // 5.2 Invalid calendar date (2026-02-31)
      const r2 = await fetch(`${baseUrl}/api/passenger/trips?date=2026-02-31`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      assert(r2.status === 400, 'Invalid calendar date returns HTTP 400');

      // 5.3 Invalid status value
      const r3 = await fetch(`${baseUrl}/api/passenger/trips?status=running`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      assert(r3.status === 400, 'Invalid status "running" returns HTTP 400');

      // 5.4 Negative routeId
      const r4 = await fetch(`${baseUrl}/api/passenger/trips?routeId=-5`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      assert(r4.status === 400, 'Negative routeId returns HTTP 400');

      // 5.5 routeId = 0
      const r5 = await fetch(`${baseUrl}/api/passenger/trips?routeId=0`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      assert(r5.status === 400, 'routeId=0 returns HTTP 400');

      // 5.6 Source without destination
      const r6 = await fetch(`${baseUrl}/api/passenger/trips?source=Kangra`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      assert(r6.status === 400, 'Source without destination returns HTTP 400');

      // 5.7 Destination without source
      const r7 = await fetch(`${baseUrl}/api/passenger/trips?destination=Shimla`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      assert(r7.status === 400, 'Destination without source returns HTTP 400');

      // 5.8 Identical source and destination
      const r8 = await fetch(`${baseUrl}/api/passenger/trips?source=Shimla&destination=shimla`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      assert(r8.status === 400, 'Identical source & destination returns HTTP 400');

      // 5.9 Limit out of bounds (> 50)
      const r9 = await fetch(`${baseUrl}/api/passenger/trips?limit=51`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      assert(r9.status === 400, 'limit=51 returns HTTP 400');

      // 5.10 Page = 0
      const r10 = await fetch(`${baseUrl}/api/passenger/trips?page=0`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      assert(r10.status === 400, 'page=0 returns HTTP 400');
    }

    // =========================================================================
    // PART 6: Live Tracking: Input Validation (HTTP 400 Errors)
    // =========================================================================
    console.log('\n--- 6. Live Tracking: Input Validation (HTTP 400) ---');
    {
      // 6.1 Non-numeric ID
      const r1 = await fetch(`${baseUrl}/api/passenger/trips/abc/live`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      const b1 = await r1.json();
      assert(r1.status === 400, 'Trip ID "abc" returns HTTP 400');
      assert(b1.status === 'error', 'Error status returned');

      // 6.2 Trip ID = 0
      const r2 = await fetch(`${baseUrl}/api/passenger/trips/0/live`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      assert(r2.status === 400, 'Trip ID 0 returns HTTP 400');

      // 6.3 Negative trip ID
      const r3 = await fetch(`${baseUrl}/api/passenger/trips/-5/live`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      assert(r3.status === 400, 'Negative trip ID returns HTTP 400');

      // 6.4 Decimal trip ID
      const r4 = await fetch(`${baseUrl}/api/passenger/trips/3.14/live`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      assert(r4.status === 400, 'Decimal trip ID returns HTTP 400');
    }

    // =========================================================================
    // PART 7: Live Tracking: Missing / Ineligible Trips (HTTP 404 Errors)
    // =========================================================================
    console.log('\n--- 7. Live Tracking: Missing / Ineligible (HTTP 404) ---');
    {
      // 7.1 Non-existent trip
      const r1 = await fetch(`${baseUrl}/api/passenger/trips/999999999/live`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      const b1 = await r1.json();
      assert(r1.status === 404, 'Non-existent trip returns HTTP 404');
      assert(b1.status === 'error', 'Error status returned');
      assert(b1.message === 'Trip not found', 'Error message is "Trip not found"');

      // 7.2 Trip with inactive bus (ineligible)
      const r2 = await fetch(`${baseUrl}/api/passenger/trips/${tripInactiveBusId}/live`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      assert(r2.status === 404, 'Trip with inactive bus returns HTTP 404');

      // 7.3 Trip with inactive route (ineligible)
      const r3 = await fetch(`${baseUrl}/api/passenger/trips/${tripInactiveRouteId}/live`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      assert(r3.status === 404, 'Trip with inactive route returns HTTP 404');
    }

    // =========================================================================
    // PART 8: Live Tracking: Non-Running Trip Tracking States
    // =========================================================================
    console.log('\n--- 8. Live Tracking: Non-Running Trip States ---');
    {
      // 8.1 Scheduled trip -> NOT_STARTED
      const resSched = await fetch(`${baseUrl}/api/passenger/trips/${tripScheduledId}/live`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      const bodySched = await resSched.json();
      assert(resSched.status === 200, 'Scheduled trip returns HTTP 200');
      assert(bodySched.data.tracking.trackingStatus === 'NOT_STARTED', 'Status is NOT_STARTED');
      assert(bodySched.data.tracking.isLive === false, 'isLive is false for scheduled');
      assert(bodySched.data.tracking.location === null, 'location is null for scheduled');
      assert(bodySched.data.tracking.lastPingAgeSeconds === null, 'lastPingAgeSeconds is null');
      assert(bodySched.data.trip.id === tripScheduledId, 'Trip ID matches');
      assert(bodySched.data.route.id === routeId, 'Route ID matches');
      assert(bodySched.data.bus.id === busId, 'Bus ID matches');
      assert(bodySched.data.operator.id === opId, 'Operator ID matches');

      // 8.2 Completed trip -> COMPLETED
      const resComp = await fetch(`${baseUrl}/api/passenger/trips/${tripCompletedId}/live`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      const bodyComp = await resComp.json();
      assert(resComp.status === 200, 'Completed trip returns HTTP 200');
      assert(bodyComp.data.tracking.trackingStatus === 'COMPLETED', 'Status is COMPLETED');
      assert(bodyComp.data.tracking.isLive === false, 'isLive is false for completed');
      assert(bodyComp.data.tracking.location === null, 'location is null for completed');

      // 8.3 Cancelled trip -> CANCELLED
      const resCanc = await fetch(`${baseUrl}/api/passenger/trips/${tripCancelledId}/live`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      const bodyCanc = await resCanc.json();
      assert(resCanc.status === 200, 'Cancelled trip returns HTTP 200');
      assert(bodyCanc.data.tracking.trackingStatus === 'CANCELLED', 'Status is CANCELLED');
      assert(bodyCanc.data.tracking.isLive === false, 'isLive is false for cancelled');
      assert(bodyCanc.data.tracking.location === null, 'location is null for cancelled');
      assert(bodyCanc.data.trip.cancellationReason === 'Landslide on route', 'Cancellation reason preserved');
    }

    // =========================================================================
    // PART 9: Live Tracking: In-Progress Trips (UNAVAILABLE vs LIVE)
    // =========================================================================
    console.log('\n--- 9. Live Tracking: In-Progress Trips ---');
    {
      // 9.1 In-progress trip without GPS pings -> UNAVAILABLE
      const resNoGps = await fetch(`${baseUrl}/api/passenger/trips/${tripNoGpsId}/live`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      const bodyNoGps = await resNoGps.json();
      assert(resNoGps.status === 200, 'Trip without GPS returns HTTP 200');
      assert(bodyNoGps.data.tracking.trackingStatus === 'UNAVAILABLE', 'Status is UNAVAILABLE');
      assert(bodyNoGps.data.tracking.isLive === false, 'isLive is false for UNAVAILABLE');
      assert(bodyNoGps.data.tracking.location === null, 'location is null for UNAVAILABLE');
      assert(bodyNoGps.data.tracking.lastPingAgeSeconds === null, 'lastPingAgeSeconds is null');

      // 9.2 In-progress trip with LIVE GPS ping
      const resLive = await fetch(`${baseUrl}/api/passenger/trips/${tripInProgressId}/live`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      const bodyLive = await resLive.json();
      assert(resLive.status === 200, 'Trip with GPS returns HTTP 200');
      assert(bodyLive.data.tracking.trackingStatus === 'LIVE', 'Fresh ping returns status LIVE');
      assert(bodyLive.data.tracking.isLive === true, 'isLive is true');
      assert(bodyLive.data.tracking.location !== null, 'location is present');
      assert(bodyLive.data.tracking.location.latitude === 32.12, 'Correct latitude');
      assert(bodyLive.data.tracking.location.longitude === 76.29, 'Correct longitude');
      assert(bodyLive.data.tracking.location.speedKmh === 45.0, 'Correct speed');
      assert(bodyLive.data.tracking.location.headingDegrees === 115.0, 'Correct heading');
      assert(bodyLive.data.tracking.location.accuracyMeters === 5.0, 'Correct accuracy');
      assert(typeof bodyLive.data.tracking.lastPingAgeSeconds === 'number', 'Age is number');
      assert(bodyLive.data.tracking.lastPingAgeSeconds <= 120, 'Age is within LIVE threshold');
      assert(bodyLive.data.trip.currentStop.name.includes('Dharamshala'), 'Current stop is present');
      assert(bodyLive.data.trip.currentStop.stopOrder === 2, 'Current stopOrder is 2');
    }

    // =========================================================================
    // PART 10: Privacy & Sensitive Field Suppression (Both Endpoints)
    // =========================================================================
    console.log('\n--- 10. Privacy & Sensitive Field Suppression ---');
    {
      const resList = await fetch(`${baseUrl}/api/passenger/trips?date=${testDate}`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      const textList = await resList.text();

      assert(!textList.includes('chassis_number'), 'Listing: No chassis_number exposed');
      assert(!textList.includes('fitness_expiry'), 'Listing: No fitness_expiry exposed');
      assert(!textList.includes('insurance_expiry'), 'Listing: No fitness_expiry exposed');
      assert(!textList.includes('contact_phone'), 'Listing: No contact_phone exposed');
      assert(!textList.includes('contact_email'), 'Listing: No contact_email exposed');
      assert(!textList.includes('password_hash'), 'Listing: No password_hash exposed');
      assert(!textList.includes('"eta"'), 'Listing: No ETA field');
      assert(!textList.includes('"staff"'), 'Listing: No staff field');
      assert(!textList.includes('"driver"'), 'Listing: No driver field');
      assert(!textList.includes('"fare"'), 'Listing: No fare field');
      assert(!textList.includes('"occupancy"'), 'Listing: No occupancy field');

      const resLive = await fetch(`${baseUrl}/api/passenger/trips/${tripInProgressId}/live`, {
        headers: { Authorization: `Bearer ${passengerToken}` },
      });
      const textLive = await resLive.text();

      assert(!textLive.includes('chassis_number'), 'Tracking: No chassis_number exposed');
      assert(!textLive.includes('fitness_expiry'), 'Tracking: No fitness_expiry exposed');
      assert(!textLive.includes('insurance_expiry'), 'Tracking: No insurance_expiry exposed');
      assert(!textLive.includes('contact_phone'), 'Tracking: No contact_phone exposed');
      assert(!textLive.includes('contact_email'), 'Tracking: No contact_email exposed');
      assert(!textLive.includes('password_hash'), 'Tracking: No password_hash exposed');
      assert(!textLive.includes('"eta"'), 'Tracking: No ETA field');
      assert(!textLive.includes('"staff"'), 'Tracking: No staff field');
      assert(!textLive.includes('"driver"'), 'Tracking: No driver field');
      assert(!textLive.includes('"fare"'), 'Tracking: No fare field');
      assert(!textLive.includes('"occupancy"'), 'Tracking: No occupancy field');
    }

  } catch (error) {
    console.error('Test execution error:', error);
    failed++;
  } finally {
    // -------------------------------------------------------------------------
    // Teardown & Cleanup
    // -------------------------------------------------------------------------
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
      if (tempUserIds.length > 0) {
        await db.query(`DELETE FROM users WHERE id IN (?)`, [tempUserIds]);
      }
      console.log('  ✔ All test fixtures cleaned up successfully.');
    } catch (cleanupErr) {
      console.error('Cleanup error:', cleanupErr);
    }

    // Close the HTTP server
    await new Promise<void>((resolve) => server.close(() => resolve()));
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
