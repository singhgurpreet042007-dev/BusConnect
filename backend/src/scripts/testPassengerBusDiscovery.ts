import http from 'http';
import jwt from 'jsonwebtoken';
import app from '../app';
import { db } from '../config/database';
import { config } from '../config/env';
import { signAuthToken } from '../utils/jwt.util';
import { getIndiaOperatingDate } from '../utils/date.util';

/**
 * BusConnect – Stage 3, Step 4: Passenger Bus Discovery API Verification Test Suite
 * Fully automated tests for GET /api/passenger/buses and GET /api/passenger/buses/:id
 */

async function runTests() {
  console.log('================================================================');
  console.log('BusConnect Stage 3 – Step 4: Passenger Bus Discovery Test Suite');
  console.log('================================================================\n');

  // Start app on ephemeral port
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
  const scheduleIds: number[] = [];
  const busIds: number[] = [];
  const routeStopIds: number[] = [];
  const routeIds: number[] = [];
  const stopIds: number[] = [];
  const operatorIds: number[] = [];
  const tempUserIds: number[] = [];

  const runId = Date.now();

  try {
    // -------------------------------------------------------------------------
    // Setup Test Authentication Tokens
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
      const tempAdminEmail = `admin_bd_${runId}@example.com`;
      const [insertAdmin] = await db.query<any>(
        `INSERT INTO users (name, email, phone, password_hash, role, is_active)
         VALUES ('Bus Discovery Admin', ?, '9800000077', 'dummyhash', 'admin', 1)`,
        [tempAdminEmail]
      );
      tempUserIds.push(insertAdmin.insertId);
      adminToken = jwt.sign(
        { sub: insertAdmin.insertId, email: tempAdminEmail, role: 'admin' },
        config.auth.jwtSecret,
        { expiresIn: '1h' }
      );
    }

    // -------------------------------------------------------------------------
    // Create Isolated Operators
    // -------------------------------------------------------------------------
    // 1. Approved Operator 1
    const [op1Res] = await db.query<any>(
      `INSERT INTO operators (name, contact_email, contact_phone, registration_number, operator_code, status, approved_at)
       VALUES (?, ?, '9811111111', ?, ?, 'approved', NOW())`,
      [
        `BusDiscovery Op1 Approved ${runId}`,
        `op_bd1_${runId}@example.com`,
        `REG-BD1-${runId}`,
        `OP-BD1-${runId}`,
      ]
    );
    const opApproved1Id = op1Res.insertId;
    operatorIds.push(opApproved1Id);

    // 2. Approved Operator 2
    const [op2Res] = await db.query<any>(
      `INSERT INTO operators (name, contact_email, contact_phone, registration_number, operator_code, status, approved_at)
       VALUES (?, ?, '9811111112', ?, ?, 'approved', NOW())`,
      [
        `BusDiscovery Op2 Approved ${runId}`,
        `op_bd2_${runId}@example.com`,
        `REG-BD2-${runId}`,
        `OP-BD2-${runId}`,
      ]
    );
    const opApproved2Id = op2Res.insertId;
    operatorIds.push(opApproved2Id);

    // 3. Pending (Unapproved) Operator
    const [opPndRes] = await db.query<any>(
      `INSERT INTO operators (name, contact_email, contact_phone, registration_number, operator_code, status)
       VALUES (?, ?, '9811111113', ?, ?, 'pending')`,
      [
        `BusDiscovery Op Pending ${runId}`,
        `op_bdpnd_${runId}@example.com`,
        `REG-BDPND-${runId}`,
        `OP-BDPND-${runId}`,
      ]
    );
    const opPendingId = opPndRes.insertId;
    operatorIds.push(opPendingId);

    // -------------------------------------------------------------------------
    // Create Isolated Bus Stops
    // -------------------------------------------------------------------------
    const [stopARes] = await db.query<any>(
      `INSERT INTO bus_stops (name, city, landmark, latitude, longitude, is_active)
       VALUES (?, ?, 'Station Square', 31.1048, 77.1734, 1)`,
      [`Stop Alpha ${runId}`, `CityAlpha_${runId}`]
    );
    const stopAId = stopARes.insertId;
    stopIds.push(stopAId);

    const [stopBRes] = await db.query<any>(
      `INSERT INTO bus_stops (name, city, landmark, latitude, longitude, is_active)
       VALUES (?, ?, 'Market Chowk', 31.6000, 77.3000, 1)`,
      [`Stop Beta ${runId}`, `CityBeta_${runId}`]
    );
    const stopBId = stopBRes.insertId;
    stopIds.push(stopBId);

    // -------------------------------------------------------------------------
    // Create Isolated Routes
    // -------------------------------------------------------------------------
    // Route 1 (Op 1, Active)
    const [r1Res] = await db.query<any>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, ?, ?, 120.00, 200, 1)`,
      [opApproved1Id, `Route Alpha-Beta ${runId}`, `RT-AB-${runId}`, `CityAlpha_${runId}`, `CityBeta_${runId}`]
    );
    const route1Id = r1Res.insertId;
    routeIds.push(route1Id);

    // Route 2 (Op 1, Active)
    const [r2Res] = await db.query<any>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, ?, ?, 80.00, 130, 1)`,
      [opApproved1Id, `Route Beta-Gamma ${runId}`, `RT-BG-${runId}`, `CityBeta_${runId}`, `CityGamma_${runId}`]
    );
    const route2Id = r2Res.insertId;
    routeIds.push(route2Id);

    // Route Inactive (Op 1, Inactive)
    const [rInacRes] = await db.query<any>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, ?, ?, 90.00, 150, 0)`,
      [opApproved1Id, `Inactive Route ${runId}`, `RT-INAC-${runId}`, `CityAlpha_${runId}`, `CityBeta_${runId}`]
    );
    const routeInacId = rInacRes.insertId;
    routeIds.push(routeInacId);

    // Route for Pending Op
    const [rPndRes] = await db.query<any>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, ?, ?, 100.00, 160, 1)`,
      [opPendingId, `Pending Op Route ${runId}`, `RT-PND-${runId}`, `CityAlpha_${runId}`, `CityBeta_${runId}`]
    );
    const routePndId = rPndRes.insertId;
    routeIds.push(routePndId);

    // Route Stops
    for (const rId of [route1Id, route2Id, routeInacId, routePndId]) {
      const [rs1] = await db.query<any>(
        `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
         VALUES (?, ?, 1, 0.00, 0)`,
        [rId, stopAId]
      );
      routeStopIds.push(rs1.insertId);
      const [rs2] = await db.query<any>(
        `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
         VALUES (?, ?, 2, 80.00, 130)`,
        [rId, stopBId]
      );
      routeStopIds.push(rs2.insertId);
    }

    // -------------------------------------------------------------------------
    // Create Isolated Buses
    // -------------------------------------------------------------------------
    // 1. Bus with multiple schedules (Op 1, Active)
    const [bus1Res] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'AC Luxury 2+2', 'Volvo', '9600 MultiAxle', 48, 1)`,
      [opApproved1Id, `HP-BD-VLV-${runId}`]
    );
    const busMultiSchedId = bus1Res.insertId;
    busIds.push(busMultiSchedId);

    // 2. Bus for type & search filter tests (Op 1, Active)
    const [bus2Res] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Semi-Deluxe Non-AC', 'Tata', 'Starbus Ultra', 40, 1)`,
      [opApproved1Id, `HP-BD-TAT-${runId}`]
    );
    const busFilterId = bus2Res.insertId;
    busIds.push(busFilterId);

    // 3. Bus for Op 2 (Op 2, Active)
    const [bus3Res] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Ordinary Seater', 'Ashok Leyland', 'Viking 222', 36, 1)`,
      [opApproved2Id, `HP-BD-AL2-${runId}`]
    );
    const busOp2Id = bus3Res.insertId;
    busIds.push(busOp2Id);

    // 4. Inactive Bus (Op 1, is_active = 0)
    const [busInacRes] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'AC Sleeper', 'Scania', 'Metrolink', 38, 0)`,
      [opApproved1Id, `HP-BD-INAC-${runId}`]
    );
    const busInactiveId = busInacRes.insertId;
    busIds.push(busInactiveId);

    // 5. Bus under Pending Operator
    const [busPndRes] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Mini Coach', 'Force', 'Traveller', 20, 1)`,
      [opPendingId, `HP-BD-PND-${runId}`]
    );
    const busPendingOpId = busPndRes.insertId;
    busIds.push(busPendingOpId);

    // 6. Bus with No Schedules
    const [busNoSchedRes] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'AC Express', 'Volvo', 'B7R', 42, 1)`,
      [opApproved1Id, `HP-BD-NOSCH-${runId}`]
    );
    const busNoSchedId = busNoSchedRes.insertId;
    busIds.push(busNoSchedId);

    // 7. Bus with Inactive Schedule (schedules.is_active = 0)
    const [busInacSchedRes] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'AC Sleeper', 'Volvo', '9400', 40, 1)`,
      [opApproved1Id, `HP-BD-INCSCH-${runId}`]
    );
    const busInactiveSchedId = busInacSchedRes.insertId;
    busIds.push(busInactiveSchedId);

    // 8. Bus with Schedule on Inactive Route (routes.is_active = 0)
    const [busInacRouteRes] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Super Deluxe', 'Tata', 'LPO 1618', 44, 1)`,
      [opApproved1Id, `HP-BD-INCRT-${runId}`]
    );
    const busInactiveRouteId = busInacRouteRes.insertId;
    busIds.push(busInactiveRouteId);

    // 9. Bus with Weekday Mismatch
    const [busWkdayRes] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Ordinary Express', 'Eicher', 'Skyline Pro', 32, 1)`,
      [opApproved1Id, `HP-BD-WKDAY-${runId}`]
    );
    const busWeekdayMismatchId = busWkdayRes.insertId;
    busIds.push(busWeekdayMismatchId);

    // 10. Bus with Expired Schedule (valid_until in past)
    const [busExpRes] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Ordinary Express', 'Ashok Leyland', 'Cheetah', 35, 1)`,
      [opApproved1Id, `HP-BD-EXP-${runId}`]
    );
    const busExpiredSchedId = busExpRes.insertId;
    busIds.push(busExpiredSchedId);

    // 11. Bus with Future Schedule (valid_from in future)
    const [busFutRes] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Ordinary Express', 'Tata', 'Ultra 2', 36, 1)`,
      [opApproved1Id, `HP-BD-FUT-${runId}`]
    );
    const busFutureSchedId = busFutRes.insertId;
    busIds.push(busFutureSchedId);

    // 12. Bus with Boundary Schedule (valid_from = today, valid_until = today)
    const [busBndRes] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Special Tourist', 'BharatBenz', 'Glider', 40, 1)`,
      [opApproved1Id, `HP-BD-BND-${runId}`]
    );
    const busBoundaryId = busBndRes.insertId;
    busIds.push(busBoundaryId);

    // 13. Bus with NULL valid_until
    const [busNullRes] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Premium Gold', 'Mercedes', 'Tourismo', 45, 1)`,
      [opApproved1Id, `HP-BD-NUL-${runId}`]
    );
    const busNullUntilId = busNullRes.insertId;
    busIds.push(busNullUntilId);

    // -------------------------------------------------------------------------
    // Create Isolated Schedules
    // -------------------------------------------------------------------------
    const { operatingDate, dayOfWeek } = getIndiaOperatingDate();
    const allDays = 'mon,tue,wed,thu,fri,sat,sun';

    // Days excluding today's day of week
    const otherDays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
      .filter((d) => d !== dayOfWeek)
      .join(',');

    // Past and future dates
    const pastDate = '2020-01-01';
    const pastUntil = '2020-01-10';
    const futureDate = '2030-01-01';

    // Sched 1: busMultiSched on Route 1 (Morning)
    const [s1] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '06:00:00', '09:20:00', ?, '2026-01-01', NULL, 1)`,
      [opApproved1Id, route1Id, busMultiSchedId, allDays]
    );
    scheduleIds.push(s1.insertId);

    // Sched 2: busMultiSched on Route 1 (Evening) - Same bus, same route!
    const [s2] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '17:00:00', '20:20:00', ?, '2026-01-01', NULL, 1)`,
      [opApproved1Id, route1Id, busMultiSchedId, allDays]
    );
    scheduleIds.push(s2.insertId);

    // Sched 3: busMultiSched on Route 2 (Afternoon) - Same bus, distinct second route!
    const [s3] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '12:00:00', '14:10:00', ?, '2026-01-01', NULL, 1)`,
      [opApproved1Id, route2Id, busMultiSchedId, allDays]
    );
    scheduleIds.push(s3.insertId);

    // Sched 4: busFilter on Route 1
    const [s4] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '08:00:00', '11:20:00', ?, '2026-01-01', NULL, 1)`,
      [opApproved1Id, route1Id, busFilterId, allDays]
    );
    scheduleIds.push(s4.insertId);

    // Sched 5: busOp2 on Route 1 under Op 2 (cross-operator route reference prevented by schema FK, so Route 1 belongs to Op 1; let's create a route for Op 2)
    const [rOp2Res] = await db.query<any>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, ?, ?, 60.00, 100, 1)`,
      [opApproved2Id, `Op2 Route ${runId}`, `RT-OP2-${runId}`, `CityAlpha_${runId}`, `CityBeta_${runId}`]
    );
    const routeOp2Id = rOp2Res.insertId;
    routeIds.push(routeOp2Id);

    const [s5] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '10:00:00', '11:40:00', ?, '2026-01-01', NULL, 1)`,
      [opApproved2Id, routeOp2Id, busOp2Id, allDays]
    );
    scheduleIds.push(s5.insertId);

    // Sched 6: Inactive Bus (busInactive) schedule
    const [s6] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '09:00:00', '12:20:00', ?, '2026-01-01', NULL, 1)`,
      [opApproved1Id, route1Id, busInactiveId, allDays]
    );
    scheduleIds.push(s6.insertId);

    // Sched 7: Pending Op Bus schedule
    const [s7] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '11:00:00', '13:40:00', ?, '2026-01-01', NULL, 1)`,
      [opPendingId, routePndId, busPendingOpId, allDays]
    );
    scheduleIds.push(s7.insertId);

    // Sched 8: Inactive Schedule on busInactiveSched
    const [s8] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '14:00:00', '17:20:00', ?, '2026-01-01', NULL, 0)`,
      [opApproved1Id, route1Id, busInactiveSchedId, allDays]
    );
    scheduleIds.push(s8.insertId);

    // Sched 9: Schedule on Inactive Route on busInactiveRoute
    const [s9] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '15:00:00', '17:30:00', ?, '2026-01-01', NULL, 1)`,
      [opApproved1Id, routeInacId, busInactiveRouteId, allDays]
    );
    scheduleIds.push(s9.insertId);

    // Sched 10: Weekday mismatch schedule
    const [s10] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '16:00:00', '19:20:00', ?, '2026-01-01', NULL, 1)`,
      [opApproved1Id, route1Id, busWeekdayMismatchId, otherDays]
    );
    scheduleIds.push(s10.insertId);

    // Sched 11: Expired schedule
    const [s11] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '07:30:00', '10:50:00', ?, ?, ?, 1)`,
      [opApproved1Id, route1Id, busExpiredSchedId, allDays, pastDate, pastUntil]
    );
    scheduleIds.push(s11.insertId);

    // Sched 12: Future schedule
    const [s12] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '18:00:00', '21:20:00', ?, ?, NULL, 1)`,
      [opApproved1Id, route1Id, busFutureSchedId, allDays, futureDate]
    );
    scheduleIds.push(s12.insertId);

    // Sched 13: Boundary schedule (valid_from = today, valid_until = today)
    const [s13] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '19:00:00', '22:20:00', ?, ?, ?, 1)`,
      [opApproved1Id, route1Id, busBoundaryId, allDays, operatingDate, operatingDate]
    );
    scheduleIds.push(s13.insertId);

    // Sched 14: NULL valid_until schedule
    const [s14] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '20:00:00', '23:20:00', ?, '2026-01-01', NULL, 1)`,
      [opApproved1Id, route1Id, busNullUntilId, allDays]
    );
    scheduleIds.push(s14.insertId);

    console.log(`[SETUP] All fixtures initialized successfully for runId ${runId}.\n`);

    // =========================================================================
    // PART 1: GET /api/passenger/buses (Listing API Tests)
    // =========================================================================
    console.log('--- 1. Bus Listing: Happy Paths & Default Pagination ---');
    const listRes1 = await fetch(`${baseUrl}/api/passenger/buses`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const listData1 = await listRes1.json();

    assert(listRes1.status === 200, 'GET /api/passenger/buses returns HTTP 200');
    assert(listData1.status === 'success', 'Response status is "success"');
    assert(listData1.data?.operatingContext?.operatingDate === operatingDate, 'Operating date matches Asia/Kolkata date');
    assert(listData1.data?.operatingContext?.dayOfWeek === dayOfWeek, 'Day of week matches Asia/Kolkata weekday');
    assert(listData1.data?.pagination?.page === 1, 'Default page is 1');
    assert(listData1.data?.pagination?.limit === 10, 'Default limit is 10');
    assert(typeof listData1.data?.pagination?.total === 'number', 'Total is numeric count');
    assert(Array.isArray(listData1.data?.buses), 'Buses is an array');

    // -------------------------------------------------------------------------
    console.log('\n--- 2. Bus Listing: Multi-Schedule Deduplication ---');
    // busMultiSchedId has 3 schedules today (s1, s2, s3). It MUST appear EXACTLY ONCE.
    const occurrences = listData1.data?.buses?.filter((b: any) => b.id === busMultiSchedId);
    assert(occurrences.length === 1, 'Bus with 3 active schedules on today appears exactly ONCE in listing');

    // -------------------------------------------------------------------------
    console.log('\n--- 3. Bus Listing: Filter by operatorId ---');
    const opFilterRes = await fetch(`${baseUrl}/api/passenger/buses?operatorId=${opApproved2Id}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const opFilterData = await opFilterRes.json();
    assert(opFilterRes.status === 200, 'Filter by operatorId returns HTTP 200');
    assert(opFilterData.data?.filters?.operatorId === opApproved2Id, 'Filter echo matches operatorId');
    assert(
      opFilterData.data?.buses?.every((b: any) => b.operator?.id === opApproved2Id),
      'All returned buses belong to requested operatorId'
    );
    assert(opFilterData.data?.buses?.some((b: any) => b.id === busOp2Id), 'Contains busOp2Id');
    assert(!opFilterData.data?.buses?.some((b: any) => b.id === busMultiSchedId), 'Does not contain buses from op1');

    // -------------------------------------------------------------------------
    console.log('\n--- 4. Bus Listing: Filter by busType ---');
    const typeFilterRes = await fetch(`${baseUrl}/api/passenger/buses?busType=Semi-Deluxe`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const typeFilterData = await typeFilterRes.json();
    assert(typeFilterRes.status === 200, 'Filter by busType returns HTTP 200');
    assert(typeFilterData.data?.filters?.busType === 'Semi-Deluxe', 'Filter echo matches busType');
    assert(typeFilterData.data?.buses?.some((b: any) => b.id === busFilterId), 'Contains busFilterId (Semi-Deluxe Non-AC)');
    assert(
      typeFilterData.data?.buses?.every((b: any) => b.busType.toLowerCase().includes('semi-deluxe')),
      'All returned buses match the busType filter'
    );

    // -------------------------------------------------------------------------
    console.log('\n--- 5. Bus Listing: Filter by search (Registration Number or Model) ---');
    const searchRegRes = await fetch(`${baseUrl}/api/passenger/buses?search=HP-BD-TAT-${runId}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const searchRegData = await searchRegRes.json();
    assert(searchRegRes.status === 200, 'Search by registration number returns HTTP 200');
    assert(searchRegData.data?.buses?.length === 1, 'Search finds exactly 1 bus matching registration');
    assert(searchRegData.data?.buses?.[0]?.id === busFilterId, 'Found correct bus by registration');

    const searchModelRes = await fetch(`${baseUrl}/api/passenger/buses?search=MultiAxle`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const searchModelData = await searchModelRes.json();
    assert(searchModelRes.status === 200, 'Search by model returns HTTP 200');
    assert(searchModelData.data?.buses?.some((b: any) => b.id === busMultiSchedId), 'Found busMultiSchedId by model keyword');

    // -------------------------------------------------------------------------
    console.log('\n--- 6. Bus Listing: Combined Filters & Pagination ---');
    const combRes = await fetch(
      `${baseUrl}/api/passenger/buses?operatorId=${opApproved1Id}&busType=Luxury&page=1&limit=5`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    const combData = await combRes.json();
    assert(combRes.status === 200, 'Combined filters return HTTP 200');
    assert(combData.data?.pagination?.page === 1, 'Pagination page is 1');
    assert(combData.data?.pagination?.limit === 5, 'Pagination limit is 5');
    assert(combData.data?.buses?.every((b: any) => b.operator?.id === opApproved1Id), 'All buses belong to opApproved1Id');

    // -------------------------------------------------------------------------
    console.log('\n--- 7. Bus Listing: Ineligible Buses Strictly Excluded ---');
    // Fetch all buses for runId by searching runId in registration
    const allRunBusesRes = await fetch(`${baseUrl}/api/passenger/buses?search=${runId}&limit=50`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const allRunBusesData = await allRunBusesRes.json();
    const returnedIds = allRunBusesData.data?.buses?.map((b: any) => b.id);

    assert(!returnedIds.includes(busInactiveId), 'Inactive bus (is_active = 0) is excluded from listing');
    assert(!returnedIds.includes(busPendingOpId), 'Bus under pending operator is excluded from listing');
    assert(!returnedIds.includes(busNoSchedId), 'Bus with 0 schedules is excluded from listing');
    assert(!returnedIds.includes(busInactiveSchedId), 'Bus with inactive schedule is excluded from listing');
    assert(!returnedIds.includes(busInactiveRouteId), 'Bus with schedule on inactive route is excluded from listing');
    assert(!returnedIds.includes(busWeekdayMismatchId), 'Bus with schedule on different weekday is excluded from listing');
    assert(!returnedIds.includes(busExpiredSchedId), 'Bus with expired schedule is excluded from listing');
    assert(!returnedIds.includes(busFutureSchedId), 'Bus with future schedule is excluded from listing');
    assert(returnedIds.includes(busBoundaryId), 'Bus with schedule on boundary date is INCLUDED');
    assert(returnedIds.includes(busNullUntilId), 'Bus with NULL valid_until schedule is INCLUDED');

    // -------------------------------------------------------------------------
    console.log('\n--- 8. Bus Listing: Custom Date Parameter ---');
    // Future date query where busFutureSchedId is active (2030-01-01 is a Tuesday)
    const futureDateRes = await fetch(`${baseUrl}/api/passenger/buses?date=2030-01-01&search=${runId}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const futureDateData = await futureDateRes.json();
    assert(futureDateRes.status === 200, 'Listing with valid custom date returns HTTP 200');
    assert(futureDateData.data?.operatingContext?.operatingDate === '2030-01-01', 'Operating date reflects custom date');
    assert(futureDateData.data?.operatingContext?.dayOfWeek === 'tue', 'Day of week correctly computed as "tue"');
    assert(
      futureDateData.data?.buses?.some((b: any) => b.id === busFutureSchedId),
      'Future scheduled bus is now included on its valid future date'
    );

    // -------------------------------------------------------------------------
    console.log('\n--- 9. Bus Listing: Validation Errors (400) ---');
    const invPageRes = await fetch(`${baseUrl}/api/passenger/buses?page=0`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(invPageRes.status === 400, 'page=0 rejected with HTTP 400');

    const invLimitRes = await fetch(`${baseUrl}/api/passenger/buses?limit=51`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(invLimitRes.status === 400, 'limit=51 rejected with HTTP 400');

    const invOpIdRes = await fetch(`${baseUrl}/api/passenger/buses?operatorId=abc`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(invOpIdRes.status === 400, 'operatorId=abc rejected with HTTP 400');

    const invDateRes = await fetch(`${baseUrl}/api/passenger/buses?date=2026-02-31`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(invDateRes.status === 400, 'Invalid calendar date 2026-02-31 rejected with HTTP 400');

    const badFormatDateRes = await fetch(`${baseUrl}/api/passenger/buses?date=invalid-date`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(badFormatDateRes.status === 400, 'Malformed date parameter rejected with HTTP 400');


    // =========================================================================
    // PART 2: GET /api/passenger/buses/:id (Details API Tests)
    // =========================================================================
    console.log('\n--- 10. Bus Details: Happy Path with Multi-Schedule & Multi-Route ---');
    const detailsRes = await fetch(`${baseUrl}/api/passenger/buses/${busMultiSchedId}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const detailsData = await detailsRes.json();

    assert(detailsRes.status === 200, 'GET /api/passenger/buses/:id returns HTTP 200');
    assert(detailsData.status === 'success', 'Response status is "success"');
    assert(detailsData.data?.bus?.id === busMultiSchedId, 'Bus ID matches requested ID');
    assert(detailsData.data?.bus?.registrationNumber === `HP-BD-VLV-${runId}`, 'Registration number matches');
    assert(detailsData.data?.bus?.busType === 'AC Luxury 2+2', 'Bus type matches');
    assert(detailsData.data?.bus?.manufacturer === 'Volvo', 'Manufacturer matches');
    assert(detailsData.data?.bus?.model === '9600 MultiAxle', 'Model matches');
    assert(detailsData.data?.bus?.totalSeats === 48, 'Total seats matches');
    assert(detailsData.data?.operator?.id === opApproved1Id, 'Operator ID matches');
    assert(detailsData.data?.operator?.name === `BusDiscovery Op1 Approved ${runId}`, 'Operator name matches');
    assert(detailsData.data?.operator?.code === `OP-BD1-${runId}`, 'Operator code matches');

    // Schedules verification
    const busSchedules = detailsData.data?.schedules;
    assert(Array.isArray(busSchedules) && busSchedules.length === 3, 'Returns all 3 active schedules for this bus today');
    assert(busSchedules.some((s: any) => s.id === s1.insertId), 'Contains morning schedule on Route 1');
    assert(busSchedules.some((s: any) => s.id === s2.insertId), 'Contains evening schedule on Route 1');
    assert(busSchedules.some((s: any) => s.id === s3.insertId), 'Contains afternoon schedule on Route 2');

    // Distinct routes verification (Route 1 has 2 schedules, Route 2 has 1 schedule)
    const busRoutes = detailsData.data?.routes;
    assert(Array.isArray(busRoutes) && busRoutes.length === 2, 'Routes array contains exactly 2 distinct routes (deduplicated)');
    assert(busRoutes.some((r: any) => r.id === route1Id), 'Routes array contains Route 1');
    assert(busRoutes.some((r: any) => r.id === route2Id), 'Routes array contains Route 2');

    // Check no duplicate route1 in routes array
    const route1Occurrences = busRoutes.filter((r: any) => r.id === route1Id);
    assert(route1Occurrences.length === 1, 'Route 1 appears exactly once in routes array despite having 2 schedules');

    // -------------------------------------------------------------------------
    console.log('\n--- 11. Bus Details: Custom Date Override ---');
    const futDetailsRes = await fetch(`${baseUrl}/api/passenger/buses/${busFutureSchedId}?date=2030-01-01`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const futDetailsData = await futDetailsRes.json();
    assert(futDetailsRes.status === 200, 'Bus details with custom valid date returns HTTP 200');
    assert(futDetailsData.data?.bus?.id === busFutureSchedId, 'Bus details matches busFutureSchedId');
    assert(futDetailsData.data?.schedules?.some((s: any) => s.id === s12.insertId), 'Contains future schedule s12');

    // -------------------------------------------------------------------------
    console.log('\n--- 12. Bus Details: Ineligible / Inactive / Nonexistent Returns 404 ---');
    // Non-existent ID
    const notFoundRes = await fetch(`${baseUrl}/api/passenger/buses/99999999`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(notFoundRes.status === 404, 'Non-existent bus ID returns HTTP 404');

    // Inactive Bus
    const inactiveBusRes = await fetch(`${baseUrl}/api/passenger/buses/${busInactiveId}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(inactiveBusRes.status === 404, 'Inactive bus returns HTTP 404');

    // Pending Operator Bus
    const pendingOpBusRes = await fetch(`${baseUrl}/api/passenger/buses/${busPendingOpId}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(pendingOpBusRes.status === 404, 'Bus under pending operator returns HTTP 404');

    // Bus with No Schedules
    const noSchedBusRes = await fetch(`${baseUrl}/api/passenger/buses/${busNoSchedId}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(noSchedBusRes.status === 404, 'Bus with no schedules returns HTTP 404');

    // Bus with Inactive Schedules Only
    const inacSchedBusRes = await fetch(`${baseUrl}/api/passenger/buses/${busInactiveSchedId}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(inacSchedBusRes.status === 404, 'Bus with inactive schedules returns HTTP 404');

    // Bus with Schedule on Inactive Route
    const inacRouteBusRes = await fetch(`${baseUrl}/api/passenger/buses/${busInactiveRouteId}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(inacRouteBusRes.status === 404, 'Bus with schedule on inactive route returns HTTP 404');

    // Bus with Weekday Mismatch
    const wkdayBusRes = await fetch(`${baseUrl}/api/passenger/buses/${busWeekdayMismatchId}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(wkdayBusRes.status === 404, 'Bus with weekday mismatch returns HTTP 404');

    // Bus with Expired Schedule
    const expBusRes = await fetch(`${baseUrl}/api/passenger/buses/${busExpiredSchedId}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(expBusRes.status === 404, 'Bus with expired schedule returns HTTP 404');

    // Bus with Future Schedule queried for today
    const futBusTodayRes = await fetch(`${baseUrl}/api/passenger/buses/${busFutureSchedId}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(futBusTodayRes.status === 404, 'Bus with future schedule queried for today returns HTTP 404');

    // -------------------------------------------------------------------------
    console.log('\n--- 13. Bus Details: Parameter Validation (400) ---');
    const zeroBusIdRes = await fetch(`${baseUrl}/api/passenger/buses/0`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(zeroBusIdRes.status === 400, 'busId=0 returns HTTP 400');

    const negBusIdRes = await fetch(`${baseUrl}/api/passenger/buses/-10`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(negBusIdRes.status === 400, 'busId=-10 returns HTTP 400');

    const strBusIdRes = await fetch(`${baseUrl}/api/passenger/buses/xyz`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(strBusIdRes.status === 400, 'busId="xyz" returns HTTP 400');

    const badDateDetailsRes = await fetch(`${baseUrl}/api/passenger/buses/${busMultiSchedId}?date=2025-02-29`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(badDateDetailsRes.status === 400, 'Non-leap 2025-02-29 returns HTTP 400');


    // =========================================================================
    // PART 3: Security, Privacy & RBAC Enforcement
    // =========================================================================
    console.log('\n--- 14. Security & RBAC Enforcement ---');
    // Unauthenticated
    const unauthListRes = await fetch(`${baseUrl}/api/passenger/buses`);
    assert(unauthListRes.status === 401, 'Unauthenticated bus listing returns HTTP 401');

    const unauthDetailsRes = await fetch(`${baseUrl}/api/passenger/buses/${busMultiSchedId}`);
    assert(unauthDetailsRes.status === 401, 'Unauthenticated bus details returns HTTP 401');

    // Staff Forbidden
    const staffListRes = await fetch(`${baseUrl}/api/passenger/buses`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert(staffListRes.status === 403, 'Staff token on bus listing returns HTTP 403 Forbidden');

    const staffDetailsRes = await fetch(`${baseUrl}/api/passenger/buses/${busMultiSchedId}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert(staffDetailsRes.status === 403, 'Staff token on bus details returns HTTP 403 Forbidden');

    // Admin Forbidden
    const adminListRes = await fetch(`${baseUrl}/api/passenger/buses`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(adminListRes.status === 403, 'Admin token on bus listing returns HTTP 403 Forbidden');

    const adminDetailsRes = await fetch(`${baseUrl}/api/passenger/buses/${busMultiSchedId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(adminDetailsRes.status === 403, 'Admin token on bus details returns HTTP 403 Forbidden');

    // -------------------------------------------------------------------------
    console.log('\n--- 15. Privacy & Sensitive Field Suppression ---');
    const sampleBusItem = listData1.data?.buses?.[0];
    assert(sampleBusItem?.chassis_number === undefined, 'Bus listing: chassis_number is not exposed');
    assert(sampleBusItem?.fitness_expiry === undefined, 'Bus listing: fitness_expiry is not exposed');
    assert(sampleBusItem?.insurance_expiry === undefined, 'Bus listing: insurance_expiry is not exposed');
    assert(sampleBusItem?.permit_expiry === undefined, 'Bus listing: permit_expiry is not exposed');
    assert(sampleBusItem?.operator?.contact_phone === undefined, 'Bus listing: operator contact_phone is not exposed');
    assert(sampleBusItem?.operator?.contact_email === undefined, 'Bus listing: operator contact_email is not exposed');
    assert(sampleBusItem?.operator?.address === undefined, 'Bus listing: operator address is not exposed');

    const sampleBusDetail = detailsData.data?.bus;
    assert(sampleBusDetail?.chassis_number === undefined, 'Bus details: chassis_number is not exposed');
    assert(sampleBusDetail?.fitness_expiry === undefined, 'Bus details: fitness_expiry is not exposed');
    assert(sampleBusDetail?.insurance_expiry === undefined, 'Bus details: insurance_expiry is not exposed');
    assert(sampleBusDetail?.permit_expiry === undefined, 'Bus details: permit_expiry is not exposed');
    assert(detailsData.data?.operator?.contact_phone === undefined, 'Bus details: operator contact_phone is not exposed');
    assert(detailsData.data?.operator?.contact_email === undefined, 'Bus details: operator contact_email is not exposed');
    assert(detailsData.data?.operator?.address === undefined, 'Bus details: operator address is not exposed');

  } catch (err: any) {
    console.error('Unhandled test exception:', err);
    failed++;
  } finally {
    // -------------------------------------------------------------------------
    // Teardown of All Test Fixtures in Reverse Foreign Key Order
    // -------------------------------------------------------------------------
    console.log('\n--- [TEARDOWN] Cleaning up test fixtures in reverse FK order ---');
    try {
      if (scheduleIds.length > 0) {
        await db.query(`DELETE FROM schedules WHERE id IN (${scheduleIds.join(',')})`);
      }
      if (routeStopIds.length > 0) {
        await db.query(`DELETE FROM route_stops WHERE id IN (${routeStopIds.join(',')})`);
      }
      if (routeIds.length > 0) {
        await db.query(`DELETE FROM routes WHERE id IN (${routeIds.join(',')})`);
      }
      if (busIds.length > 0) {
        await db.query(`DELETE FROM buses WHERE id IN (${busIds.join(',')})`);
      }
      if (stopIds.length > 0) {
        await db.query(`DELETE FROM bus_stops WHERE id IN (${stopIds.join(',')})`);
      }
      if (operatorIds.length > 0) {
        await db.query(`DELETE FROM operators WHERE id IN (${operatorIds.join(',')})`);
      }
      if (tempUserIds.length > 0) {
        await db.query(`DELETE FROM users WHERE id IN (${tempUserIds.join(',')})`);
      }
      console.log('  ✔ All test fixtures cleaned up successfully.');
    } catch (cleanupErr) {
      console.error('  ✖ Error during cleanup:', cleanupErr);
    }

    server.close();
    await db.end();
  }

  console.log('\n================================================================');
  console.log(`Test Execution Finished: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
