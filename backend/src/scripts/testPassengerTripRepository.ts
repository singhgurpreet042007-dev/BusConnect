import { db } from '../config/database';
import {
  findPassengerTrips,
  findPassengerTripTrackingById,
  findLatestTrustedGpsPing,
  mapGpsPingRowToPoint,
} from '../repositories/passenger.repository';
import { RowDataPacket, ResultSetHeader } from 'mysql2/promise';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`  PASS: ${message}`);
  } else {
    failed++;
    console.error(`  FAIL: ${message}`);
  }
}

async function run() {
  console.log('================================================================');
  console.log('BusConnect Stage 3 – Step 5.3: Passenger Trip Repository Tests');
  console.log('================================================================\n');

  const runId = Date.now();
  const testDate = '2026-11-20';
  const otherDate = '2026-11-21';

  // Track created fixture IDs for strict cleanup
  const createdOperatorIds: number[] = [];
  const createdUserIds: number[] = [];
  const createdBusIds: number[] = [];
  const createdRouteIds: number[] = [];
  const createdStopIds: number[] = [];
  const createdRouteStopIds: number[] = [];
  const createdScheduleIds: number[] = [];
  const createdTripIds: number[] = [];
  const createdGpsIds: number[] = [];

  try {
    console.log('--- 0. Setup Isolated Test Fixtures ---');

    // 1. Operators
    // Approved Operator 1
    const [op1Res] = await db.query<ResultSetHeader>(
      `INSERT INTO operators (name, contact_email, contact_phone, registration_number, operator_code, status)
       VALUES (?, ?, ?, ?, ?, 'approved')`,
      [
        `RepOpApp1_${runId}`,
        `op1_${runId}@test.com`,
        `9811${runId.toString().slice(-6)}`,
        `REG-OP1-${runId}`,
        `OP1_${runId.toString().slice(-6)}`,
      ]
    );
    const opApproved1Id = op1Res.insertId;
    createdOperatorIds.push(opApproved1Id);

    // Approved Operator 2
    const [op2Res] = await db.query<ResultSetHeader>(
      `INSERT INTO operators (name, contact_email, contact_phone, registration_number, operator_code, status)
       VALUES (?, ?, ?, ?, ?, 'approved')`,
      [
        `RepOpApp2_${runId}`,
        `op2_${runId}@test.com`,
        `9812${runId.toString().slice(-6)}`,
        `REG-OP2-${runId}`,
        `OP2_${runId.toString().slice(-6)}`,
      ]
    );
    const opApproved2Id = op2Res.insertId;
    createdOperatorIds.push(opApproved2Id);

    // Pending Operator
    const [opPendRes] = await db.query<ResultSetHeader>(
      `INSERT INTO operators (name, contact_email, contact_phone, registration_number, operator_code, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [
        `RepOpPend_${runId}`,
        `oppend_${runId}@test.com`,
        `9813${runId.toString().slice(-6)}`,
        `REG-OPP-${runId}`,
        `OPP_${runId.toString().slice(-6)}`,
      ]
    );
    const opPendingId = opPendRes.insertId;
    createdOperatorIds.push(opPendingId);

    // 2. Buses
    // Active Bus 1 under Op 1
    const [bus1Res] = await db.query<ResultSetHeader>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Volvo AC Sleeper', 'Volvo', '9600 B11R', 40, 1)`,
      [opApproved1Id, `HP-TR-1-${runId.toString().slice(-8)}`]
    );
    const busActive1Id = bus1Res.insertId;
    createdBusIds.push(busActive1Id);

    // Active Bus 2 under Op 1
    const [bus2Res] = await db.query<ResultSetHeader>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Semi-Deluxe Non-AC', 'Tata', 'Starbus', 35, 1)`,
      [opApproved1Id, `HP-TR-2-${runId.toString().slice(-8)}`]
    );
    const busActive2Id = bus2Res.insertId;
    createdBusIds.push(busActive2Id);

    // Inactive Bus under Op 1
    const [busInacRes] = await db.query<ResultSetHeader>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Deluxe AC', 'Ashok Leyland', 'Viking', 32, 0)`,
      [opApproved1Id, `HP-TR-IN-${runId.toString().slice(-8)}`]
    );
    const busInactiveId = busInacRes.insertId;
    createdBusIds.push(busInactiveId);

    // Active Bus under Op 2
    const [busOp2Res] = await db.query<ResultSetHeader>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Luxury AC', 'Scania', 'Metrolink', 45, 1)`,
      [opApproved2Id, `HP-TR-OP2-${runId.toString().slice(-8)}`]
    );
    const busOp2Id = busOp2Res.insertId;
    createdBusIds.push(busOp2Id);

    // 3. Routes
    // Active Route 1 under Op 1 (Kangra -> Dharamshala -> Shimla)
    const [route1Res] = await db.query<ResultSetHeader>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, 'Kangra', 'Shimla', 220.0, 360, 1)`,
      [opApproved1Id, `Route 1 ${runId}`, `R1_${runId.toString().slice(-6)}`]
    );
    const routeActive1Id = route1Res.insertId;
    createdRouteIds.push(routeActive1Id);

    // Active Route 2 under Op 1 (Manali -> Kullu -> Chandigarh)
    const [route2Res] = await db.query<ResultSetHeader>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, 'Manali', 'Chandigarh', 310.0, 480, 1)`,
      [opApproved1Id, `Route 2 ${runId}`, `R2_${runId.toString().slice(-6)}`]
    );
    const routeActive2Id = route2Res.insertId;
    createdRouteIds.push(routeActive2Id);

    // Inactive Route under Op 1
    const [routeInacRes] = await db.query<ResultSetHeader>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, 'Solan', 'Shimla', 45.0, 90, 0)`,
      [opApproved1Id, `Route Inac ${runId}`, `RIN_${runId.toString().slice(-6)}`]
    );
    const routeInactiveId = routeInacRes.insertId;
    createdRouteIds.push(routeInactiveId);

    // Active Route under Op 2
    const [routeOp2Res] = await db.query<ResultSetHeader>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, 'Mandi', 'Shimla', 150.0, 240, 1)`,
      [opApproved2Id, `Route Op2 ${runId}`, `ROP2_${runId.toString().slice(-6)}`]
    );
    const routeOp2Id = routeOp2Res.insertId;
    createdRouteIds.push(routeOp2Id);

    // 4. Bus Stops
    // Stop 1: Kangra Central (Active)
    const [s1Res] = await db.query<ResultSetHeader>(
      `INSERT INTO bus_stops (name, city, landmark, latitude, longitude, is_active)
       VALUES (?, 'Kangra', 'Bus Stand', 32.0998, 76.2691, 1)`,
      [`Kangra Central ${runId}`]
    );
    const stopKangraId = s1Res.insertId;
    createdStopIds.push(stopKangraId);

    // Stop 2: Dharamshala Chowk (Active)
    const [s2Res] = await db.query<ResultSetHeader>(
      `INSERT INTO bus_stops (name, city, landmark, latitude, longitude, is_active)
       VALUES (?, 'Dharamshala', 'Main Square', 32.2190, 76.3234, 1)`,
      [`Dharamshala Chowk ${runId}`]
    );
    const stopDharamshalaId = s2Res.insertId;
    createdStopIds.push(stopDharamshalaId);

    // Stop 3: Shimla ISBT (Active)
    const [s3Res] = await db.query<ResultSetHeader>(
      `INSERT INTO bus_stops (name, city, landmark, latitude, longitude, is_active)
       VALUES (?, 'Shimla', 'Tutikandi ISBT', 31.1048, 77.1734, 1)`,
      [`Shimla ISBT ${runId}`]
    );
    const stopShimlaId = s3Res.insertId;
    createdStopIds.push(stopShimlaId);

    // Stop 4: Inactive Stop (Belongs to Route 1 sequence, but is_active = 0)
    const [sInacRes] = await db.query<ResultSetHeader>(
      `INSERT INTO bus_stops (name, city, landmark, latitude, longitude, is_active)
       VALUES (?, 'Kangra', 'Old Crossing', 32.1100, 76.2700, 0)`,
      [`Inactive Stop ${runId}`]
    );
    const stopInactiveId = sInacRes.insertId;
    createdStopIds.push(stopInactiveId);

    // Stop 5: Unrelated Stop (Belongs to Route 2, NOT Route 1)
    const [sUnrelRes] = await db.query<ResultSetHeader>(
      `INSERT INTO bus_stops (name, city, landmark, latitude, longitude, is_active)
       VALUES (?, 'Manali', 'Mall Road', 32.2396, 77.1887, 1)`,
      [`Manali Mall Road ${runId}`]
    );
    const stopUnrelatedId = sUnrelRes.insertId;
    createdStopIds.push(stopUnrelatedId);

    // 5. Route Stops Sequence for Route 1:
    // Order 1: Kangra Central
    const [rs1Res] = await db.query<ResultSetHeader>(
      `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
       VALUES (?, ?, 1, 0.0, 0)`,
      [routeActive1Id, stopKangraId]
    );
    createdRouteStopIds.push(rs1Res.insertId);

    // Order 2: Dharamshala Chowk
    const [rs2Res] = await db.query<ResultSetHeader>(
      `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
       VALUES (?, ?, 2, 25.0, 45)`,
      [routeActive1Id, stopDharamshalaId]
    );
    createdRouteStopIds.push(rs2Res.insertId);

    // Order 3: Inactive Stop on Route 1
    const [rsInacRes] = await db.query<ResultSetHeader>(
      `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
       VALUES (?, ?, 3, 50.0, 90)`,
      [routeActive1Id, stopInactiveId]
    );
    createdRouteStopIds.push(rsInacRes.insertId);

    // Order 4: Shimla ISBT
    const [rs3Res] = await db.query<ResultSetHeader>(
      `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
       VALUES (?, ?, 4, 220.0, 360)`,
      [routeActive1Id, stopShimlaId]
    );
    createdRouteStopIds.push(rs3Res.insertId);

    // Route 2 Stop: Order 1: Manali Mall Road
    const [rsUnrelRes] = await db.query<ResultSetHeader>(
      `INSERT INTO route_stops (route_id, stop_id, stop_order, distance_from_origin_km, estimated_minutes_from_origin)
       VALUES (?, ?, 1, 0.0, 0)`,
      [routeActive2Id, stopUnrelatedId]
    );
    createdRouteStopIds.push(rsUnrelRes.insertId);

    // 6. Schedule (optional, for scheduled trip)
    const [schedRes] = await db.query<ResultSetHeader>(
      `INSERT INTO schedules (operator_id, route_id, bus_id, departure_time, expected_arrival_time, operating_days, valid_from, is_active)
       VALUES (?, ?, ?, '07:30:00', '13:30:00', 'fri', ?, 1)`,
      [opApproved1Id, routeActive1Id, busActive1Id, testDate]
    );
    const scheduleId = schedRes.insertId;
    createdScheduleIds.push(scheduleId);

    // 7. Trips
    // Trip 1: Standard Eligible Scheduled Trip on testDate, status 'in_progress', current_stop = Dharamshala Chowk (valid on route)
    const [t1Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (schedule_id, operator_id, route_id, bus_id, trip_date, status, scheduled_departure, actual_departure, scheduled_arrival, current_stop_id, delay_minutes)
       VALUES (?, ?, ?, ?, ?, 'in_progress', '2026-11-20 07:30:00', '2026-11-20 07:35:00', '2026-11-20 13:30:00', ?, 5)`,
      [scheduleId, opApproved1Id, routeActive1Id, busActive1Id, testDate, stopDharamshalaId]
    );
    const trip1Id = t1Res.insertId;
    createdTripIds.push(trip1Id);

    // Trip 2: Ad Hoc Eligible Trip (schedule_id = NULL) on testDate, status 'scheduled', bus = busActive2Id, route = routeActive2Id
    const [t2Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (schedule_id, operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival, delay_minutes)
       VALUES (NULL, ?, ?, ?, ?, 'scheduled', '2026-11-20 09:00:00', '2026-11-20 17:00:00', 0)`,
      [opApproved1Id, routeActive2Id, busActive2Id, testDate]
    );
    const trip2AdHocId = t2Res.insertId;
    createdTripIds.push(trip2AdHocId);

    // Trip 3: Trip with Current Stop that does NOT belong to its route (stopUnrelatedId is on Route 2, but trip is on Route 1)
    const [t3Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (schedule_id, operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival, current_stop_id)
       VALUES (NULL, ?, ?, ?, ?, 'in_progress', '2026-11-20 10:00:00', '2026-11-20 16:00:00', ?)`,
      [opApproved1Id, routeActive1Id, busActive1Id, testDate, stopUnrelatedId]
    );
    const trip3ForeignStopId = t3Res.insertId;
    createdTripIds.push(trip3ForeignStopId);

    // Trip 4: Trip with Inactive Current Stop (stopInactiveId on Route 1, but is_active = 0 in bus_stops)
    const [t4Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (schedule_id, operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival, current_stop_id)
       VALUES (NULL, ?, ?, ?, ?, 'in_progress', '2026-11-20 11:00:00', '2026-11-20 17:00:00', ?)`,
      [opApproved1Id, routeActive1Id, busActive1Id, testDate, stopInactiveId]
    );
    const trip4InactiveStopId = t4Res.insertId;
    createdTripIds.push(trip4InactiveStopId);

    // Trip 5: Inactive Bus Trip (bus is inactive)
    const [t5Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (schedule_id, operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival)
       VALUES (NULL, ?, ?, ?, ?, 'scheduled', '2026-11-20 12:00:00', '2026-11-20 18:00:00')`,
      [opApproved1Id, routeActive1Id, busInactiveId, testDate]
    );
    const trip5InactiveBusId = t5Res.insertId;
    createdTripIds.push(trip5InactiveBusId);

    // Trip 6: Inactive Route Trip (route is inactive)
    const [t6Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (schedule_id, operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival)
       VALUES (NULL, ?, ?, ?, ?, 'scheduled', '2026-11-20 13:00:00', '2026-11-20 14:30:00')`,
      [opApproved1Id, routeInactiveId, busActive1Id, testDate]
    );
    const trip6InactiveRouteId = t6Res.insertId;
    createdTripIds.push(trip6InactiveRouteId);

    // Trip 7: Unapproved Operator Trip (operator is pending)
    // We need a route and bus under pending operator to test
    const [busPendRes] = await db.query<ResultSetHeader>(
      `INSERT INTO buses (operator_id, registration_number, bus_type, manufacturer, model, total_seats, is_active)
       VALUES (?, ?, 'Standard', 'Eicher', 'Starline', 30, 1)`,
      [opPendingId, `HP-TR-P-${runId.toString().slice(-8)}`]
    );
    const busPendingId = busPendRes.insertId;
    createdBusIds.push(busPendingId);

    const [routePendRes] = await db.query<ResultSetHeader>(
      `INSERT INTO routes (operator_id, name, code, origin_city, destination_city, total_distance_km, estimated_duration_minutes, is_active)
       VALUES (?, ?, ?, 'Hamirpur', 'Shimla', 140.0, 240, 1)`,
      [opPendingId, `Route Pending ${runId}`, `RP_${runId.toString().slice(-6)}`]
    );
    const routePendingId = routePendRes.insertId;
    createdRouteIds.push(routePendingId);

    const [t7Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (schedule_id, operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival)
       VALUES (NULL, ?, ?, ?, ?, 'scheduled', '2026-11-20 14:00:00', '2026-11-20 18:00:00')`,
      [opPendingId, routePendingId, busPendingId, testDate]
    );
    const trip7PendingOpId = t7Res.insertId;
    createdTripIds.push(trip7PendingOpId);

    // Trip 8: Wrong Date Trip (trip_date = otherDate)
    const [t8Res] = await db.query<ResultSetHeader>(
      `INSERT INTO trips (schedule_id, operator_id, route_id, bus_id, trip_date, status, scheduled_departure, scheduled_arrival)
       VALUES (NULL, ?, ?, ?, ?, 'scheduled', '2026-11-21 08:00:00', '2026-11-21 14:00:00')`,
      [opApproved1Id, routeActive1Id, busActive1Id, otherDate]
    );
    const trip8WrongDateId = t8Res.insertId;
    createdTripIds.push(trip8WrongDateId);

    // 8. GPS Locations for Trip 1
    // Baseline time: 2026-11-20 08:00:00 UTC
    // Ping 1 (T-20s): 07:59:40
    const [gps1Res] = await db.query<ResultSetHeader>(
      `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, heading_degrees, accuracy_meters, recorded_at)
       VALUES (?, 32.10500000, 76.28000000, 45.5, 120.0, 5.0, '2026-11-20 07:59:40.000000')`,
      [trip1Id]
    );
    createdGpsIds.push(gps1Res.insertId);

    // Ping 2 (T-10s): 07:59:50
    const [gps2Res] = await db.query<ResultSetHeader>(
      `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, heading_degrees, accuracy_meters, recorded_at)
       VALUES (?, 32.11500000, 76.29000000, 50.0, 125.0, 4.5, '2026-11-20 07:59:50.000000')`,
      [trip1Id]
    );
    createdGpsIds.push(gps2Res.insertId);

    // Ping 3 (T-2s): 07:59:58 (Latest Valid / Trusted Ping before T+5s cutoff)
    const [gps3Res] = await db.query<ResultSetHeader>(
      `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, heading_degrees, accuracy_meters, recorded_at)
       VALUES (?, 32.12500000, 76.30000000, 52.3, 130.0, 3.8, '2026-11-20 07:59:58.123456')`,
      [trip1Id]
    );
    const trustedGpsId = gps3Res.insertId;
    createdGpsIds.push(trustedGpsId);

    // Ping 4 (Rogue Future Ping: T+30s): 08:00:30 (Exceeds T+5s cutoff)
    const [gps4Res] = await db.query<ResultSetHeader>(
      `INSERT INTO gps_locations (trip_id, latitude, longitude, speed_kmh, heading_degrees, accuracy_meters, recorded_at)
       VALUES (?, 32.99999999, 76.99999999, 150.0, 0.0, 1.0, '2026-11-20 08:00:30.000000')`,
      [trip1Id]
    );
    const rogueGpsId = gps4Res.insertId;
    createdGpsIds.push(rogueGpsId);

    console.log(`[SETUP] Fixtures initialized successfully for runId ${runId}.\n`);

    // =========================================================================
    // 1. Trip Listing: General Eligibility & Exclusion
    // =========================================================================
    console.log('--- 1. Trip Listing: General Eligibility & Ineligible Exclusion ---');
    {
      const res = await findPassengerTrips({
        operatingDate: testDate,
        page: 1,
        limit: 50,
      });

      const tripIds = res.trips.map((t) => t.id);

      assert(tripIds.includes(trip1Id), 'Eligible scheduled trip (trip 1) is included');
      assert(tripIds.includes(trip2AdHocId), 'Ad hoc trip with schedule_id = NULL (trip 2) is included');
      assert(tripIds.includes(trip3ForeignStopId), 'Trip with foreign current stop is included in listing');
      assert(tripIds.includes(trip4InactiveStopId), 'Trip with inactive current stop is included in listing');

      assert(!tripIds.includes(trip5InactiveBusId), 'Trip with inactive bus is STRICTLY excluded');
      assert(!tripIds.includes(trip6InactiveRouteId), 'Trip with inactive route is STRICTLY excluded');
      assert(!tripIds.includes(trip7PendingOpId), 'Trip with unapproved/pending operator is STRICTLY excluded');
      assert(!tripIds.includes(trip8WrongDateId), 'Trip on different operating date is STRICTLY excluded');
    }

    // =========================================================================
    // 2. Current Stop Route Membership & Active Status
    // =========================================================================
    console.log('\n--- 2. Current Stop Route Membership & Active Status ---');
    {
      const res = await findPassengerTrips({
        operatingDate: testDate,
        page: 1,
        limit: 50,
      });

      const t1 = res.trips.find((t) => t.id === trip1Id);
      assert(t1 !== undefined, 'Trip 1 found');
      assert(t1?.currentStop !== null, 'Trip 1 has non-null currentStop');
      assert(t1?.currentStop?.id === stopDharamshalaId, 'Trip 1 currentStop matches stopDharamshalaId');
      assert(Boolean(t1?.currentStop?.name.startsWith('Dharamshala Chowk')), 'Trip 1 currentStop name correct');
      assert(t1?.currentStop?.city === 'Dharamshala', 'Trip 1 currentStop city correct');
      assert(t1?.currentStop?.stopOrder === 2, 'Trip 1 currentStop stopOrder is 2');

      const t2 = res.trips.find((t) => t.id === trip2AdHocId);
      assert(t2 !== undefined, 'Trip 2 found');
      assert(t2?.currentStop === null, 'Trip 2 without current stop returns currentStop: null');

      const t3 = res.trips.find((t) => t.id === trip3ForeignStopId);
      assert(t3 !== undefined, 'Trip 3 found');
      assert(
        t3?.currentStop === null,
        'Trip 3 with current stop NOT on its route returns currentStop: null'
      );

      const t4 = res.trips.find((t) => t.id === trip4InactiveStopId);
      assert(t4 !== undefined, 'Trip 4 found');
      assert(
        t4?.currentStop === null,
        'Trip 4 with inactive current stop (is_active = 0) returns currentStop: null'
      );
    }

    // =========================================================================
    // 3. Filters: Route, Bus, Status
    // =========================================================================
    console.log('\n--- 3. Filters: Route, Bus, Status ---');
    {
      // Filter by routeId
      const routeRes = await findPassengerTrips({
        operatingDate: testDate,
        routeId: routeActive2Id,
        page: 1,
        limit: 10,
      });
      assert(routeRes.trips.length === 1, 'routeId filter returns exact match count (1)');
      assert(routeRes.trips[0].id === trip2AdHocId, 'routeId matches Trip 2');
      assert(routeRes.trips[0].route.id === routeActive2Id, 'Echoes correct route ID');

      // Filter by busId
      const busRes = await findPassengerTrips({
        operatingDate: testDate,
        busId: busActive2Id,
        page: 1,
        limit: 10,
      });
      assert(busRes.trips.length === 1, 'busId filter returns exact match count (1)');
      assert(busRes.trips[0].id === trip2AdHocId, 'busId matches Trip 2');
      assert(busRes.trips[0].bus.id === busActive2Id, 'Echoes correct bus ID');

      // Filter by status
      const statusRes = await findPassengerTrips({
        operatingDate: testDate,
        status: 'scheduled',
        page: 1,
        limit: 10,
      });
      assert(
        statusRes.trips.every((t) => t.status === 'scheduled'),
        'All trips have status = scheduled'
      );
      assert(statusRes.trips.some((t) => t.id === trip2AdHocId), 'Contains scheduled Trip 2');
      assert(!statusRes.trips.some((t) => t.id === trip1Id), 'Does not contain in_progress Trip 1');
    }

    // =========================================================================
    // 4. Directional Source/Destination Matching & Duplicate Prevention
    // =========================================================================
    console.log('\n--- 4. Directional Source/Destination Matching & Duplicate Prevention ---');
    {
      // Forward direction: Kangra -> Shimla (Route 1)
      const forwardRes = await findPassengerTrips({
        operatingDate: testDate,
        source: 'Kangra',
        destination: 'Shimla',
        page: 1,
        limit: 10,
      });
      const forwardIds = forwardRes.trips.map((t) => t.id);
      assert(forwardIds.includes(trip1Id), 'Forward direction Kangra -> Shimla includes Trip 1');
      assert(!forwardIds.includes(trip2AdHocId), 'Trip 2 (Manali -> Chandigarh) excluded');

      // Reverse direction: Shimla -> Kangra (Route 1 is Kangra -> Shimla)
      const reverseRes = await findPassengerTrips({
        operatingDate: testDate,
        source: 'Shimla',
        destination: 'Kangra',
        page: 1,
        limit: 10,
      });
      assert(
        !reverseRes.trips.some((t) => t.id === trip1Id),
        'Reverse direction Shimla -> Kangra strictly excludes Trip 1'
      );

      // Intermediate directional: Dharamshala -> Shimla
      const interRes = await findPassengerTrips({
        operatingDate: testDate,
        source: 'Dharamshala',
        destination: 'Shimla',
        page: 1,
        limit: 10,
      });
      assert(
        interRes.trips.some((t) => t.id === trip1Id),
        'Intermediate directional Dharamshala -> Shimla matches Trip 1'
      );

      // Inactive stop matching: Kangra -> Inactive Stop
      // Stop 3 is inactive, so it must NOT match as destination
      const inacDestRes = await findPassengerTrips({
        operatingDate: testDate,
        source: 'Kangra',
        destination: `Inactive Stop ${runId}`,
        page: 1,
        limit: 10,
      });
      assert(
        !inacDestRes.trips.some((t) => t.id === trip1Id),
        'Matching inactive stop strictly yields no match'
      );

      // LIKE escaping test: literal '%' in search
      const wildcardRes = await findPassengerTrips({
        operatingDate: testDate,
        source: 'Kangra%',
        destination: 'Shimla%',
        page: 1,
        limit: 10,
      });
      // Neither stop has a literal '%' character in its name
      assert(
        !wildcardRes.trips.some((t) => t.id === trip1Id),
        'Literal "%" without match does not act as unescaped wildcard'
      );

      // Duplicate prevention: trip must appear exactly ONCE
      const trip1Count = forwardRes.trips.filter((t) => t.id === trip1Id).length;
      assert(trip1Count === 1, 'Trip 1 appears exactly ONCE (no duplicates from joins)');
    }

    // =========================================================================
    // 5. Pagination & Count Consistency
    // =========================================================================
    console.log('\n--- 5. Pagination & Count Consistency ---');
    {
      const p1 = await findPassengerTrips({
        operatingDate: testDate,
        page: 1,
        limit: 2,
      });
      assert(p1.trips.length === 2, 'Page 1 limit 2 returns 2 items');
      assert(p1.total >= 4, `Total count (${p1.total}) reflects all eligible trips`);

      const p2 = await findPassengerTrips({
        operatingDate: testDate,
        page: 2,
        limit: 2,
      });
      assert(p2.trips.length >= 2, 'Page 2 limit 2 returns next page of items');
      assert(p2.total === p1.total, 'Count is identical across pages');

      const p1Ids = p1.trips.map((t) => t.id);
      const p2Ids = p2.trips.map((t) => t.id);
      const intersection = p1Ids.filter((id) => p2Ids.includes(id));
      assert(intersection.length === 0, 'No overlap between page 1 and page 2 items');
    }

    // =========================================================================
    // 6. Live Tracking: Trip Tracking Context
    // =========================================================================
    console.log('\n--- 6. Live Tracking: Trip Tracking Context ---');
    {
      // Valid eligible trip tracking
      const trackCtx = await findPassengerTripTrackingById(trip1Id);
      assert(trackCtx !== null, 'findPassengerTripTrackingById returns non-null for eligible trip 1');
      assert(trackCtx?.trip.id === trip1Id, 'Trip ID matches');
      assert(trackCtx?.trip.status === 'in_progress', 'Trip status matches in_progress');
      assert(trackCtx?.trip.delayMinutes === 5, 'Delay minutes is 5');
      assert(Boolean(trackCtx?.trip.departure.scheduled.endsWith('Z')), 'Scheduled departure is ISO UTC string');
      assert(trackCtx?.trip.departure.actual?.endsWith('Z') === true, 'Actual departure is ISO UTC string');
      assert(trackCtx?.trip.currentStop?.id === stopDharamshalaId, 'Current stop matches Dharamshala');
      assert(trackCtx?.route.id === routeActive1Id, 'Route ID matches');
      assert(trackCtx?.route.originCity === 'Kangra', 'Route origin city is Kangra');
      assert(trackCtx?.bus.id === busActive1Id, 'Bus ID matches');
      assert(trackCtx?.bus.totalSeats === 40, 'Bus totalSeats matches');
      assert(trackCtx?.operator.id === opApproved1Id, 'Operator ID matches');

      // Private data suppression checks
      const raw = trackCtx?.raw as any;
      assert(raw.chassis_number === undefined, 'Raw row has no chassis_number');
      assert(raw.fitness_expiry === undefined, 'Raw row has no fitness_expiry');
      assert(raw.contact_phone === undefined, 'Raw row has no contact_phone');
      assert(raw.contact_email === undefined, 'Raw row has no contact_email');

      // Ineligible trip tracking returns null
      const inacBusTrack = await findPassengerTripTrackingById(trip5InactiveBusId);
      assert(inacBusTrack === null, 'Tracking inactive bus trip returns null');

      const inacRouteTrack = await findPassengerTripTrackingById(trip6InactiveRouteId);
      assert(inacRouteTrack === null, 'Tracking inactive route trip returns null');

      const pendOpTrack = await findPassengerTripTrackingById(trip7PendingOpId);
      assert(pendOpTrack === null, 'Tracking pending operator trip returns null');

      const nonExistentTrack = await findPassengerTripTrackingById(999999999);
      assert(nonExistentTrack === null, 'Tracking non-existent trip returns null');
    }

    // =========================================================================
    // 7. Live Tracking: Latest Trusted GPS Ping & Rogue Ping Filtering
    // =========================================================================
    console.log('\n--- 7. Live Tracking: Latest Trusted GPS Ping & Rogue Filtering ---');
    {
      // Test scenario:
      // Now = 08:00:00 UTC
      // Cutoff = now + 5s = 08:00:05 UTC ('2026-11-20 08:00:05.000000')
      // Pings:
      //   gps1: 07:59:40
      //   gps2: 07:59:50
      //   gps3: 07:59:58.123456 (Trusted latest)
      //   gps4: 08:00:30 (Rogue future ping)

      const cutoffStr = '2026-11-20 08:00:05.000000';
      const latestPing = await findLatestTrustedGpsPing(trip1Id, cutoffStr);

      assert(latestPing !== null, 'findLatestTrustedGpsPing returns non-null');
      assert(
        Number(latestPing?.latitude) === 32.125,
        'Selected GPS ping latitude matches trusted Ping 3 (32.12500000)'
      );
      assert(
        Number(latestPing?.longitude) === 76.3,
        'Selected GPS ping longitude matches trusted Ping 3 (76.30000000)'
      );
      assert(
        Number(latestPing?.speed_kmh) === 52.3,
        'Selected GPS ping speed matches trusted Ping 3 (52.30 km/h)'
      );
      assert(
        Number(latestPing?.heading_degrees) === 130.0,
        'Selected GPS ping heading matches trusted Ping 3 (130.0 deg)'
      );

      // Verify rogue future ping was NOT selected
      assert(
        Number(latestPing?.latitude) !== 32.99999999,
        'Rogue future ping at T+30s was strictly filtered out by cutoff'
      );

      // Test with Date object cutoff
      const cutoffDate = new Date('2026-11-20T08:00:05.000Z');
      const latestPingDate = await findLatestTrustedGpsPing(trip1Id, cutoffDate);
      assert(latestPingDate !== null, 'findLatestTrustedGpsPing accepts Date object cutoff');
      assert(
        Number(latestPingDate?.latitude) === 32.125,
        'Date object cutoff selects same trusted Ping 3'
      );

      // Test mapGpsPingRowToPoint
      const gpsPoint = mapGpsPingRowToPoint(latestPing!);
      assert(gpsPoint.latitude === 32.125, 'Mapped point latitude matches');
      assert(gpsPoint.longitude === 76.3, 'Mapped point longitude matches');
      assert(gpsPoint.speedKmh === 52.3, 'Mapped point speed matches');
      assert(gpsPoint.headingDegrees === 130.0, 'Mapped point heading matches');
      assert(gpsPoint.accuracyMeters === 3.8, 'Mapped point accuracy matches');
      assert(
        gpsPoint.recordedAt.includes('2026-11-20T07:59:58'),
        'Mapped point recordedAt preserves UTC datetime'
      );
      assert(
        gpsPoint.recordedAt.endsWith('Z'),
        'Mapped point recordedAt ends with Z'
      );

      // Trip with no GPS pings
      const noGpsPing = await findLatestTrustedGpsPing(trip2AdHocId, cutoffStr);
      assert(noGpsPing === null, 'Trip without GPS pings returns null');
    }

    // =========================================================================
    // 8. EXPLAIN Query Verification
    // =========================================================================
    console.log('\n--- 8. EXPLAIN Query Verification ---');
    {
      const explainQuery = `
        EXPLAIN
        SELECT latitude, longitude, speed_kmh, heading_degrees, accuracy_meters, recorded_at
        FROM gps_locations
        WHERE trip_id = ?
          AND recorded_at <= ?
        ORDER BY recorded_at DESC
        LIMIT 1;
      `;
      const [explainRows] = await db.query<RowDataPacket[]>(explainQuery, [
        trip1Id,
        '2026-11-20 08:00:05.000000',
      ]);

      console.log('  [EXPLAIN Plan Output]:');
      for (const row of explainRows) {
        console.log(`    table: ${row.table}, type: ${row.type}, possible_keys: ${row.possible_keys}, key: ${row.key}, key_len: ${row.key_len}, ref: ${row.ref}, rows: ${row.rows}, Extra: ${row.Extra}`);
      }

      const plan = explainRows[0];
      assert(
        plan.key === 'idx_gps_trip_recorded',
        'EXPLAIN confirms index "idx_gps_trip_recorded" is chosen by MySQL optimizer'
      );
      assert(
        plan.type === 'range' || plan.type === 'ref',
        `EXPLAIN access type is "${plan.type}" (range or ref)`
      );
      assert(
        Number(plan.rows) <= 4,
        `EXPLAIN scanned rows estimated as ${plan.rows} (extremely tight scan)`
      );
    }
  } catch (error) {
    console.error('Test execution error:', error);
    failed++;
  } finally {
    console.log('\n--- [TEARDOWN] Cleaning up test fixtures in reverse FK order ---');
    try {
      if (createdGpsIds.length > 0) {
        await db.query(`DELETE FROM gps_locations WHERE id IN (?)`, [createdGpsIds]);
      }
      if (createdTripIds.length > 0) {
        await db.query(`DELETE FROM trips WHERE id IN (?)`, [createdTripIds]);
      }
      if (createdScheduleIds.length > 0) {
        await db.query(`DELETE FROM schedules WHERE id IN (?)`, [createdScheduleIds]);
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
