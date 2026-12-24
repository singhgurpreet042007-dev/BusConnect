import http from 'http';
import jwt from 'jsonwebtoken';
import app from '../app';
import { db } from '../config/database';
import { config } from '../config/env';
import { signAuthToken } from '../utils/jwt.util';
import { getIndiaOperatingDate } from '../utils/date.util';

/**
 * BusConnect – Stage 3, Step 2: Passenger Search API Verification Test Suite
 * Fully automated tests for GET /api/passenger/search covering all 14 scenarios.
 */

async function runTests() {
  console.log('================================================================');
  console.log('BusConnect Stage 3 – Step 2: Passenger Search API Test Suite');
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
      const tempAdminEmail = `admin_search_${runId}@example.com`;
      const [insertAdmin] = await db.query<any>(
        `INSERT INTO users (name, email, phone, password_hash, role, is_active)
         VALUES ('Search Admin', ?, '9800000099', 'dummyhash', 'admin', 1)`,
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
    // Approved Operator
    const [opApprovedRes] = await db.query<any>(
      `INSERT INTO operators (name, contact_email, contact_phone, registration_number, operator_code, status, approved_at)
       VALUES (?, ?, '9811111111', ?, ?, 'approved', NOW())`,
      [
        `Search Op Approved ${runId}`,
        `op_app_${runId}@example.com`,
        `REG-APP-${runId}`,
        `OP-APP-${runId}`,
      ]
    );
    const approvedOpId = opApprovedRes.insertId;
    operatorIds.push(approvedOpId);

    // Pending Operator
    const [opPendingRes] = await db.query<any>(
      `INSERT INTO operators (name, contact_email, contact_phone, registration_number, operator_code, status)
       VALUES (?, ?, '9811111112', ?, ?, 'pending')`,
      [
        `Search Op Pending ${runId}`,
        `op_pnd_${runId}@example.com`,
        `REG-PND-${runId}`,
        `OP-PND-${runId}`,
      ]
    );
    const pendingOpId = opPendingRes.insertId;
    operatorIds.push(pendingOpId);

    // -------------------------------------------------------------------------
    // Create Isolated Bus Stops
    // -------------------------------------------------------------------------
    const uniqueCityFrom = `Kangra_${runId}`;
    const uniqueCityTo = `Shimla_${runId}`;

    const stopsData = [
      { name: `Kangra Main Terminal ${runId}`, city: uniqueCityFrom, landmark: 'Near Bus Stand', lat: 32.0998, lng: 76.2691, active: 1 },
      { name: `Kangra Bypass Junction ${runId}`, city: uniqueCityFrom, landmark: 'Bypass Road', lat: 32.0800, lng: 76.2500, active: 1 },
      { name: `Palampur Chowk ${runId}`, city: `Palampur_${runId}`, landmark: 'Main Market', lat: 32.1109, lng: 76.5363, active: 1 },
      { name: `Mandi ISBT ${runId}`, city: `Mandi_${runId}`, landmark: 'River Bank', lat: 31.7087, lng: 76.9320, active: 1 },
      { name: `Shimla Old Stand ${runId}`, city: uniqueCityTo, landmark: 'The Mall', lat: 31.1048, lng: 77.1734, active: 1 },
      { name: `Shimla ISBT Tutikandi ${runId}`, city: uniqueCityTo, landmark: 'Tutikandi', lat: 31.0967, lng: 77.1524, active: 1 },
      { name: `Inactive Kangra Stop ${runId}`, city: uniqueCityFrom, landmark: 'Closed Stop', lat: 32.0700, lng: 76.2400, active: 0 },
    ];

    const createdStops: number[] = [];
    for (const s of stopsData) {
      const [stopRes] = await db.query<any>(
        `INSERT INTO bus_stops (name, city, landmark, latitude, longitude, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [s.name, s.city, s.landmark, s.lat, s.lng, s.active]
      );
      createdStops.push(stopRes.insertId);
      stopIds.push(stopRes.insertId);
    }

    const [stopKng1, stopKng2, stopPalampur, stopMandi, stopShm1, stopShm2, stopInactive] = createdStops;

    // -------------------------------------------------------------------------
    // Create Isolated Buses
    // -------------------------------------------------------------------------
    // 1. Active bus 1 for approved operator
    const [busAct1Res] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'AC Volvo 9400', 'Volvo', 'B11R', 45, 1)`,
      [approvedOpId, `HP-ACT1-${runId}`]
    );
    const busAct1Id = busAct1Res.insertId;
    busIds.push(busAct1Id);

    // 2. Active bus 2 for approved operator (for second service)
    const [busAct2Res] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Deluxe Non-AC', 'Tata', 'Starbus', 40, 1)`,
      [approvedOpId, `HP-ACT2-${runId}`]
    );
    const busAct2Id = busAct2Res.insertId;
    busIds.push(busAct2Id);

    // 3. Inactive bus for approved operator
    const [busInacRes] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'AC Sleeper', 'Ashok Leyland', 'Viking', 36, 0)`,
      [approvedOpId, `HP-INAC-${runId}`]
    );
    const busInacId = busInacRes.insertId;
    busIds.push(busInacId);

    // 4. Active bus for pending operator
    const [busPndRes] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Standard 2x2', 'Eicher', 'Skyline', 42, 1)`,
      [pendingOpId, `HP-PND-${runId}`]
    );
    const busPndId = busPndRes.insertId;
    busIds.push(busPndId);

    // -------------------------------------------------------------------------
    // Create Isolated Routes
    // -------------------------------------------------------------------------
    // Route 1: Active route from Kangra to Shimla (Approved Op)
    const [route1Res] = await db.query<any>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, ?, ?, 220.00, 360, 1)`,
      [approvedOpId, `Kangra to Shimla Highway Express ${runId}`, `KNG-SHM-${runId}`, uniqueCityFrom, uniqueCityTo]
    );
    const route1Id = route1Res.insertId;
    routeIds.push(route1Id);

    // Route 2: Inactive route (Approved Op)
    const [route2Res] = await db.query<any>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, ?, ?, 220.00, 360, 0)`,
      [approvedOpId, `Inactive Kangra to Shimla ${runId}`, `INACT-${runId}`, uniqueCityFrom, uniqueCityTo]
    );
    const route2Id = route2Res.insertId;
    routeIds.push(route2Id);

    // Route 3: Active route under Pending Op
    const [route3Res] = await db.query<any>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, ?, ?, 220.00, 360, 1)`,
      [pendingOpId, `Pending Op Kangra to Shimla ${runId}`, `PND-${runId}`, uniqueCityFrom, uniqueCityTo]
    );
    const route3Id = route3Res.insertId;
    routeIds.push(route3Id);

    // -------------------------------------------------------------------------
    // Create Route Stops (Ordered stops)
    // -------------------------------------------------------------------------
    // Route 1 stops:
    // Order 1: Kangra Main (0 km, 0 min)
    // Order 2: Kangra Bypass (5 km, 10 min)  <-- duplicate source city
    // Order 3: Palampur Chowk (35 km, 60 min)
    // Order 4: Mandi ISBT (110 km, 180 min)
    // Order 5: Shimla Old Stand (215 km, 345 min) <-- earliest destination stop
    // Order 6: Shimla ISBT Tutikandi (220 km, 360 min) <-- second destination stop
    const route1Stops = [
      { stopId: stopKng1, order: 1, dist: 0.00, mins: 0 },
      { stopId: stopKng2, order: 2, dist: 5.00, mins: 10 },
      { stopId: stopPalampur, order: 3, dist: 35.00, mins: 60 },
      { stopId: stopMandi, order: 4, dist: 110.00, mins: 180 },
      { stopId: stopShm1, order: 5, dist: 215.00, mins: 345 },
      { stopId: stopShm2, order: 6, dist: 220.00, mins: 360 },
    ];

    for (const rs of route1Stops) {
      const [rsRes] = await db.query<any>(
        `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
         VALUES (?, ?, ?, ?, ?)`,
        [route1Id, rs.stopId, rs.order, rs.dist, rs.mins]
      );
      routeStopIds.push(rsRes.insertId);
    }

    // Route 2 stops (inactive route)
    for (const rs of [{ stopId: stopKng1, order: 1, dist: 0.00, mins: 0 }, { stopId: stopShm1, order: 2, dist: 220.00, mins: 360 }]) {
      const [rsRes] = await db.query<any>(
        `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
         VALUES (?, ?, ?, ?, ?)`,
        [route2Id, rs.stopId, rs.order, rs.dist, rs.mins]
      );
      routeStopIds.push(rsRes.insertId);
    }

    // Route 3 stops (pending op route)
    for (const rs of [{ stopId: stopKng1, order: 1, dist: 0.00, mins: 0 }, { stopId: stopShm1, order: 2, dist: 220.00, mins: 360 }]) {
      const [rsRes] = await db.query<any>(
        `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
         VALUES (?, ?, ?, ?, ?)`,
        [route3Id, rs.stopId, rs.order, rs.dist, rs.mins]
      );
      routeStopIds.push(rsRes.insertId);
    }

    // -------------------------------------------------------------------------
    // Create Isolated Schedules
    // -------------------------------------------------------------------------
    const { operatingDate, dayOfWeek } = getIndiaOperatingDate();
    const allDays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
    const nonTodayDays = allDays.filter((d) => d !== dayOfWeek).join(',');

    // Sched 1: Valid departure 1 (08:30:00) on Route 1 with busAct1
    const [s1] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '08:30:00', '14:30:00', 'mon,tue,wed,thu,fri,sat,sun', ?, NULL, 1)`,
      [approvedOpId, route1Id, busAct1Id, operatingDate]
    );
    scheduleIds.push(s1.insertId);

    // Sched 2: Valid departure 2 (16:00:00) on Route 1 with busAct2
    const [s2] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '16:00:00', '22:00:00', 'mon,tue,wed,thu,fri,sat,sun', ?, NULL, 1)`,
      [approvedOpId, route1Id, busAct2Id, operatingDate]
    );
    scheduleIds.push(s2.insertId);

    // Sched 3: Inactive Bus on Route 1 (busInacId is_active = 0)
    const [s3] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '10:00:00', '16:00:00', 'mon,tue,wed,thu,fri,sat,sun', ?, NULL, 1)`,
      [approvedOpId, route1Id, busInacId, operatingDate]
    );
    scheduleIds.push(s3.insertId);

    // Sched 4: Schedule not running today (operating_days excludes today's day of week)
    const [s4] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '11:00:00', '17:00:00', ?, ?, NULL, 1)`,
      [approvedOpId, route1Id, busAct1Id, nonTodayDays, operatingDate]
    );
    scheduleIds.push(s4.insertId);

    // Sched 5: Expired Schedule (valid_until in past: 2020-01-01 to 2020-12-31)
    const [s5] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '12:00:00', '18:00:00', 'mon,tue,wed,thu,fri,sat,sun', '2020-01-01', '2020-12-31', 1)`,
      [approvedOpId, route1Id, busAct1Id]
    );
    scheduleIds.push(s5.insertId);

    // Sched 6: Future Schedule (valid_from in future: 2035-01-01 to 2035-12-31)
    const [s6] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '13:00:00', '19:00:00', 'mon,tue,wed,thu,fri,sat,sun', '2035-01-01', '2035-12-31', 1)`,
      [approvedOpId, route1Id, busAct1Id]
    );
    scheduleIds.push(s6.insertId);

    // Sched 7: Inactive Schedule (is_active = 0)
    const [s7] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '14:00:00', '20:00:00', 'mon,tue,wed,thu,fri,sat,sun', ?, NULL, 0)`,
      [approvedOpId, route1Id, busAct1Id, operatingDate]
    );
    scheduleIds.push(s7.insertId);

    // Sched 8: Schedule on Pending Op Route
    const [s8] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '09:00:00', '15:00:00', 'mon,tue,wed,thu,fri,sat,sun', ?, NULL, 1)`,
      [pendingOpId, route3Id, busPndId, operatingDate]
    );
    scheduleIds.push(s8.insertId);

    console.log(`[SETUP] Test fixtures created successfully. Operating Date: ${operatingDate} (${dayOfWeek})\n`);

    // =========================================================================
    // Test 1: Valid source & destination search returning matching buses/routes (200)
    // =========================================================================
    console.log('--- 1. Valid Source/Destination Search (200 OK) ---');
    const validRes = await fetch(
      `${baseUrl}/api/passenger/search?source=${encodeURIComponent(uniqueCityFrom)}&destination=${encodeURIComponent(uniqueCityTo)}`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    const validData = await validRes.json();

    assert(validRes.status === 200, 'Valid search returns HTTP 200');
    assert(validData.status === 'success', 'Response status is "success"');
    assert(validData.data?.search?.source === uniqueCityFrom, 'Echoes searched source');
    assert(validData.data?.search?.destination === uniqueCityTo, 'Echoes searched destination');
    assert(validData.data?.search?.operatingDate === operatingDate, 'Uses correct India operating date');
    assert(validData.data?.search?.dayOfWeek === dayOfWeek, 'Uses correct India day of week');
    assert(validData.data?.pagination?.total === 2, 'Finds exactly 2 active matching schedules', `Found: ${validData.data?.pagination?.total}`);
    assert(validData.data?.results?.length === 2, 'Results array length matches pagination limit/total');

    const firstResult = validData.data?.results?.[0];
    assert(firstResult?.route?.id === route1Id, 'First result links to Route 1');
    assert(firstResult?.route?.originCity === uniqueCityFrom, 'Route origin city matches');
    assert(firstResult?.operator?.id === approvedOpId, 'Operator is approved operator');
    assert(firstResult?.bus?.id === busAct1Id, 'Bus is active Bus 1');
    assert(firstResult?.schedule?.departureTime === '08:30:00', 'Ordered by departure time: 08:30:00 first');

    // Verify stop pair details & stop order
    assert(firstResult?.boardingStop?.id === stopKng1, 'Boarding stop is earliest origin stop (Kangra Terminal, order 1)');
    assert(firstResult?.boardingStop?.stopOrder === 1, 'Boarding stopOrder is 1');
    assert(firstResult?.alightingStop?.id === stopShm1, 'Alighting stop is earliest destination stop (Shimla Old Stand, order 5)');
    assert(firstResult?.alightingStop?.stopOrder === 5, 'Alighting stopOrder is 5');
    assert(firstResult?.boardingStop?.stopOrder < firstResult?.alightingStop?.stopOrder, 'Boarding stopOrder < Alighting stopOrder');
    assert(firstResult?.segment?.distanceKm === 215, 'Segment distance is 215 km (215 - 0)');
    assert(firstResult?.segment?.estimatedMinutes === 345, 'Segment estimated minutes is 345 mins (345 - 0)');

    // Verify no password hash or sensitive internal details exposed
    assert(firstResult?.operator?.contact_phone === undefined, 'No operator contact_phone exposed');
    assert(firstResult?.bus?.chassis_number === undefined, 'No bus chassis_number exposed');
    assert(firstResult?.password_hash === undefined, 'No password_hash exposed');

    // =========================================================================
    // Test 2: Reverse-direction route rejection
    // =========================================================================
    console.log('\n--- 2. Reverse-Direction Route Rejection ---');
    const reverseRes = await fetch(
      `${baseUrl}/api/passenger/search?source=${encodeURIComponent(uniqueCityTo)}&destination=${encodeURIComponent(uniqueCityFrom)}`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    const reverseData = await reverseRes.json();

    assert(reverseRes.status === 200, 'Reverse search returns HTTP 200');
    assert(reverseData.data?.results?.length === 0, 'Reverse search returns empty results array');
    assert(reverseData.data?.pagination?.total === 0, 'Reverse search total count is 0');

    // =========================================================================
    // Test 3: Invalid or unknown stops
    // =========================================================================
    console.log('\n--- 3. Invalid or Unknown Stops ---');
    const unknownRes = await fetch(
      `${baseUrl}/api/passenger/search?source=NonExistentCity_${runId}&destination=${encodeURIComponent(uniqueCityTo)}`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    const unknownData = await unknownRes.json();

    assert(unknownRes.status === 200, 'Unknown stops search returns HTTP 200');
    assert(unknownData.data?.results?.length === 0, 'Unknown stops search returns empty array');
    assert(unknownData.data?.pagination?.total === 0, 'Unknown stops total count is 0');

    // =========================================================================
    // Test 4: Same source and destination rejected (400)
    // =========================================================================
    console.log('\n--- 4. Same Source and Destination Rejected (400) ---');
    const sameRes = await fetch(
      `${baseUrl}/api/passenger/search?source=Shimla&destination=shimla`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    const sameData = await sameRes.json();

    assert(sameRes.status === 400, 'Identical source & destination returns HTTP 400');
    assert(sameData.status === 'error', 'Response status is "error"');
    assert(sameData.message?.toLowerCase().includes('source and destination cannot be the same'), 'Clear error message on identical source/destination');

    const sameWhitespaceRes = await fetch(
      `${baseUrl}/api/passenger/search?source=%20Kangra%20&destination=kangra`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    assert(sameWhitespaceRes.status === 400, 'Identical source & destination with whitespace returns HTTP 400');

    // =========================================================================
    // Test 5: Missing query parameters rejected (400)
    // =========================================================================
    console.log('\n--- 5. Missing Query Parameters Rejected (400) ---');
    const missingBothRes = await fetch(`${baseUrl}/api/passenger/search`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(missingBothRes.status === 400, 'Missing all parameters returns HTTP 400');

    const missingDestRes = await fetch(`${baseUrl}/api/passenger/search?source=Kangra`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(missingDestRes.status === 400, 'Missing destination returns HTTP 400');

    const missingSourceRes = await fetch(`${baseUrl}/api/passenger/search?destination=Shimla`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(missingSourceRes.status === 400, 'Missing source returns HTTP 400');

    const emptySourceRes = await fetch(`${baseUrl}/api/passenger/search?source=%20%20&destination=Shimla`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(emptySourceRes.status === 400, 'Whitespace-only source returns HTTP 400');

    // =========================================================================
    // Test 6: Pagination parameters
    // =========================================================================
    console.log('\n--- 6. Pagination Parameters ---');
    // Page 1 with limit 1
    const page1Res = await fetch(
      `${baseUrl}/api/passenger/search?source=${encodeURIComponent(uniqueCityFrom)}&destination=${encodeURIComponent(uniqueCityTo)}&page=1&limit=1`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    const page1Data = await page1Res.json();

    assert(page1Res.status === 200, 'Page 1 limit 1 returns HTTP 200');
    assert(page1Data.data?.pagination?.page === 1, 'Pagination page is 1');
    assert(page1Data.data?.pagination?.limit === 1, 'Pagination limit is 1');
    assert(page1Data.data?.pagination?.total === 2, 'Pagination total count is 2');
    assert(page1Data.data?.pagination?.totalPages === 2, 'Pagination totalPages is 2');
    assert(page1Data.data?.results?.length === 1, 'Results length is 1');
    assert(page1Data.data?.results?.[0]?.schedule?.id === s1.insertId, 'Page 1 has departure 1 (08:30:00)');

    // Page 2 with limit 1
    const page2Res = await fetch(
      `${baseUrl}/api/passenger/search?source=${encodeURIComponent(uniqueCityFrom)}&destination=${encodeURIComponent(uniqueCityTo)}&page=2&limit=1`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    const page2Data = await page2Res.json();

    assert(page2Res.status === 200, 'Page 2 limit 1 returns HTTP 200');
    assert(page2Data.data?.pagination?.page === 2, 'Pagination page is 2');
    assert(page2Data.data?.results?.length === 1, 'Results length is 1');
    assert(page2Data.data?.results?.[0]?.schedule?.id === s2.insertId, 'Page 2 has departure 2 (16:00:00)');

    // Invalid pagination values
    const invalidPageRes = await fetch(
      `${baseUrl}/api/passenger/search?source=Kangra&destination=Shimla&page=0`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    assert(invalidPageRes.status === 400, 'page=0 rejected with HTTP 400');

    const negativePageRes = await fetch(
      `${baseUrl}/api/passenger/search?source=Kangra&destination=Shimla&page=-5`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    assert(negativePageRes.status === 400, 'page=-5 rejected with HTTP 400');

    const invalidLimitRes = await fetch(
      `${baseUrl}/api/passenger/search?source=Kangra&destination=Shimla&limit=0`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    assert(invalidLimitRes.status === 400, 'limit=0 rejected with HTTP 400');

    const excessiveLimitRes = await fetch(
      `${baseUrl}/api/passenger/search?source=Kangra&destination=Shimla&limit=51`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    assert(excessiveLimitRes.status === 400, 'limit=51 (>50) rejected with HTTP 400');

    // =========================================================================
    // Test 7: Inactive bus exclusion
    // =========================================================================
    console.log('\n--- 7. Inactive Bus Exclusion ---');
    // s3 is linked to busInacId (is_active = 0)
    const allMatchingSchedIds = validData.data?.results?.map((r: any) => r.schedule.id);
    assert(!allMatchingSchedIds.includes(s3.insertId), 'Inactive bus schedule (s3) is strictly excluded from search results');

    // =========================================================================
    // Test 8: Inactive / unapproved operator exclusion
    // =========================================================================
    console.log('\n--- 8. Inactive / Unapproved Operator Exclusion ---');
    // s8 is linked to route3Id (pendingOpId status = 'pending')
    assert(!allMatchingSchedIds.includes(s8.insertId), 'Pending operator schedule (s8) is strictly excluded from search results');

    // =========================================================================
    // Test 9: Operating-day filtering
    // =========================================================================
    console.log('\n--- 9. Operating-Day Filtering ---');
    // s4 is linked to nonTodayDays
    assert(!allMatchingSchedIds.includes(s4.insertId), 'Schedule not operating today (s4) is strictly excluded from search results');

    // =========================================================================
    // Test 10: Schedule date validity (valid_from / valid_until)
    // =========================================================================
    console.log('\n--- 10. Schedule Date Validity ---');
    // s5 is expired in 2020
    assert(!allMatchingSchedIds.includes(s5.insertId), 'Expired schedule (s5) is strictly excluded from search results');
    // s6 is future in 2035
    assert(!allMatchingSchedIds.includes(s6.insertId), 'Future schedule (s6) is strictly excluded from search results');
    // s7 has is_active = 0
    assert(!allMatchingSchedIds.includes(s7.insertId), 'Deactivated schedule (s7) is strictly excluded from search results');

    // =========================================================================
    // Test 11: Duplicate result prevention & Earliest stop-pair ranking
    // =========================================================================
    console.log('\n--- 11. Duplicate Result Prevention & Earliest Stop Pair ---');
    // Route 1 has 2 origin stops (stopKng1 order 1, stopKng2 order 2)
    // and 2 destination stops (stopShm1 order 5, stopShm2 order 6)
    // Without window ranking, this would produce 2 x 2 = 4 rows per schedule = 8 total.
    // With ranking, it must produce exactly 1 row per schedule = 2 total.
    assert(validData.data?.results?.length === 2, 'Exactly 1 result returned per schedule despite multiple matching stop pairs');
    assert(
      validData.data?.results?.[0]?.boardingStop?.id === stopKng1,
      'Selects earliest origin stop (stopKng1 order 1)'
    );
    assert(
      validData.data?.results?.[0]?.alightingStop?.id === stopShm1,
      'Selects earliest destination stop (stopShm1 order 5)'
    );

    // Intermediate stops query: Palampur to Mandi
    const intermediateRes = await fetch(
      `${baseUrl}/api/passenger/search?source=Palampur_${runId}&destination=Mandi_${runId}`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    const intermediateData = await intermediateRes.json();

    assert(intermediateRes.status === 200, 'Intermediate stops search returns HTTP 200');
    assert(intermediateData.data?.results?.length === 2, 'Intermediate stops search matches both active schedules');
    const interResult = intermediateData.data?.results?.[0];
    assert(interResult?.boardingStop?.id === stopPalampur, 'Intermediate boarding stop is Palampur (order 3)');
    assert(interResult?.alightingStop?.id === stopMandi, 'Intermediate alighting stop is Mandi (order 4)');
    assert(interResult?.segment?.distanceKm === 75, 'Intermediate segment distance: 110 - 35 = 75 km');
    assert(interResult?.segment?.estimatedMinutes === 120, 'Intermediate segment estimated minutes: 180 - 60 = 120 mins');

    // =========================================================================
    // Test 12: Unauthenticated request rejected (401)
    // =========================================================================
    console.log('\n--- 12. Unauthenticated Request Rejected (401) ---');
    const unauthRes = await fetch(
      `${baseUrl}/api/passenger/search?source=Kangra&destination=Shimla`
    );
    const unauthData = await unauthRes.json();

    assert(unauthRes.status === 401, 'Unauthenticated search returns HTTP 401');
    assert(unauthData.status === 'error', 'Unauthenticated response status is "error"');

    // =========================================================================
    // Test 13: Staff and Admin accounts rejected (403)
    // =========================================================================
    console.log('\n--- 13. Staff and Admin Accounts Rejected (403) ---');
    const staffRes = await fetch(
      `${baseUrl}/api/passenger/search?source=Kangra&destination=Shimla`,
      { headers: { Authorization: `Bearer ${staffToken}` } }
    );
    const staffData = await staffRes.json();

    assert(staffRes.status === 403, 'Staff token rejected with HTTP 403 Forbidden');
    assert(staffData.status === 'error', 'Staff response status is "error"');
    assert(staffData.message?.includes('Requires one of the following roles: passenger'), 'Clear role authorization error');

    const adminRes = await fetch(
      `${baseUrl}/api/passenger/search?source=Kangra&destination=Shimla`,
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const adminData = await adminRes.json();

    assert(adminRes.status === 403, 'Admin token rejected with HTTP 403 Forbidden');
    assert(adminData.status === 'error', 'Admin response status is "error"');

    // =========================================================================
    // Test 14: Empty results when no routes operate on requested day
    // =========================================================================
    console.log('\n--- 14. Empty Results When No Routes Operate on Requested Day ---');
    // Using a date in the past where validity had expired (e.g. 2019-01-01)
    const pastDateRes = await fetch(
      `${baseUrl}/api/passenger/search?source=${encodeURIComponent(uniqueCityFrom)}&destination=${encodeURIComponent(uniqueCityTo)}&date=2019-01-01`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    const pastDateData = await pastDateRes.json();

    assert(pastDateRes.status === 200, 'Search with date where no routes operate returns HTTP 200');
    assert(pastDateData.data?.results?.length === 0, 'Results array is empty for non-operational date');
    assert(pastDateData.data?.pagination?.total === 0, 'Total count is 0');
    assert(pastDateData.data?.search?.operatingDate === '2019-01-01', 'Echoes requested date');

    // Test invalid date parameter validation
    const invalidDateRes = await fetch(
      `${baseUrl}/api/passenger/search?source=Kangra&destination=Shimla&date=2026-02-31`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    assert(invalidDateRes.status === 400, 'Invalid calendar date in "date" parameter rejected with HTTP 400');

    // =========================================================================
    // Test 15: Special Characters / LIKE Wildcard Escaping
    // =========================================================================
    console.log('\n--- 15. LIKE Wildcard Escaping Safety ---');
    const wildcardRes = await fetch(
      `${baseUrl}/api/passenger/search?source=%25&destination=Shimla`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    const wildcardData = await wildcardRes.json();
    assert(wildcardRes.status === 200, 'Searching literal "%" returns HTTP 200 safely');
    assert(wildcardData.data?.results?.length === 0, 'Literal "%" does not match everything like an unescaped wildcard');
  } catch (err: any) {
    console.error('Unhandled test exception:', err);
    failed++;
  } finally {
    // -------------------------------------------------------------------------
    // Guaranteed Teardown of All Test Fixtures in Reverse Foreign Key Order
    // -------------------------------------------------------------------------
    console.log('\n--- [TEARDOWN] Cleaning up test fixtures ---');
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
