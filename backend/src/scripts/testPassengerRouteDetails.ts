import http from 'http';
import jwt from 'jsonwebtoken';
import app from '../app';
import { db } from '../config/database';
import { config } from '../config/env';
import { signAuthToken } from '../utils/jwt.util';
import { getIndiaOperatingDate } from '../utils/date.util';

/**
 * BusConnect – Stage 3, Step 3: Passenger Route Details API Verification Test Suite
 * Fully automated tests for GET /api/passenger/routes/:id covering all required scenarios.
 */

async function runTests() {
  console.log('================================================================');
  console.log('BusConnect Stage 3 – Step 3: Passenger Route Details Test Suite');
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
      const tempAdminEmail = `admin_rd_${runId}@example.com`;
      const [insertAdmin] = await db.query<any>(
        `INSERT INTO users (name, email, phone, password_hash, role, is_active)
         VALUES ('Route Details Admin', ?, '9800000088', 'dummyhash', 'admin', 1)`,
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
       VALUES (?, ?, '9822222221', ?, ?, 'approved', NOW())`,
      [
        `RouteDetails Op Approved ${runId}`,
        `op_rd_app_${runId}@example.com`,
        `REG-RD-APP-${runId}`,
        `OP-RD-APP-${runId}`,
      ]
    );
    const approvedOpId = opApprovedRes.insertId;
    operatorIds.push(approvedOpId);

    // Pending Operator
    const [opPendingRes] = await db.query<any>(
      `INSERT INTO operators (name, contact_email, contact_phone, registration_number, operator_code, status)
       VALUES (?, ?, '9822222222', ?, ?, 'pending')`,
      [
        `RouteDetails Op Pending ${runId}`,
        `op_rd_pnd_${runId}@example.com`,
        `REG-RD-PND-${runId}`,
        `OP-RD-PND-${runId}`,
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
      { name: `Kangra Central Station ${runId}`, city: uniqueCityFrom, landmark: 'Near Civil Hospital', lat: 32.0998, lng: 76.2691, active: 1 },
      { name: `Palampur Chowk ${runId}`, city: `Palampur_${runId}`, landmark: 'Tea Gardens', lat: 32.1109, lng: 76.5363, active: 1 },
      { name: `Baijnath Temple Road ${runId}`, city: `Baijnath_${runId}`, landmark: 'Temple Gate', lat: 32.0520, lng: 76.6490, active: 1 },
      { name: `Mandi River Stand ${runId}`, city: `Mandi_${runId}`, landmark: 'Beas Bridge', lat: 31.7087, lng: 76.9320, active: 1 },
      { name: `Sundernagar Lake ${runId}`, city: `Sundernagar_${runId}`, landmark: 'Canal Bank', lat: 31.5300, lng: 76.8900, active: 1 },
      { name: `Shimla ISBT Tutikandi ${runId}`, city: uniqueCityTo, landmark: 'Tutikandi Junction', lat: 31.0967, lng: 77.1524, active: 1 },
      { name: `Inactive Stop ${runId}`, city: uniqueCityFrom, landmark: 'Closed Terminal', lat: 32.0700, lng: 76.2400, active: 0 },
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

    const [stopKng, stopPlm, stopBjn, stopMnd, stopSnd, stopShm, stopInac] = createdStops;

    // -------------------------------------------------------------------------
    // Create Isolated Buses
    // -------------------------------------------------------------------------
    // 1. Active bus 1 for approved operator
    const [busAct1Res] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'AC Luxury 2+2', 'Volvo', '9400 B11R', 45, 1)`,
      [approvedOpId, `HP-RD-ACT1-${runId}`]
    );
    const busAct1Id = busAct1Res.insertId;
    busIds.push(busAct1Id);

    // 2. Active bus 2 for approved operator
    const [busAct2Res] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Semi-Deluxe Non-AC', 'Tata', 'Starbus Ultra', 40, 1)`,
      [approvedOpId, `HP-RD-ACT2-${runId}`]
    );
    const busAct2Id = busAct2Res.insertId;
    busIds.push(busAct2Id);

    // 3. Inactive bus for approved operator
    const [busInacRes] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Ordinary Express', 'Ashok Leyland', 'Viking', 36, 0)`,
      [approvedOpId, `HP-RD-INAC-${runId}`]
    );
    const busInacId = busInacRes.insertId;
    busIds.push(busInacId);

    // 4. Bus for pending operator
    const [busPndRes] = await db.query<any>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Deluxe AC', 'Eicher', 'Skyline', 42, 1)`,
      [pendingOpId, `HP-RD-PND-${runId}`]
    );
    const busPndId = busPndRes.insertId;
    busIds.push(busPndId);

    // -------------------------------------------------------------------------
    // Create Isolated Routes
    // -------------------------------------------------------------------------
    // Route 1: Active route from Kangra to Shimla (Approved Op)
    const [route1Res] = await db.query<any>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, ?, ?, 230.50, 390, 1)`,
      [approvedOpId, `Kangra to Shimla Super Express ${runId}`, `RT-RD1-${runId}`, uniqueCityFrom, uniqueCityTo]
    );
    const route1Id = route1Res.insertId;
    routeIds.push(route1Id);

    // Route 2: Inactive route (Approved Op)
    const [route2Res] = await db.query<any>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, ?, ?, 230.50, 390, 0)`,
      [approvedOpId, `Inactive Route ${runId}`, `RT-RD2-${runId}`, uniqueCityFrom, uniqueCityTo]
    );
    const route2Id = route2Res.insertId;
    routeIds.push(route2Id);

    // Route 3: Active route under Pending Op
    const [route3Res] = await db.query<any>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, ?, ?, 230.50, 390, 1)`,
      [pendingOpId, `Pending Op Route ${runId}`, `RT-RD3-${runId}`, uniqueCityFrom, uniqueCityTo]
    );
    const route3Id = route3Res.insertId;
    routeIds.push(route3Id);

    // -------------------------------------------------------------------------
    // Create Route Stops (Ordered stops)
    // -------------------------------------------------------------------------
    const route1Stops = [
      { stopId: stopKng, order: 1, dist: 0.00, mins: 0 },
      { stopId: stopPlm, order: 2, dist: 35.00, mins: 60 },
      { stopId: stopBjn, order: 3, dist: 55.00, mins: 95 },
      { stopId: stopMnd, order: 4, dist: 110.00, mins: 180 },
      { stopId: stopSnd, order: 5, dist: 135.00, mins: 220 },
      { stopId: stopShm, order: 6, dist: 230.50, mins: 390 },
    ];

    for (const rs of route1Stops) {
      const [rsRes] = await db.query<any>(
        `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
         VALUES (?, ?, ?, ?, ?)`,
        [route1Id, rs.stopId, rs.order, rs.dist, rs.mins]
      );
      routeStopIds.push(rsRes.insertId);
    }

    // Attach inactive stop to route 1 to verify inactive stop filtering
    const [rsInacRes] = await db.query<any>(
      `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
       VALUES (?, ?, 7, 240.00, 410)`,
      [route1Id, stopInac]
    );
    routeStopIds.push(rsInacRes.insertId);

    // Stops for Route 2 & 3
    for (const rId of [route2Id, route3Id]) {
      const [rsA] = await db.query<any>(
        `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
         VALUES (?, ?, 1, 0.00, 0)`,
        [rId, stopKng]
      );
      routeStopIds.push(rsA.insertId);
      const [rsB] = await db.query<any>(
        `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
         VALUES (?, ?, 2, 230.50, 390)`,
        [rId, stopShm]
      );
      routeStopIds.push(rsB.insertId);
    }

    // -------------------------------------------------------------------------
    // Create Isolated Schedules
    // -------------------------------------------------------------------------
    const { operatingDate, dayOfWeek } = getIndiaOperatingDate();

    // Sched 1: Active schedule 1 on Route 1 (BusAct1)
    const [s1] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '07:00:00', '13:30:00', 'mon,tue,wed,thu,fri,sat,sun', ?, NULL, 1)`,
      [approvedOpId, route1Id, busAct1Id, operatingDate]
    );
    scheduleIds.push(s1.insertId);

    // Sched 2: Active schedule 2 on Route 1 (BusAct2)
    const [s2] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '15:00:00', '21:30:00', 'mon,tue,wed,thu,fri,sat,sun', ?, NULL, 1)`,
      [approvedOpId, route1Id, busAct2Id, operatingDate]
    );
    scheduleIds.push(s2.insertId);

    // Sched 3: Inactive Bus Schedule (busInacId is_active = 0)
    const [s3] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '09:00:00', '15:30:00', 'mon,tue,wed,thu,fri,sat,sun', ?, NULL, 1)`,
      [approvedOpId, route1Id, busInacId, operatingDate]
    );
    scheduleIds.push(s3.insertId);

    // Sched 4: Inactive Schedule (schedules.is_active = 0)
    const [s4] = await db.query<any>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, valid_until, is_active)
       VALUES (?, ?, ?, '11:00:00', '17:30:00', 'mon,tue,wed,thu,fri,sat,sun', ?, NULL, 0)`,
      [approvedOpId, route1Id, busAct1Id, operatingDate]
    );
    scheduleIds.push(s4.insertId);

    console.log(`[SETUP] Fixtures initialized for Route ${route1Id}. Operating Date: ${operatingDate} (${dayOfWeek})\n`);

    // =========================================================================
    // Test 1: Valid Route Details (200 OK)
    // =========================================================================
    console.log('--- 1. Valid Route Details (200 OK) ---');
    const validRes = await fetch(`${baseUrl}/api/passenger/routes/${route1Id}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const validData = await validRes.json();

    assert(validRes.status === 200, 'GET /api/passenger/routes/:id returns HTTP 200');
    assert(validData.status === 'success', 'Response status is "success"');
    assert(validData.data?.route?.id === route1Id, 'Route ID matches requested ID');
    assert(validData.data?.route?.name === `Kangra to Shimla Super Express ${runId}`, 'Route name matches');
    assert(validData.data?.route?.code === `RT-RD1-${runId}`, 'Route code matches');
    assert(validData.data?.route?.originCity === uniqueCityFrom, 'Origin city matches');
    assert(validData.data?.route?.destinationCity === uniqueCityTo, 'Destination city matches');
    assert(validData.data?.route?.totalDistanceKm === 230.5, 'Total distance km is 230.5');
    assert(validData.data?.route?.estimatedDurationMinutes === 390, 'Estimated duration minutes is 390');
    assert(validData.data?.route?.isActive === true, 'Route isActive is true');
    assert(validData.data?.segment === null, 'Segment is null when source/destination query params omitted');

    // =========================================================================
    // Test 2: Complete Ordered Stops
    // =========================================================================
    console.log('\n--- 2. Complete Ordered Stops Sequence ---');
    const stops = validData.data?.stops;
    assert(Array.isArray(stops) && stops.length === 6, 'Contains all 6 active stops in stops array (inactive stop excluded)');
    assert(stops[0]?.id === stopKng && stops[0]?.stopOrder === 1, 'Stop 1 is Kangra Central (order 1)');
    assert(stops[1]?.id === stopPlm && stops[1]?.stopOrder === 2, 'Stop 2 is Palampur Chowk (order 2)');
    assert(stops[2]?.id === stopBjn && stops[2]?.stopOrder === 3, 'Stop 3 is Baijnath Temple Road (order 3)');
    assert(stops[3]?.id === stopMnd && stops[3]?.stopOrder === 4, 'Stop 4 is Mandi River Stand (order 4)');
    assert(stops[4]?.id === stopSnd && stops[4]?.stopOrder === 5, 'Stop 5 is Sundernagar Lake (order 5)');
    assert(stops[5]?.id === stopShm && stops[5]?.stopOrder === 6, 'Stop 6 is Shimla ISBT Tutikandi (order 6)');

    let stopsInOrder = true;
    for (let i = 1; i < stops.length; i++) {
      if (stops[i].stopOrder <= stops[i - 1].stopOrder) {
        stopsInOrder = false;
        break;
      }
    }
    assert(stopsInOrder, 'All stops are sorted in strictly ascending stop_order sequence');

    // =========================================================================
    // Test 3: Correct Bus & Operator Information
    // =========================================================================
    console.log('\n--- 3. Correct Bus & Operator Information ---');
    const operator = validData.data?.operator;
    assert(operator?.id === approvedOpId, 'Operator ID matches approved operator');
    assert(operator?.name === `RouteDetails Op Approved ${runId}`, 'Operator name matches');
    assert(operator?.code === `OP-RD-APP-${runId}`, 'Operator code matches');

    // Verify top-level ambiguous singular bus is removed
    assert(validData.data?.bus === undefined, 'Ambiguous top-level singular bus is removed from response');

    // Verify all unique active buses appear in buses[]
    const buses = validData.data?.buses;
    assert(Array.isArray(buses) && buses.length === 2, 'Returns all 2 unique active buses serving the route in buses[]');
    assert(buses.some((b: any) => b.id === busAct1Id), 'buses[] contains Bus 1');
    assert(buses.some((b: any) => b.id === busAct2Id), 'buses[] contains Bus 2');

    const bus1 = buses.find((b: any) => b.id === busAct1Id);
    assert(bus1?.registrationNumber === `HP-RD-ACT1-${runId}`, 'Bus 1 registration number matches');
    assert(bus1?.busType === 'AC Luxury 2+2', 'Bus 1 bus type matches');
    assert(bus1?.manufacturer === 'Volvo', 'Bus 1 manufacturer matches');
    assert(bus1?.model === '9400 B11R', 'Bus 1 model matches');
    assert(bus1?.totalSeats === 45, 'Bus 1 seating capacity matches totalSeats');

    // Verify each schedule correctly references its exact assigned bus
    const sched1 = validData.data?.schedules?.find((s: any) => s.id === s1.insertId);
    assert(sched1?.bus?.id === busAct1Id, 'Schedule 1 correctly references its assigned Bus 1');
    const sched2 = validData.data?.schedules?.find((s: any) => s.id === s2.insertId);
    assert(sched2?.bus?.id === busAct2Id, 'Schedule 2 correctly references its assigned Bus 2');

    // =========================================================================
    // Test 4: Valid Segment Context (No Duplicate Aliases)
    // =========================================================================
    console.log('\n--- 4. Valid Segment Context (Canonical Fields Only) ---');
    // Segment from Palampur (order 2, 35 km, 60 min) to Mandi (order 4, 110 km, 180 min)
    const segmentRes = await fetch(
      `${baseUrl}/api/passenger/routes/${route1Id}?source=Palampur_${runId}&destination=Mandi_${runId}`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    const segmentData = await segmentRes.json();

    assert(segmentRes.status === 200, 'Route details with valid segment returns HTTP 200');
    assert(segmentData.data?.segment !== null, 'Segment object is populated');
    assert(segmentData.data?.segment?.boardingStop?.id === stopPlm, 'Boarding stop is Palampur (order 2)');
    assert(segmentData.data?.segment?.boardingStop?.stopOrder === 2, 'Boarding stop order is 2');
    assert(segmentData.data?.segment?.alightingStop?.id === stopMnd, 'Alighting stop is Mandi (order 4)');
    assert(segmentData.data?.segment?.distanceKm === 75, 'Segment distance is 75 km (110 - 35)');
    assert(segmentData.data?.segment?.estimatedMinutes === 120, 'Segment estimated minutes is 120 (180 - 60)');

    // Verify duplicate aliases are completely removed
    assert(segmentData.data?.segment?.droppingStop === undefined, 'Duplicate alias "droppingStop" is removed');
    assert(segmentData.data?.segment?.estimatedDurationMinutes === undefined, 'Duplicate alias "estimatedDurationMinutes" is removed');


    // =========================================================================
    // Test 5: Reverse Segment Rejection (400)
    // =========================================================================
    console.log('\n--- 5. Reverse Segment Rejection (400) ---');
    // Origin Mandi (order 4) to Destination Palampur (order 2) -> Reverse!
    const reverseSegRes = await fetch(
      `${baseUrl}/api/passenger/routes/${route1Id}?source=Mandi_${runId}&destination=Palampur_${runId}`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    const reverseSegData = await reverseSegRes.json();

    assert(reverseSegRes.status === 400, 'Reverse segment rejected with HTTP 400 Bad Request');
    assert(reverseSegData.status === 'error', 'Response status is "error"');
    assert(
      reverseSegData.message?.toLowerCase().includes('reverse') ||
        reverseSegData.message?.toLowerCase().includes('invalid'),
      'Clear error message on reverse-direction segment'
    );

    // =========================================================================
    // Test 6: Same Source and Destination (400)
    // =========================================================================
    console.log('\n--- 6. Same Source and Destination (400) ---');
    const sameSegRes = await fetch(
      `${baseUrl}/api/passenger/routes/${route1Id}?source=Palampur&destination=palampur`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    assert(sameSegRes.status === 400, 'Same source and destination rejected with HTTP 400');

    // =========================================================================
    // Test 7: Stop Not Belonging to Route (400)
    // =========================================================================
    console.log('\n--- 7. Stop Not Belonging to Route (400) ---');
    const unknownStopRes = await fetch(
      `${baseUrl}/api/passenger/routes/${route1Id}?source=UnknownCity_${runId}&destination=Shimla_${runId}`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    const unknownStopData = await unknownStopRes.json();
    assert(unknownStopRes.status === 400, 'Stop not on route rejected with HTTP 400');
    assert(unknownStopData.message?.toLowerCase().includes('does not belong to this route'), 'Explicit error when stop not on route');

    // =========================================================================
    // Test 8: Missing Source/Destination Pair (400)
    // =========================================================================
    console.log('\n--- 8. Missing Source/Destination Pair (400) ---');
    const missingDestRes = await fetch(
      `${baseUrl}/api/passenger/routes/${route1Id}?source=Palampur`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    assert(missingDestRes.status === 400, 'Providing source without destination rejected with HTTP 400');

    const missingSourceRes = await fetch(
      `${baseUrl}/api/passenger/routes/${route1Id}?destination=Mandi`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    assert(missingSourceRes.status === 400, 'Providing destination without source rejected with HTTP 400');

    // =========================================================================
    // Test 9: Invalid Route ID (400)
    // =========================================================================
    console.log('\n--- 9. Invalid Route ID Parameter (400) ---');
    const zeroIdRes = await fetch(`${baseUrl}/api/passenger/routes/0`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(zeroIdRes.status === 400, 'route ID = 0 rejected with HTTP 400');

    const negativeIdRes = await fetch(`${baseUrl}/api/passenger/routes/-5`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(negativeIdRes.status === 400, 'route ID = -5 rejected with HTTP 400');

    const alphaIdRes = await fetch(`${baseUrl}/api/passenger/routes/abc`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(alphaIdRes.status === 400, 'route ID = "abc" rejected with HTTP 400');

    // =========================================================================
    // Test 10: Nonexistent Route (404)
    // =========================================================================
    console.log('\n--- 10. Nonexistent Route (404) ---');
    const nonexistentRes = await fetch(`${baseUrl}/api/passenger/routes/99999999`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const nonexistentData = await nonexistentRes.json();
    assert(nonexistentRes.status === 404, 'Nonexistent route returns HTTP 404 Not Found');
    assert(nonexistentData.status === 'error', 'Error status returned');

    // =========================================================================
    // Test 11: Inactive Bus Filtering
    // =========================================================================
    console.log('\n--- 11. Inactive Bus Filtering ---');
    // s3 uses busInacId which has is_active = 0
    const returnedScheduleIds = validData.data?.schedules?.map((s: any) => s.id);
    assert(!returnedScheduleIds.includes(s3.insertId), 'Schedule using inactive bus (s3) is strictly excluded');
    const returnedBusIds = validData.data?.buses?.map((b: any) => b.id);
    assert(!returnedBusIds.includes(busInacId), 'Inactive bus (busInacId) is strictly excluded from buses list');

    // =========================================================================
    // Test 12: Inactive Route (404)
    // =========================================================================
    console.log('\n--- 12. Inactive Route (404) ---');
    const inactiveRouteRes = await fetch(`${baseUrl}/api/passenger/routes/${route2Id}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(inactiveRouteRes.status === 404, 'Inactive route returns HTTP 404 Not Found');

    // =========================================================================
    // Test 13: Pending Operator Route (404)
    // =========================================================================
    console.log('\n--- 13. Pending Operator Route (404) ---');
    const pendingOpRouteRes = await fetch(`${baseUrl}/api/passenger/routes/${route3Id}`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(pendingOpRouteRes.status === 404, 'Route under unapproved operator returns HTTP 404 Not Found');

    // =========================================================================
    // Test 14: Inactive Schedule Filtering
    // =========================================================================
    console.log('\n--- 14. Inactive Schedule Filtering ---');
    // s4 has schedules.is_active = 0
    assert(!returnedScheduleIds.includes(s4.insertId), 'Schedule marked is_active = 0 (s4) is strictly excluded');

    // =========================================================================
    // Test 15: Invalid Date Handling (400)
    // =========================================================================
    console.log('\n--- 15. Invalid Date Handling (400) ---');
    const invalidDateRes = await fetch(`${baseUrl}/api/passenger/routes/${route1Id}?date=2026-02-31`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(invalidDateRes.status === 400, 'Invalid calendar date ?date=2026-02-31 returns HTTP 400 Bad Request');

    const badFormatDateRes = await fetch(`${baseUrl}/api/passenger/routes/${route1Id}?date=bad-date`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert(badFormatDateRes.status === 400, 'Malformed date parameter returns HTTP 400 Bad Request');

    // =========================================================================
    // Test 15B: Zero Eligible Schedules Returns Empty buses[]
    // =========================================================================
    console.log('\n--- 15B. Zero Eligible Schedules Returns Empty buses[] ---');
    const zeroSchedRes = await fetch(`${baseUrl}/api/passenger/routes/${route1Id}?date=2019-01-01`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const zeroSchedData = await zeroSchedRes.json();
    assert(zeroSchedRes.status === 200, 'Query with past non-operational date returns HTTP 200');
    assert(Array.isArray(zeroSchedData.data?.buses) && zeroSchedData.data?.buses.length === 0, 'Routes with zero eligible schedules return empty buses array');
    assert(Array.isArray(zeroSchedData.data?.schedules) && zeroSchedData.data?.schedules.length === 0, 'Routes with zero eligible schedules return empty schedules array');
    assert(zeroSchedData.data?.bus === undefined, 'Top-level singular bus remains undefined');


    // =========================================================================
    // Test 16: Unauthenticated Request (401)
    // =========================================================================
    console.log('\n--- 16. Unauthenticated Request Rejected (401) ---');
    const unauthRes = await fetch(`${baseUrl}/api/passenger/routes/${route1Id}`);
    assert(unauthRes.status === 401, 'Unauthenticated request rejected with HTTP 401 Unauthorized');

    // =========================================================================
    // Test 17: Staff/Admin Forbidden Access (403)
    // =========================================================================
    console.log('\n--- 17. Staff & Admin Forbidden Access (403) ---');
    const staffRes = await fetch(`${baseUrl}/api/passenger/routes/${route1Id}`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert(staffRes.status === 403, 'Staff token rejected with HTTP 403 Forbidden');

    const adminRes = await fetch(`${baseUrl}/api/passenger/routes/${route1Id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(adminRes.status === 403, 'Admin token rejected with HTTP 403 Forbidden');

    // =========================================================================
    // Test 18: No Sensitive Data Exposure
    // =========================================================================
    console.log('\n--- 18. No Sensitive Data Exposure ---');
    assert(validData.data?.operator?.contact_phone === undefined, 'No operator contact_phone exposed');
    assert(validData.data?.operator?.contact_email === undefined, 'No operator contact_email exposed');
    assert(validData.data?.operator?.address === undefined, 'No operator address exposed');
    assert(validData.data?.buses?.[0]?.chassis_number === undefined, 'No bus chassis_number exposed');
    assert(validData.data?.buses?.[0]?.fitness_expiry === undefined, 'No bus fitness_expiry exposed');
    assert(validData.data?.password_hash === undefined, 'No password_hash exposed');
  } catch (err: any) {
    console.error('Unhandled test exception:', err);
    failed++;
  } finally {
    // -------------------------------------------------------------------------
    // Teardown of All Test Fixtures in Reverse Foreign Key Order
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
