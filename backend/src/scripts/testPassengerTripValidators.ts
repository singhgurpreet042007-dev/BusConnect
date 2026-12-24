import {
  validateTripListingQuery,
  validateTripTrackingParams,
  ALLOWED_TRIP_STATUSES,
} from '../validators/passenger.validator';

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

console.log('--- Testing validateTripListingQuery ---');

// 1. Default / empty query
{
  const res = validateTripListingQuery({});
  assert(res.isValid === true, 'Empty query is valid');
  assert(res.errors.length === 0, 'No errors on empty query');
  assert(res.sanitized?.page === 1, 'Default page is 1');
  assert(res.sanitized?.limit === 10, 'Default limit is 10');
  assert(res.sanitized?.date === undefined, 'Date is undefined by default');
  assert(res.sanitized?.routeId === undefined, 'routeId is undefined by default');
  assert(res.sanitized?.busId === undefined, 'busId is undefined by default');
  assert(res.sanitized?.status === undefined, 'status is undefined by default');
  assert(res.sanitized?.source === undefined, 'source is undefined by default');
  assert(res.sanitized?.destination === undefined, 'destination is undefined by default');
}

// 2. Date validation
{
  const validDate = validateTripListingQuery({ date: '2026-11-18' });
  assert(validDate.isValid === true, 'Valid date 2026-11-18 is accepted');
  assert(validDate.sanitized?.date === '2026-11-18', 'Sanitized date is preserved');

  const invalidFormat = validateTripListingQuery({ date: '18-11-2026' });
  assert(invalidFormat.isValid === false, 'Invalid format 18-11-2026 is rejected');
  assert(
    invalidFormat.errors.includes('Query parameter "date" must be in YYYY-MM-DD format'),
    'Correct format error message'
  );

  const invalidCalendar = validateTripListingQuery({ date: '2026-02-31' });
  assert(invalidCalendar.isValid === false, 'Invalid calendar date 2026-02-31 is rejected');
  assert(
    invalidCalendar.errors.includes('Query parameter "date" is not a valid calendar date'),
    'Correct calendar error message'
  );

  const nonStringDate = validateTripListingQuery({ date: 20261118 });
  assert(nonStringDate.isValid === false, 'Non-string date is rejected');
  assert(
    nonStringDate.errors.includes('Query parameter "date" must be a string in YYYY-MM-DD format'),
    'Correct non-string date error message'
  );
}

// 3. Route ID validation
{
  const validRouteIdNum = validateTripListingQuery({ routeId: 5 });
  assert(validRouteIdNum.isValid === true, 'Numeric routeId 5 accepted');
  assert(validRouteIdNum.sanitized?.routeId === 5, 'Sanitized routeId is 5');

  const validRouteIdStr = validateTripListingQuery({ routeId: '12' });
  assert(validRouteIdStr.isValid === true, 'String routeId "12" accepted');
  assert(validRouteIdStr.sanitized?.routeId === 12, 'Sanitized routeId is 12');

  const zeroRouteId = validateTripListingQuery({ routeId: 0 });
  assert(zeroRouteId.isValid === false, 'routeId 0 rejected');
  assert(
    zeroRouteId.errors.includes('Query parameter "routeId" must be a positive integer'),
    'routeId 0 error message'
  );

  const negativeRouteId = validateTripListingQuery({ routeId: -3 });
  assert(negativeRouteId.isValid === false, 'Negative routeId rejected');

  const decimalRouteId = validateTripListingQuery({ routeId: '2.5' });
  assert(decimalRouteId.isValid === false, 'Decimal routeId rejected');

  const stringAlphaRouteId = validateTripListingQuery({ routeId: 'abc' });
  assert(stringAlphaRouteId.isValid === false, 'Alpha routeId rejected');

  const booleanRouteId = validateTripListingQuery({ routeId: true });
  assert(booleanRouteId.isValid === false, 'Boolean routeId rejected');

  const unsafeRouteId = validateTripListingQuery({ routeId: '9999999999999999999' });
  assert(unsafeRouteId.isValid === false, 'Unsafe integer routeId rejected');
}

// 4. Bus ID validation
{
  const validBusIdNum = validateTripListingQuery({ busId: 3 });
  assert(validBusIdNum.isValid === true, 'Numeric busId 3 accepted');
  assert(validBusIdNum.sanitized?.busId === 3, 'Sanitized busId is 3');

  const validBusIdStr = validateTripListingQuery({ busId: '7' });
  assert(validBusIdStr.isValid === true, 'String busId "7" accepted');
  assert(validBusIdStr.sanitized?.busId === 7, 'Sanitized busId is 7');

  const zeroBusId = validateTripListingQuery({ busId: 0 });
  assert(zeroBusId.isValid === false, 'busId 0 rejected');
  assert(
    zeroBusId.errors.includes('Query parameter "busId" must be a positive integer'),
    'busId 0 error message'
  );

  const negativeBusId = validateTripListingQuery({ busId: -1 });
  assert(negativeBusId.isValid === false, 'Negative busId rejected');

  const decimalBusId = validateTripListingQuery({ busId: '1.2' });
  assert(decimalBusId.isValid === false, 'Decimal busId rejected');

  const booleanBusId = validateTripListingQuery({ busId: true });
  assert(booleanBusId.isValid === false, 'Boolean busId rejected');
}

// 5. Status validation
{
  for (const s of ALLOWED_TRIP_STATUSES) {
    const validStatus = validateTripListingQuery({ status: s });
    assert(validStatus.isValid === true, `Status "${s}" is accepted`);
    assert(validStatus.sanitized?.status === s, `Sanitized status is "${s}"`);
  }

  const paddedStatus = validateTripListingQuery({ status: ' in_progress ' });
  assert(paddedStatus.isValid === true, 'Padded status is trimmed and accepted');
  assert(paddedStatus.sanitized?.status === 'in_progress', 'Sanitized status trimmed to "in_progress"');

  const invalidStatus = validateTripListingQuery({ status: 'running' });
  assert(invalidStatus.isValid === false, 'Invalid status "running" rejected');
  assert(
    invalidStatus.errors.includes(
      'Query parameter "status" must be one of: scheduled, in_progress, completed, cancelled'
    ),
    'Correct invalid status error message'
  );

  const nonStringStatus = validateTripListingQuery({ status: 123 });
  assert(nonStringStatus.isValid === false, 'Non-string status rejected');

  const whitespaceStatus = validateTripListingQuery({ status: '   ' });
  assert(whitespaceStatus.isValid === false, 'Whitespace status rejected');
}

// 6. Source and Destination validation
{
  const validPair = validateTripListingQuery({ source: 'Pune', destination: 'Mumbai' });
  assert(validPair.isValid === true, 'Valid source and destination accepted');
  assert(validPair.sanitized?.source === 'Pune', 'Sanitized source is "Pune"');
  assert(validPair.sanitized?.destination === 'Mumbai', 'Sanitized destination is "Mumbai"');

  const sourceOnly = validateTripListingQuery({ source: 'Pune' });
  assert(sourceOnly.isValid === false, 'Source only rejected');
  assert(
    sourceOnly.errors.includes('Both source and destination must be provided together'),
    'Source only error message'
  );

  const destOnly = validateTripListingQuery({ destination: 'Mumbai' });
  assert(destOnly.isValid === false, 'Destination only rejected');
  assert(
    destOnly.errors.includes('Both source and destination must be provided together'),
    'Destination only error message'
  );

  const identicalCaseSensitive = validateTripListingQuery({ source: 'Pune', destination: 'Pune' });
  assert(identicalCaseSensitive.isValid === false, 'Identical stops rejected');
  assert(
    identicalCaseSensitive.errors.includes('Source and destination cannot be the same'),
    'Identical stops error message'
  );

  const identicalCaseInsensitive = validateTripListingQuery({ source: ' Pune ', destination: 'pune' });
  assert(identicalCaseInsensitive.isValid === false, 'Case-insensitive identical stops rejected');

  const emptySource = validateTripListingQuery({ source: '   ', destination: 'Mumbai' });
  assert(emptySource.isValid === false, 'Whitespace source rejected');
  assert(
    emptySource.errors.includes('Query parameter "source" cannot be empty'),
    'Empty source error message'
  );

  const emptyDest = validateTripListingQuery({ source: 'Pune', destination: '   ' });
  assert(emptyDest.isValid === false, 'Whitespace destination rejected');
  assert(
    emptyDest.errors.includes('Query parameter "destination" cannot be empty'),
    'Empty destination error message'
  );

  const longSource = validateTripListingQuery({ source: 'A'.repeat(101), destination: 'Mumbai' });
  assert(longSource.isValid === false, 'Source > 100 chars rejected');
  assert(
    longSource.errors.includes('Query parameter "source" cannot exceed 100 characters'),
    'Source too long error message'
  );

  const longDest = validateTripListingQuery({ source: 'Pune', destination: 'B'.repeat(101) });
  assert(longDest.isValid === false, 'Destination > 100 chars rejected');
  assert(
    longDest.errors.includes('Query parameter "destination" cannot exceed 100 characters'),
    'Destination too long error message'
  );

  // Wildcards preserved (not escaped in validator)
  const wildcards = validateTripListingQuery({ source: 'Pune%Station', destination: 'Mumbai_CST' });
  assert(wildcards.isValid === true, 'Wildcards in source/destination accepted');
  assert(wildcards.sanitized?.source === 'Pune%Station', 'Wildcard % preserved unescaped');
  assert(wildcards.sanitized?.destination === 'Mumbai_CST', 'Wildcard _ preserved unescaped');
}

// 7. Page and Limit validation
{
  const validPagination = validateTripListingQuery({ page: 2, limit: 25 });
  assert(validPagination.isValid === true, 'Valid page 2 and limit 25 accepted');
  assert(validPagination.sanitized?.page === 2, 'Sanitized page is 2');
  assert(validPagination.sanitized?.limit === 25, 'Sanitized limit is 25');

  const stringPagination = validateTripListingQuery({ page: '3', limit: '50' });
  assert(stringPagination.isValid === true, 'String page "3" and limit "50" accepted');
  assert(stringPagination.sanitized?.page === 3, 'Sanitized page is 3');
  assert(stringPagination.sanitized?.limit === 50, 'Sanitized limit is 50');

  const zeroPage = validateTripListingQuery({ page: 0 });
  assert(zeroPage.isValid === false, 'Page 0 rejected');
  assert(
    zeroPage.errors.includes('Query parameter "page" must be a positive integer starting at 1'),
    'Page 0 error message'
  );

  const negativePage = validateTripListingQuery({ page: -2 });
  assert(negativePage.isValid === false, 'Negative page rejected');

  const decimalPage = validateTripListingQuery({ page: '1.5' });
  assert(decimalPage.isValid === false, 'Decimal page rejected');

  const booleanPage = validateTripListingQuery({ page: true });
  assert(booleanPage.isValid === false, 'Boolean page rejected');

  const zeroLimit = validateTripListingQuery({ limit: 0 });
  assert(zeroLimit.isValid === false, 'Limit 0 rejected');
  assert(
    zeroLimit.errors.includes('Query parameter "limit" must be an integer between 1 and 50'),
    'Limit 0 error message'
  );

  const overLimit = validateTripListingQuery({ limit: 51 });
  assert(overLimit.isValid === false, 'Limit 51 rejected');
  assert(
    overLimit.errors.includes('Query parameter "limit" must be an integer between 1 and 50'),
    'Limit 51 error message'
  );

  const booleanLimit = validateTripListingQuery({ limit: true });
  assert(booleanLimit.isValid === false, 'Boolean limit rejected');
}

console.log('\n--- Testing validateTripTrackingParams ---');

// 8. Trip ID validation
{
  const validNumId = validateTripTrackingParams(1);
  assert(validNumId.isValid === true, 'Numeric tripId 1 accepted');
  assert(validNumId.sanitized?.tripId === 1, 'Sanitized tripId is 1');

  const validStrId = validateTripTrackingParams('42');
  assert(validStrId.isValid === true, 'String tripId "42" accepted');
  assert(validStrId.sanitized?.tripId === 42, 'Sanitized tripId is 42');

  const zeroId = validateTripTrackingParams('0');
  assert(zeroId.isValid === false, 'tripId "0" rejected');
  assert(
    zeroId.errors.includes('Trip ID parameter must be a positive integer'),
    'tripId "0" error message'
  );

  const negativeId = validateTripTrackingParams('-5');
  assert(negativeId.isValid === false, 'tripId "-5" rejected');

  const decimalId = validateTripTrackingParams('3.14');
  assert(decimalId.isValid === false, 'tripId "3.14" rejected');

  const alphaId = validateTripTrackingParams('trip-1');
  assert(alphaId.isValid === false, 'tripId "trip-1" rejected');

  const emptyId = validateTripTrackingParams('');
  assert(emptyId.isValid === false, 'Empty string tripId rejected');

  const whitespaceId = validateTripTrackingParams('   ');
  assert(whitespaceId.isValid === false, 'Whitespace tripId rejected');

  const nullId = validateTripTrackingParams(null);
  assert(nullId.isValid === false, 'null tripId rejected');

  const undefinedId = validateTripTrackingParams(undefined);
  assert(undefinedId.isValid === false, 'undefined tripId rejected');

  const booleanId = validateTripTrackingParams(true);
  assert(booleanId.isValid === false, 'boolean tripId rejected');

  const arrayId = validateTripTrackingParams([1]);
  assert(arrayId.isValid === false, 'array [1] tripId rejected');

  const objectId = validateTripTrackingParams({ id: 1 });
  assert(objectId.isValid === false, 'object tripId rejected');

  const unsafeId = validateTripTrackingParams('9007199254740992');
  assert(unsafeId.isValid === false, 'Unsafe integer tripId rejected');
}

console.log(`\n========================================`);
console.log(`Total Assertions: ${passed + failed}`);
console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);
console.log(`========================================`);

if (failed > 0) {
  process.exit(1);
}
