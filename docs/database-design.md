# BusConnect – Database Design & Schema Specification (MySQL 8.0)

This document specifies the refined database architecture, entity schema definitions, data types, constraints, indexes, and relationship models for **BusConnect – Private Bus Information & Tracking System** targeting **MySQL 8.0 (InnoDB Engine)**.

---

## Table of Contents

1. [Architectural Principles & Core Business Rules](#1-architectural-principles--core-business-rules)
2. [Entity Dictionary & Schema Specifications](#2-entity-dictionary--schema-specifications)
   - [2.1 Operators (`operators`)](#21-operators-operators)
   - [2.2 Users (`users`)](#22-users-users)
   - [2.3 Buses (`buses`)](#23-buses-buses)
   - [2.4 Routes (`routes`)](#24-routes-routes)
   - [2.5 Bus Stops (`bus_stops`)](#25-bus-stops-bus_stops)
   - [2.6 Route Stops (`route_stops` - Junction)](#26-route-stops-route_stops---junction)
   - [2.7 Schedules (`schedules`)](#27-schedules-schedules)
   - [2.8 Trips (`trips`)](#28-trips-trips)
   - [2.9 Trip Staff Assignments (`trip_staff_assignments` - Junction)](#29-trip-staff-assignments-trip_staff_assignments---junction)
   - [2.10 GPS Locations (`gps_locations`)](#210-gps-locations-gps_locations)
   - [2.11 Passenger Reports (`passenger_reports`)](#211-passenger-reports-passenger_reports)
   - [2.12 Notifications (`notifications` - Event Content)](#212-notifications-notifications---event-content)
   - [2.13 Notification Recipients (`notification_recipients` - State Tracking)](#213-notification-recipients-notification_recipients---state-tracking)
   - [2.14 Favourites (`favourites`)](#214-favourites-favourites)
3. [Relationship Mapping & Cardinality Matrix](#3-relationship-mapping--cardinality-matrix)
4. [Cross-Operator Integrity & Composite Foreign-Key Strategy](#4-cross-operator-integrity--composite-foreign-key-strategy)
5. [Constraints, Foreign Key Cascades & Integrity Rules](#5-constraints-foreign-key-cascades--integrity-rules)
6. [Indexing & Query Optimization Strategy](#6-indexing--query-optimization-strategy)
7. [Division of Responsibility: Database Integrity vs. Backend Validation](#7-division-of-responsibility-database-integrity-vs-backend-validation)
8. [Notification Architecture & Recipient Resolution](#8-notification-architecture--recipient-resolution)
9. [Future Geospatial Strategy (MySQL Spatial & PostGIS)](#9-future-geospatial-strategy-mysql-spatial--postgis)
10. [Key Design Decisions & Separation of Concepts](#10-key-design-decisions--separation-of-concepts)

---

## 1. Architectural Principles & Core Business Rules

The database design strictly enforces the business boundaries of BusConnect:

| Business Rule | Database Implementation |
| :--- | :--- |
| **Two Public-Facing Panels Only** | Users belong to either `passenger` or `staff` role. System administrators operate through administrative interfaces. |
| **Unified Staff Permissions** | Drivers and Conductors share the identical role `'staff'`. The `staff_title` field accepts only `'driver'` or `'conductor'` as descriptive operational titles. Authorization privileges remain 100% identical under the Staff Panel. Passengers and admins must have `staff_title = NULL`. |
| **Multiple Staff Members Per Trip** | Trips support multiple staff assignments (e.g., both a Driver and a Conductor operating their individual Staff Panel accounts on the same trip) via the `trip_staff_assignments` junction table. |
| **Cross-Operator Isolation** | Schedules, trips, and staff assignments cannot mix assets or staff across different operators. Enforced via **composite foreign keys** pairing entities with `operator_id`. |
| **Trip-Schedule Consistency** | Composite foreign keys ensure that `trip.bus_id`, `trip.route_id`, and `trip.schedule_id` belong to the same `operator_id`. The backend service layer strictly validates that a scheduled trip uses the **exact** `bus_id` and `route_id` defined on its schedule. Ad-hoc trips (`schedule_id = NULL`) follow a separate validation path. |
| **Historical Trip Preservation** | Foreign keys on `trips` (`schedule_id`) and `trip_staff_assignments` (`staff_user_id`) use `ON DELETE RESTRICT`. Schedules and staff accounts are retired via soft-deactivation (`is_active = 0`) rather than hard deletion, ensuring `operator_id` remains strictly mandatory and historical records are never corrupted. |
| **Current Stop Route Verification** | While `trips.current_stop_id` references `bus_stops(id)`, the backend validates that the stop is an actual station on that trip's route via `route_stops`. |
| **Notification Operator Consistency** | When a notification references both `trip_id` and `operator_id`, the backend validates that `trip.operator_id === notification.operator_id`. |
| **Decoupled Notification Architecture** | Message content (`notifications`) is separated from individual recipient delivery and read receipts (`notification_recipients`). Avoids storage bloat for broadcasts while providing accurate per-user unread tracking. |
| **Dynamic GPS Status Validation** | GPS breadcrumbs strictly attach to a valid `trip_id`. The backend service layer validates that `trips.status = 'in_progress'` before accepting coordinate writes. |
| **Public Passenger Visibility** | Passengers can browse all buses, routes, and trips belonging to **approved** operators (`operators.status = 'approved'`). |
| **Separation of Route, Schedule, and Trip** | - **Route**: Static geographic sequence of stops from origin to destination.<br>- **Schedule**: Recurring timetable associating an operator's bus with a route on set days and times.<br>- **Trip**: Single concrete execution of a journey on a specific calendar date. |
| **No Ticketing or Payment System** | No transactional entities (bookings, tickets, payments, seat reservations) exist in the schema. Total seats on a bus is purely informational. |
| **MySQL 8.0 Engine & Charset** | Default storage engine: `InnoDB`. Character set: `utf8mb4` with collation `utf8mb4_0900_ai_ci`. Coordinates are stored as exact `DECIMAL(10, 8)` and `DECIMAL(11, 8)` types for reliable indexing and mathematical precision. |

---

## 2. Entity Dictionary & Schema Specifications

### 2.1 Operators (`operators`)

Stores private bus operating companies registered within the system.

- **Purpose**: Represents a transport agency or private bus enterprise. All staff members, buses, routes, and schedules belong to an operator.

| Column | MySQL 8.0 Data Type | Nullable | Default | Description / Constraints |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `BIGINT UNSIGNED` | NO | `AUTO_INCREMENT` | **Primary Key** |
| `name` | `VARCHAR(150)` | NO | None | Legal / Trade name of the bus agency |
| `contact_email` | `VARCHAR(100)` | NO | None | Unique official contact email address (`UNIQUE`) |
| `contact_phone` | `VARCHAR(20)` | NO | None | Official telephone / hotline number |
| `registration_number` | `VARCHAR(50)` | NO | None | Government transport license / permit ID (`UNIQUE`) |
| `operator_code` | `VARCHAR(30)` | NO | None | Unique alphanumeric code used for staff onboarding (`UNIQUE`) |
| `address` | `TEXT` | YES | `NULL` | Physical headquarters / registered address |
| `status` | `ENUM('pending', 'approved', 'rejected', 'suspended')` | NO | `'pending'` | Approval state; only buses of `'approved'` operators are visible to passengers |
| `approved_at` | `DATETIME` | YES | `NULL` | Timestamp of administrative approval |
| `created_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | Record creation timestamp |
| `updated_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | Last updated timestamp |

**Indexes & Keys**:
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_operators_email (contact_email)`
- `UNIQUE KEY uq_operators_registration (registration_number)`
- `UNIQUE KEY uq_operators_code (operator_code)`
- `INDEX idx_operators_status (status)`

---

### 2.2 Users (`users`)

Manages accounts for passengers, staff, and system administrators.

- **Purpose**: Authenticates individuals accessing either the Passenger or Staff panel.
- **Role & Title Rules**:
  - Staff accounts must have a non-null `operator_id` and a non-null `staff_title` (`'driver'` or `'conductor'`).
  - Passengers and administrators must have `operator_id = NULL` and `staff_title = NULL`.
  - Drivers and Conductors share identical permissions under the `'staff'` role.

| Column | MySQL 8.0 Data Type | Nullable | Default | Description / Constraints |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `BIGINT UNSIGNED` | NO | `AUTO_INCREMENT` | **Primary Key** |
| `operator_id` | `BIGINT UNSIGNED` | YES | `NULL` | **Foreign Key** to `operators.id`. Mandatory for staff; must be `NULL` for passengers/admins. |
| `name` | `VARCHAR(100)` | NO | None | Full name of the user |
| `email` | `VARCHAR(100)` | NO | None | User's unique login email (`UNIQUE`) |
| `phone` | `VARCHAR(20)` | NO | None | Phone number for communications and alerts |
| `password_hash` | `VARCHAR(255)` | NO | None | Secure hashed password string (Argon2id or bcrypt) |
| `role` | `ENUM('passenger', 'staff', 'admin')` | NO | `'passenger'` | User authorization role |
| `staff_title` | `ENUM('driver', 'conductor')` | YES | `NULL` | Descriptive title for staff. Driver & Conductor share identical permissions. |
| `is_active` | `TINYINT(1)` | NO | `1` | Account status flag (`1` = active, `0` = disabled/retired) |
| `created_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | Registration timestamp |
| `updated_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | Profile modification timestamp |

**Indexes & Keys**:
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_users_email (email)`
- `UNIQUE KEY uq_users_id_operator (id, operator_id)` *(Required target for composite foreign keys from `trip_staff_assignments`)*
- `INDEX idx_users_operator_role (operator_id, role)`
- `INDEX idx_users_phone (phone)`
- `CONSTRAINT fk_users_operator FOREIGN KEY (operator_id) REFERENCES operators(id) ON DELETE RESTRICT ON UPDATE CASCADE`
- `CONSTRAINT chk_user_role_attributes CHECK (((role = 'staff') AND (operator_id IS NOT NULL) AND (staff_title IS NOT NULL) AND (staff_title IN ('driver', 'conductor'))) OR ((role IN ('passenger', 'admin')) AND (operator_id IS NULL) AND (staff_title IS NULL)))` *(Enforced in MySQL 8.0.16+; guarantees staff records with NULL staff_title are rejected)*

---

### 2.3 Buses (`buses`)

Stores vehicle inventory owned by bus operators.

- **Purpose**: Tracks physical bus assets, registration records, passenger capacity (informational), and technical specs.

| Column | MySQL 8.0 Data Type | Nullable | Default | Description / Constraints |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `BIGINT UNSIGNED` | NO | `AUTO_INCREMENT` | **Primary Key** |
| `operator_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** to `operators.id` (owning company) |
| `registration_number` | `VARCHAR(30)` | NO | None | License plate number (e.g. `RJ-14-PA-1234`) (`UNIQUE`) |
| `bus_type` | `VARCHAR(50)` | NO | None | Bus class: `AC Sleeper`, `Non-AC Seater`, `AC Semi-Sleeper`, etc. |
| `manufacturer` | `VARCHAR(50)` | YES | `NULL` | Vehicle make (e.g., `Volvo`, `Tata`, `Ashok Leyland`) |
| `model` | `VARCHAR(50)` | YES | `NULL` | Vehicle model (e.g., `9600`, `Starbus Ultra`) |
| `total_seats` | `INT UNSIGNED` | NO | None | Passenger capacity (strictly informational, no booking) |
| `manufacturing_year` | `YEAR` | YES | `NULL` | Year of vehicle manufacture |
| `chassis_number` | `VARCHAR(50)` | YES | `NULL` | Vehicle Identification Number (VIN) / chassis code (`UNIQUE`) |
| `fitness_expiry` | `DATE` | YES | `NULL` | Transport fitness certificate expiration date |
| `insurance_expiry` | `DATE` | YES | `NULL` | Vehicle insurance policy expiration date |
| `permit_expiry` | `DATE` | YES | `NULL` | State/interstate route permit expiration date |
| `is_active` | `TINYINT(1)` | NO | `1` | Operational status (`1` = operational, `0` = decommissioned/maintenance) |
| `created_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | Record creation timestamp |
| `updated_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | Last updated timestamp |

**Indexes & Keys**:
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_buses_registration (registration_number)`
- `UNIQUE KEY uq_buses_chassis (chassis_number)`
- `UNIQUE KEY uq_buses_id_operator (id, operator_id)` *(Required target for composite foreign keys from `schedules` and `trips`)*
- `INDEX idx_buses_operator (operator_id)`
- `INDEX idx_buses_type_active (bus_type, is_active)`
- `CONSTRAINT fk_buses_operator FOREIGN KEY (operator_id) REFERENCES operators(id) ON DELETE RESTRICT ON UPDATE CASCADE`

---

### 2.4 Routes (`routes`)

Defines origin-to-destination transit corridors.

- **Purpose**: Represents a named transit path maintained by an operator. A route connects an origin city to a destination city and holds an ordered set of stops.

| Column | MySQL 8.0 Data Type | Nullable | Default | Description / Constraints |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `BIGINT UNSIGNED` | NO | `AUTO_INCREMENT` | **Primary Key** |
| `operator_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** to `operators.id` |
| `name` | `VARCHAR(150)` | NO | None | Descriptive name (e.g., `Delhi ISBT - Jaipur Central Express`) |
| `code` | `VARCHAR(30)` | YES | `NULL` | Operator-specific route code (e.g., `RT-DEL-JAI-01`) |
| `origin_city` | `VARCHAR(100)` | NO | None | Journey departure city / region |
| `destination_city` | `VARCHAR(100)` | NO | None | Journey terminus city / region |
| `total_distance_km` | `DECIMAL(6, 2)` | YES | `NULL` | Approximate total route distance in kilometers |
| `estimated_duration_minutes` | `INT UNSIGNED` | YES | `NULL` | Nominal journey duration in minutes |
| `is_active` | `TINYINT(1)` | NO | `1` | Route availability flag |
| `created_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | Record creation timestamp |
| `updated_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | Last updated timestamp |

**Indexes & Keys**:
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_routes_id_operator (id, operator_id)` *(Required target for composite foreign keys from `schedules` and `trips`)*
- `INDEX idx_routes_operator (operator_id)`
- `INDEX idx_routes_cities (origin_city, destination_city)`
- `INDEX idx_routes_active (is_active)`
- `CONSTRAINT fk_routes_operator FOREIGN KEY (operator_id) REFERENCES operators(id) ON DELETE RESTRICT ON UPDATE CASCADE`
- `CONSTRAINT chk_route_distance CHECK (total_distance_km IS NULL OR total_distance_km >= 0.00)`

---

### 2.5 Bus Stops (`bus_stops`)

Defines physical boarding and alighting locations with geographic coordinates.

- **Purpose**: Independent catalog of geographic bus stop stations, terminals, and pickup points.
- **Geographic Representation**: Coordinates are stored as `DECIMAL(10, 8)` and `DECIMAL(11, 8)` for exact standard floating-point representation. An optional spatial `POINT SRID 4326` is documented for future GIS query optimization (see Section 9).

| Column | MySQL 8.0 Data Type | Nullable | Default | Description / Constraints |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `BIGINT UNSIGNED` | NO | `AUTO_INCREMENT` | **Primary Key** |
| `name` | `VARCHAR(150)` | NO | None | Standard name (e.g., `Delhi ISBT Kashmiri Gate`, `Manesar Toll`) |
| `city` | `VARCHAR(100)` | NO | None | City / municipality where the stop is situated |
| `landmark` | `VARCHAR(150)` | YES | `NULL` | Nearby reference landmark |
| `latitude` | `DECIMAL(10, 8)` | NO | None | Geographic latitude (-90.00000000 to +90.00000000) |
| `longitude` | `DECIMAL(11, 8)` | NO | None | Geographic longitude (-180.00000000 to +180.00000000) |
| `location` | `POINT SRID 4326` | YES | `NULL` | Future geospatial point representation (WGS 84) |
| `is_active` | `TINYINT(1)` | NO | `1` | Operational state of the stop |
| `created_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | Record creation timestamp |
| `updated_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | Last updated timestamp |

**Indexes & Keys**:
- `PRIMARY KEY (id)`
- `INDEX idx_bus_stops_city (city)`
- `INDEX idx_bus_stops_name (name)`
- `INDEX idx_bus_stops_coords (latitude, longitude)`
- `CONSTRAINT chk_stop_latitude CHECK (latitude BETWEEN -90.00000000 AND 90.00000000)`
- `CONSTRAINT chk_stop_longitude CHECK (longitude BETWEEN -180.00000000 AND 180.00000000)`

---

### 2.6 Route Stops (`route_stops` - Junction)

Associates stops with a route in a strictly ordered sequence.

- **Purpose**: Resolves the many-to-many relationship between `routes` and `bus_stops`, storing stop ordering and intermediate travel milestones.

| Column | MySQL 8.0 Data Type | Nullable | Default | Description / Constraints |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `BIGINT UNSIGNED` | NO | `AUTO_INCREMENT` | **Primary Key** |
| `route_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** to `routes.id` |
| `stop_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** to `bus_stops.id` |
| `stop_order` | `INT UNSIGNED` | NO | None | Sequence position (1 = Origin, 2 = Next Stop, etc.) |
| `distance_from_origin_km` | `DECIMAL(6, 2)` | NO | `0.00` | Cumulative distance from route start in kilometers |
| `estimated_minutes_from_origin` | `INT UNSIGNED` | NO | `0` | Cumulative transit minutes from route start |
| `created_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | Association timestamp |

**Indexes & Keys**:
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_route_stops_order (route_id, stop_order)` *(Guarantees unique stop numbering per route)*
- `UNIQUE KEY uq_route_stops_presence (route_id, stop_id)` *(Prevents duplicate stop entries on the same route)*
- `INDEX idx_route_stops_stop (stop_id)`
- `CONSTRAINT fk_route_stops_route FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE CASCADE ON UPDATE CASCADE`
- `CONSTRAINT fk_route_stops_stop FOREIGN KEY (stop_id) REFERENCES bus_stops(id) ON DELETE RESTRICT ON UPDATE CASCADE`

---

### 2.7 Schedules (`schedules`)

Defines recurring timetable commitments linking a bus, route, and operating times.

- **Cross-Operator Integrity**: Enforces that `bus_id` and `route_id` belong to the exact same `operator_id` via composite foreign keys.
- **Retirement Strategy**: Retired schedules are updated to `is_active = 0` (or `valid_until = CURRENT_DATE`) to preserve historical trip references under `ON DELETE RESTRICT`.

| Column | MySQL 8.0 Data Type | Nullable | Default | Description / Constraints |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `BIGINT UNSIGNED` | NO | `AUTO_INCREMENT` | **Primary Key** |
| `operator_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** to `operators.id` |
| `route_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** component to `routes.id` |
| `bus_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** component to `buses.id` |
| `departure_time` | `TIME` | NO | None | Daily departure time from route origin (e.g., `06:00:00`) |
| `expected_arrival_time` | `TIME` | NO | None | Daily expected arrival time at route destination (e.g., `11:30:00`) |
| `operating_days` | `SET('mon','tue','wed','thu','fri','sat','sun')` | NO | None | Days of the week this schedule runs |
| `valid_from` | `DATE` | NO | None | Date this schedule becomes effective |
| `valid_until` | `DATE` | YES | `NULL` | Expiration date (`NULL` = indefinitely valid) |
| `is_active` | `TINYINT(1)` | NO | `1` | Operational flag (`1` = active, `0` = retired) |
| `created_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | Record creation timestamp |
| `updated_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | Last updated timestamp |

**Indexes & Keys**:
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_schedules_id_operator (id, operator_id)` *(Target for composite foreign key from `trips`)*
- `INDEX idx_schedules_operator (operator_id)`
- `INDEX idx_schedules_route (route_id)`
- `INDEX idx_schedules_bus (bus_id)`
- `INDEX idx_schedules_departure (departure_time)`
- `CONSTRAINT fk_schedules_operator FOREIGN KEY (operator_id) REFERENCES operators(id) ON DELETE RESTRICT ON UPDATE CASCADE`
- `CONSTRAINT fk_schedules_route_operator FOREIGN KEY (route_id, operator_id) REFERENCES routes(id, operator_id) ON DELETE RESTRICT ON UPDATE CASCADE`
- `CONSTRAINT fk_schedules_bus_operator FOREIGN KEY (bus_id, operator_id) REFERENCES buses(id, operator_id) ON DELETE RESTRICT ON UPDATE CASCADE`

---

### 2.8 Trips (`trips`)

Represents the physical execution of a journey on a calendar date.

- **Integrity Rule**: `operator_id` is strictly **mandatory** (`NOT NULL`).
- **Composite Key Enforcement**: Composite foreign keys link `bus_id`, `route_id`, and `schedule_id` with `operator_id`.
- **Deletion Strategy**: `schedule_id` uses `ON DELETE RESTRICT`. Historical trips remain permanently anchored to their owning operator.
- **Multiple Staff Support**: Individual staff assignments (drivers, conductors) are maintained through the `trip_staff_assignments` junction table rather than a single column on `trips`.

| Column | MySQL 8.0 Data Type | Nullable | Default | Description / Constraints |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `BIGINT UNSIGNED` | NO | `AUTO_INCREMENT` | **Primary Key** |
| `schedule_id` | `BIGINT UNSIGNED` | YES | `NULL` | **Foreign Key** component to `schedules.id` (`NULL` only for unscheduled ad-hoc trips) |
| `operator_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** to `operators.id` (strictly mandatory) |
| `route_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** component to `routes.id` |
| `bus_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** component to `buses.id` |
| `trip_date` | `DATE` | NO | None | Date of operation (e.g. `2026-11-14`) |
| `status` | `ENUM('scheduled', 'in_progress', 'completed', 'cancelled')` | NO | `'scheduled'` | Trip execution lifecycle status |
| `scheduled_departure` | `DATETIME` | NO | None | Planned departure datetime |
| `actual_departure` | `DATETIME` | YES | `NULL` | Recorded actual departure timestamp |
| `scheduled_arrival` | `DATETIME` | NO | None | Planned arrival datetime |
| `actual_arrival` | `DATETIME` | YES | `NULL` | Recorded actual arrival timestamp |
| `current_stop_id` | `BIGINT UNSIGNED` | YES | `NULL` | **Foreign Key** to `bus_stops.id` (verified by backend to belong to route) |
| `delay_minutes` | `INT` | NO | `0` | Calculated or reported schedule variance in minutes |
| `cancellation_reason`| `VARCHAR(255)` | YES | `NULL` | Explanation if trip status is set to `'cancelled'` |
| `created_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | Record creation timestamp |
| `updated_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | Last updated timestamp |

**Indexes & Keys**:
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_trips_schedule_date (schedule_id, trip_date)` *(Prevents duplicate scheduled trips on the same day)*
- `UNIQUE KEY uq_trips_id_operator (id, operator_id)` *(Target for composite foreign key from `trip_staff_assignments`)*
- `INDEX idx_trips_status_date (status, trip_date)` *(Filters active trips for real-time tracking)*
- `INDEX idx_trips_route_status (route_id, status)` *(Optimizes searching active trips by route)*
- `INDEX idx_trips_bus_date (bus_id, trip_date)`
- `INDEX idx_trips_operator (operator_id)`
- `CONSTRAINT fk_trips_operator FOREIGN KEY (operator_id) REFERENCES operators(id) ON DELETE RESTRICT ON UPDATE CASCADE`
- `CONSTRAINT fk_trips_route_operator FOREIGN KEY (route_id, operator_id) REFERENCES routes(id, operator_id) ON DELETE RESTRICT ON UPDATE CASCADE`
- `CONSTRAINT fk_trips_bus_operator FOREIGN KEY (bus_id, operator_id) REFERENCES buses(id, operator_id) ON DELETE RESTRICT ON UPDATE CASCADE`
- `CONSTRAINT fk_trips_schedule_operator FOREIGN KEY (schedule_id, operator_id) REFERENCES schedules(id, operator_id) ON DELETE RESTRICT ON UPDATE CASCADE`
- `CONSTRAINT fk_trips_stop FOREIGN KEY (current_stop_id) REFERENCES bus_stops(id) ON DELETE SET NULL ON UPDATE CASCADE`

---

### 2.9 Trip Staff Assignments (`trip_staff_assignments` - Junction)

Associates one or more staff accounts (drivers, conductors) with an active or scheduled trip.

- **Purpose**: Enables both a Driver and a Conductor (or multiple team drivers) to access the same trip in their Staff Panels with identical permissions.
- **Cross-Operator Integrity**: Enforces via composite foreign keys that the assigned staff user and the assigned trip belong to the exact same `operator_id`.

| Column | MySQL 8.0 Data Type | Nullable | Default | Description / Constraints |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `BIGINT UNSIGNED` | NO | `AUTO_INCREMENT` | **Primary Key** |
| `trip_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** component to `trips.id` |
| `staff_user_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** component to `users.id` (Staff user) |
| `operator_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** to `operators.id` (shared operator anchor) |
| `assigned_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | Assignment timestamp |

**Indexes & Keys**:
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_trip_staff (trip_id, staff_user_id)` *(Prevents duplicate assignment of the same staff to the same trip)*
- `INDEX idx_tsa_staff (staff_user_id)` *(Fast query to find all trips assigned to a specific staff member)*
- `INDEX idx_tsa_trip (trip_id)` *(Fast query to find all staff operating a specific trip)*
- `INDEX idx_tsa_operator (operator_id)`
- `CONSTRAINT fk_tsa_trip_operator FOREIGN KEY (trip_id, operator_id) REFERENCES trips(id, operator_id) ON DELETE CASCADE ON UPDATE CASCADE`
- `CONSTRAINT fk_tsa_staff_operator FOREIGN KEY (staff_user_id, operator_id) REFERENCES users(id, operator_id) ON DELETE RESTRICT ON UPDATE CASCADE`

---

### 2.10 GPS Locations (`gps_locations`)

High-frequency telemetry stream recorded from staff devices during an active trip.

- **Integrity**: Every location record must attach to an active `trip_id`.
- **Dynamic Status Condition**: While the foreign key guarantees that `trip_id` exists, the backend application layer MUST verify that `trips.status = 'in_progress'` before inserting coordinates.

| Column | MySQL 8.0 Data Type | Nullable | Default | Description / Constraints |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `BIGINT UNSIGNED` | NO | `AUTO_INCREMENT` | **Primary Key** |
| `trip_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** to `trips.id` |
| `latitude` | `DECIMAL(10, 8)` | NO | None | GPS latitude coordinate |
| `longitude` | `DECIMAL(11, 8)` | NO | None | GPS longitude coordinate |
| `location` | `POINT SRID 4326` | YES | `NULL` | Future geospatial point representation |
| `speed_kmh` | `DECIMAL(5, 2)` | YES | `NULL` | Instantaneous vehicle speed in km/h (e.g., `62.50`) |
| `heading_degrees` | `DECIMAL(5, 2)` | YES | `NULL` | Heading compass orientation (`0.00` to `360.00`) |
| `accuracy_meters` | `DECIMAL(6, 2)` | YES | `NULL` | Device GPS horizontal accuracy radius |
| `recorded_at` | `DATETIME(6)` | NO | None | Timestamp of GPS sensor reading (microsecond resolution) |
| `created_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | Database insertion timestamp |

**Indexes & Keys**:
- `PRIMARY KEY (id)`
- `INDEX idx_gps_trip_recorded (trip_id, recorded_at DESC)` *(Crucial for fast retrieval of latest bus position and route playback)*
- `INDEX idx_gps_recorded (recorded_at)`
- `CONSTRAINT fk_gps_trip FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE ON UPDATE CASCADE`
- `CONSTRAINT chk_gps_speed CHECK (speed_kmh IS NULL OR speed_kmh >= 0.00)`
- `CONSTRAINT chk_gps_latitude CHECK (latitude BETWEEN -90.00000000 AND 90.00000000)`
- `CONSTRAINT chk_gps_longitude CHECK (longitude BETWEEN -180.00000000 AND 180.00000000)`

---

### 2.11 Passenger Reports (`passenger_reports`)

Feedback, issue submissions, and complaints logged by registered passengers.

- **Purpose**: Allows passengers to report real-world transit issues (e.g. delays, safety, maintenance, reckless driving).

| Column | MySQL 8.0 Data Type | Nullable | Default | Description / Constraints |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `BIGINT UNSIGNED` | NO | `AUTO_INCREMENT` | **Primary Key** |
| `passenger_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** to `users.id` (submitting passenger) |
| `trip_id` | `BIGINT UNSIGNED` | YES | `NULL` | **Foreign Key** to `trips.id` (associated trip, if applicable) |
| `bus_id` | `BIGINT UNSIGNED` | YES | `NULL` | **Foreign Key** to `buses.id` (associated bus, if applicable) |
| `route_id` | `BIGINT UNSIGNED` | YES | `NULL` | **Foreign Key** to `routes.id` (associated route, if applicable) |
| `report_type` | `ENUM('delay', 'breakdown', 'reckless_driving', 'cleanliness', 'route_deviation', 'staff_behavior', 'other')` | NO | None | Category of the report |
| `title` | `VARCHAR(150)` | NO | None | Summary subject |
| `description` | `TEXT` | NO | None | Detailed complaint narrative |
| `status` | `ENUM('submitted', 'under_review', 'resolved', 'dismissed')` | NO | `'submitted'` | Resolution status |
| `admin_notes` | `TEXT` | YES | `NULL` | Operator or administrator internal commentary |
| `created_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | Report submission timestamp |
| `updated_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | Status change timestamp |

**Indexes & Keys**:
- `PRIMARY KEY (id)`
- `INDEX idx_reports_passenger (passenger_id)`
- `INDEX idx_reports_trip (trip_id)`
- `INDEX idx_reports_bus (bus_id)`
- `INDEX idx_reports_status (status)`
- `CONSTRAINT fk_reports_passenger FOREIGN KEY (passenger_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE`
- `CONSTRAINT fk_reports_trip FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE SET NULL ON UPDATE CASCADE`
- `CONSTRAINT fk_reports_bus FOREIGN KEY (bus_id) REFERENCES buses(id) ON DELETE SET NULL ON UPDATE CASCADE`
- `CONSTRAINT fk_reports_route FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE SET NULL ON UPDATE CASCADE`

---

### 2.12 Notifications (`notifications` - Event Content)

Stores notification messages and event payloads.

- **Purpose**: Decouples message content from individual recipient delivery. A notification can originate from a specific trip (e.g. delay, cancellation) or from an operator announcement.
- **Operator Consistency**: When both `trip_id` and `operator_id` are supplied, the backend validates that `trip.operator_id === notification.operator_id`.

| Column | MySQL 8.0 Data Type | Nullable | Default | Description / Constraints |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `BIGINT UNSIGNED` | NO | `AUTO_INCREMENT` | **Primary Key** |
| `trip_id` | `BIGINT UNSIGNED` | YES | `NULL` | **Foreign Key** to `trips.id` (trip context) |
| `operator_id` | `BIGINT UNSIGNED` | YES | `NULL` | **Foreign Key** to `operators.id` (publishing operator) |
| `type` | `ENUM('delay', 'cancellation', 'departure', 'arrival', 'announcement', 'general')` | NO | `'general'` | Notification classification |
| `title` | `VARCHAR(150)` | NO | None | Short headline |
| `message` | `TEXT` | NO | None | Message content text |
| `created_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | Dispatch timestamp |

**Indexes & Keys**:
- `PRIMARY KEY (id)`
- `INDEX idx_notifications_trip (trip_id)`
- `INDEX idx_notifications_operator (operator_id)`
- `INDEX idx_notifications_created (created_at)`
- `CONSTRAINT fk_notifications_trip FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE ON UPDATE CASCADE`
- `CONSTRAINT fk_notifications_operator FOREIGN KEY (operator_id) REFERENCES operators(id) ON DELETE CASCADE ON UPDATE CASCADE`
- `CONSTRAINT chk_notification_origin CHECK (trip_id IS NOT NULL OR operator_id IS NOT NULL)`

---

### 2.13 Notification Recipients (`notification_recipients` - State Tracking)

Tracks delivery and read state per recipient for both direct and broadcast notifications.

- **Purpose**: Resolves the many-to-many relationship between `notifications` and `users`. Allows every passenger to have their own independent `is_read` flag and `read_at` timestamp without duplicating notification text.

| Column | MySQL 8.0 Data Type | Nullable | Default | Description / Constraints |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `BIGINT UNSIGNED` | NO | `AUTO_INCREMENT` | **Primary Key** |
| `notification_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** to `notifications.id` |
| `user_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** to `users.id` (recipient passenger or staff) |
| `is_read` | `TINYINT(1)` | NO | `0` | Individual read status (`0` = unread, `1` = read) |
| `read_at` | `DATETIME` | YES | `NULL` | Timestamp when user opened/marked notification as read |
| `created_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | Delivery timestamp |

**Indexes & Keys**:
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_notif_recipient (notification_id, user_id)` *(Prevents duplicate recipient entries for the same notification)*
- `INDEX idx_recipients_user_read (user_id, is_read)` *(Fast query for user's unread notification badge count)*
- `INDEX idx_recipients_notification (notification_id)`
- `CONSTRAINT fk_notif_recipients_notification FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE ON UPDATE CASCADE`
- `CONSTRAINT fk_notif_recipients_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE`

---

### 2.14 Favourites (`favourites`)

Personalized bookmarks saved by passengers for quick access.

- **Purpose**: Allows passengers to bookmark frequently used bus routes or specific buses.

| Column | MySQL 8.0 Data Type | Nullable | Default | Description / Constraints |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `BIGINT UNSIGNED` | NO | `AUTO_INCREMENT` | **Primary Key** |
| `user_id` | `BIGINT UNSIGNED` | NO | None | **Foreign Key** to `users.id` (owner passenger) |
| `target_type` | `ENUM('bus', 'route')` | NO | None | Target entity discriminator |
| `bus_id` | `BIGINT UNSIGNED` | YES | `NULL` | **Foreign Key** to `buses.id` (when `target_type = 'bus'`) |
| `route_id` | `BIGINT UNSIGNED` | YES | `NULL` | **Foreign Key** to `routes.id` (when `target_type = 'route'`) |
| `created_at` | `DATETIME` | NO | `CURRENT_TIMESTAMP` | Bookmark creation timestamp |

**Indexes & Keys**:
- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_fav_user_bus (user_id, bus_id)`
- `UNIQUE KEY uq_fav_user_route (user_id, route_id)`
- `INDEX idx_fav_user (user_id)`
- `CONSTRAINT fk_fav_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE`
- `CONSTRAINT fk_fav_bus FOREIGN KEY (bus_id) REFERENCES buses(id) ON DELETE CASCADE ON UPDATE CASCADE`
- `CONSTRAINT fk_fav_route FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE CASCADE ON UPDATE CASCADE`
- `CONSTRAINT chk_fav_target_match CHECK (((target_type = 'bus') AND (bus_id IS NOT NULL) AND (route_id IS NULL)) OR ((target_type = 'route') AND (route_id IS NOT NULL) AND (bus_id IS NULL)))`

---

## 3. Relationship Mapping & Cardinality Matrix

| Relationship | Type | Parent Entity | Child Entity | Foreign Key | Enforcement & Description |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **Operator to Staff** | `1:N` | `operators` | `users` | `users.operator_id` | An operator employs multiple staff members. Staff belongs to exactly 1 operator. Driver & Conductor share identical permissions. |
| **Operator to Buses** | `1:N` | `operators` | `buses` | `buses.operator_id` | An operator owns and registers multiple buses. A bus belongs to exactly 1 operator. |
| **Operator to Routes** | `1:N` | `operators` | `routes` | `routes.operator_id` | An operator manages and operates multiple routes. |
| **Operator to Schedules** | `1:N` | `operators` | `schedules` | `schedules.operator_id` | An operator maintains multiple recurring schedules. |
| **Route to Stops (M:N)** | `M:N` | `routes` ↔ `bus_stops` | `route_stops` | `route_stops.route_id`<br>`route_stops.stop_id` | A route traverses multiple stops in strict sequence (`stop_order`). A stop can belong to multiple routes across operators. |
| **Bus to Schedules** | `1:N` | `buses` | `schedules` | `(schedules.bus_id, schedules.operator_id)` | A bus is assigned to schedules belonging to the same operator via composite FK. |
| **Route to Schedules** | `1:N` | `routes` | `schedules` | `(schedules.route_id, schedules.operator_id)` | A route has schedules belonging to the same operator via composite FK. |
| **Schedule to Trips** | `1:N` | `schedules` | `trips` | `(trips.schedule_id, trips.operator_id)` | A schedule generates concrete daily trips. Validated to share the same operator. `ON DELETE RESTRICT` preserves historical trips. Backend enforces bus and route equality. |
| **Bus to Trips** | `1:N` | `buses` | `trips` | `(trips.bus_id, trips.operator_id)` | A bus executes trips belonging to the same operator via composite FK. |
| **Route to Trips** | `1:N` | `routes` | `trips` | `(trips.route_id, trips.operator_id)` | A trip follows a route belonging to the same operator via composite FK. |
| **Trip to Staff (M:N)** | `M:N` | `trips` ↔ `users` (Staff) | `trip_staff_assignments` | `(tsa.trip_id, tsa.operator_id)`<br>`(tsa.staff_user_id, tsa.operator_id)` | Multiple staff (driver and conductor) can be assigned to a trip via the junction table. Both must belong to the trip's operator. |
| **Trip to GPS Locations** | `1:N` | `trips` | `gps_locations` | `gps_locations.trip_id` | An active trip generates a stream of GPS breadcrumbs. Strict cascade on trip deletion. Backend verifies `status = 'in_progress'`. |
| **Passenger to Reports** | `1:N` | `users` | `passenger_reports` | `passenger_reports.passenger_id`| A passenger can file multiple reports regarding buses, trips, or service quality. |
| **Passenger to Favourites**| `1:N` | `users` | `favourites` | `favourites.user_id` | A passenger can bookmark multiple buses and routes. |
| **Trip to Notifications** | `1:N` | `trips` | `notifications` | `notifications.trip_id` | Operational trip events generate notification records. |
| **Operator to Notifications** | `1:N` | `operators` | `notifications` | `notifications.operator_id` | Operators publish system announcements. |
| **Notification to Recipients** | `1:N` | `notifications` | `notification_recipients` | `notification_recipients.notification_id` | Decoupled delivery table tracking individual recipient IDs and read status. |
| **User to Recipients** | `1:N` | `users` | `notification_recipients` | `notification_recipients.user_id` | Connects a user to their inbox items and unread receipts. |

---

## 4. Cross-Operator Integrity & Composite Foreign-Key Strategy

### 4.1 The Composite Foreign Key Solution
In a multi-tenant transport system, schedules, trips, and staff assignments must never reference assets from competing operators. Single-column foreign keys cannot guarantee this because each key only validates that an ID exists independently.

BusConnect employs a **Composite Foreign Key Strategy**:
1. Every parent table exposes a composite unique key pairing its primary key with `operator_id`:
   - `buses (id, operator_id)`
   - `routes (id, operator_id)`
   - `schedules (id, operator_id)`
   - `users (id, operator_id)`
   - `trips (id, operator_id)`
2. In `schedules`, `trips`, and `trip_staff_assignments`, foreign keys enforce pairs:
   ```sql
   -- In schedules:
   FOREIGN KEY (bus_id, operator_id) REFERENCES buses(id, operator_id),
   FOREIGN KEY (route_id, operator_id) REFERENCES routes(id, operator_id)

   -- In trips:
   FOREIGN KEY (bus_id, operator_id) REFERENCES buses(id, operator_id),
   FOREIGN KEY (route_id, operator_id) REFERENCES routes(id, operator_id),
   FOREIGN KEY (schedule_id, operator_id) REFERENCES schedules(id, operator_id)

   -- In trip_staff_assignments:
   FOREIGN KEY (trip_id, operator_id) REFERENCES trips(id, operator_id),
   FOREIGN KEY (staff_user_id, operator_id) REFERENCES users(id, operator_id)
   ```
3. Because the child table's single `operator_id` column participates in both constraints simultaneously, MySQL 8.0 guarantees that all referenced entities share the exact same `operator_id`.

### 4.2 Architectural Boundary: Schedule-to-Trip Equality vs. Multi-Tenancy
> **Important Architectural Rule**: While composite foreign keys guarantee that `trip.bus_id`, `trip.route_id`, and `trip.schedule_id` belong to the same `operator_id`, **foreign keys alone do not enforce that a trip uses the exact bus and route defined on its selected schedule**. 

Relational foreign keys validate membership against a referenced row, but cannot enforce multi-table cross-column equality across separate parent rows (`trip.bus_id = schedule.bus_id`). Therefore, strict backend validation is required prior to creating a scheduled trip (see Section 7.2).

### 4.3 Resolution of Composite `ON DELETE SET NULL` Conflicts
In relational databases, when an `ON DELETE SET NULL` action triggers on a multi-column foreign key, the database engine attempts to set **all** columns in the foreign key pair to `NULL`.

If `trips.operator_id` is defined as `NOT NULL`, specifying `ON DELETE SET NULL` on `(schedule_id, operator_id)` produces an immediate schema conflict because `operator_id` cannot be set to `NULL`. Furthermore, setting `operator_id = NULL` on a trip would orphan the trip from its operator, destroying auditability.

**The Architectural Solution**:
- `trips.operator_id` remains strictly **`BIGINT UNSIGNED NOT NULL`**.
- `fk_trips_schedule_operator` and `fk_tsa_staff_operator` use **`ON DELETE RESTRICT`**.
- **Soft Deactivation Pattern**:
  - Schedules that are no longer operated are marked with `is_active = 0` (or `valid_until = CURRENT_DATE`), never hard deleted.
  - Staff accounts (drivers/conductors) who leave an operator are marked with `is_active = 0`, never hard deleted.
- This design preserves complete historical reporting for completed trips and ensures `trips.operator_id` is never compromised.

---

## 5. Constraints, Foreign Key Cascades & Integrity Rules

### 5.1 Delete & Update Action Rationale

- **`ON DELETE RESTRICT` (Safety & Audit Preservation)**:
  - Deleting an `operator` is blocked if they still have active `buses`, `routes`, `users`, or `schedules`.
  - Deleting a `bus` is blocked if it is referenced in an existing `schedule` or `trip`.
  - Deleting a `schedule` is blocked if historical `trips` reference it (soft deactivation via `is_active = 0` is required).
  - Deleting a `users` staff account is blocked if historical `trip_staff_assignments` reference it (soft deactivation via `is_active = 0` is required).
  - Deleting a `bus_stop` is blocked if it is currently mapped to any active `route_stops`.
- **`ON DELETE CASCADE` (Dependent Leaf Nodes)**:
  - Deleting a `route` cascades to its `route_stops` junction records.
  - Deleting a `trip` cascades to its `trip_staff_assignments`, telemetry breadcrumbs (`gps_locations`), and trip notifications.
  - Deleting a `notification` cascades to all its delivery rows in `notification_recipients`.
  - Deleting a `user` cascades to their saved `favourites` and personal `notification_recipients` rows.
- **`ON DELETE SET NULL` (Optional Reference Cleared)**:
  - If a bus stop is deleted, `trips.current_stop_id` sets to `NULL`.
  - If a trip or bus is deleted, `passenger_reports` retains the report narrative while setting the reference to `NULL`.

### 5.2 MySQL 8.0 `CHECK` Constraints

> **Note on MySQL Compatibility**: Enforced `CHECK` constraints require **MySQL 8.0.16 or later**. In versions prior to 8.0.16, MySQL parsed `CHECK` clauses in `CREATE TABLE` statements syntax-wise but ignored them during data manipulation (`INSERT`/`UPDATE`).

MySQL 8.0.16+ strictly validates row-level `CHECK` expressions:

1. **Staff Role, Operator, and Title Validation**:
   ```sql
   CONSTRAINT chk_user_role_attributes
   CHECK (
     (role = 'staff'
      AND operator_id IS NOT NULL
      AND staff_title IS NOT NULL
      AND staff_title IN ('driver', 'conductor'))
     OR
     (role IN ('passenger', 'admin')
      AND operator_id IS NULL
      AND staff_title IS NULL)
   )
   ```
   **Why `staff_title IS NOT NULL` is explicitly required (Three-Valued Logic in CHECK Constraints)**:
   In SQL three-valued logic (3VL), if a record with `role = 'staff'` has `staff_title = NULL`, the condition `NULL IN ('driver', 'conductor')` evaluates to `UNKNOWN` (NULL). Standard SQL and MySQL CHECK constraints treat an outcome of `UNKNOWN` as *satisfying* the check (a violation occurs only when the condition evaluates strictly to `FALSE`). 
   By explicitly including `AND staff_title IS NOT NULL`, a staff row with a `NULL` `staff_title` evaluates `staff_title IS NOT NULL` to `FALSE`. In `AND` conjunctions, `TRUE AND TRUE AND FALSE AND UNKNOWN` resolves to `FALSE`, which actively triggers a CHECK constraint violation and successfully rejects the invalid staff record.

2. **Geographic Coordinate Bounds**:
   ```sql
   CONSTRAINT chk_stop_latitude CHECK (latitude BETWEEN -90.00000000 AND 90.00000000),
   CONSTRAINT chk_stop_longitude CHECK (longitude BETWEEN -180.00000000 AND 180.00000000),
   CONSTRAINT chk_gps_latitude CHECK (latitude BETWEEN -90.00000000 AND 90.00000000),
   CONSTRAINT chk_gps_longitude CHECK (longitude BETWEEN -180.00000000 AND 180.00000000)
   ```
3. **Notification Origin Integrity**:
   ```sql
   CONSTRAINT chk_notification_origin CHECK (
     trip_id IS NOT NULL OR operator_id IS NOT NULL
   )
   ```
4. **Favourite Polymorphic Integrity**:
   ```sql
   CONSTRAINT chk_fav_target_match CHECK (
     (target_type = 'bus' AND bus_id IS NOT NULL AND route_id IS NULL) OR
     (target_type = 'route' AND route_id IS NOT NULL AND bus_id IS NULL)
   )
   ```
5. **Non-Negative Speed & Distance**:
   ```sql
   CONSTRAINT chk_gps_speed CHECK (speed_kmh IS NULL OR speed_kmh >= 0.00),
   CONSTRAINT chk_route_distance CHECK (total_distance_km IS NULL OR total_distance_km >= 0.00)
   ```

---

## 6. Indexing & Query Optimization Strategy

### 6.1 Accurate MySQL 8.0 Indexing Behavior

In MySQL InnoDB:
- The **Clustered Index** is always the table's `PRIMARY KEY` (which stores the actual table data rows).
- All other indexes are **Secondary B-Tree Indexes** storing the indexed columns plus the primary key value.
- An index is a **Covering Index** *only* when all columns requested by a `SELECT` query exist inside that secondary index. When running `SELECT *`, a secondary index acts as a fast **filtering index**, but requires clustered index lookups to fetch the remaining columns.

### 6.2 Primary Query Index Mappings

| Query Requirement | Target Table | Recommended Index | MySQL 8.0 Execution Advantage |
| :--- | :--- | :--- | :--- |
| **Latest Bus GPS Position**<br>`WHERE trip_id = ? ORDER BY recorded_at DESC LIMIT 1` | `gps_locations` | `idx_gps_trip_recorded (trip_id, recorded_at DESC)` | Uses MySQL 8.0 descending index support. Locates the trip partition and reads the topmost record without a filesort. |
| **Active Trips by Route**<br>`WHERE route_id = ? AND status = 'in_progress'` | `trips` | `idx_trips_route_status (route_id, status)` | Composite index filters by route and status in a single index lookup. |
| **All Active Trips for Live Map**<br>`WHERE status = 'in_progress' AND trip_date = CURRENT_DATE` | `trips` | `idx_trips_status_date (status, trip_date)` | Quickly narrows candidate rows down to today's active journeys. |
| **Staff Member's Assigned Trips**<br>`WHERE staff_user_id = ?` | `trip_staff_assignments` | `idx_tsa_staff (staff_user_id)` | Fast lookup of trips assigned to a specific driver or conductor. |
| **Unread Notification Count**<br>`WHERE user_id = ? AND is_read = 0` | `notification_recipients` | `idx_recipients_user_read (user_id, is_read)` | Covering index for unread badge count queries. |
| **Buses Belonging to Operator**<br>`WHERE operator_id = ? AND is_active = 1` | `buses` | `idx_buses_operator (operator_id)` | Fast index scan to isolate an operator's fleet. |
| **Route Search by City Pair**<br>`WHERE origin_city = ? AND destination_city = ? AND is_active = 1` | `routes` | `idx_routes_cities (origin_city, destination_city)` | Composite index narrows matching city corridors instantly. |
| **Ordered Stop Traversal**<br>`WHERE route_id = ? ORDER BY stop_order ASC` | `route_stops` | `uq_route_stops_order (route_id, stop_order)` | Unique secondary index retrieves stops pre-sorted by `stop_order`, eliminating an explicit sorting step. |

---

## 7. Division of Responsibility: Database Integrity vs. Backend Validation

Relational databases and application backends operate as complementary defense layers:

```
┌────────────────────────────────────────────────────────────────────────┐
│                      APPLICATION LAYER (Express.js)                    │
│                                                                        │
│  ✓ Validate scheduled trip consistency (bus_id, route_id = schedule)   │
│  ✓ Validate schedule active status & operating_days weekday matching   │
│  ✓ Validate ad-hoc trip bus/route active status and operator ownership │
│  ✓ Validate current_stop_id belongs to trip route via route_stops      │
│  ✓ Validate notification operator consistency (trip.op == notif.op)   │
│  ✓ Verify staff role (ensuring assigned user has role = 'staff')       │
│  ✓ Verify account active status (user.is_active = 1)                   │
│  ✓ Verify bus operational status (bus.is_active = 1)                   │
│  ✓ Verify operator approval status (operators.status = 'approved')     │
│  ✓ Assert trip.status = 'in_progress' before accepting GPS updates    │
│  ✓ Prevent overlapping trip assignments for the same bus or staff      │
│  ✓ Route stop sequence validation (order starts at 1, no gaps, >= 2)   │
│  ✓ Trip state machine transitions (scheduled → in_progress → ended)    │
│  ✓ Dynamic recipient resolution & bulk insert to notification_recipients│
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ SQL INSERT / UPDATE
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                       DATABASE LAYER (MySQL 8.0)                       │
│                                                                        │
│  ✓ Entity primary keys & surrogate uniqueness (AUTO_INCREMENT)         │
│  ✓ Uniqueness: emails, license plates, chassis numbers, codes          │
│  ✓ Unique stop numbering per route (route_id, stop_order)              │
│  ✓ Single scheduled trip per day (schedule_id, trip_date)              │
│  ✓ Composite FKs: bus, route, schedule & staff share same operator_id  │
│  ✓ Referential protection (ON DELETE RESTRICT on historical trips)     │
│  ✓ Junction uniqueness: uq_trip_staff (trip_id, staff_user_id)         │
│  ✓ Row CHECK constraints: coordinate bounds, positive speed/distance   │
│  ✓ Role integrity: Staff requires operator_id and staff_title;         │
│    passengers/admins require NULL for both (MySQL 8.0.16+)             │
└────────────────────────────────────────────────────────────────────────┘
```

### 7.1 What MySQL 8.0 Enforces
1. **Operator Multi-Tenant Locking**: Composite foreign keys guarantee that a trip, schedule, or staff assignment cannot reference assets from different operators.
2. **Referential Integrity & Protection**: Cascades, deletes, and uniqueness are strictly maintained. `ON DELETE RESTRICT` protects historical trips from schedule or staff deletion.
3. **Data Boundary Checks**: Coordinates are restricted to valid lat/long ranges; numbers cannot be negative where disallowed.
4. **Role Attribute Consistency**: Enforces that staff members have an operator and title, while passengers/admins have neither.
5. **Staff Assignment Multiplicity**: Allows multiple staff members on a trip while preventing duplicate assignments of the same user to the same trip via `uq_trip_staff`.

### 7.2 What the Backend MUST Validate

#### 1. Trip-Schedule Consistency
Before creating a trip linked to a schedule (`schedule_id IS NOT NULL`), the backend service layer must query the schedule and assert:
```typescript
// 1. Operator consistency
if (trip.operator_id !== schedule.operator_id) {
  throw new AppError('Trip operator does not match schedule operator', 400);
}
// 2. Strict bus and route equality (NOT enforced by MySQL FKs alone)
if (trip.bus_id !== schedule.bus_id) {
  throw new AppError('Trip bus does not match schedule bus', 400);
}
if (trip.route_id !== schedule.route_id) {
  throw new AppError('Trip route does not match schedule route', 400);
}
// 3. Active status and validity dates
if (!schedule.is_active) {
  throw new AppError('Schedule is retired or inactive', 400);
}
if (trip.trip_date < schedule.valid_from || (schedule.valid_until && trip.trip_date > schedule.valid_until)) {
  throw new AppError('Schedule is not valid on this trip date', 400);
}
// 4. Operating days weekday matching
const dayOfWeek = getWeekdayAbbreviation(trip.trip_date); // e.g. 'mon', 'tue'
if (!schedule.operating_days.includes(dayOfWeek)) {
  throw new AppError(`Schedule does not operate on ${dayOfWeek}`, 400);
}
```
**Ad-Hoc Trips (`schedule_id = NULL`)**: Ad-hoc trips follow a separate validation path:
- The backend verifies that `trip.bus_id` and `trip.route_id` both belong to `trip.operator_id`.
- Both the bus and route must have `is_active = 1`.
- There is no schedule entity, so schedule validity and weekday matching are bypassed.

#### 2. Current Stop Route Validation
While `trips.current_stop_id` has a foreign key to `bus_stops(id)`, foreign keys cannot verify that the stop lies on the route assigned to that trip. When staff or automated stop-detection updates `current_stop_id`, the backend must execute:
```sql
SELECT 1 FROM route_stops 
WHERE route_id = :tripRouteId AND stop_id = :newCurrentStopId;
```
If no matching record is found, the backend rejects the update (`400 Bad Request: "Stop does not belong to this trip's route"`).

#### 3. Notification Operator Consistency
When creating a notification where both `trip_id` and `operator_id` are provided, the backend must verify:
```typescript
if (notification.trip_id && notification.operator_id) {
  const trip = await getTripById(notification.trip_id);
  if (trip.operator_id !== notification.operator_id) {
    throw new AppError('Notification operator does not match trip operator', 400);
  }
}
```
If `trip_id` is provided without `operator_id`, the backend automatically resolves and sets `notification.operator_id = trip.operator_id`.

#### 4. Staff Assignment Validation (`trip_staff_assignments`)
When assigning a staff user to a trip:
- The backend verifies `user.role === 'staff'` and `user.is_active === 1`.
- Composite foreign key `(staff_user_id, operator_id)` ensures the staff member belongs to the trip's operator.
- Drivers and Conductors retain identical permissions under the Staff Panel.
- The backend checks for operational conflicts to ensure the staff member is not currently assigned to another overlapping, in-progress trip.

#### 5. Dynamic GPS Trip Status Validation
A foreign key on `gps_locations.trip_id` verifies that the trip exists, but **cannot enforce that the trip is currently active**. The backend GPS ingestion handler must check:
```typescript
if (trip.status !== 'in_progress') {
  throw new AppError('GPS coordinates can only be recorded for in-progress trips', 400);
}
```

#### 6. Double-Booking / Overlap Prevention
The database prevents two trips for the *same schedule* on the same date via `uq_trips_schedule_date`. However, checking whether a specific *bus* is already assigned to another overlapping trip in the same time window requires dynamic backend query checks.

#### 7. Trip State Machine
The backend ensures trips transition logically:
- `scheduled` → `in_progress` (sets `actual_departure = NOW()`, activates GPS)
- `in_progress` → `completed` (sets `actual_arrival = NOW()`, stops GPS)
- `scheduled` | `in_progress` → `cancelled` (requires `cancellation_reason`)

#### 8. Route Stop Count
A route must contain a minimum of 2 stops (Origin and Destination). This threshold is enforced in the route creation service before saving to `route_stops`.

---

## 8. Notification Architecture & Recipient Resolution

### 8.1 Decoupling Event Content from Recipient State
In transport systems, a single event (e.g. *Trip #42 delayed by 30 mins*) applies to multiple passengers. 

Storing notifications in a single table with `user_id = NULL` prevents tracking whether an individual passenger has read the alert. Conversely, duplicating the full text of a notification 500 times for 500 passengers wastes database storage.

BusConnect decouples notifications into two clean entities:
1. **`notifications`**: Stores the event once (title, message, type, optional `trip_id` or `operator_id`).
2. **`notification_recipients`**: Stores delivery records linking `(notification_id, user_id)` with an individual `is_read` flag and `read_at` timestamp.

### 8.2 Recipient Resolution Flow

```
                         Trip Disruption Occurs
                       (e.g. Trip #42 Delay Alert)
                                   │
                                   ▼
              1. INSERT INTO notifications (
                   trip_id = 42,
                   operator_id = 1,
                   type = 'delay',
                   title = 'Trip #42 Delayed',
                   message = 'Running 25 mins late due to traffic'
                 )
                                   │
                                   ▼
              2. Backend Resolves Recipient User IDs:
                 • Passengers tracking Trip 42 via Socket.IO
                 • Passengers with Trip 42 bus/route in favourites
                                   │
                                   ▼
              3. Bulk INSERT INTO notification_recipients:
                 (notification_id, user_id, is_read = 0)
                                   │
                 ┌─────────────────┴─────────────────┐
                 ▼                                   ▼
      [Real-Time Delivery]                 [On-Demand Inbox]
   Socket.IO pushes alert to             Passenger queries:
   connected passenger room              GET /api/notifications
                                         Returns messages with
                                         individual is_read status
```

#### Recipient Discovery Query:
```sql
-- Find all passengers who have favorited the trip's bus or route
SELECT DISTINCT f.user_id
FROM favourites f
JOIN trips t ON (f.bus_id = t.bus_id OR f.route_id = t.route_id)
WHERE t.id = :tripId;
```

#### Passenger Inbox Query:
```sql
-- Query notifications with the user's specific read status
SELECT 
  n.id,
  n.type,
  n.title,
  n.message,
  n.created_at,
  nr.is_read,
  nr.read_at
FROM notification_recipients nr
JOIN notifications n ON nr.notification_id = n.id
WHERE nr.user_id = :passengerId
ORDER BY n.created_at DESC
LIMIT 20;
```

---

## 9. Future Geospatial Strategy (MySQL Spatial & PostGIS)

### 9.1 Current Foundation Approach
- Coordinates are stored as explicit `latitude DECIMAL(10, 8)` and `longitude DECIMAL(11, 8)` columns.
- `DECIMAL(10, 8)` provides precision down to ~1 millimeter, which is more than sufficient for bus tracking.
- Proximity queries (e.g., *Find buses within 5 km*) can be executed using the Haversine formula or MySQL 8.0 `ST_Distance_Sphere(POINT(lon, lat), POINT(user_lon, user_lat))`.

### 9.2 Spatial Indexing as a Documented Future Enhancement
- In MySQL 8.0 InnoDB, creating a `SPATIAL INDEX` requires the column to be defined as `NOT NULL SRID 4326`:
  ```sql
  -- Future optimization snippet:
  ALTER TABLE bus_stops ADD COLUMN location POINT NOT NULL SRID 4326;
  CREATE SPATIAL INDEX idx_bus_stops_spatial ON bus_stops(location);
  ```
- At this initial foundation stage:
  - Spatial indexes are **not required** because dataset sizes (bus stops and routes) are moderate and indexed B-Trees on `(city)` or `(latitude, longitude)` provide sub-millisecond query latency.
  - Adding spatial indexes now would add unnecessary DDL complexity before GPS tracking is actively hooked up.
  - When the project advances to Phase 4 (Live GPS and geospatial queries), spatial columns and spatial indexing will be activated alongside spatial bounding-box algorithms.

---

## 10. Key Design Decisions & Separation of Concepts

### 10.1 Route vs. Schedule vs. Trip

BusConnect enforces a strict three-tier hierarchy:

1. **Route (The Blueprint)**:
   - Completely static. Defines the physical journey from City A to City B via an ordered chain of stops.
   - Example: *"Delhi to Jaipur via Manesar and Neemrana"*.
2. **Schedule (The Recurring Timetable)**:
   - Defines when a route should be run. Assigns a specific bus and times on designated days of the week.
   - Example: *"Bus RJ-14-PA-1234 leaves Delhi at 06:00 AM every Monday, Wednesday, and Friday"*.
3. **Trip (The Real-World Occurrence)**:
   - A single physical journey on a concrete date.
   - Example: *"Trip #42 on Nov 14, 2026. Departed at 06:05 AM (5 min delay), reached Manesar at 07:15 AM, currently cruising at 62 km/h"*.
   - If a bus breaks down or a driver starts late, only the `trip` record records the variance; the underlying `route` and `schedule` remain unaffected.

### 10.2 Driver and Conductor Permission Unification

- Drivers and Conductors are both assigned the single role `role = 'staff'`.
- The optional `staff_title` field accepts only `'driver'` or `'conductor'`.
- This title is purely informative for operational rosters and provides **identical authorization permissions** across the Staff Panel.
- Both can be assigned to the same trip through `trip_staff_assignments` and interact with the trip simultaneously.

### 10.3 Operator Scoping & Data Multi-Tenancy

- Every core operational table carries `operator_id`.
- Composite foreign keys guarantee that an operator's schedule, trip, or staff assignment cannot accidentally bind to another operator's assets.
- The Express backend extracts `operator_id` from the verified JWT token to scope staff operations automatically.
