import http from 'http';
import jwt from 'jsonwebtoken';
import app from '../app';
import { db } from '../config/database';
import { config } from '../config/env';
import { signAuthToken } from '../utils/jwt.util';
import { toIsoUtc, getIndiaOperatingDate } from '../utils/date.util';

/**
 * BusConnect – Passenger API Foundation Verification Test
 * Tests passenger authorization, role boundaries, account status enforcement, and existing auth endpoints.
 */

async function runTests() {
  console.log('================================================================');
  console.log('BusConnect Stage 3 – Step 1: Passenger API Foundation Test Suite');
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

  try {
    // -------------------------------------------------------------------------
    // 1. Health Endpoints
    // -------------------------------------------------------------------------
    console.log('--- 1. Health Endpoints Verification ---');
    const healthRes = await fetch(`${baseUrl}/api/health`);
    const healthData = await healthRes.json();
    assert(healthRes.status === 200 && healthData.status === 'ok', 'GET /api/health returns 200 OK');

    const dbHealthRes = await fetch(`${baseUrl}/api/health/db`);
    const dbHealthData = await dbHealthRes.json();
    assert(dbHealthRes.status === 200 && dbHealthData.status === 'connected', 'GET /api/health/db returns status: connected');

    // -------------------------------------------------------------------------
    // 2. Existing Authentication Endpoints
    // -------------------------------------------------------------------------
    console.log('\n--- 2. Existing Authentication Endpoints Verification ---');
    // Test validation on registration endpoint
    const invalidRegRes = await fetch(`${baseUrl}/api/auth/passenger/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bad-email' }),
    });
    const invalidRegData = await invalidRegRes.json();
    assert(
      invalidRegRes.status === 400 && invalidRegData.status === 'error',
      'POST /api/auth/passenger/register validates input schema (400 Bad Request)'
    );

    // Test invalid login
    const invalidLoginRes = await fetch(`${baseUrl}/api/auth/passenger/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nonexistent@example.com', password: 'Password123!' }),
    });
    const invalidLoginData = await invalidLoginRes.json();
    assert(
      invalidLoginRes.status === 401 && invalidLoginData.status === 'error',
      'POST /api/auth/passenger/login rejects invalid credentials (401 Unauthorized)'
    );

    // Fetch test passenger and test staff from database
    const [passengerRows] = await db.query<any[]>(
      "SELECT id, email, role, is_active FROM users WHERE role = 'passenger' AND is_active = 1 LIMIT 1"
    );
    const [staffRows] = await db.query<any[]>(
      "SELECT id, email, role, staff_title, operator_id, is_active FROM users WHERE role = 'staff' AND is_active = 1 LIMIT 1"
    );

    assert(passengerRows.length > 0, 'Active passenger fixture exists in database', `Found: ${passengerRows.length}`);
    assert(staffRows.length > 0, 'Active staff fixture exists in database', `Found: ${staffRows.length}`);

    const passengerUser = passengerRows[0];
    const staffUser = staffRows[0];

    // Generate valid JWT tokens for both fixtures
    const passengerToken = signAuthToken({
      sub: passengerUser.id,
      email: passengerUser.email,
      role: 'passenger',
    });

    const staffToken = signAuthToken({
      sub: staffUser.id,
      email: staffUser.email,
      role: 'staff',
      staffTitle: staffUser.staff_title,
      operatorId: staffUser.operator_id,
    });

    // Test GET /api/auth/me with passenger token
    const mePassengerRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const mePassengerData = await mePassengerRes.json();
    assert(
      mePassengerRes.status === 200 && mePassengerData.data?.user?.role === 'passenger',
      'GET /api/auth/me succeeds for passenger token'
    );

    // Test GET /api/auth/me with staff token
    const meStaffRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    const meStaffData = await meStaffRes.json();
    assert(
      meStaffRes.status === 200 && meStaffData.data?.user?.role === 'staff',
      'GET /api/auth/me succeeds for staff token'
    );

    // -------------------------------------------------------------------------
    // 3. Passenger Authorization: Unauthenticated Requests
    // -------------------------------------------------------------------------
    console.log('\n--- 3. Passenger Authorization: Unauthenticated Requests (401) ---');
    const unauthStatusRes = await fetch(`${baseUrl}/api/passenger/status`);
    const unauthStatusData = await unauthStatusRes.json();
    assert(
      unauthStatusRes.status === 401 && unauthStatusData.status === 'error',
      'Unauthenticated GET /api/passenger/status rejected with 401 Unauthorized'
    );

    const unauthProfileRes = await fetch(`${baseUrl}/api/passenger/profile`);
    const unauthProfileData = await unauthProfileRes.json();
    assert(
      unauthProfileRes.status === 401 && unauthProfileData.status === 'error',
      'Unauthenticated GET /api/passenger/profile rejected with 401 Unauthorized'
    );

    // Malformed token test
    const malformedRes = await fetch(`${baseUrl}/api/passenger/status`, {
      headers: { Authorization: 'Bearer invalid-token-string' },
    });
    assert(
      malformedRes.status === 401,
      'Malformed token rejected with 401 Unauthorized'
    );

    // -------------------------------------------------------------------------
    // 4. Passenger Authorization: Passenger Account (Allowed)
    // -------------------------------------------------------------------------
    console.log('\n--- 4. Passenger Authorization: Passenger Account (200 Allowed) ---');
    const passengerStatusRes = await fetch(`${baseUrl}/api/passenger/status`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const passengerStatusData = await passengerStatusRes.json();
    assert(
      passengerStatusRes.status === 200 &&
        passengerStatusData.status === 'success' &&
        passengerStatusData.data?.module === 'passenger' &&
        passengerStatusData.data?.passenger?.role === 'passenger',
      'Passenger account allowed on GET /api/passenger/status (200 OK)'
    );

    const passengerProfileRes = await fetch(`${baseUrl}/api/passenger/profile`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const passengerProfileData = await passengerProfileRes.json();
    assert(
      passengerProfileRes.status === 200 &&
        passengerProfileData.status === 'success' &&
        passengerProfileData.data?.profile?.id === passengerUser.id &&
        passengerProfileData.data?.profile?.role === 'passenger',
      'Passenger account allowed on GET /api/passenger/profile (200 OK)'
    );

    // Verify sensitive data is not exposed
    assert(
      passengerProfileData.data?.profile?.password_hash === undefined &&
        passengerProfileData.data?.profile?.password === undefined,
      'Passenger profile does not expose password or sensitive hashes'
    );

    // -------------------------------------------------------------------------
    // 5. Passenger Authorization: Staff Account (403 Forbidden)
    // -------------------------------------------------------------------------
    console.log('\n--- 5. Passenger Authorization: Staff Account (403 Forbidden) ---');
    const staffStatusRes = await fetch(`${baseUrl}/api/passenger/status`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    const staffStatusData = await staffStatusRes.json();
    assert(
      staffStatusRes.status === 403 &&
        staffStatusData.status === 'error' &&
        staffStatusData.message?.includes('Requires one of the following roles: passenger'),
      'Staff account rejected from GET /api/passenger/status with 403 Forbidden'
    );

    const staffProfileRes = await fetch(`${baseUrl}/api/passenger/profile`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    const staffProfileData = await staffProfileRes.json();
    assert(
      staffProfileRes.status === 403 && staffProfileData.status === 'error',
      'Staff account rejected from GET /api/passenger/profile with 403 Forbidden'
    );

    // -------------------------------------------------------------------------
    // 6. Passenger Authorization: Deactivated Account (403 Rejected)
    // -------------------------------------------------------------------------
    console.log('\n--- 6. Passenger Authorization: Deactivated Account (403 Rejected) ---');
    // Create an isolated temporary inactive passenger to test real-time DB rejection
    const runId = Date.now();
    const tempEmail = `inactive_test_${runId}@example.com`;
    const [createInactive] = await db.query<any>(
      `INSERT INTO users (name, email, phone, password_hash, role, is_active)
       VALUES ('Inactive User', ?, '9876543210', 'dummyhash', 'passenger', 0)`,
      [tempEmail]
    );
    const inactiveUserId = createInactive.insertId;

    try {
      const inactiveToken = signAuthToken({
        sub: inactiveUserId,
        email: tempEmail,
        role: 'passenger',
      });

      const inactiveRes = await fetch(`${baseUrl}/api/passenger/status`, {
        headers: { Authorization: `Bearer ${inactiveToken}` },
      });
      const inactiveData = await inactiveRes.json();
      assert(
        inactiveRes.status === 403 &&
          inactiveData.status === 'error' &&
          inactiveData.message?.toLowerCase().includes('deactivated'),
        'Deactivated account rejected in real-time with 403 Forbidden'
      );
    } finally {
      // Clean up temporary inactive test user
      await db.query('DELETE FROM users WHERE id = ?', [inactiveUserId]);
    }

    // -------------------------------------------------------------------------
    // 6B. Passenger Authorization: Admin Account (403 Forbidden)
    // -------------------------------------------------------------------------
    console.log('\n--- 6B. Passenger Authorization: Admin Account (403 Forbidden) ---');
    // Verify an admin account cannot access passenger-only endpoints
    const [existingAdminRows] = await db.query<any[]>(
      "SELECT id, email, role, is_active FROM users WHERE role = 'admin' AND is_active = 1 LIMIT 1"
    );

    let adminId: number;
    let adminEmail: string;
    let isTempAdmin = false;

    if (existingAdminRows.length > 0) {
      adminId = existingAdminRows[0].id;
      adminEmail = existingAdminRows[0].email;
    } else {
      const tempAdminEmail = `admin_test_${runId}@example.com`;
      const [insertAdmin] = await db.query<any>(
        `INSERT INTO users (name, email, phone, password_hash, role, is_active)
         VALUES ('Test Admin', ?, '9876543210', 'dummyhash', 'admin', 1)`,
        [tempAdminEmail]
      );
      adminId = insertAdmin.insertId;
      adminEmail = tempAdminEmail;
      isTempAdmin = true;
    }

    try {
      const adminToken = jwt.sign(
        { sub: adminId, email: adminEmail, role: 'admin' },
        config.auth.jwtSecret,
        { expiresIn: '7d' }
      );

      const adminStatusRes = await fetch(`${baseUrl}/api/passenger/status`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const adminStatusData = await adminStatusRes.json();
      assert(
        adminStatusRes.status === 403 &&
          adminStatusData.status === 'error' &&
          adminStatusData.message?.includes('Requires one of the following roles: passenger'),
        'Admin account rejected from GET /api/passenger/status with 403 Forbidden'
      );

      const adminProfileRes = await fetch(`${baseUrl}/api/passenger/profile`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const adminProfileData = await adminProfileRes.json();
      assert(
        adminProfileRes.status === 403 && adminProfileData.status === 'error',
        'Admin account rejected from GET /api/passenger/profile with 403 Forbidden'
      );
    } finally {
      if (isTempAdmin) {
        await db.query('DELETE FROM users WHERE id = ?', [adminId]);
      }
    }

    // -------------------------------------------------------------------------
    // 7. Date & UTC Utilities Hardening Verification
    // -------------------------------------------------------------------------
    console.log('\n--- 7. Date & UTC Utilities Hardening Verification ---');

    // Case 1: MySQL DATETIME(6) with six microseconds
    const mysql6 = '2026-11-15 14:30:00.123456';
    assert(
      toIsoUtc(mysql6) === '2026-11-15T14:30:00.123456Z',
      'MySQL DATETIME(6) with 6 microseconds preserves all fractional digits'
    );

    // Case 2: MySQL standard DATETIME without microseconds
    const mysqlStandard = '2026-11-15 14:30:00';
    assert(
      toIsoUtc(mysqlStandard) === '2026-11-15T14:30:00Z',
      'MySQL standard DATETIME converts to ISO UTC string with Z'
    );

    // Case 3: ISO UTC with Z (both millisecond and microsecond precision)
    const isoUtcMilli = '2026-11-15T14:30:00.123Z';
    const isoUtcMicro = '2026-11-15T14:30:00.123456Z';
    assert(
      toIsoUtc(isoUtcMilli) === '2026-11-15T14:30:00.123Z',
      'ISO UTC datetime with Z (milliseconds) accepted as-is'
    );
    assert(
      toIsoUtc(isoUtcMicro) === '2026-11-15T14:30:00.123456Z',
      'ISO UTC datetime with Z (microseconds) preserves full precision'
    );

    // Case 4: ISO datetime with explicit timezone offsets (+05:30 and -05:00)
    const isoPlusOffset = '2026-11-15T20:00:00+05:30';
    const isoMinusOffset = '2026-11-15T09:30:00-05:00';
    assert(
      toIsoUtc(isoPlusOffset) === '2026-11-15T14:30:00.000Z',
      'ISO datetime with +05:30 offset converts deterministically to UTC'
    );
    assert(
      toIsoUtc(isoMinusOffset) === '2026-11-15T14:30:00.000Z',
      'ISO datetime with -05:00 offset converts deterministically to UTC'
    );

    // Case 5: Ambiguous datetime without timezone (Must be rejected to prevent local timezone drift)
    const ambiguousIso = '2026-11-15T14:30:00';
    const ambiguousNoSec = '2026-11-15 14:30';
    const ambiguousText = 'November 15, 2026 14:30:00';
    const ambiguousSlash = '2026/11/15 14:30:00';
    assert(
      toIsoUtc(ambiguousIso) === null,
      'Ambiguous ISO datetime lacking Z or offset rejected (returns null)'
    );
    assert(
      toIsoUtc(ambiguousNoSec) === null,
      'Ambiguous datetime missing seconds rejected (returns null)'
    );
    assert(
      toIsoUtc(ambiguousText) === null,
      'Ambiguous natural text datetime rejected (returns null)'
    );
    assert(
      toIsoUtc(ambiguousSlash) === null,
      'Ambiguous slash-delimited datetime rejected (returns null)'
    );

    // Case 6: Invalid and empty inputs
    assert(toIsoUtc('invalid-date-string') === null, 'Invalid datetime string returns null');
    assert(toIsoUtc('') === null, 'Empty string returns null');
    assert(toIsoUtc('   ') === null, 'Whitespace-only string returns null');
    assert(toIsoUtc(null) === null, 'null returns null');
    assert(toIsoUtc(undefined) === null, 'undefined returns null');

    // Case 7: JavaScript Date instances
    const validDate = new Date('2026-11-15T14:30:00.123Z');
    const invalidDate = new Date('invalid');
    assert(
      toIsoUtc(validDate) === '2026-11-15T14:30:00.123Z',
      'Valid JavaScript Date instance converts to ISO UTC string'
    );
    assert(
      toIsoUtc(invalidDate) === null,
      'Invalid JavaScript Date instance returns null'
    );

    // Case 8: Asia/Kolkata operating date resolution
    const indiaOperating = getIndiaOperatingDate(new Date('2026-11-15T20:00:00Z'));
    assert(
      indiaOperating.operatingDate === '2026-11-16' && indiaOperating.dayOfWeek === 'mon',
      'getIndiaOperatingDate resolves Asia/Kolkata date and weekday accurately'
    );

    // Case 9: Calendar validity & leap year edge cases
    assert(
      toIsoUtc('2026-02-31 14:30:00') === null,
      'Invalid calendar date 2026-02-31 (MySQL format) returns null'
    );
    assert(
      toIsoUtc('2026-02-31T14:30:00Z') === null,
      'Invalid calendar date 2026-02-31 (ISO UTC format) returns null'
    );
    assert(
      toIsoUtc('2026-04-31 14:30:00') === null,
      'Invalid calendar date 2026-04-31 (30-day month April) returns null'
    );
    assert(
      toIsoUtc('2026-04-31T14:30:00Z') === null,
      'Invalid calendar date 2026-04-31 (ISO UTC format) returns null'
    );
    assert(
      toIsoUtc('2024-02-29 14:30:00.123456') === '2024-02-29T14:30:00.123456Z',
      'Valid leap year date 2024-02-29 (MySQL DATETIME(6)) accepted with microseconds'
    );
    assert(
      toIsoUtc('2024-02-29T14:30:00Z') === '2024-02-29T14:30:00Z',
      'Valid leap year date 2024-02-29 (ISO UTC format) accepted'
    );
    assert(
      toIsoUtc('2025-02-29 14:30:00') === null,
      'Invalid non-leap year date 2025-02-29 (MySQL format) returns null'
    );
    assert(
      toIsoUtc('2025-02-29T14:30:00Z') === null,
      'Invalid non-leap year date 2025-02-29 (ISO UTC format) returns null'
    );

    // Case 10: Strict timezone offset boundary tests (00:00 to 14:00)
    assert(
      toIsoUtc('2026-11-15T14:30:00+14:00') === '2026-11-15T00:30:00.000Z',
      'Maximum valid timezone offset +14:00 accepted'
    );
    assert(
      toIsoUtc('2026-11-15T14:30:00-14:00') === '2026-11-16T04:30:00.000Z',
      'Maximum valid negative timezone offset -14:00 accepted'
    );
    assert(
      toIsoUtc('2026-11-15T14:30:00+14:01') === null,
      'Timezone offset beyond 14:00 (+14:01) rejected (returns null)'
    );
    assert(
      toIsoUtc('2026-11-15T14:30:00-14:01') === null,
      'Negative timezone offset beyond 14:00 (-14:01) rejected (returns null)'
    );
    assert(
      toIsoUtc('2026-11-15T14:30:00+14:59') === null,
      'Timezone offset beyond 14:00 (+14:59) rejected (returns null)'
    );
    assert(
      toIsoUtc('2026-11-15T14:30:00-14:30') === null,
      'Negative timezone offset beyond 14:00 (-14:30) rejected (returns null)'
    );
    assert(
      toIsoUtc('2026-11-15T14:30:00+25:00') === null,
      'Invalid timezone offset hour +25:00 returns null'
    );
    assert(
      toIsoUtc('2026-11-15T14:30:00+05:60') === null,
      'Invalid timezone offset minute +05:60 returns null'
    );
    assert(
      toIsoUtc('2026-11-15T14:30:00-99:99') === null,
      'Out-of-range timezone offset -99:99 returns null'
    );

  } catch (error) {
    console.error('Unhandled test failure:', error);
    failed++;
  } finally {
    server.close();
    await db.end();
  }

  console.log('\n================================================================');
  console.log(`Test Execution Completed: ${passed} Passed, ${failed} Failed`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests();
