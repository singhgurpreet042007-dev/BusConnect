# BusConnect – Entity Relationship Diagram (ERD) & Relationship Guide

This document presents the visual Entity-Relationship (ER) model and relationship architecture for **BusConnect – Private Bus Information & Tracking System** based on **MySQL 8.0 (InnoDB Engine)**.

---

## 1. Visual Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    OPERATORS ||--o{ USERS : "employs (staff)"
    OPERATORS ||--o{ BUSES : "owns & registers"
    OPERATORS ||--o{ ROUTES : "manages"
    OPERATORS ||--o{ SCHEDULES : "maintains"
    OPERATORS ||--o{ TRIPS : "owns execution"
    OPERATORS ||--o{ TRIP_STAFF_ASSIGNMENTS : "scopes staff assignment"
    OPERATORS ||--o{ NOTIFICATIONS : "publishes"

    USERS ||--o{ TRIP_STAFF_ASSIGNMENTS : "assigned as staff (RESTRICT)"
    USERS ||--o{ PASSENGER_REPORTS : "submits"
    USERS ||--o{ NOTIFICATION_RECIPIENTS : "receives"
    USERS ||--o{ FAVOURITES : "saves"

    BUSES ||--o{ SCHEDULES : "assigned to (RESTRICT)"
    BUSES ||--o{ TRIPS : "assigned to (RESTRICT)"
    BUSES ||--o{ PASSENGER_REPORTS : "reported in"
    BUSES ||--o{ FAVOURITES : "bookmarked as"

    ROUTES ||--o{ ROUTE_STOPS : "contains ordered"
    BUS_STOPS ||--o{ ROUTE_STOPS : "referenced in"
    ROUTES ||--o{ SCHEDULES : "scheduled on (RESTRICT)"
    ROUTES ||--o{ TRIPS : "followed by (RESTRICT)"
    ROUTES ||--o{ PASSENGER_REPORTS : "reported on"
    ROUTES ||--o{ FAVOURITES : "bookmarked as"

    BUS_STOPS ||--o{ TRIPS : "last passed stop"

    SCHEDULES ||--o{ TRIPS : "generates daily (RESTRICT)"

    TRIPS ||--o{ TRIP_STAFF_ASSIGNMENTS : "assigned crew (CASCADE)"
    TRIPS ||--o{ GPS_LOCATIONS : "streams telemetry"
    TRIPS ||--o{ NOTIFICATIONS : "triggers event"
    TRIPS ||--o{ PASSENGER_REPORTS : "reported in"

    NOTIFICATIONS ||--o{ NOTIFICATION_RECIPIENTS : "dispatched to"

    OPERATORS {
        bigint id PK
        varchar name
        varchar contact_email
        varchar contact_phone
        varchar registration_number
        varchar operator_code
        text address
        enum status
        datetime approved_at
        datetime created_at
        datetime updated_at
    }

    USERS {
        bigint id PK
        bigint operator_id FK "NULL for passenger/admin"
        varchar name
        varchar email
        varchar phone
        varchar password_hash
        enum role "passenger, staff, admin"
        enum staff_title "driver, conductor (NULL for passenger/admin)"
        tinyint is_active
        datetime created_at
        datetime updated_at
    }

    BUSES {
        bigint id PK
        bigint operator_id FK
        varchar registration_number
        varchar bus_type
        varchar manufacturer
        varchar model
        int total_seats "Informational only"
        year manufacturing_year
        varchar chassis_number
        date fitness_expiry
        date insurance_expiry
        date permit_expiry
        tinyint is_active
        datetime created_at
        datetime updated_at
    }

    ROUTES {
        bigint id PK
        bigint operator_id FK
        varchar name
        varchar code
        varchar origin_city
        varchar destination_city
        decimal total_distance_km
        int estimated_duration_minutes
        tinyint is_active
        datetime created_at
        datetime updated_at
    }

    BUS_STOPS {
        bigint id PK
        varchar name
        varchar city
        varchar landmark
        decimal latitude
        decimal longitude
        point location "Future GIS point"
        tinyint is_active
        datetime created_at
        datetime updated_at
    }

    ROUTE_STOPS {
        bigint id PK
        bigint route_id FK
        bigint stop_id FK
        int stop_order "1, 2, 3..."
        decimal distance_from_origin_km
        int estimated_minutes_from_origin
        datetime created_at
    }

    SCHEDULES {
        bigint id PK
        bigint operator_id FK
        bigint route_id FK "Composite FK with operator"
        bigint bus_id FK "Composite FK with operator"
        time departure_time
        time expected_arrival_time
        set operating_days "mon,tue,wed,thu,fri,sat,sun"
        date valid_from
        date valid_until
        tinyint is_active
        datetime created_at
        datetime updated_at
    }

    TRIPS {
        bigint id PK
        bigint schedule_id FK "Composite FK ON DELETE RESTRICT"
        bigint operator_id FK "Mandatory operator anchor"
        bigint route_id FK "Composite FK ON DELETE RESTRICT"
        bigint bus_id FK "Composite FK ON DELETE RESTRICT"
        date trip_date
        enum status "scheduled, in_progress, completed, cancelled"
        datetime scheduled_departure
        datetime actual_departure
        datetime scheduled_arrival
        datetime actual_arrival
        bigint current_stop_id FK
        int delay_minutes
        varchar cancellation_reason
        datetime created_at
        datetime updated_at
    }

    TRIP_STAFF_ASSIGNMENTS {
        bigint id PK
        bigint trip_id FK "Composite FK with operator (CASCADE)"
        bigint staff_user_id FK "Composite FK with operator (RESTRICT)"
        bigint operator_id FK "Shared operator anchor"
        datetime assigned_at
    }

    GPS_LOCATIONS {
        bigint id PK
        bigint trip_id FK
        decimal latitude
        decimal longitude
        point location "Future GIS point"
        decimal speed_kmh
        decimal heading_degrees
        decimal accuracy_meters
        datetime(6) recorded_at
        datetime created_at
    }

    PASSENGER_REPORTS {
        bigint id PK
        bigint passenger_id FK
        bigint trip_id FK
        bigint bus_id FK
        bigint route_id FK
        enum report_type
        varchar title
        text description
        enum status "submitted, under_review, resolved, dismissed"
        text admin_notes
        datetime created_at
        datetime updated_at
    }

    NOTIFICATIONS {
        bigint id PK
        bigint trip_id FK "NULL for general announcements"
        bigint operator_id FK "NULL for trip-level alerts"
        enum type "delay, cancellation, departure, arrival, announcement, general"
        varchar title
        text message
        datetime created_at
    }

    NOTIFICATION_RECIPIENTS {
        bigint id PK
        bigint notification_id FK
        bigint user_id FK
        tinyint is_read "0 = unread, 1 = read"
        datetime read_at
        datetime created_at
    }

    FAVOURITES {
        bigint id PK
        bigint user_id FK
        enum target_type "bus, route"
        bigint bus_id FK "NULL if route"
        bigint route_id FK "NULL if bus"
        datetime created_at
    }
```

---

## 2. Textual Summary of Relationships

The database model is structured around a central transit workflow: **Operator → Staff / Buses / Routes → Schedules → Trips → Live GPS Telemetry**.

### 2.1 Operators & Users (Staff and Passenger Division)
- **`OPERATORS (1) ─── (N) USERS (Staff)`**:
  - One operator company employs many staff members.
  - Each staff user has an `operator_id` referencing their employer.
  - Passengers and system administrators have `operator_id = NULL`.
  - **Identical Staff Permissions & Validation**: `staff_title` accepts only `'driver'` or `'conductor'`. Both share 100% identical authorization permissions under the Staff Panel. Passengers and admins must have `staff_title = NULL`. Enforced via MySQL `CHECK` constraint `chk_user_role_attributes` (enforced in MySQL 8.0.16+).

### 2.2 Operator Asset Management & Composite Integrity
- **`OPERATORS (1) ─── (N) BUSES`**:
  - One operator owns and registers multiple buses.
  - A bus belongs exclusively to one operator.
- **`OPERATORS (1) ─── (N) ROUTES`**:
  - One operator maintains multiple bus routes.
- **Composite Foreign Key Enforcement**:
  - Schedules, trips, and staff assignments reference `(bus_id, operator_id)`, `(route_id, operator_id)`, and `(staff_user_id, operator_id)`.
  - This ensures at the storage engine level that a schedule, trip, or crew assignment can never accidentally mix a bus, route, or staff member from one operator with another.

### 2.3 Route Network & Stop Topology (Many-to-Many)
- **`ROUTES (M) ─── (N) BUS_STOPS` via `ROUTE_STOPS`**:
  - A route consists of an ordered sequence of physical bus stops.
  - The junction table `ROUTE_STOPS` establishes this relationship using:
    - `route_id`: Links to the parent route.
    - `stop_id`: Links to the geographic bus stop.
    - `stop_order`: Defines sequence (Stop 1 = Origin, Stop 2 = Next Stop, ..., Stop N = Terminus).
    - `distance_from_origin_km` and `estimated_minutes_from_origin`: Intermediate milestone metrics.
  - A single physical stop (e.g., *Delhi ISBT*) can be referenced by dozens of different routes across multiple operators.
- **Current Stop Route Validation**:
  - `trips.current_stop_id` references `bus_stops(id)` to record the bus's last passed stop.
  - Relational foreign keys verify that the stop ID exists, but cannot check if it is part of the trip's route. The backend service layer verifies via `route_stops` that `(route_id, current_stop_id)` exists before committing the update.

### 2.4 Timetable vs. Execution (Separation of Schedule and Trip)
- **`ROUTES (1) ─── (N) SCHEDULES`** and **`BUSES (1) ─── (N) SCHEDULES`**:
  - A schedule is a recurring timetable template. It dictates that Bus A runs Route R every Monday, Wednesday, and Friday at 06:00 AM.
- **`SCHEDULES (1) ─── (N) TRIPS`**:
  - A schedule generates a concrete `trip` for a specific calendar date (e.g., Nov 14, 2026).
  - Enforced by composite foreign key `(schedule_id, operator_id)` with **`ON DELETE RESTRICT`**.
  - Retired schedules are preserved by soft deactivation (`is_active = 0`), never hard deleted. This avoids composite NULL conflicts and protects historical trip records.
  - `trips.operator_id` remains permanently mandatory (`NOT NULL`).
- **Trip-Schedule Consistency Validation**:
  - While composite foreign keys guarantee that the bus, route, and schedule belong to the same operator, they **do not enforce** that the trip uses the exact bus and route assigned to its schedule.
  - Before creating a scheduled trip, the backend service layer strictly asserts:
    1. `trip.bus_id === schedule.bus_id`
    2. `trip.route_id === schedule.route_id`
    3. `trip.operator_id === schedule.operator_id`
    4. `schedule.is_active === 1`
    5. `trip.trip_date` falls within `[schedule.valid_from, schedule.valid_until]`
    6. `schedule.operating_days` includes the weekday of `trip.trip_date`
  - **Ad-Hoc Trips (`schedule_id = NULL`)**: Follow a separate backend validation path that verifies the bus and route are active and belong to `operator_id`, bypassing schedule date and weekday checks.

### 2.5 Multiple Staff Members Per Trip (`TRIP_STAFF_ASSIGNMENTS`)
- **`TRIPS (1) ─── (N) TRIP_STAFF_ASSIGNMENTS ─── (1) USERS (Staff)`**:
  - Real-world transit trips often require multiple crew members (e.g., both a Driver and a Conductor, or relief drivers).
  - The junction table `trip_staff_assignments` replaces the single `assigned_staff_id` on `trips`.
  - Both Drivers and Conductors log in to the Staff Panel with identical permissions to update passenger load, current stop, and delays.
  - **Composite Operator Integrity**: Foreign keys ensure both the trip and the staff member belong to the same operator:
    - `(trip_id, operator_id) REFERENCES trips(id, operator_id) ON DELETE CASCADE`
    - `(staff_user_id, operator_id) REFERENCES users(id, operator_id) ON DELETE RESTRICT`
  - `uq_trip_staff (trip_id, staff_user_id)` prevents assigning the same staff member multiple times to the same trip.
  - Retiring staff accounts is performed via soft deactivation (`is_active = 0`), preserving crew assignment history on completed trips.
  - The backend verifies `user.role === 'staff'`, `user.is_active === 1`, and checks that the staff member is not currently assigned to another overlapping active trip.

### 2.6 Real-Time Telemetry Stream
- **`TRIPS (1) ─── (N) GPS_LOCATIONS`**:
  - An active trip receives periodic location updates (every 5–15 seconds).
  - Every GPS breadcrumb references `trip_id`.
  - **Dynamic State Condition**: While the foreign key verifies the trip row exists, the backend service layer verifies `trip.status = 'in_progress'` before accepting GPS writes.
  - Stored with exact decimal coordinates (`DECIMAL(10, 8)` / `DECIMAL(11, 8)`) and high-precision `DATETIME(6)` timestamps for accurate velocity and heading calculation. Spatial indexing is documented as a future enhancement for Phase 4.
  - If a trip record is purged, all child location breadcrumbs cascade delete (`ON DELETE CASCADE`).

### 2.7 Passenger Engagement & Decoupled Notifications
- **`USERS (Passenger) (1) ─── (N) PASSENGER_REPORTS`**:
  - Passengers can submit incident reports, delays, or quality feedback linked to a specific bus, trip, or route.
- **`USERS (Passenger) (1) ─── (N) FAVOURITES`**:
  - Passengers can bookmark their daily buses and routes using a polymorphic discriminator (`target_type`).
  - Unique keys prevent duplicate bookmarks.
- **`NOTIFICATIONS (1) ─── (N) NOTIFICATION_RECIPIENTS ─── (1) USERS`**:
  - Operational trip events (delays, cancellations) generate a single message record in `notifications`.
  - Notification `type` supports `'delay'`, `'cancellation'`, `'departure'`, `'arrival'`, `'announcement'`, and `'general'`.
  - **Operator Consistency**: When a notification includes both `trip_id` and `operator_id`, the backend validates `trip.operator_id === notification.operator_id`.
  - The backend resolves interested passengers (active live tracking room participants and users with saved favorites) and bulk-inserts rows into `notification_recipients`.
  - Each passenger maintains their own independent `is_read` flag and `read_at` timestamp in `notification_recipients`.

---

## 3. How the Entities Work Together: End-to-End Transit Lifecycle

The table interactions mirror the real-world operational lifecycle of private bus transit:

```
[1. Operator Onboarding]
   Admin approves a bus operator entry in OPERATORS
       │
       ▼
[2. Staff & Fleet Setup]
   Operator registers BUSES and adds USERS (staff: driver / conductor with staff_title)
       │
       ▼
[3. Route & Network Definition]
   Operator creates a ROUTE and maps ordered BUS_STOPS via ROUTE_STOPS
       │
       ▼
[4. Timetable Publication]
   Operator creates SCHEDULES linking a bus and route (validated by composite FKs)
       │
       ▼
[5. Trip Initiation & Staff Assignment]
   On travel day, operator assigns verified active Staff (Driver and/or Conductor)
   to the concrete TRIP via TRIP_STAFF_ASSIGNMENTS; backend validates trip-schedule consistency
       │
       ▼
[6. Live Telemetry Streaming]
   Assigned staff launch the trip on their Staff Panel; backend verifies trip.status = 'in_progress'
   and streams telemetry into GPS_LOCATIONS with microsecond precision DATETIME(6)
   Backend broadcasts updates via Socket.IO
       │
       ▼
[7. Passenger Discovery & Notification]
   Passengers search routes, view approved buses, check schedules,
   and receive alerts tracked per-user in NOTIFICATION_RECIPIENTS
       │
       ▼
[8. Post-Trip Resolution]
   Staff marks the trip as "completed" in TRIPS; passengers can file PASSENGER_REPORTS
   or save favourite buses/routes in FAVOURITES
```

---

## 4. Key Relationship Design Choices Explained

| Decision | Why This Design Was Chosen |
| :--- | :--- |
| **`trip_staff_assignments` Junction Table** | Replaces single `assigned_staff_id` on `trips`. Allows multiple crew members (driver and conductor) to operate the same trip on their Staff Panels with identical permissions. Composite foreign keys `(trip_id, operator_id)` and `(staff_user_id, operator_id)` guarantee staff and trip belong to the same operator at the engine level. |
| **Composite Foreign Keys with `ON DELETE RESTRICT`** | Prevents cross-operator mixing of buses, routes, schedules, and staff at the storage engine level. Using `ON DELETE RESTRICT` with soft deactivation (`is_active = 0`) eliminates composite NULL conflicts and permanently protects `trips.operator_id` and historical audit logs. |
| **Trip-Schedule Consistency via Backend Layer** | Composite FKs guarantee operator isolation, but cannot enforce schedule-to-trip equality across separate rows (`trip.bus_id = schedule.bus_id`). The backend explicitly validates bus equality, route equality, active status, validity dates, and weekday matching. Ad-hoc trips follow an independent validation path. |
| **Current Stop Route Verification via Backend Layer** | While `trips.current_stop_id` references `bus_stops(id)`, foreign keys cannot check whether the stop belongs to the trip's route. The backend validates stop membership via `route_stops` before committing the update. |
| **Notification Operator Consistency via Backend Layer** | When a notification references both a trip and an operator, the backend guarantees `trip.operator_id === notification.operator_id`. If `operator_id` is omitted for a trip alert, the backend resolves it from the trip record. |
| **Separating `ROUTE_STOPS` from `BUS_STOPS`** | Bus stops are physical places with coordinates (e.g. *Delhi ISBT*). Multiple operators run different routes through the same stops. Storing sequence order and cumulative distance in a junction table allows any number of routes to share physical stops without data duplication. |
| **Separating `SCHEDULES` from `TRIPS`** | A schedule is an abstract recurring rule (*"Every weekday at 08:00 AM"*). A trip is an actual event (*"Bus departed at 08:06 AM on Nov 14, 2026"*). This separation allows schedules to be edited or cancelled without corrupting historical trip telemetry and delay analytics. |
| **Driver = Conductor Permission Parity with Role Check** | Simplifies permissions while reflecting operational reality. `staff_title` is strictly `'driver'` or `'conductor'` for staff, and `NULL` for passengers/admins. Both operate within the Staff panel with identical permissions. Enforced via `chk_user_role_attributes`. |
| **Decoupled Notification Architecture** | Storing notification events in `notifications` and per-user read states in `notification_recipients` solves the broadcast dilemma: message text is stored once, while each recipient has an accurate, independent `is_read` flag. |
| **Dynamic GPS Status Assertion** | Relational foreign keys verify that `trip_id` exists, but cannot check dynamic runtime states. The backend service layer enforces that `trips.status = 'in_progress'` before accepting coordinates. |
| **Microsecond Telemetry Precision (`DATETIME(6)`)** | GPS sensor readings arriving at 5–15 second intervals require sub-second precision to compute accurate instantaneous speeds, heading differentials, and chronological ordering. |
| **Polymorphic Bookmarks in `FAVOURITES`** | Passengers want to save both favorite buses and favorite routes. Rather than creating two duplicate bookmark tables (`favourite_buses` and `favourite_routes`), a single `favourites` table with a `target_type` discriminator and a MySQL 8.0 `CHECK` constraint keeps the schema consolidated and clean. |
