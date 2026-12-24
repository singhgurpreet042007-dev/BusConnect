import { isValidCalendarDate } from '../utils/date.util';
import {
  TripStatus,
  FavouriteTargetType,
  AddFavouriteDTO,
  FavouritesListingFilters,
} from '../types/passenger.types';

/**
 * BusConnect – Passenger Request Validators
 * Reusable validation schemas for passenger operations.
 */

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
}

export interface SearchSanitizedParams {
  source: string;
  destination: string;
  page: number;
  limit: number;
  date?: string;
}

export interface SearchValidationResult {
  isValid: boolean;
  errors: string[];
  sanitized?: SearchSanitizedParams;
}

/**
 * Validates pagination parameters (page, limit).
 */
export function validatePagination(query: any): ValidationResult {
  const errors: string[] = [];

  if (query.page !== undefined) {
    const page = Number(query.page);
    if (!Number.isInteger(page) || page < 1) {
      errors.push('Query parameter "page" must be a positive integer starting at 1');
    }
  }

  if (query.limit !== undefined) {
    const limit = Number(query.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      errors.push('Query parameter "limit" must be an integer between 1 and 100');
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validates passenger route search query parameters.
 * - source (required, non-empty, max 100 chars)
 * - destination (required, non-empty, max 100 chars)
 * - source and destination cannot be identical
 * - page (optional, integer >= 1, default 1)
 * - limit (optional, integer between 1 and 50, default 10)
 * - date (optional, valid calendar date YYYY-MM-DD)
 */
export function validateSearchRoutes(query: any): SearchValidationResult {
  const errors: string[] = [];

  const rawSource = query?.source;
  const rawDestination = query?.destination;

  let cleanSource = '';
  let cleanDestination = '';

  if (rawSource === undefined || rawSource === null || typeof rawSource !== 'string' || !rawSource.trim()) {
    errors.push('Query parameter "source" is required and cannot be empty');
  } else {
    cleanSource = rawSource.trim();
    if (cleanSource.length > 100) {
      errors.push('Query parameter "source" cannot exceed 100 characters');
    }
  }

  if (rawDestination === undefined || rawDestination === null || typeof rawDestination !== 'string' || !rawDestination.trim()) {
    errors.push('Query parameter "destination" is required and cannot be empty');
  } else {
    cleanDestination = rawDestination.trim();
    if (cleanDestination.length > 100) {
      errors.push('Query parameter "destination" cannot exceed 100 characters');
    }
  }

  if (cleanSource && cleanDestination) {
    if (cleanSource.toLowerCase() === cleanDestination.toLowerCase()) {
      errors.push('Source and destination cannot be the same');
    }
  }

  let page = 1;
  if (query?.page !== undefined && query?.page !== null && query?.page !== '') {
    const numPage = Number(query.page);
    if (!Number.isInteger(numPage) || numPage < 1) {
      errors.push('Query parameter "page" must be a positive integer starting at 1');
    } else {
      page = numPage;
    }
  }

  let limit = 10;
  if (query?.limit !== undefined && query?.limit !== null && query?.limit !== '') {
    const numLimit = Number(query.limit);
    if (!Number.isInteger(numLimit) || numLimit < 1 || numLimit > 50) {
      errors.push('Query parameter "limit" must be an integer between 1 and 50');
    } else {
      limit = numLimit;
    }
  }

  let date: string | undefined = undefined;
  if (query?.date !== undefined && query?.date !== null && query?.date !== '') {
    if (typeof query.date !== 'string') {
      errors.push('Query parameter "date" must be a string in YYYY-MM-DD format');
    } else {
      const trimmedDate = query.date.trim();
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmedDate);
      if (!match) {
        errors.push('Query parameter "date" must be in YYYY-MM-DD format');
      } else {
        const y = Number(match[1]);
        const m = Number(match[2]);
        const d = Number(match[3]);
        if (!isValidCalendarDate(y, m, d)) {
          errors.push('Query parameter "date" is not a valid calendar date');
        } else {
          date = trimmedDate;
        }
      }
    }
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      errors,
    };
  }

  return {
    isValid: true,
    errors: [],
    sanitized: {
      source: cleanSource,
      destination: cleanDestination,
      page,
      limit,
      date,
    },
  };
}

export interface RouteDetailsSanitizedParams {
  routeId: number;
  source?: string;
  destination?: string;
  date?: string;
}

export interface RouteDetailsValidationResult {
  isValid: boolean;
  errors: string[];
  sanitized?: RouteDetailsSanitizedParams;
}

/**
 * Validates route details URL parameter and optional segment/date query parameters.
 * - routeId: positive integer (>= 1)
 * - source & destination: both required if either is provided; cannot be identical
 * - date: optional YYYY-MM-DD calendar date
 */
export function validateRouteDetailsParams(idParam: any, query: any): RouteDetailsValidationResult {
  const errors: string[] = [];

  const routeIdNum = Number(idParam);
  if (!Number.isInteger(routeIdNum) || routeIdNum < 1) {
    errors.push('Route ID parameter must be a positive integer');
  }

  const rawSource = query?.source;
  const rawDestination = query?.destination;

  let cleanSource: string | undefined = undefined;
  let cleanDestination: string | undefined = undefined;

  const hasSource = rawSource !== undefined && rawSource !== null && rawSource !== '';
  const hasDestination = rawDestination !== undefined && rawDestination !== null && rawDestination !== '';

  if (hasSource !== hasDestination) {
    errors.push('Both source and destination must be provided together for segment context');
  } else if (hasSource && hasDestination) {
    if (typeof rawSource !== 'string' || !rawSource.trim()) {
      errors.push('Query parameter "source" cannot be empty');
    } else {
      cleanSource = rawSource.trim();
      if (cleanSource.length > 100) {
        errors.push('Query parameter "source" cannot exceed 100 characters');
      }
    }

    if (typeof rawDestination !== 'string' || !rawDestination.trim()) {
      errors.push('Query parameter "destination" cannot be empty');
    } else {
      cleanDestination = rawDestination.trim();
      if (cleanDestination.length > 100) {
        errors.push('Query parameter "destination" cannot exceed 100 characters');
      }
    }

    if (cleanSource && cleanDestination) {
      if (cleanSource.toLowerCase() === cleanDestination.toLowerCase()) {
        errors.push('Source and destination cannot be the same');
      }
    }
  }

  let date: string | undefined = undefined;
  if (query?.date !== undefined && query?.date !== null && query?.date !== '') {
    if (typeof query.date !== 'string') {
      errors.push('Query parameter "date" must be a string in YYYY-MM-DD format');
    } else {
      const trimmedDate = query.date.trim();
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmedDate);
      if (!match) {
        errors.push('Query parameter "date" must be in YYYY-MM-DD format');
      } else {
        const y = Number(match[1]);
        const m = Number(match[2]);
        const d = Number(match[3]);
        if (!isValidCalendarDate(y, m, d)) {
          errors.push('Query parameter "date" is not a valid calendar date');
        } else {
          date = trimmedDate;
        }
      }
    }
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      errors,
    };
  }

  return {
    isValid: true,
    errors: [],
    sanitized: {
      routeId: routeIdNum,
      source: cleanSource,
      destination: cleanDestination,
      date,
    },
  };
}

// ============================================================================
// Stage 3 Step 4: Passenger Bus Discovery Validators
// ============================================================================

export interface BusListingSanitizedParams {
  operatorId?: number;
  busType?: string;
  search?: string;
  page: number;
  limit: number;
  date?: string;
}

export interface BusListingValidationResult {
  isValid: boolean;
  errors: string[];
  sanitized?: BusListingSanitizedParams;
}

export interface BusDetailsSanitizedParams {
  busId: number;
  date?: string;
}

export interface BusDetailsValidationResult {
  isValid: boolean;
  errors: string[];
  sanitized?: BusDetailsSanitizedParams;
}

/**
 * Validates query parameters for passenger bus listing.
 * - operatorId (optional, integer >= 1)
 * - busType (optional, string, max 50 chars)
 * - search (optional, string, max 50 chars)
 * - page (optional, integer >= 1, default 1)
 * - limit (optional, integer between 1 and 50, default 10)
 * - date (optional, valid calendar date YYYY-MM-DD)
 */
export function validateBusListingQuery(query: any): BusListingValidationResult {
  const errors: string[] = [];

  let operatorId: number | undefined = undefined;
  if (query?.operatorId !== undefined && query?.operatorId !== null && query?.operatorId !== '') {
    const numOpId = Number(query.operatorId);
    if (!Number.isInteger(numOpId) || numOpId < 1) {
      errors.push('Query parameter "operatorId" must be a positive integer');
    } else {
      operatorId = numOpId;
    }
  }

  let busType: string | undefined = undefined;
  if (query?.busType !== undefined && query?.busType !== null && query?.busType !== '') {
    if (typeof query.busType !== 'string' || !query.busType.trim()) {
      errors.push('Query parameter "busType" cannot be empty');
    } else {
      const cleanBusType = query.busType.trim();
      if (cleanBusType.length > 50) {
        errors.push('Query parameter "busType" cannot exceed 50 characters');
      } else {
        busType = cleanBusType;
      }
    }
  }

  let search: string | undefined = undefined;
  if (query?.search !== undefined && query?.search !== null && query?.search !== '') {
    if (typeof query.search !== 'string' || !query.search.trim()) {
      errors.push('Query parameter "search" cannot be empty');
    } else {
      const cleanSearch = query.search.trim();
      if (cleanSearch.length > 50) {
        errors.push('Query parameter "search" cannot exceed 50 characters');
      } else {
        search = cleanSearch;
      }
    }
  }

  let page = 1;
  if (query?.page !== undefined && query?.page !== null && query?.page !== '') {
    const numPage = Number(query.page);
    if (!Number.isInteger(numPage) || numPage < 1) {
      errors.push('Query parameter "page" must be a positive integer starting at 1');
    } else {
      page = numPage;
    }
  }

  let limit = 10;
  if (query?.limit !== undefined && query?.limit !== null && query?.limit !== '') {
    const numLimit = Number(query.limit);
    if (!Number.isInteger(numLimit) || numLimit < 1 || numLimit > 50) {
      errors.push('Query parameter "limit" must be an integer between 1 and 50');
    } else {
      limit = numLimit;
    }
  }

  let date: string | undefined = undefined;
  if (query?.date !== undefined && query?.date !== null && query?.date !== '') {
    if (typeof query.date !== 'string') {
      errors.push('Query parameter "date" must be a string in YYYY-MM-DD format');
    } else {
      const trimmedDate = query.date.trim();
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmedDate);
      if (!match) {
        errors.push('Query parameter "date" must be in YYYY-MM-DD format');
      } else {
        const y = Number(match[1]);
        const m = Number(match[2]);
        const d = Number(match[3]);
        if (!isValidCalendarDate(y, m, d)) {
          errors.push('Query parameter "date" is not a valid calendar date');
        } else {
          date = trimmedDate;
        }
      }
    }
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      errors,
    };
  }

  return {
    isValid: true,
    errors: [],
    sanitized: {
      operatorId,
      busType,
      search,
      page,
      limit,
      date,
    },
  };
}

/**
 * Validates bus details URL parameter and optional date query parameter.
 * - busId: positive integer (>= 1)
 * - date: optional YYYY-MM-DD calendar date
 */
export function validateBusDetailsParams(idParam: any, query: any): BusDetailsValidationResult {
  const errors: string[] = [];

  const busIdNum = Number(idParam);
  if (!Number.isInteger(busIdNum) || busIdNum < 1) {
    errors.push('Bus ID parameter must be a positive integer');
  }

  let date: string | undefined = undefined;
  if (query?.date !== undefined && query?.date !== null && query?.date !== '') {
    if (typeof query.date !== 'string') {
      errors.push('Query parameter "date" must be a string in YYYY-MM-DD format');
    } else {
      const trimmedDate = query.date.trim();
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmedDate);
      if (!match) {
        errors.push('Query parameter "date" must be in YYYY-MM-DD format');
      } else {
        const y = Number(match[1]);
        const m = Number(match[2]);
        const d = Number(match[3]);
        if (!isValidCalendarDate(y, m, d)) {
          errors.push('Query parameter "date" is not a valid calendar date');
        } else {
          date = trimmedDate;
        }
      }
    }
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      errors,
    };
  }

  return {
    isValid: true,
    errors: [],
    sanitized: {
      busId: busIdNum,
      date,
    },
  };
}

// ============================================================================
// Stage 3 Step 5: Passenger Trip Status & Live Tracking Validators
// ============================================================================

export const ALLOWED_TRIP_STATUSES: readonly TripStatus[] = [
  'scheduled',
  'in_progress',
  'completed',
  'cancelled',
];

export interface TripListingSanitizedParams {
  date?: string;
  routeId?: number;
  busId?: number;
  status?: TripStatus;
  source?: string;
  destination?: string;
  page: number;
  limit: number;
}

export interface TripListingValidationResult {
  isValid: boolean;
  errors: string[];
  sanitized?: TripListingSanitizedParams;
}

export interface TripTrackingSanitizedParams {
  tripId: number;
}

export interface TripTrackingValidationResult {
  isValid: boolean;
  errors: string[];
  sanitized?: TripTrackingSanitizedParams;
}

/**
 * Validates query parameters for passenger trip listing.
 * - date (optional, valid YYYY-MM-DD calendar date)
 * - routeId (optional, positive integer)
 * - busId (optional, positive integer)
 * - status (optional, one of: scheduled, in_progress, completed, cancelled)
 * - source & destination: both required if either is provided; cannot be identical; max 100 chars
 * - page (optional, integer >= 1, default 1)
 * - limit (optional, integer between 1 and 50, default 10)
 */
export function validateTripListingQuery(query: any): TripListingValidationResult {
  const errors: string[] = [];

  let date: string | undefined = undefined;
  if (query?.date !== undefined && query?.date !== null && query?.date !== '') {
    if (typeof query.date !== 'string') {
      errors.push('Query parameter "date" must be a string in YYYY-MM-DD format');
    } else {
      const trimmedDate = query.date.trim();
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmedDate);
      if (!match) {
        errors.push('Query parameter "date" must be in YYYY-MM-DD format');
      } else {
        const y = Number(match[1]);
        const m = Number(match[2]);
        const d = Number(match[3]);
        if (!isValidCalendarDate(y, m, d)) {
          errors.push('Query parameter "date" is not a valid calendar date');
        } else {
          date = trimmedDate;
        }
      }
    }
  }

  let routeId: number | undefined = undefined;
  if (query?.routeId !== undefined && query?.routeId !== null && query?.routeId !== '') {
    if (typeof query.routeId === 'boolean') {
      errors.push('Query parameter "routeId" must be a positive integer');
    } else {
      const numRouteId = Number(query.routeId);
      if (!Number.isInteger(numRouteId) || !Number.isSafeInteger(numRouteId) || numRouteId < 1) {
        errors.push('Query parameter "routeId" must be a positive integer');
      } else {
        routeId = numRouteId;
      }
    }
  }

  let busId: number | undefined = undefined;
  if (query?.busId !== undefined && query?.busId !== null && query?.busId !== '') {
    if (typeof query.busId === 'boolean') {
      errors.push('Query parameter "busId" must be a positive integer');
    } else {
      const numBusId = Number(query.busId);
      if (!Number.isInteger(numBusId) || !Number.isSafeInteger(numBusId) || numBusId < 1) {
        errors.push('Query parameter "busId" must be a positive integer');
      } else {
        busId = numBusId;
      }
    }
  }

  let status: TripStatus | undefined = undefined;
  if (query?.status !== undefined && query?.status !== null && query?.status !== '') {
    if (typeof query.status !== 'string') {
      errors.push('Query parameter "status" must be one of: scheduled, in_progress, completed, cancelled');
    } else {
      const cleanStatus = query.status.trim();
      if (!ALLOWED_TRIP_STATUSES.includes(cleanStatus as TripStatus)) {
        errors.push('Query parameter "status" must be one of: scheduled, in_progress, completed, cancelled');
      } else {
        status = cleanStatus as TripStatus;
      }
    }
  }

  const rawSource = query?.source;
  const rawDestination = query?.destination;

  let cleanSource: string | undefined = undefined;
  let cleanDestination: string | undefined = undefined;

  const hasSource = rawSource !== undefined && rawSource !== null && rawSource !== '';
  const hasDestination = rawDestination !== undefined && rawDestination !== null && rawDestination !== '';

  if (hasSource !== hasDestination) {
    errors.push('Both source and destination must be provided together');
  } else if (hasSource && hasDestination) {
    if (typeof rawSource !== 'string' || !rawSource.trim()) {
      errors.push('Query parameter "source" cannot be empty');
    } else {
      cleanSource = rawSource.trim();
      if (cleanSource.length > 100) {
        errors.push('Query parameter "source" cannot exceed 100 characters');
      }
    }

    if (typeof rawDestination !== 'string' || !rawDestination.trim()) {
      errors.push('Query parameter "destination" cannot be empty');
    } else {
      cleanDestination = rawDestination.trim();
      if (cleanDestination.length > 100) {
        errors.push('Query parameter "destination" cannot exceed 100 characters');
      }
    }

    if (cleanSource && cleanDestination) {
      if (cleanSource.toLowerCase() === cleanDestination.toLowerCase()) {
        errors.push('Source and destination cannot be the same');
      }
    }
  }

  let page = 1;
  if (query?.page !== undefined && query?.page !== null && query?.page !== '') {
    if (typeof query.page === 'boolean') {
      errors.push('Query parameter "page" must be a positive integer starting at 1');
    } else {
      const numPage = Number(query.page);
      if (!Number.isInteger(numPage) || !Number.isSafeInteger(numPage) || numPage < 1) {
        errors.push('Query parameter "page" must be a positive integer starting at 1');
      } else {
        page = numPage;
      }
    }
  }

  let limit = 10;
  if (query?.limit !== undefined && query?.limit !== null && query?.limit !== '') {
    if (typeof query.limit === 'boolean') {
      errors.push('Query parameter "limit" must be an integer between 1 and 50');
    } else {
      const numLimit = Number(query.limit);
      if (!Number.isInteger(numLimit) || !Number.isSafeInteger(numLimit) || numLimit < 1 || numLimit > 50) {
        errors.push('Query parameter "limit" must be an integer between 1 and 50');
      } else {
        limit = numLimit;
      }
    }
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      errors,
    };
  }

  return {
    isValid: true,
    errors: [],
    sanitized: {
      date,
      routeId,
      busId,
      status,
      source: cleanSource,
      destination: cleanDestination,
      page,
      limit,
    },
  };
}

/**
 * Validates trip tracking URL parameter.
 * - tripId: required positive integer (>= 1, safe integer)
 */
export function validateTripTrackingParams(idParam: any): TripTrackingValidationResult {
  const errors: string[] = [];

  if (typeof idParam !== 'string' && typeof idParam !== 'number') {
    errors.push('Trip ID parameter must be a positive integer');
  } else {
    const tripIdNum = Number(idParam);
    if (!Number.isInteger(tripIdNum) || !Number.isSafeInteger(tripIdNum) || tripIdNum < 1) {
      errors.push('Trip ID parameter must be a positive integer');
    }
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      errors,
    };
  }

  return {
    isValid: true,
    errors: [],
    sanitized: {
      tripId: Number(idParam),
    },
  };
}

// ============================================================================
// Stage 3 Step 6: Passenger Favourites Validators
// ============================================================================

export const ALLOWED_FAVOURITE_TARGET_TYPES: readonly FavouriteTargetType[] = [
  'bus',
  'route',
];

export interface AddFavouriteValidationResult {
  isValid: boolean;
  errors: string[];
  sanitized?: AddFavouriteDTO;
}

export interface FavouriteIdSanitizedParams {
  id: number;
  favouriteId: number;
}

export interface FavouriteIdValidationResult {
  isValid: boolean;
  errors: string[];
  sanitized?: FavouriteIdSanitizedParams;
}

export interface FavouritesListingSanitizedParams {
  targetType?: FavouriteTargetType;
  page: number;
  limit: number;
  filters: FavouritesListingFilters;
}

export interface FavouritesListingValidationResult {
  isValid: boolean;
  errors: string[];
  sanitized?: FavouritesListingSanitizedParams;
}

/**
 * Validates request body for adding a favourite item (bus or route).
 * - body: must be a valid non-null object, not an array
 * - targetType: required, exactly 'bus' or 'route'
 * - targetId: required, positive safe integer (rejects 0, negative, decimals, NaN, Infinity, strings, null)
 * - rejects alternative busId or routeId formats
 * - returns sanitized AddFavouriteDTO
 */
export function validateAddFavouriteBody(body: any): AddFavouriteValidationResult {
  const errors: string[] = [];

  if (body === null || body === undefined || typeof body !== 'object' || Array.isArray(body)) {
    return {
      isValid: false,
      errors: ['Request body must be a valid JSON object'],
    };
  }

  // Explicitly reject alternative legacy formats
  if (body.busId !== undefined) {
    errors.push('Alternative format "busId" is not accepted. Use "targetType" and "targetId"');
  }

  if (body.routeId !== undefined) {
    errors.push('Alternative format "routeId" is not accepted. Use "targetType" and "targetId"');
  }

  // Validate targetType
  if (body.targetType === undefined || body.targetType === null || body.targetType === '') {
    errors.push('Property "targetType" is required and must be either "bus" or "route"');
  } else if (
    typeof body.targetType !== 'string' ||
    !ALLOWED_FAVOURITE_TARGET_TYPES.includes(body.targetType as FavouriteTargetType)
  ) {
    errors.push('Property "targetType" must be either "bus" or "route"');
  }

  // Validate targetId
  if (body.targetId === undefined || body.targetId === null) {
    errors.push('Property "targetId" is required and must be a positive safe integer');
  } else if (typeof body.targetId !== 'number') {
    errors.push('Property "targetId" must be a number');
  } else if (
    !Number.isInteger(body.targetId) ||
    !Number.isSafeInteger(body.targetId) ||
    body.targetId < 1
  ) {
    errors.push('Property "targetId" must be a positive safe integer');
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      errors,
    };
  }

  return {
    isValid: true,
    errors: [],
    sanitized: {
      targetType: body.targetType as FavouriteTargetType,
      targetId: body.targetId,
    },
  };
}

/**
 * Validates favourite ID URL parameter.
 * - idParam: must represent a positive safe integer (>= 1)
 * - rejects 0, negative, decimals, malformed strings, unsafe integers, and non-numeric values
 * - returns sanitized numeric ID
 */
export function validateFavouriteIdParam(idParam: any): FavouriteIdValidationResult {
  const errors: string[] = [];

  if (typeof idParam !== 'string' && typeof idParam !== 'number') {
    errors.push('Favourite ID parameter must be a positive integer');
  } else if (typeof idParam === 'string' && (!idParam.trim() || !/^\d+$/.test(idParam.trim()))) {
    errors.push('Favourite ID parameter must be a positive integer');
  } else {
    const idNum = Number(idParam);
    if (!Number.isInteger(idNum) || !Number.isSafeInteger(idNum) || idNum < 1) {
      errors.push('Favourite ID parameter must be a positive integer');
    }
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      errors,
    };
  }

  const num = Number(idParam);

  return {
    isValid: true,
    errors: [],
    sanitized: {
      id: num,
      favouriteId: num,
    },
  };
}

/**
 * Validates query parameters for favourites listing.
 * - targetType: optional, exactly 'bus' or 'route'
 * - page: default 1, positive safe integer
 * - limit: default 10, positive safe integer, max 50
 * - returns sanitized typed query with consistent response filters
 */
export function validateFavouritesQuery(query: any): FavouritesListingValidationResult {
  const errors: string[] = [];

  let targetType: FavouriteTargetType | undefined = undefined;
  if (query?.targetType !== undefined && query?.targetType !== null && query?.targetType !== '') {
    if (typeof query.targetType !== 'string') {
      errors.push('Query parameter "targetType" must be either "bus" or "route"');
    } else {
      const cleanTargetType = query.targetType.trim();
      if (!ALLOWED_FAVOURITE_TARGET_TYPES.includes(cleanTargetType as FavouriteTargetType)) {
        errors.push('Query parameter "targetType" must be either "bus" or "route"');
      } else {
        targetType = cleanTargetType as FavouriteTargetType;
      }
    }
  }

  let page = 1;
  if (query?.page !== undefined && query?.page !== null && query?.page !== '') {
    if (typeof query.page === 'boolean') {
      errors.push('Query parameter "page" must be a positive integer starting at 1');
    } else if (typeof query.page === 'string' && (!query.page.trim() || !/^\d+$/.test(query.page.trim()))) {
      errors.push('Query parameter "page" must be a positive integer starting at 1');
    } else {
      const numPage = Number(query.page);
      if (!Number.isInteger(numPage) || !Number.isSafeInteger(numPage) || numPage < 1) {
        errors.push('Query parameter "page" must be a positive integer starting at 1');
      } else {
        page = numPage;
      }
    }
  }

  let limit = 10;
  if (query?.limit !== undefined && query?.limit !== null && query?.limit !== '') {
    if (typeof query.limit === 'boolean') {
      errors.push('Query parameter "limit" must be an integer between 1 and 50');
    } else if (typeof query.limit === 'string' && (!query.limit.trim() || !/^\d+$/.test(query.limit.trim()))) {
      errors.push('Query parameter "limit" must be an integer between 1 and 50');
    } else {
      const numLimit = Number(query.limit);
      if (!Number.isInteger(numLimit) || !Number.isSafeInteger(numLimit) || numLimit < 1 || numLimit > 50) {
        errors.push('Query parameter "limit" must be an integer between 1 and 50');
      } else {
        limit = numLimit;
      }
    }
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      errors,
    };
  }

  return {
    isValid: true,
    errors: [],
    sanitized: {
      targetType,
      page,
      limit,
      filters: {
        targetType: targetType ?? null,
      },
    },
  };
}




