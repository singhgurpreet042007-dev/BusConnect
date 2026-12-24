/**
 * BusConnect – Passenger Module Types
 * Reusable type definitions and DTO contracts for passenger endpoints.
 */

export interface PassengerProfile {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: 'passenger';
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PassengerFoundationStatus {
  module: 'passenger';
  status: 'active';
  version: string;
  passenger: {
    id: number;
    name: string;
    email: string;
    phone: string;
    role: 'passenger';
  };
  endpoints: {
    search: string;
    routes: string;
    stops: string;
    tracking: string;
    favourites: string;
    reports: string;
    notifications: string;
  };
}

export interface ApiResponse<T = any> {
  status: 'success' | 'error';
  statusCode?: number;
  message?: string;
  data?: T;
  errors?: string[];
}

export interface SearchRoutesQuery {
  source: string;
  destination: string;
  page?: string | number;
  limit?: string | number;
  date?: string;
}

export interface StopPoint {
  id: number;
  name: string;
  city: string;
  landmark: string | null;
  latitude: number;
  longitude: number;
  stopOrder: number;
  distanceFromOriginKm: number;
  estimatedMinutesFromOrigin: number;
}

export interface JourneySegment {
  distanceKm: number;
  estimatedMinutes: number;
}

export interface RouteDetails {
  id: number;
  name: string;
  code: string | null;
  originCity: string;
  destinationCity: string;
  totalDistanceKm: number | null;
  estimatedDurationMinutes: number | null;
}

export interface OperatorSummary {
  id: number;
  name: string;
  code: string;
}

export interface BusDetails {
  id: number;
  registrationNumber: string;
  busType: string;
  manufacturer: string | null;
  model: string | null;
  totalSeats: number;
}

export interface ScheduleDetails {
  id: number;
  departureTime: string;
  expectedArrivalTime: string;
  operatingDays: string[];
}

export interface RouteSearchResult {
  schedule: ScheduleDetails;
  route: RouteDetails;
  operator: OperatorSummary;
  bus: BusDetails;
  boardingStop: StopPoint;
  alightingStop: StopPoint;
  segment: JourneySegment;
}

export interface SearchPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface SearchRoutesResponseData {
  search: {
    source: string;
    destination: string;
    operatingDate: string;
    dayOfWeek: string;
  };
  pagination: SearchPaginationMeta;
  results: RouteSearchResult[];
}

export interface RouteScheduleDetails extends ScheduleDetails {
  validFrom: string;
  validUntil: string | null;
  bus: BusDetails;
}

export interface RouteSegmentContext {
  boardingStop: StopPoint;
  alightingStop: StopPoint;
  distanceKm: number;
  estimatedMinutes: number;
}

export interface RouteDetailsData {
  route: RouteDetails & { isActive: boolean };
  operator: OperatorSummary;
  buses: BusDetails[];
  stops: StopPoint[];
  schedules: RouteScheduleDetails[];
  operatingContext: {
    operatingDate: string;
    dayOfWeek: string;
  };
  segment: RouteSegmentContext | null;
}

export interface RouteDetailsQueryParams {
  source?: string;
  destination?: string;
  date?: string;
}

// ============================================================================
// Stage 3 Step 4: Passenger Bus Discovery Types & DTOs
// ============================================================================

export interface BusListItem extends BusDetails {
  operator: OperatorSummary;
}

export interface BusPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface BusListingData {
  operatingContext: {
    operatingDate: string;
    dayOfWeek: string;
  };
  filters: {
    operatorId: number | null;
    busType: string | null;
    search: string | null;
  };
  pagination: BusPaginationMeta;
  buses: BusListItem[];
}

export interface BusListingQuery {
  operatorId?: string | number;
  busType?: string;
  search?: string;
  page?: string | number;
  limit?: string | number;
  date?: string;
}

export interface BusScheduleDetails {
  id: number;
  routeId: number;
  departureTime: string;
  expectedArrivalTime: string;
  operatingDays: string[];
  validFrom: string;
  validUntil: string | null;
}

export interface BusDetailsData {
  bus: BusDetails;
  operator: OperatorSummary;
  operatingContext: {
    operatingDate: string;
    dayOfWeek: string;
  };
  routes: RouteDetails[];
  schedules: BusScheduleDetails[];
}

export interface BusDetailsQueryParams {
  date?: string;
}

// ============================================================================
// Stage 3 Step 5: Passenger Trip Status & Live Tracking Types & DTOs
// ============================================================================

export type TripStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled';

export type TrackingStatus =
  | 'LIVE'
  | 'OFFLINE'
  | 'UNAVAILABLE'
  | 'NOT_STARTED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface TripTimeWindow {
  scheduled: string;
  actual: string | null;
}

export interface TripCurrentStop {
  id: number;
  name: string;
  city: string;
  stopOrder: number;
}

export interface TripRouteSummary {
  id: number;
  name: string;
  code: string | null;
  originCity: string;
  destinationCity: string;
  totalDistanceKm?: number | null;
  estimatedDurationMinutes?: number | null;
}

export interface TripBusSummary {
  id: number;
  registrationNumber: string;
  busType: string;
  totalSeats: number;
  manufacturer?: string | null;
  model?: string | null;
}

export interface TripPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface TripListingFilters {
  date: string;
  routeId: number | null;
  busId: number | null;
  status: TripStatus | null;
  source: string | null;
  destination: string | null;
}

export interface TripListingQuery {
  date?: string;
  routeId?: string | number;
  busId?: string | number;
  status?: TripStatus;
  source?: string;
  destination?: string;
  page?: string | number;
  limit?: string | number;
}

export interface TripListItem {
  id: number;
  tripDate: string;
  status: TripStatus;
  departure: TripTimeWindow;
  arrival: TripTimeWindow;
  delayMinutes: number;
  cancellationReason: string | null;
  currentStop: TripCurrentStop | null;
  route: TripRouteSummary;
  bus: TripBusSummary;
  operator: OperatorSummary;
}

export interface TripListingData {
  operatingContext: {
    operatingDate: string;
    dayOfWeek: string;
  };
  filters: TripListingFilters;
  pagination: TripPaginationMeta;
  trips: TripListItem[];
}

export interface GpsLocationPoint {
  latitude: number;
  longitude: number;
  speedKmh: number | null;
  headingDegrees: number | null;
  accuracyMeters: number | null;
  recordedAt: string;
}

export interface TripLiveTrackingStatus {
  trackingStatus: TrackingStatus;
  isLive: boolean;
  lastPingAgeSeconds: number | null;
  location: GpsLocationPoint | null;
}

export interface TripTrackingEntity {
  id: number;
  tripDate: string;
  status: TripStatus;
  departure: TripTimeWindow;
  arrival: TripTimeWindow;
  delayMinutes: number;
  cancellationReason: string | null;
  currentStop: TripCurrentStop | null;
}

export interface TripLiveTrackingData {
  trip: TripTrackingEntity;
  tracking: TripLiveTrackingStatus;
  route: TripRouteSummary;
  bus: TripBusSummary;
  operator: OperatorSummary;
}

// ============================================================================
// STAGE 3 STEP 6 – PASSENGER FAVOURITES TYPES
// ============================================================================

export type FavouriteTargetType = 'bus' | 'route';

export interface FavouriteBusDetails {
  id: number;
  registrationNumber: string;
  busType: string;
  manufacturer: string | null;
  model: string | null;
  totalSeats: number;
  isActive: boolean;
}

export interface FavouriteRouteDetails {
  id: number;
  name: string;
  code: string | null;
  originCity: string;
  destinationCity: string;
  totalDistanceKm: number | null;
  estimatedDurationMinutes: number | null;
  isActive: boolean;
}

export interface FavouriteBusItem {
  id: number;
  targetType: 'bus';
  createdAt: string;
  isAvailable: boolean;
  bus: FavouriteBusDetails;
  operator: OperatorSummary | null;
}

export interface FavouriteRouteItem {
  id: number;
  targetType: 'route';
  createdAt: string;
  isAvailable: boolean;
  route: FavouriteRouteDetails;
  operator: OperatorSummary | null;
}

export type FavouriteItem = FavouriteBusItem | FavouriteRouteItem;

export interface FavouritesListingFilters {
  targetType: FavouriteTargetType | null;
}

export interface FavouritesListingQuery {
  targetType?: FavouriteTargetType;
  page?: string | number;
  limit?: string | number;
}

export interface FavouritesPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface FavouritesListingData {
  filters: FavouritesListingFilters;
  pagination: FavouritesPaginationMeta;
  favourites: FavouriteItem[];
}

export interface AddFavouriteDTO {
  targetType: FavouriteTargetType;
  targetId: number;
}

export interface AddFavouriteData {
  favourite: FavouriteItem;
}

export interface RemoveFavouriteData {
  message: string;
  id: number;
}



