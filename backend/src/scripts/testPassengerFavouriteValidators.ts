/**
 * BusConnect – Passenger Favourite Validators Test Suite
 * Stage 3 Step 6.3 Verification
 *
 * Covers:
 * 1. validateAddFavouriteBody (valid bodies, missing/invalid fields, types, boundaries, alternative formats)
 * 2. validateFavouriteIdParam (valid IDs, numeric boundaries, formats, non-numeric values)
 * 3. validateFavouritesQuery (targetType filter, default pagination, limits, boundaries, errors)
 * 4. Step 5 trip validators regression check
 */

import {
  validateAddFavouriteBody,
  validateFavouriteIdParam,
  validateFavouritesQuery,
  ALLOWED_FAVOURITE_TARGET_TYPES,
  validateTripListingQuery,
  validateTripTrackingParams,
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

console.log('=== TEST SUITE: Passenger Favourite Validators (Stage 3 Step 6.3) ===\n');

// ============================================================================
// 1. validateAddFavouriteBody Tests
// ============================================================================
console.log('--- 1. Testing validateAddFavouriteBody ---');

// 1.1 Valid bus favourite body
{
  const res = validateAddFavouriteBody({ targetType: 'bus', targetId: 12 });
  assert(res.isValid === true, 'Valid bus body is accepted');
  assert(res.errors.length === 0, 'No errors for valid bus body');
  assert(res.sanitized?.targetType === 'bus', 'Sanitized targetType is "bus"');
  assert(res.sanitized?.targetId === 12, 'Sanitized targetId is 12');
}

// 1.2 Valid route favourite body
{
  const res = validateAddFavouriteBody({ targetType: 'route', targetId: 5 });
  assert(res.isValid === true, 'Valid route body is accepted');
  assert(res.errors.length === 0, 'No errors for valid route body');
  assert(res.sanitized?.targetType === 'route', 'Sanitized targetType is "route"');
  assert(res.sanitized?.targetId === 5, 'Sanitized targetId is 5');
}

// 1.3 Null, undefined, arrays, and primitive bodies
{
  const nullBody = validateAddFavouriteBody(null);
  assert(nullBody.isValid === false, 'null body is rejected');
  assert(
    nullBody.errors.includes('Request body must be a valid JSON object'),
    'Correct error on null body'
  );

  const undefinedBody = validateAddFavouriteBody(undefined);
  assert(undefinedBody.isValid === false, 'undefined body is rejected');
  assert(
    undefinedBody.errors.includes('Request body must be a valid JSON object'),
    'Correct error on undefined body'
  );

  const arrayBody = validateAddFavouriteBody([{ targetType: 'bus', targetId: 1 }]);
  assert(arrayBody.isValid === false, 'Array body is rejected');
  assert(
    arrayBody.errors.includes('Request body must be a valid JSON object'),
    'Correct error on array body'
  );

  const stringBody = validateAddFavouriteBody('{"targetType":"bus","targetId":1}');
  assert(stringBody.isValid === false, 'String body is rejected');

  const numberBody = validateAddFavouriteBody(12345);
  assert(numberBody.isValid === false, 'Numeric body is rejected');

  const booleanBody = validateAddFavouriteBody(true);
  assert(booleanBody.isValid === false, 'Boolean body is rejected');
}

// 1.4 Missing fields
{
  const emptyObj = validateAddFavouriteBody({});
  assert(emptyObj.isValid === false, 'Empty object is rejected');
  assert(
    emptyObj.errors.some((e) => e.includes('targetType')),
    'Reports missing targetType'
  );
  assert(
    emptyObj.errors.some((e) => e.includes('targetId')),
    'Reports missing targetId'
  );

  const missingTargetId = validateAddFavouriteBody({ targetType: 'bus' });
  assert(missingTargetId.isValid === false, 'Missing targetId is rejected');
  assert(
    missingTargetId.errors.some((e) => e.includes('targetId')),
    'Reports missing targetId'
  );

  const missingTargetType = validateAddFavouriteBody({ targetId: 5 });
  assert(missingTargetType.isValid === false, 'Missing targetType is rejected');
  assert(
    missingTargetType.errors.some((e) => e.includes('targetType')),
    'Reports missing targetType'
  );
}

// 1.5 Target type validation
{
  const emptyTargetType = validateAddFavouriteBody({ targetType: '', targetId: 1 });
  assert(emptyTargetType.isValid === false, 'Empty string targetType is rejected');

  const nullTargetType = validateAddFavouriteBody({ targetType: null, targetId: 1 });
  assert(nullTargetType.isValid === false, 'null targetType is rejected');

  const numTargetType = validateAddFavouriteBody({ targetType: 1, targetId: 1 });
  assert(numTargetType.isValid === false, 'Numeric targetType is rejected');

  const unsupportedTargetType = validateAddFavouriteBody({ targetType: 'train', targetId: 1 });
  assert(unsupportedTargetType.isValid === false, 'Unsupported "train" targetType is rejected');
  assert(
    unsupportedTargetType.errors.includes(
      'Property "targetType" must be either "bus" or "route"'
    ),
    'Correct unsupported targetType error'
  );

  const flightTargetType = validateAddFavouriteBody({ targetType: 'flight', targetId: 1 });
  assert(flightTargetType.isValid === false, 'Unsupported "flight" targetType is rejected');

  const uppercaseTargetType = validateAddFavouriteBody({ targetType: 'BUS', targetId: 1 });
  assert(uppercaseTargetType.isValid === false, 'Uppercase "BUS" targetType is rejected');

  const spacedTargetType = validateAddFavouriteBody({ targetType: ' bus ', targetId: 1 });
  assert(spacedTargetType.isValid === false, 'Whitespace " bus " targetType is rejected');
}

// 1.6 Target ID validation & boundaries
{
  const zeroId = validateAddFavouriteBody({ targetType: 'bus', targetId: 0 });
  assert(zeroId.isValid === false, 'targetId 0 is rejected');
  assert(
    zeroId.errors.includes('Property "targetId" must be a positive safe integer'),
    'Correct zero targetId error'
  );

  const negativeId = validateAddFavouriteBody({ targetType: 'bus', targetId: -5 });
  assert(negativeId.isValid === false, 'Negative targetId is rejected');

  const decimalId = validateAddFavouriteBody({ targetType: 'bus', targetId: 12.5 });
  assert(decimalId.isValid === false, 'Decimal targetId is rejected');

  const stringId = validateAddFavouriteBody({ targetType: 'bus', targetId: '12' });
  assert(stringId.isValid === false, 'String targetId "12" is rejected');
  assert(
    stringId.errors.includes('Property "targetId" must be a number'),
    'Correct string targetId error'
  );

  const nullId = validateAddFavouriteBody({ targetType: 'bus', targetId: null });
  assert(nullId.isValid === false, 'null targetId is rejected');

  const nanId = validateAddFavouriteBody({ targetType: 'bus', targetId: NaN });
  assert(nanId.isValid === false, 'NaN targetId is rejected');

  const infinityId = validateAddFavouriteBody({ targetType: 'bus', targetId: Infinity });
  assert(infinityId.isValid === false, 'Infinity targetId is rejected');

  const negInfinityId = validateAddFavouriteBody({ targetType: 'bus', targetId: -Infinity });
  assert(negInfinityId.isValid === false, '-Infinity targetId is rejected');

  const unsafeId = validateAddFavouriteBody({
    targetType: 'bus',
    targetId: 9007199254740992,
  });
  assert(unsafeId.isValid === false, 'Unsafe integer targetId is rejected');

  const booleanId = validateAddFavouriteBody({ targetType: 'bus', targetId: true });
  assert(booleanId.isValid === false, 'Boolean targetId is rejected');

  const maxSafeIntId = validateAddFavouriteBody({
    targetType: 'bus',
    targetId: Number.MAX_SAFE_INTEGER,
  });
  assert(maxSafeIntId.isValid === true, 'MAX_SAFE_INTEGER targetId is accepted');
  assert(
    maxSafeIntId.sanitized?.targetId === Number.MAX_SAFE_INTEGER,
    'Preserves MAX_SAFE_INTEGER'
  );
}

// 1.7 Alternative format rejection
{
  const altBusId = validateAddFavouriteBody({ busId: 12 });
  assert(altBusId.isValid === false, 'Alternative body { busId: 12 } is rejected');
  assert(
    altBusId.errors.includes(
      'Alternative format "busId" is not accepted. Use "targetType" and "targetId"'
    ),
    'Correct busId alternative rejection message'
  );

  const altRouteId = validateAddFavouriteBody({ routeId: 5 });
  assert(altRouteId.isValid === false, 'Alternative body { routeId: 5 } is rejected');
  assert(
    altRouteId.errors.includes(
      'Alternative format "routeId" is not accepted. Use "targetType" and "targetId"'
    ),
    'Correct routeId alternative rejection message'
  );

  const mixedBusId = validateAddFavouriteBody({
    targetType: 'bus',
    targetId: 12,
    busId: 12,
  });
  assert(mixedBusId.isValid === false, 'Mixed body with extra busId is rejected');
  assert(
    mixedBusId.errors.includes(
      'Alternative format "busId" is not accepted. Use "targetType" and "targetId"'
    ),
    'Reports alternative busId rejection on mixed body'
  );

  const mixedRouteId = validateAddFavouriteBody({
    targetType: 'route',
    targetId: 5,
    routeId: 5,
  });
  assert(mixedRouteId.isValid === false, 'Mixed body with extra routeId is rejected');
  assert(
    mixedRouteId.errors.includes(
      'Alternative format "routeId" is not accepted. Use "targetType" and "targetId"'
    ),
    'Reports alternative routeId rejection on mixed body'
  );
}

// ============================================================================
// 2. validateFavouriteIdParam Tests
// ============================================================================
console.log('\n--- 2. Testing validateFavouriteIdParam ---');

{
  const validNumId = validateFavouriteIdParam(1);
  assert(validNumId.isValid === true, 'Numeric ID 1 accepted');
  assert(validNumId.sanitized?.id === 1, 'Sanitized id is 1');
  assert(validNumId.sanitized?.favouriteId === 1, 'Sanitized favouriteId is 1');

  const validStrId = validateFavouriteIdParam('42');
  assert(validStrId.isValid === true, 'String ID "42" accepted');
  assert(validStrId.sanitized?.id === 42, 'Sanitized id is 42');
  assert(validStrId.sanitized?.favouriteId === 42, 'Sanitized favouriteId is 42');

  const validMaxSafe = validateFavouriteIdParam(Number.MAX_SAFE_INTEGER);
  assert(validMaxSafe.isValid === true, 'MAX_SAFE_INTEGER accepted');
  assert(validMaxSafe.sanitized?.id === Number.MAX_SAFE_INTEGER, 'Preserves MAX_SAFE_INTEGER');

  const zeroNum = validateFavouriteIdParam(0);
  assert(zeroNum.isValid === false, 'Numeric ID 0 is rejected');
  assert(
    zeroNum.errors.includes('Favourite ID parameter must be a positive integer'),
    'Correct zero ID error'
  );

  const zeroStr = validateFavouriteIdParam('0');
  assert(zeroStr.isValid === false, 'String ID "0" is rejected');

  const negativeNum = validateFavouriteIdParam(-5);
  assert(negativeNum.isValid === false, 'Negative number is rejected');

  const negativeStr = validateFavouriteIdParam('-5');
  assert(negativeStr.isValid === false, 'Negative string is rejected');

  const decimalNum = validateFavouriteIdParam(3.14);
  assert(decimalNum.isValid === false, 'Decimal number is rejected');

  const decimalStr = validateFavouriteIdParam('3.14');
  assert(decimalStr.isValid === false, 'Decimal string "3.14" is rejected');

  const dotZeroStr = validateFavouriteIdParam('1.0');
  assert(dotZeroStr.isValid === false, 'Decimal string "1.0" is rejected');

  const alphaStr = validateFavouriteIdParam('fav-1');
  assert(alphaStr.isValid === false, 'Alpha string "fav-1" is rejected');

  const emptyStr = validateFavouriteIdParam('');
  assert(emptyStr.isValid === false, 'Empty string is rejected');

  const whitespaceStr = validateFavouriteIdParam('   ');
  assert(whitespaceStr.isValid === false, 'Whitespace string is rejected');

  const nullParam = validateFavouriteIdParam(null);
  assert(nullParam.isValid === false, 'null parameter is rejected');

  const undefinedParam = validateFavouriteIdParam(undefined);
  assert(undefinedParam.isValid === false, 'undefined parameter is rejected');

  const booleanTrue = validateFavouriteIdParam(true);
  assert(booleanTrue.isValid === false, 'boolean true is rejected');

  const booleanFalse = validateFavouriteIdParam(false);
  assert(booleanFalse.isValid === false, 'boolean false is rejected');

  const arrayParam = validateFavouriteIdParam([1]);
  assert(arrayParam.isValid === false, 'Array [1] is rejected');

  const objectParam = validateFavouriteIdParam({ id: 1 });
  assert(objectParam.isValid === false, 'Object { id: 1 } is rejected');

  const unsafeStr = validateFavouriteIdParam('9007199254740992');
  assert(unsafeStr.isValid === false, 'Unsafe integer string is rejected');

  const nanParam = validateFavouriteIdParam(NaN);
  assert(nanParam.isValid === false, 'NaN is rejected');

  const infinityParam = validateFavouriteIdParam(Infinity);
  assert(infinityParam.isValid === false, 'Infinity is rejected');
}

// ============================================================================
// 3. validateFavouritesQuery Tests
// ============================================================================
console.log('\n--- 3. Testing validateFavouritesQuery ---');

// 3.1 Defaults on empty / omitted query
{
  const res = validateFavouritesQuery({});
  assert(res.isValid === true, 'Empty query is valid');
  assert(res.errors.length === 0, 'No errors on empty query');
  assert(res.sanitized?.page === 1, 'Default page is 1');
  assert(res.sanitized?.limit === 10, 'Default limit is 10');
  assert(res.sanitized?.targetType === undefined, 'targetType is undefined by default');
  assert(res.sanitized?.filters.targetType === null, 'Filter echoes targetType: null');

  const undefinedQuery = validateFavouritesQuery(undefined);
  assert(undefinedQuery.isValid === true, 'undefined query is valid with defaults');
  assert(undefinedQuery.sanitized?.page === 1, 'Default page is 1');
  assert(undefinedQuery.sanitized?.limit === 10, 'Default limit is 10');

  const nullQuery = validateFavouritesQuery(null);
  assert(nullQuery.isValid === true, 'null query is valid with defaults');
}

// 3.2 Target type filter
{
  const busQuery = validateFavouritesQuery({ targetType: 'bus' });
  assert(busQuery.isValid === true, 'targetType "bus" is accepted');
  assert(busQuery.sanitized?.targetType === 'bus', 'Sanitized targetType is "bus"');
  assert(busQuery.sanitized?.filters.targetType === 'bus', 'Filter echoes targetType: "bus"');

  const routeQuery = validateFavouritesQuery({ targetType: 'route' });
  assert(routeQuery.isValid === true, 'targetType "route" is accepted');
  assert(routeQuery.sanitized?.targetType === 'route', 'Sanitized targetType is "route"');
  assert(
    routeQuery.sanitized?.filters.targetType === 'route',
    'Filter echoes targetType: "route"'
  );

  const trimmedBusQuery = validateFavouritesQuery({ targetType: ' bus ' });
  assert(trimmedBusQuery.isValid === true, 'Trimmed " bus " is accepted');
  assert(trimmedBusQuery.sanitized?.targetType === 'bus', 'Sanitized targetType is "bus"');

  const invalidTargetType = validateFavouritesQuery({ targetType: 'train' });
  assert(invalidTargetType.isValid === false, 'targetType "train" is rejected');
  assert(
    invalidTargetType.errors.includes(
      'Query parameter "targetType" must be either "bus" or "route"'
    ),
    'Correct invalid targetType error'
  );

  const numTargetType = validateFavouritesQuery({ targetType: 123 });
  assert(numTargetType.isValid === false, 'Numeric targetType in query is rejected');

  const boolTargetType = validateFavouritesQuery({ targetType: true });
  assert(boolTargetType.isValid === false, 'Boolean targetType in query is rejected');
}

// 3.3 Page validation
{
  const validPageNum = validateFavouritesQuery({ page: 2 });
  assert(validPageNum.isValid === true, 'Numeric page 2 accepted');
  assert(validPageNum.sanitized?.page === 2, 'Sanitized page is 2');

  const validPageStr = validateFavouritesQuery({ page: '5' });
  assert(validPageStr.isValid === true, 'String page "5" accepted');
  assert(validPageStr.sanitized?.page === 5, 'Sanitized page is 5');

  const zeroPage = validateFavouritesQuery({ page: 0 });
  assert(zeroPage.isValid === false, 'Page 0 is rejected');
  assert(
    zeroPage.errors.includes(
      'Query parameter "page" must be a positive integer starting at 1'
    ),
    'Correct page 0 error'
  );

  const zeroPageStr = validateFavouritesQuery({ page: '0' });
  assert(zeroPageStr.isValid === false, 'String page "0" is rejected');

  const negPage = validateFavouritesQuery({ page: -2 });
  assert(negPage.isValid === false, 'Negative page is rejected');

  const decimalPage = validateFavouritesQuery({ page: 2.5 });
  assert(decimalPage.isValid === false, 'Decimal page 2.5 is rejected');

  const decimalPageStr = validateFavouritesQuery({ page: '2.5' });
  assert(decimalPageStr.isValid === false, 'Decimal page string "2.5" is rejected');

  const alphaPage = validateFavouritesQuery({ page: 'page-1' });
  assert(alphaPage.isValid === false, 'Alpha page string is rejected');

  const boolPage = validateFavouritesQuery({ page: true });
  assert(boolPage.isValid === false, 'Boolean page is rejected');

  const unsafePage = validateFavouritesQuery({ page: '9007199254740992' });
  assert(unsafePage.isValid === false, 'Unsafe integer page is rejected');
}

// 3.4 Limit validation & boundaries
{
  const minLimit = validateFavouritesQuery({ limit: 1 });
  assert(minLimit.isValid === true, 'Limit boundary 1 is accepted');
  assert(minLimit.sanitized?.limit === 1, 'Sanitized limit is 1');

  const maxLimit = validateFavouritesQuery({ limit: 50 });
  assert(maxLimit.isValid === true, 'Limit boundary 50 is accepted');
  assert(maxLimit.sanitized?.limit === 50, 'Sanitized limit is 50');

  const validLimitStr = validateFavouritesQuery({ limit: '25' });
  assert(validLimitStr.isValid === true, 'String limit "25" is accepted');
  assert(validLimitStr.sanitized?.limit === 25, 'Sanitized limit is 25');

  const zeroLimit = validateFavouritesQuery({ limit: 0 });
  assert(zeroLimit.isValid === false, 'Limit 0 is rejected');
  assert(
    zeroLimit.errors.includes(
      'Query parameter "limit" must be an integer between 1 and 50'
    ),
    'Correct limit 0 error'
  );

  const overLimit = validateFavouritesQuery({ limit: 51 });
  assert(overLimit.isValid === false, 'Limit 51 is rejected');
  assert(
    overLimit.errors.includes(
      'Query parameter "limit" must be an integer between 1 and 50'
    ),
    'Correct limit 51 error'
  );

  const negLimit = validateFavouritesQuery({ limit: -1 });
  assert(negLimit.isValid === false, 'Negative limit is rejected');

  const decimalLimit = validateFavouritesQuery({ limit: 10.5 });
  assert(decimalLimit.isValid === false, 'Decimal limit 10.5 is rejected');

  const decimalLimitStr = validateFavouritesQuery({ limit: '10.5' });
  assert(decimalLimitStr.isValid === false, 'Decimal limit string "10.5" is rejected');

  const alphaLimit = validateFavouritesQuery({ limit: 'max' });
  assert(alphaLimit.isValid === false, 'Alpha limit string is rejected');

  const boolLimit = validateFavouritesQuery({ limit: true });
  assert(boolLimit.isValid === false, 'Boolean limit is rejected');

  const unsafeLimit = validateFavouritesQuery({ limit: '9007199254740992' });
  assert(unsafeLimit.isValid === false, 'Unsafe integer limit is rejected');
}

// 3.5 Combined query
{
  const combined = validateFavouritesQuery({
    targetType: 'bus',
    page: '2',
    limit: '20',
  });
  assert(combined.isValid === true, 'Combined valid query is accepted');
  assert(combined.sanitized?.targetType === 'bus', 'targetType is "bus"');
  assert(combined.sanitized?.page === 2, 'page is 2');
  assert(combined.sanitized?.limit === 20, 'limit is 20');
  assert(
    combined.sanitized?.filters.targetType === 'bus',
    'filters echoes targetType: "bus"'
  );
}

// 3.6 Constants export
{
  assert(
    ALLOWED_FAVOURITE_TARGET_TYPES.includes('bus') &&
      ALLOWED_FAVOURITE_TARGET_TYPES.includes('route') &&
      ALLOWED_FAVOURITE_TARGET_TYPES.length === 2,
    'ALLOWED_FAVOURITE_TARGET_TYPES contains exactly ["bus", "route"]'
  );
}

// ============================================================================
// 4. Regression of Existing Step 5 Trip Validators
// ============================================================================
console.log('\n--- 4. Regression Check: Existing Step 5 Validators ---');

{
  const tripListEmpty = validateTripListingQuery({});
  assert(tripListEmpty.isValid === true, 'Trip listing default query is valid');
  assert(tripListEmpty.sanitized?.page === 1, 'Trip listing default page is 1');
  assert(tripListEmpty.sanitized?.limit === 10, 'Trip listing default limit is 10');

  const tripListValid = validateTripListingQuery({
    date: '2026-11-18',
    routeId: '5',
    busId: '2',
    status: 'in_progress',
    source: 'City A',
    destination: 'City B',
    page: '2',
    limit: '15',
  });
  assert(tripListValid.isValid === true, 'Trip listing valid full query is accepted');
  assert(tripListValid.sanitized?.date === '2026-11-18', 'Trip listing date preserved');
  assert(tripListValid.sanitized?.routeId === 5, 'Trip listing routeId is 5');
  assert(tripListValid.sanitized?.busId === 2, 'Trip listing busId is 2');
  assert(tripListValid.sanitized?.status === 'in_progress', 'Trip listing status is in_progress');

  const tripListBadDate = validateTripListingQuery({ date: '2026-02-31' });
  assert(tripListBadDate.isValid === false, 'Trip listing invalid calendar date rejected');

  const tripTrackValid = validateTripTrackingParams('10');
  assert(tripTrackValid.isValid === true, 'Trip tracking valid string ID accepted');
  assert(tripTrackValid.sanitized?.tripId === 10, 'Trip tracking tripId is 10');

  const tripTrackInvalid = validateTripTrackingParams('0');
  assert(tripTrackInvalid.isValid === false, 'Trip tracking zero ID rejected');
}

// ============================================================================
// Summary
// ============================================================================
console.log('\n========================================');
console.log(`Total Assertions: ${passed + failed}`);
console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);
console.log('========================================');

if (failed > 0) {
  process.exit(1);
}
