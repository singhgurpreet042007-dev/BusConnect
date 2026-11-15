# BusConnect – API Planning Document

This document defines every planned REST API endpoint for the BusConnect
system. Each endpoint includes its HTTP method, URL path, purpose, expected
request data, and expected response.

**Important project constraints reflected in this plan:**
- Only two user-facing panels: **Passenger** and **Staff**.
- Driver and Conductor have **identical permissions** (both are "Staff").
- **No online ticket booking or payment system.**
- Staff can manage **only their own operator's** buses, routes, and schedules.
- Passengers can **view all approved** buses across all operators.

---

## Table of Contents

1. [API Base URL & Conventions](#1-api-base-url--conventions)
2. [Authentication Endpoints](#2-authentication-endpoints)
3. [Passenger Endpoints](#3-passenger-endpoints)
4. [Staff Endpoints](#4-staff-endpoints)
5. [Operator Endpoints](#5-operator-endpoints)
6. [Bus Endpoints](#6-bus-endpoints)
7. [Route and Stop Endpoints](#7-route-and-stop-endpoints)
8. [Schedule Endpoints](#8-schedule-endpoints)
9. [Trip Endpoints](#9-trip-endpoints)
10. [GPS Tracking Endpoints](#10-gps-tracking-endpoints)
11. [Notification and Report Endpoints](#11-notification-and-report-endpoints)

---

## 1. API Base URL & Conventions

- **Base URL**: `http://localhost:5000/api`
- **Format**: All request and response bodies are `application/json`.
- **Auth Header**: Protected endpoints require `Authorization: Bearer <token>`.
- **Access Levels**:
  - 🔓 **Public** — No authentication required.
  - 🔒 **Passenger** — Requires logged-in passenger token.
  - 🔒 **Staff** — Requires logged-in staff token (driver or conductor).
  - 🔒 **Admin** — System-level access only.

### Standard Success Response

```json
{
  "status": "success",
  "message": "Description of what happened",
  "data": { ... }
}
```

### Standard Error Response

```json
{
  "status": "error",
  "statusCode": 400,
  "message": "Description of the error"
}
```

---

## 2. Authentication Endpoints

These endpoints handle user registration, login, and profile management for
both Passengers and Staff.

### 2.1 Register a New User

| Field | Value |
| :--- | :--- |
| **Method** | `POST` |
| **Endpoint** | `/api/auth/register` |
| **Access** | 🔓 Public |
| **Purpose** | Create a new Passenger or Staff account. Staff registration requires an operator code to link the staff member to their bus operator. |

**Request Body:**

```json
{
  "name": "Rahul Sharma",
  "email": "rahul@example.com",
  "password": "securePassword123",
  "phone": "9876543210",
  "role": "passenger",
  "operatorCode": null
}
```

For **Staff** registration:

```json
{
  "name": "Amit Kumar",
  "email": "amit@starlinebus.com",
  "password": "staffPass456",
  "phone": "9123456789",
  "role": "staff",
  "operatorCode": "STARLINE-2026"
}
```

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `name` | string | Yes | Full name of the user |
| `email` | string | Yes | Unique email address |
| `password` | string | Yes | Minimum 8 characters |
| `phone` | string | Yes | Contact number |
| `role` | string | Yes | Either `"passenger"` or `"staff"` |
| `operatorCode` | string | Only for staff | Code provided by the bus operator to link staff to the operator |

**Success Response (201 Created):**

```json
{
  "status": "success",
  "message": "Account registered successfully",
  "data": {
    "user": {
      "id": "usr_abc123",
      "name": "Rahul Sharma",
      "email": "rahul@example.com",
      "role": "passenger"
    },
    "token": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```

**Error Responses:**
- `400` — Missing required fields or weak password.
- `409` — Email already registered.
- `404` — Invalid operator code (for staff registration).

---

### 2.2 Login

| Field | Value |
| :--- | :--- |
| **Method** | `POST` |
| **Endpoint** | `/api/auth/login` |
| **Access** | 🔓 Public |
| **Purpose** | Authenticate a user and return a JWT access token. |

**Request Body:**

```json
{
  "email": "rahul@example.com",
  "password": "securePassword123"
}
```

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Login successful",
  "data": {
    "user": {
      "id": "usr_abc123",
      "name": "Rahul Sharma",
      "email": "rahul@example.com",
      "role": "passenger",
      "operatorId": null
    },
    "token": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```

**Error Responses:**
- `400` — Missing email or password.
- `401` — Invalid credentials.

---

### 2.3 Get Current User Profile

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/auth/profile` |
| **Access** | 🔒 Passenger / Staff |
| **Purpose** | Retrieve the authenticated user's profile details. |

**Request Headers:**

```
Authorization: Bearer <token>
```

**Success Response (200 OK):**

```json
{
  "status": "success",
  "data": {
    "user": {
      "id": "usr_abc123",
      "name": "Rahul Sharma",
      "email": "rahul@example.com",
      "phone": "9876543210",
      "role": "passenger",
      "operatorId": null,
      "createdAt": "2026-11-14T10:30:00.000Z"
    }
  }
}
```

---

### 2.4 Update User Profile

| Field | Value |
| :--- | :--- |
| **Method** | `PUT` |
| **Endpoint** | `/api/auth/profile` |
| **Access** | 🔒 Passenger / Staff |
| **Purpose** | Update the authenticated user's own name or phone. Email and role cannot be changed. |

**Request Body:**

```json
{
  "name": "Rahul K. Sharma",
  "phone": "9876500000"
}
```

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Profile updated successfully",
  "data": {
    "user": {
      "id": "usr_abc123",
      "name": "Rahul K. Sharma",
      "phone": "9876500000"
    }
  }
}
```

---

### 2.5 Change Password

| Field | Value |
| :--- | :--- |
| **Method** | `PUT` |
| **Endpoint** | `/api/auth/change-password` |
| **Access** | 🔒 Passenger / Staff |
| **Purpose** | Change the authenticated user's password. Requires the current password for verification. |

**Request Body:**

```json
{
  "currentPassword": "securePassword123",
  "newPassword": "newSecurePass789"
}
```

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Password changed successfully"
}
```

**Error Responses:**
- `400` — New password too weak or same as current.
- `401` — Current password incorrect.

---

### 2.6 Logout

| Field | Value |
| :--- | :--- |
| **Method** | `POST` |
| **Endpoint** | `/api/auth/logout` |
| **Access** | 🔒 Passenger / Staff |
| **Purpose** | Invalidate the current session token. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Logged out successfully"
}
```

---

## 3. Passenger Endpoints

Endpoints used by passengers to discover and view bus services. All data is
**read-only** — passengers cannot create or modify any resources.

### 3.1 Search Routes

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/passenger/routes/search` |
| **Access** | 🔒 Passenger |
| **Purpose** | Search for bus routes between two locations. Returns only routes from approved operators. |

**Query Parameters:**

| Parameter | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `from` | string | Yes | Departure city or stop name |
| `to` | string | Yes | Destination city or stop name |

**Example Request:**

```
GET /api/passenger/routes/search?from=Delhi&to=Jaipur
```

**Success Response (200 OK):**

```json
{
  "status": "success",
  "count": 2,
  "data": {
    "routes": [
      {
        "id": "route_001",
        "name": "Delhi - Jaipur Express",
        "operatorName": "StarLine Travels",
        "totalStops": 4,
        "estimatedDuration": "5h 30m",
        "stops": [
          { "name": "Delhi ISBT", "order": 1 },
          { "name": "Manesar", "order": 2 },
          { "name": "Neemrana", "order": 3 },
          { "name": "Jaipur Central", "order": 4 }
        ]
      },
      {
        "id": "route_002",
        "name": "Delhi - Jaipur Local",
        "operatorName": "QuickBus",
        "totalStops": 8,
        "estimatedDuration": "7h 15m",
        "stops": [ ... ]
      }
    ]
  }
}
```

---

### 3.2 View Route Details

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/passenger/routes/:routeId` |
| **Access** | 🔒 Passenger |
| **Purpose** | View detailed information about a specific route, including all stops, distances, and linked schedules. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "data": {
    "route": {
      "id": "route_001",
      "name": "Delhi - Jaipur Express",
      "operatorName": "StarLine Travels",
      "totalDistance": "280 km",
      "estimatedDuration": "5h 30m",
      "stops": [
        {
          "id": "stop_01",
          "name": "Delhi ISBT",
          "order": 1,
          "latitude": 28.6683,
          "longitude": 77.2302
        },
        {
          "id": "stop_04",
          "name": "Jaipur Central",
          "order": 4,
          "latitude": 26.9124,
          "longitude": 75.7873
        }
      ],
      "schedules": [
        {
          "id": "sched_001",
          "departureTime": "06:00",
          "arrivalTime": "11:30",
          "busNumber": "RJ-14-PA-1234",
          "busType": "AC Sleeper"
        }
      ]
    }
  }
}
```

---

### 3.3 View All Approved Buses

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/passenger/buses` |
| **Access** | 🔒 Passenger |
| **Purpose** | List all buses from approved operators. Supports optional filtering by operator, bus type, or route. |

**Query Parameters (all optional):**

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `operatorId` | string | Filter by a specific operator |
| `busType` | string | Filter by type (e.g., `"AC Sleeper"`, `"Non-AC Seater"`) |
| `routeId` | string | Show only buses assigned to a specific route |
| `page` | number | Page number for pagination (default: 1) |
| `limit` | number | Results per page (default: 20) |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "count": 15,
  "totalPages": 3,
  "currentPage": 1,
  "data": {
    "buses": [
      {
        "id": "bus_001",
        "registrationNumber": "RJ-14-PA-1234",
        "busType": "AC Sleeper",
        "totalSeats": 36,
        "operatorName": "StarLine Travels",
        "isActive": true
      }
    ]
  }
}
```

---

### 3.4 View Schedules for a Route

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/passenger/schedules` |
| **Access** | 🔒 Passenger |
| **Purpose** | View upcoming schedules. Filter by route, date, or operator. |

**Query Parameters:**

| Parameter | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `routeId` | string | No | Filter by route |
| `date` | string | No | Filter by date (YYYY-MM-DD) |
| `operatorId` | string | No | Filter by operator |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "count": 3,
  "data": {
    "schedules": [
      {
        "id": "sched_001",
        "routeName": "Delhi - Jaipur Express",
        "busNumber": "RJ-14-PA-1234",
        "busType": "AC Sleeper",
        "departureTime": "06:00",
        "arrivalTime": "11:30",
        "departureStop": "Delhi ISBT",
        "arrivalStop": "Jaipur Central",
        "operatorName": "StarLine Travels",
        "daysOfOperation": ["Monday", "Wednesday", "Friday"],
        "isActive": true
      }
    ]
  }
}
```

---

### 3.5 View Active Trips (Live Tracking)

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/passenger/trips/active` |
| **Access** | 🔒 Passenger |
| **Purpose** | List all currently active (in-progress) trips that can be tracked live. |

**Query Parameters (all optional):**

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `routeId` | string | Show active trips on a specific route |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "count": 2,
  "data": {
    "trips": [
      {
        "id": "trip_042",
        "routeName": "Delhi - Jaipur Express",
        "busNumber": "RJ-14-PA-1234",
        "operatorName": "StarLine Travels",
        "status": "in_progress",
        "startedAt": "2026-11-14T06:00:00.000Z",
        "currentLocation": {
          "latitude": 27.5530,
          "longitude": 76.6346,
          "speed": 62,
          "lastUpdated": "2026-11-14T08:45:12.000Z"
        },
        "nextStop": "Neemrana",
        "estimatedArrival": "2026-11-14T09:15:00.000Z"
      }
    ]
  }
}
```

---

### 3.6 Get Live Location of a Trip

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/passenger/trips/:tripId/location` |
| **Access** | 🔒 Passenger |
| **Purpose** | Get the most recent GPS location for a specific active trip. Used for the live tracking map. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "data": {
    "tripId": "trip_042",
    "location": {
      "latitude": 27.5530,
      "longitude": 76.6346,
      "speed": 62,
      "heading": 225,
      "lastUpdated": "2026-11-14T08:45:12.000Z"
    },
    "tripStatus": "in_progress",
    "nextStop": {
      "name": "Neemrana",
      "estimatedArrival": "2026-11-14T09:15:00.000Z"
    }
  }
}
```

**Error Responses:**
- `404` — Trip not found or not currently active.

---

## 4. Staff Endpoints

Staff members (Drivers and Conductors) use these endpoints to manage their
operator's resources. **All staff endpoints enforce operator scoping** — a staff
member can only access data belonging to their own operator.

### 4.1 Get Staff Dashboard Summary

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/staff/dashboard` |
| **Access** | 🔒 Staff |
| **Purpose** | Retrieve summary statistics for the staff member's operator: total buses, active routes, active trips, today's scheduled departures. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "data": {
    "operatorName": "StarLine Travels",
    "totalBuses": 12,
    "activeBuses": 10,
    "totalRoutes": 5,
    "activeTrips": 3,
    "todayScheduledDepartures": 8
  }
}
```

---

### 4.2 Get Own Operator Profile

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/staff/operator` |
| **Access** | 🔒 Staff |
| **Purpose** | View the operator profile that the staff member belongs to. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "data": {
    "operator": {
      "id": "op_001",
      "name": "StarLine Travels",
      "contactEmail": "info@starlinetravels.com",
      "contactPhone": "1800-123-4567",
      "registrationNumber": "DL-TRANS-2024-001",
      "status": "approved",
      "totalBuses": 12,
      "totalStaff": 8,
      "createdAt": "2026-01-15T09:00:00.000Z"
    }
  }
}
```

---

## 5. Operator Endpoints

Operators represent bus companies. These endpoints manage operator records at
the system level.

### 5.1 List All Operators

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/operators` |
| **Access** | 🔒 Admin |
| **Purpose** | List all registered operators with their approval status. |

**Query Parameters (all optional):**

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `status` | string | Filter by `"pending"`, `"approved"`, or `"rejected"` |
| `page` | number | Page number (default: 1) |
| `limit` | number | Results per page (default: 20) |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "count": 5,
  "data": {
    "operators": [
      {
        "id": "op_001",
        "name": "StarLine Travels",
        "contactEmail": "info@starlinetravels.com",
        "status": "approved",
        "totalBuses": 12,
        "createdAt": "2026-01-15T09:00:00.000Z"
      }
    ]
  }
}
```

---

### 5.2 Get Operator Details

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/operators/:operatorId` |
| **Access** | 🔒 Admin |
| **Purpose** | View full details of a specific operator including staff count and buses. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "data": {
    "operator": {
      "id": "op_001",
      "name": "StarLine Travels",
      "contactEmail": "info@starlinetravels.com",
      "contactPhone": "1800-123-4567",
      "registrationNumber": "DL-TRANS-2024-001",
      "address": "45-B, Ring Road, New Delhi",
      "status": "approved",
      "totalBuses": 12,
      "totalStaff": 8,
      "totalRoutes": 5,
      "createdAt": "2026-01-15T09:00:00.000Z",
      "approvedAt": "2026-01-20T14:00:00.000Z"
    }
  }
}
```

---

### 5.3 Create a New Operator

| Field | Value |
| :--- | :--- |
| **Method** | `POST` |
| **Endpoint** | `/api/operators` |
| **Access** | 🔒 Admin |
| **Purpose** | Register a new bus operator in the system. Newly created operators have `"pending"` status until approved. |

**Request Body:**

```json
{
  "name": "QuickBus Services",
  "contactEmail": "admin@quickbus.in",
  "contactPhone": "1800-555-0199",
  "registrationNumber": "MH-TRANS-2026-042",
  "address": "12, Station Road, Mumbai"
}
```

**Success Response (201 Created):**

```json
{
  "status": "success",
  "message": "Operator registered successfully. Pending approval.",
  "data": {
    "operator": {
      "id": "op_002",
      "name": "QuickBus Services",
      "status": "pending",
      "operatorCode": "QUICKBUS-2026"
    }
  }
}
```

---

### 5.4 Update Operator Status (Approve / Reject)

| Field | Value |
| :--- | :--- |
| **Method** | `PATCH` |
| **Endpoint** | `/api/operators/:operatorId/status` |
| **Access** | 🔒 Admin |
| **Purpose** | Approve or reject a pending operator. Only approved operators' buses are visible to passengers. |

**Request Body:**

```json
{
  "status": "approved"
}
```

Allowed values for `status`: `"approved"`, `"rejected"`, `"suspended"`.

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Operator status updated to approved"
}
```

---

### 5.5 Update Operator Details

| Field | Value |
| :--- | :--- |
| **Method** | `PUT` |
| **Endpoint** | `/api/operators/:operatorId` |
| **Access** | 🔒 Admin |
| **Purpose** | Update an operator's contact information or address. |

**Request Body:**

```json
{
  "contactEmail": "newemail@starlinetravels.com",
  "contactPhone": "1800-999-8888",
  "address": "New Office, Ring Road, New Delhi"
}
```

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Operator details updated successfully"
}
```

---

### 5.6 Delete an Operator

| Field | Value |
| :--- | :--- |
| **Method** | `DELETE` |
| **Endpoint** | `/api/operators/:operatorId` |
| **Access** | 🔒 Admin |
| **Purpose** | Remove an operator and all associated buses, routes, schedules, and staff from the system. This is a destructive operation. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Operator and all associated data deleted successfully"
}
```

**Error Responses:**
- `400` — Operator has active trips in progress. End all trips before deleting.

---

## 6. Bus Endpoints

Buses are vehicles owned by operators. Staff manage their own operator's buses;
passengers view all approved buses.

### 6.1 List Buses (Staff — Own Operator Only)

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/buses` |
| **Access** | 🔒 Staff |
| **Purpose** | List all buses belonging to the staff member's operator. |

**Query Parameters (all optional):**

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `isActive` | boolean | Filter by active status |
| `busType` | string | Filter by bus type |
| `page` | number | Page number (default: 1) |
| `limit` | number | Results per page (default: 20) |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "count": 12,
  "data": {
    "buses": [
      {
        "id": "bus_001",
        "registrationNumber": "RJ-14-PA-1234",
        "busType": "AC Sleeper",
        "manufacturer": "Volvo",
        "model": "9600",
        "totalSeats": 36,
        "manufacturingYear": 2024,
        "isActive": true,
        "createdAt": "2026-02-10T08:00:00.000Z"
      }
    ]
  }
}
```

---

### 6.2 Get Bus Details

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/buses/:busId` |
| **Access** | 🔒 Staff |
| **Purpose** | Get full details of a specific bus owned by the staff member's operator. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "data": {
    "bus": {
      "id": "bus_001",
      "registrationNumber": "RJ-14-PA-1234",
      "busType": "AC Sleeper",
      "manufacturer": "Volvo",
      "model": "9600",
      "totalSeats": 36,
      "manufacturingYear": 2024,
      "chassisNumber": "YV2RT31A4XA123456",
      "insuranceExpiry": "2027-06-30",
      "fitnessExpiry": "2027-03-15",
      "permitExpiry": "2028-01-01",
      "isActive": true,
      "operatorName": "StarLine Travels",
      "assignedRoutes": ["Delhi - Jaipur Express"],
      "createdAt": "2026-02-10T08:00:00.000Z"
    }
  }
}
```

---

### 6.3 Add a New Bus

| Field | Value |
| :--- | :--- |
| **Method** | `POST` |
| **Endpoint** | `/api/buses` |
| **Access** | 🔒 Staff |
| **Purpose** | Register a new bus under the staff member's operator. The bus is automatically linked to the staff member's operator. |

**Request Body:**

```json
{
  "registrationNumber": "RJ-14-PA-5678",
  "busType": "Non-AC Seater",
  "manufacturer": "Tata",
  "model": "Starbus Ultra",
  "totalSeats": 52,
  "manufacturingYear": 2025,
  "chassisNumber": "MAT123456789",
  "insuranceExpiry": "2027-12-31",
  "fitnessExpiry": "2027-06-30",
  "permitExpiry": "2028-06-30"
}
```

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `registrationNumber` | string | Yes | Unique vehicle registration number |
| `busType` | string | Yes | Category (e.g., `"AC Sleeper"`, `"Non-AC Seater"`, `"AC Semi-Sleeper"`) |
| `manufacturer` | string | No | Vehicle manufacturer |
| `model` | string | No | Vehicle model name |
| `totalSeats` | number | Yes | Total passenger capacity |
| `manufacturingYear` | number | No | Year of manufacture |
| `chassisNumber` | string | No | Chassis/VIN number |
| `insuranceExpiry` | string | No | Insurance expiry date (YYYY-MM-DD) |
| `fitnessExpiry` | string | No | Fitness certificate expiry (YYYY-MM-DD) |
| `permitExpiry` | string | No | Transport permit expiry (YYYY-MM-DD) |

**Success Response (201 Created):**

```json
{
  "status": "success",
  "message": "Bus registered successfully",
  "data": {
    "bus": {
      "id": "bus_013",
      "registrationNumber": "RJ-14-PA-5678",
      "busType": "Non-AC Seater",
      "operatorId": "op_001",
      "isActive": true
    }
  }
}
```

**Error Responses:**
- `400` — Missing required fields.
- `409` — Bus with this registration number already exists.

---

### 6.4 Update Bus Details

| Field | Value |
| :--- | :--- |
| **Method** | `PUT` |
| **Endpoint** | `/api/buses/:busId` |
| **Access** | 🔒 Staff |
| **Purpose** | Update details of a bus owned by the staff member's operator. |

**Request Body (partial update allowed):**

```json
{
  "totalSeats": 40,
  "insuranceExpiry": "2028-06-30",
  "isActive": false
}
```

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Bus details updated successfully"
}
```

**Error Responses:**
- `403` — Bus does not belong to the staff member's operator.
- `404` — Bus not found.

---

### 6.5 Delete a Bus

| Field | Value |
| :--- | :--- |
| **Method** | `DELETE` |
| **Endpoint** | `/api/buses/:busId` |
| **Access** | 🔒 Staff |
| **Purpose** | Remove a bus from the staff member's operator. Cannot delete if the bus is on an active trip. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Bus deleted successfully"
}
```

**Error Responses:**
- `400` — Bus is currently assigned to an active trip.
- `403` — Bus does not belong to the staff member's operator.
- `404` — Bus not found.

---

## 7. Route and Stop Endpoints

Routes define a sequence of stops that a bus travels. Stops are geographic
points where buses pick up and drop off passengers.

### 7.1 List Routes (Staff — Own Operator Only)

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/routes` |
| **Access** | 🔒 Staff |
| **Purpose** | List all routes belonging to the staff member's operator. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "count": 5,
  "data": {
    "routes": [
      {
        "id": "route_001",
        "name": "Delhi - Jaipur Express",
        "startStop": "Delhi ISBT",
        "endStop": "Jaipur Central",
        "totalStops": 4,
        "totalDistance": "280 km",
        "estimatedDuration": "5h 30m",
        "isActive": true
      }
    ]
  }
}
```

---

### 7.2 Get Route Details with All Stops

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/routes/:routeId` |
| **Access** | 🔒 Staff |
| **Purpose** | View complete route details including ordered list of all stops with coordinates. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "data": {
    "route": {
      "id": "route_001",
      "name": "Delhi - Jaipur Express",
      "totalDistance": "280 km",
      "estimatedDuration": "5h 30m",
      "isActive": true,
      "stops": [
        {
          "id": "stop_01",
          "name": "Delhi ISBT",
          "order": 1,
          "latitude": 28.6683,
          "longitude": 77.2302,
          "distanceFromPrevious": null,
          "estimatedTimeFromPrevious": null
        },
        {
          "id": "stop_02",
          "name": "Manesar",
          "order": 2,
          "latitude": 28.3519,
          "longitude": 76.9379,
          "distanceFromPrevious": "55 km",
          "estimatedTimeFromPrevious": "1h 15m"
        },
        {
          "id": "stop_03",
          "name": "Neemrana",
          "order": 3,
          "latitude": 27.9881,
          "longitude": 76.3875,
          "distanceFromPrevious": "65 km",
          "estimatedTimeFromPrevious": "1h 10m"
        },
        {
          "id": "stop_04",
          "name": "Jaipur Central",
          "order": 4,
          "latitude": 26.9124,
          "longitude": 75.7873,
          "distanceFromPrevious": "160 km",
          "estimatedTimeFromPrevious": "3h 05m"
        }
      ]
    }
  }
}
```

---

### 7.3 Create a New Route

| Field | Value |
| :--- | :--- |
| **Method** | `POST` |
| **Endpoint** | `/api/routes` |
| **Access** | 🔒 Staff |
| **Purpose** | Create a new route for the staff member's operator with an ordered list of stops. |

**Request Body:**

```json
{
  "name": "Delhi - Agra Superfast",
  "estimatedDuration": "3h 45m",
  "totalDistance": "233 km",
  "stops": [
    {
      "name": "Delhi ISBT",
      "order": 1,
      "latitude": 28.6683,
      "longitude": 77.2302
    },
    {
      "name": "Mathura Junction",
      "order": 2,
      "latitude": 27.4924,
      "longitude": 77.6737
    },
    {
      "name": "Agra Bus Stand",
      "order": 3,
      "latitude": 27.1767,
      "longitude": 78.0081
    }
  ]
}
```

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `name` | string | Yes | Descriptive route name |
| `estimatedDuration` | string | No | Total estimated travel time |
| `totalDistance` | string | No | Total route distance |
| `stops` | array | Yes | Ordered list of stops (minimum 2) |
| `stops[].name` | string | Yes | Stop display name |
| `stops[].order` | number | Yes | Position in the route sequence (1, 2, 3...) |
| `stops[].latitude` | number | No | GPS latitude (for future PostGIS queries) |
| `stops[].longitude` | number | No | GPS longitude (for future PostGIS queries) |

**Success Response (201 Created):**

```json
{
  "status": "success",
  "message": "Route created successfully",
  "data": {
    "route": {
      "id": "route_006",
      "name": "Delhi - Agra Superfast",
      "totalStops": 3,
      "operatorId": "op_001"
    }
  }
}
```

---

### 7.4 Update a Route

| Field | Value |
| :--- | :--- |
| **Method** | `PUT` |
| **Endpoint** | `/api/routes/:routeId` |
| **Access** | 🔒 Staff |
| **Purpose** | Update route name, duration, distance, or modify the stop list. |

**Request Body (partial update allowed):**

```json
{
  "name": "Delhi - Agra Express",
  "estimatedDuration": "3h 30m"
}
```

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Route updated successfully"
}
```

---

### 7.5 Delete a Route

| Field | Value |
| :--- | :--- |
| **Method** | `DELETE` |
| **Endpoint** | `/api/routes/:routeId` |
| **Access** | 🔒 Staff |
| **Purpose** | Delete a route from the staff member's operator. Cannot delete if the route has active schedules or trips. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Route deleted successfully"
}
```

**Error Responses:**
- `400` — Route has active schedules or trips.
- `403` — Route does not belong to the staff member's operator.

---

### 7.6 Add a Stop to an Existing Route

| Field | Value |
| :--- | :--- |
| **Method** | `POST` |
| **Endpoint** | `/api/routes/:routeId/stops` |
| **Access** | 🔒 Staff |
| **Purpose** | Add a new stop to an existing route at a specific position. Stops after the insertion point are re-ordered automatically. |

**Request Body:**

```json
{
  "name": "Vrindavan Bypass",
  "order": 2,
  "latitude": 27.5832,
  "longitude": 77.6998
}
```

**Success Response (201 Created):**

```json
{
  "status": "success",
  "message": "Stop added to route at position 2. Subsequent stops re-ordered."
}
```

---

### 7.7 Remove a Stop from a Route

| Field | Value |
| :--- | :--- |
| **Method** | `DELETE` |
| **Endpoint** | `/api/routes/:routeId/stops/:stopId` |
| **Access** | 🔒 Staff |
| **Purpose** | Remove a stop from a route. Remaining stops are re-ordered automatically. A route must always have at least 2 stops. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Stop removed from route. Remaining stops re-ordered."
}
```

**Error Responses:**
- `400` — Cannot remove stop; route must have at least 2 stops.

---

## 8. Schedule Endpoints

Schedules link a bus to a route with specific departure and arrival times and
days of operation.

### 8.1 List Schedules (Staff — Own Operator Only)

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/schedules` |
| **Access** | 🔒 Staff |
| **Purpose** | List all schedules for the staff member's operator. |

**Query Parameters (all optional):**

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `routeId` | string | Filter by route |
| `busId` | string | Filter by bus |
| `isActive` | boolean | Filter active/inactive schedules |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "count": 8,
  "data": {
    "schedules": [
      {
        "id": "sched_001",
        "routeId": "route_001",
        "routeName": "Delhi - Jaipur Express",
        "busId": "bus_001",
        "busNumber": "RJ-14-PA-1234",
        "departureTime": "06:00",
        "arrivalTime": "11:30",
        "daysOfOperation": ["Monday", "Wednesday", "Friday"],
        "isActive": true
      }
    ]
  }
}
```

---

### 8.2 Get Schedule Details

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/schedules/:scheduleId` |
| **Access** | 🔒 Staff |
| **Purpose** | Get full details of a specific schedule including route, bus, and timing information. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "data": {
    "schedule": {
      "id": "sched_001",
      "route": {
        "id": "route_001",
        "name": "Delhi - Jaipur Express",
        "stops": ["Delhi ISBT", "Manesar", "Neemrana", "Jaipur Central"]
      },
      "bus": {
        "id": "bus_001",
        "registrationNumber": "RJ-14-PA-1234",
        "busType": "AC Sleeper",
        "totalSeats": 36
      },
      "departureTime": "06:00",
      "arrivalTime": "11:30",
      "daysOfOperation": ["Monday", "Wednesday", "Friday"],
      "isActive": true,
      "createdAt": "2026-03-01T10:00:00.000Z"
    }
  }
}
```

---

### 8.3 Create a New Schedule

| Field | Value |
| :--- | :--- |
| **Method** | `POST` |
| **Endpoint** | `/api/schedules` |
| **Access** | 🔒 Staff |
| **Purpose** | Create a new schedule linking a bus to a route with specific timings. Both the bus and route must belong to the staff member's operator. |

**Request Body:**

```json
{
  "routeId": "route_001",
  "busId": "bus_001",
  "departureTime": "14:00",
  "arrivalTime": "19:30",
  "daysOfOperation": ["Tuesday", "Thursday", "Saturday"]
}
```

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `routeId` | string | Yes | Route to assign |
| `busId` | string | Yes | Bus to assign (must belong to same operator) |
| `departureTime` | string | Yes | Departure time in HH:MM (24-hour format) |
| `arrivalTime` | string | Yes | Expected arrival time in HH:MM |
| `daysOfOperation` | array | Yes | Days when this schedule runs |

**Success Response (201 Created):**

```json
{
  "status": "success",
  "message": "Schedule created successfully",
  "data": {
    "schedule": {
      "id": "sched_009",
      "routeName": "Delhi - Jaipur Express",
      "busNumber": "RJ-14-PA-1234",
      "departureTime": "14:00",
      "arrivalTime": "19:30"
    }
  }
}
```

**Error Responses:**
- `400` — Missing required fields or invalid time format.
- `403` — Bus or route does not belong to the staff member's operator.
- `409` — Bus already has a schedule that overlaps with the requested time.

---

### 8.4 Update a Schedule

| Field | Value |
| :--- | :--- |
| **Method** | `PUT` |
| **Endpoint** | `/api/schedules/:scheduleId` |
| **Access** | 🔒 Staff |
| **Purpose** | Update timing, days, or bus/route assignment for a schedule. |

**Request Body (partial update allowed):**

```json
{
  "departureTime": "15:00",
  "arrivalTime": "20:30",
  "isActive": false
}
```

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Schedule updated successfully"
}
```

---

### 8.5 Delete a Schedule

| Field | Value |
| :--- | :--- |
| **Method** | `DELETE` |
| **Endpoint** | `/api/schedules/:scheduleId` |
| **Access** | 🔒 Staff |
| **Purpose** | Remove a schedule. Cannot delete if the schedule has an active trip currently in progress. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Schedule deleted successfully"
}
```

---

## 9. Trip Endpoints

Trips represent a single real-world journey — a bus following a route on a
specific day. Trips are started and ended by staff members and tracked live by
passengers.

### 9.1 List Trips (Staff — Own Operator Only)

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/trips` |
| **Access** | 🔒 Staff |
| **Purpose** | List trips for the staff member's operator. Supports filtering by status and date. |

**Query Parameters (all optional):**

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `status` | string | Filter by `"scheduled"`, `"in_progress"`, `"completed"`, `"cancelled"` |
| `date` | string | Filter by date (YYYY-MM-DD) |
| `busId` | string | Filter by bus |
| `routeId` | string | Filter by route |
| `page` | number | Page number (default: 1) |
| `limit` | number | Results per page (default: 20) |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "count": 3,
  "data": {
    "trips": [
      {
        "id": "trip_042",
        "scheduleId": "sched_001",
        "routeName": "Delhi - Jaipur Express",
        "busNumber": "RJ-14-PA-1234",
        "status": "in_progress",
        "date": "2026-11-14",
        "departureTime": "06:00",
        "actualDeparture": "2026-11-14T06:05:00.000Z",
        "staffName": "Amit Kumar"
      }
    ]
  }
}
```

---

### 9.2 Get Trip Details

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/trips/:tripId` |
| **Access** | 🔒 Staff |
| **Purpose** | View full trip details including current location, route progress, and timing. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "data": {
    "trip": {
      "id": "trip_042",
      "schedule": {
        "id": "sched_001",
        "departureTime": "06:00",
        "arrivalTime": "11:30"
      },
      "route": {
        "id": "route_001",
        "name": "Delhi - Jaipur Express",
        "totalStops": 4
      },
      "bus": {
        "id": "bus_001",
        "registrationNumber": "RJ-14-PA-1234",
        "busType": "AC Sleeper"
      },
      "staff": {
        "id": "usr_staff01",
        "name": "Amit Kumar",
        "role": "staff"
      },
      "status": "in_progress",
      "date": "2026-11-14",
      "actualDeparture": "2026-11-14T06:05:00.000Z",
      "actualArrival": null,
      "currentLocation": {
        "latitude": 27.5530,
        "longitude": 76.6346,
        "speed": 62,
        "lastUpdated": "2026-11-14T08:45:12.000Z"
      },
      "lastPassedStop": "Manesar",
      "nextStop": "Neemrana"
    }
  }
}
```

---

### 9.3 Start a Trip

| Field | Value |
| :--- | :--- |
| **Method** | `POST` |
| **Endpoint** | `/api/trips` |
| **Access** | 🔒 Staff |
| **Purpose** | Start a new trip based on a schedule. The trip begins GPS tracking and becomes visible to passengers. |

**Request Body:**

```json
{
  "scheduleId": "sched_001",
  "date": "2026-11-14"
}
```

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `scheduleId` | string | Yes | The schedule this trip follows |
| `date` | string | Yes | The date of this trip (YYYY-MM-DD) |

**Success Response (201 Created):**

```json
{
  "status": "success",
  "message": "Trip started successfully. GPS tracking is now active.",
  "data": {
    "trip": {
      "id": "trip_043",
      "status": "in_progress",
      "routeName": "Delhi - Jaipur Express",
      "busNumber": "RJ-14-PA-1234",
      "startedAt": "2026-11-14T14:02:00.000Z"
    }
  }
}
```

**Error Responses:**
- `400` — Schedule not found or does not run on this day.
- `403` — Schedule does not belong to the staff member's operator.
- `409` — A trip for this schedule on this date already exists.

---

### 9.4 End a Trip

| Field | Value |
| :--- | :--- |
| **Method** | `PATCH` |
| **Endpoint** | `/api/trips/:tripId/end` |
| **Access** | 🔒 Staff |
| **Purpose** | Mark a trip as completed. Stops GPS tracking and notifies passengers. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Trip completed successfully",
  "data": {
    "trip": {
      "id": "trip_042",
      "status": "completed",
      "actualDeparture": "2026-11-14T06:05:00.000Z",
      "actualArrival": "2026-11-14T11:35:00.000Z",
      "totalDuration": "5h 30m"
    }
  }
}
```

---

### 9.5 Cancel a Trip

| Field | Value |
| :--- | :--- |
| **Method** | `PATCH` |
| **Endpoint** | `/api/trips/:tripId/cancel` |
| **Access** | 🔒 Staff |
| **Purpose** | Cancel a scheduled or in-progress trip. Notifies passengers if the trip was in progress. |

**Request Body:**

```json
{
  "reason": "Vehicle breakdown at Manesar"
}
```

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Trip cancelled. Passengers have been notified.",
  "data": {
    "trip": {
      "id": "trip_042",
      "status": "cancelled",
      "cancellationReason": "Vehicle breakdown at Manesar"
    }
  }
}
```

---

## 10. GPS Tracking Endpoints

These endpoints handle real-time location data from staff devices and serve
location queries from passengers. In the future, live streaming will use
Socket.IO, but these REST endpoints remain available for polling and history.

### 10.1 Send GPS Ping (Staff)

| Field | Value |
| :--- | :--- |
| **Method** | `POST` |
| **Endpoint** | `/api/tracking/ping` |
| **Access** | 🔒 Staff |
| **Purpose** | Send the current GPS coordinates from the staff member's device. The server stores the location and broadcasts it to passengers watching this trip via Socket.IO. |

**Request Body:**

```json
{
  "tripId": "trip_042",
  "latitude": 27.5530,
  "longitude": 76.6346,
  "speed": 62,
  "heading": 225,
  "accuracy": 10,
  "timestamp": "2026-11-14T08:45:12.000Z"
}
```

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `tripId` | string | Yes | The active trip this ping belongs to |
| `latitude` | number | Yes | Current latitude (-90 to 90) |
| `longitude` | number | Yes | Current longitude (-180 to 180) |
| `speed` | number | No | Speed in km/h |
| `heading` | number | No | Direction in degrees (0–360, 0 = North) |
| `accuracy` | number | No | GPS accuracy in meters |
| `timestamp` | string | No | Client-side timestamp (ISO 8601) |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Location updated"
}
```

**Error Responses:**
- `400` — Missing tripId, latitude, or longitude.
- `403` — Staff member is not assigned to this trip.
- `404` — Trip not found or not active.

---

### 10.2 Get Location History for a Trip

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/tracking/history/:tripId` |
| **Access** | 🔒 Staff |
| **Purpose** | Retrieve the complete GPS location history for a trip. Useful for reviewing completed trips, generating route reports, or debugging GPS issues. |

**Query Parameters (all optional):**

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `from` | string | Start time filter (ISO 8601) |
| `to` | string | End time filter (ISO 8601) |
| `limit` | number | Maximum points to return (default: 500) |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "count": 150,
  "data": {
    "tripId": "trip_042",
    "routeName": "Delhi - Jaipur Express",
    "points": [
      {
        "latitude": 28.6683,
        "longitude": 77.2302,
        "speed": 0,
        "heading": 0,
        "timestamp": "2026-11-14T06:05:00.000Z"
      },
      {
        "latitude": 28.5100,
        "longitude": 77.0500,
        "speed": 45,
        "heading": 225,
        "timestamp": "2026-11-14T06:20:00.000Z"
      }
    ]
  }
}
```

---

### 10.3 Get Nearest Active Buses (Passenger)

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/tracking/nearby` |
| **Access** | 🔒 Passenger |
| **Purpose** | Find active (in-progress) buses near a specific location. Uses PostGIS proximity queries (future). |

**Query Parameters:**

| Parameter | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `latitude` | number | Yes | User's current latitude |
| `longitude` | number | Yes | User's current longitude |
| `radius` | number | No | Search radius in kilometers (default: 10) |

**Example Request:**

```
GET /api/tracking/nearby?latitude=28.6139&longitude=77.2090&radius=5
```

**Success Response (200 OK):**

```json
{
  "status": "success",
  "count": 2,
  "data": {
    "nearbyBuses": [
      {
        "tripId": "trip_042",
        "routeName": "Delhi - Jaipur Express",
        "busNumber": "RJ-14-PA-1234",
        "operatorName": "StarLine Travels",
        "distance": "1.2 km",
        "location": {
          "latitude": 28.6250,
          "longitude": 77.2150,
          "speed": 25,
          "lastUpdated": "2026-11-14T08:45:12.000Z"
        },
        "nextStop": "Manesar"
      }
    ]
  }
}
```

---

## 11. Notification and Report Endpoints

These endpoints manage system notifications sent to passengers and operational
reports generated for staff and operators.

### 11.1 Get Notifications (Passenger)

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/notifications` |
| **Access** | 🔒 Passenger |
| **Purpose** | Retrieve notifications for the logged-in passenger, such as trip delays, cancellations, or service announcements. |

**Query Parameters (all optional):**

| Parameter | Type | Description |
| :--- | :--- | :--- |
| `isRead` | boolean | Filter by read/unread |
| `type` | string | Filter by `"delay"`, `"cancellation"`, `"announcement"`, `"trip_update"` |
| `page` | number | Page number (default: 1) |
| `limit` | number | Results per page (default: 20) |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "count": 3,
  "unreadCount": 2,
  "data": {
    "notifications": [
      {
        "id": "notif_001",
        "type": "delay",
        "title": "Trip Delayed – Delhi to Jaipur",
        "message": "Trip #042 on the Delhi - Jaipur Express route is running 25 minutes behind schedule due to traffic at Manesar.",
        "tripId": "trip_042",
        "isRead": false,
        "createdAt": "2026-11-14T08:30:00.000Z"
      },
      {
        "id": "notif_002",
        "type": "cancellation",
        "title": "Trip Cancelled – Agra Express",
        "message": "The 14:00 Agra Express trip scheduled for today has been cancelled due to vehicle maintenance.",
        "tripId": "trip_043",
        "isRead": false,
        "createdAt": "2026-11-14T12:00:00.000Z"
      }
    ]
  }
}
```

---

### 11.2 Mark Notification as Read

| Field | Value |
| :--- | :--- |
| **Method** | `PATCH` |
| **Endpoint** | `/api/notifications/:notificationId/read` |
| **Access** | 🔒 Passenger |
| **Purpose** | Mark a single notification as read. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "Notification marked as read"
}
```

---

### 11.3 Mark All Notifications as Read

| Field | Value |
| :--- | :--- |
| **Method** | `PATCH` |
| **Endpoint** | `/api/notifications/read-all` |
| **Access** | 🔒 Passenger |
| **Purpose** | Mark all unread notifications for the logged-in passenger as read. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "message": "All notifications marked as read"
}
```

---

### 11.4 Send Notification (Staff — System Event)

| Field | Value |
| :--- | :--- |
| **Method** | `POST` |
| **Endpoint** | `/api/notifications/broadcast` |
| **Access** | 🔒 Staff |
| **Purpose** | Broadcast a notification to all passengers currently tracking a specific trip. Used for delay alerts, cancellations, or announcements. |

**Request Body:**

```json
{
  "tripId": "trip_042",
  "type": "delay",
  "title": "Trip Delayed – Delhi to Jaipur",
  "message": "Trip #042 is running 25 minutes behind schedule due to traffic at Manesar. Estimated new arrival: 11:55 AM."
}
```

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `tripId` | string | Yes | The trip this notification relates to |
| `type` | string | Yes | `"delay"`, `"cancellation"`, `"announcement"`, `"trip_update"` |
| `title` | string | Yes | Short notification title |
| `message` | string | Yes | Detailed notification message |

**Success Response (201 Created):**

```json
{
  "status": "success",
  "message": "Notification broadcast to 42 passengers"
}
```

---

### 11.5 Get Trip Report (Staff)

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/reports/trip/:tripId` |
| **Access** | 🔒 Staff |
| **Purpose** | Generate a summary report for a completed trip including timing accuracy, distance covered, and stops visited. |

**Success Response (200 OK):**

```json
{
  "status": "success",
  "data": {
    "report": {
      "tripId": "trip_042",
      "routeName": "Delhi - Jaipur Express",
      "busNumber": "RJ-14-PA-1234",
      "staffName": "Amit Kumar",
      "date": "2026-11-14",
      "scheduledDeparture": "06:00",
      "actualDeparture": "06:05",
      "scheduledArrival": "11:30",
      "actualArrival": "11:35",
      "delayMinutes": 5,
      "totalDistanceCovered": "278.5 km",
      "averageSpeed": "50.6 km/h",
      "totalGpsPings": 150,
      "stopsVisited": 4,
      "status": "completed"
    }
  }
}
```

---

### 11.6 Get Operator Summary Report (Staff)

| Field | Value |
| :--- | :--- |
| **Method** | `GET` |
| **Endpoint** | `/api/reports/operator/summary` |
| **Access** | 🔒 Staff |
| **Purpose** | Generate a summary report for the staff member's operator covering a date range: total trips, on-time performance, cancellations, and fleet utilization. |

**Query Parameters:**

| Parameter | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `from` | string | Yes | Start date (YYYY-MM-DD) |
| `to` | string | Yes | End date (YYYY-MM-DD) |

**Example Request:**

```
GET /api/reports/operator/summary?from=2026-11-01&to=2026-11-14
```

**Success Response (200 OK):**

```json
{
  "status": "success",
  "data": {
    "report": {
      "operatorName": "StarLine Travels",
      "period": {
        "from": "2026-11-01",
        "to": "2026-11-14"
      },
      "totalTrips": 42,
      "completedTrips": 38,
      "cancelledTrips": 2,
      "inProgressTrips": 2,
      "onTimePercentage": 85.7,
      "averageDelayMinutes": 8,
      "totalDistanceCovered": "11,760 km",
      "busesUsed": 10,
      "totalBusesInFleet": 12,
      "fleetUtilizationPercentage": 83.3
    }
  }
}
```

---

## Quick Reference: All Endpoints Summary

| # | Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| | | **Authentication** | | |
| 2.1 | POST | `/api/auth/register` | Public | Register new user |
| 2.2 | POST | `/api/auth/login` | Public | Login |
| 2.3 | GET | `/api/auth/profile` | Auth | Get own profile |
| 2.4 | PUT | `/api/auth/profile` | Auth | Update own profile |
| 2.5 | PUT | `/api/auth/change-password` | Auth | Change password |
| 2.6 | POST | `/api/auth/logout` | Auth | Logout |
| | | **Passenger** | | |
| 3.1 | GET | `/api/passenger/routes/search` | Passenger | Search routes |
| 3.2 | GET | `/api/passenger/routes/:routeId` | Passenger | View route details |
| 3.3 | GET | `/api/passenger/buses` | Passenger | View approved buses |
| 3.4 | GET | `/api/passenger/schedules` | Passenger | View schedules |
| 3.5 | GET | `/api/passenger/trips/active` | Passenger | View active trips |
| 3.6 | GET | `/api/passenger/trips/:tripId/location` | Passenger | Get live location |
| | | **Staff** | | |
| 4.1 | GET | `/api/staff/dashboard` | Staff | Dashboard summary |
| 4.2 | GET | `/api/staff/operator` | Staff | View own operator |
| | | **Operators** | | |
| 5.1 | GET | `/api/operators` | Admin | List operators |
| 5.2 | GET | `/api/operators/:operatorId` | Admin | Operator details |
| 5.3 | POST | `/api/operators` | Admin | Create operator |
| 5.4 | PATCH | `/api/operators/:operatorId/status` | Admin | Approve/reject |
| 5.5 | PUT | `/api/operators/:operatorId` | Admin | Update operator |
| 5.6 | DELETE | `/api/operators/:operatorId` | Admin | Delete operator |
| | | **Buses** | | |
| 6.1 | GET | `/api/buses` | Staff | List own buses |
| 6.2 | GET | `/api/buses/:busId` | Staff | Bus details |
| 6.3 | POST | `/api/buses` | Staff | Add bus |
| 6.4 | PUT | `/api/buses/:busId` | Staff | Update bus |
| 6.5 | DELETE | `/api/buses/:busId` | Staff | Delete bus |
| | | **Routes & Stops** | | |
| 7.1 | GET | `/api/routes` | Staff | List own routes |
| 7.2 | GET | `/api/routes/:routeId` | Staff | Route with stops |
| 7.3 | POST | `/api/routes` | Staff | Create route |
| 7.4 | PUT | `/api/routes/:routeId` | Staff | Update route |
| 7.5 | DELETE | `/api/routes/:routeId` | Staff | Delete route |
| 7.6 | POST | `/api/routes/:routeId/stops` | Staff | Add stop |
| 7.7 | DELETE | `/api/routes/:routeId/stops/:stopId` | Staff | Remove stop |
| | | **Schedules** | | |
| 8.1 | GET | `/api/schedules` | Staff | List schedules |
| 8.2 | GET | `/api/schedules/:scheduleId` | Staff | Schedule details |
| 8.3 | POST | `/api/schedules` | Staff | Create schedule |
| 8.4 | PUT | `/api/schedules/:scheduleId` | Staff | Update schedule |
| 8.5 | DELETE | `/api/schedules/:scheduleId` | Staff | Delete schedule |
| | | **Trips** | | |
| 9.1 | GET | `/api/trips` | Staff | List trips |
| 9.2 | GET | `/api/trips/:tripId` | Staff | Trip details |
| 9.3 | POST | `/api/trips` | Staff | Start trip |
| 9.4 | PATCH | `/api/trips/:tripId/end` | Staff | End trip |
| 9.5 | PATCH | `/api/trips/:tripId/cancel` | Staff | Cancel trip |
| | | **GPS Tracking** | | |
| 10.1 | POST | `/api/tracking/ping` | Staff | Send GPS ping |
| 10.2 | GET | `/api/tracking/history/:tripId` | Staff | Location history |
| 10.3 | GET | `/api/tracking/nearby` | Passenger | Nearby buses |
| | | **Notifications & Reports** | | |
| 11.1 | GET | `/api/notifications` | Passenger | Get notifications |
| 11.2 | PATCH | `/api/notifications/:id/read` | Passenger | Mark as read |
| 11.3 | PATCH | `/api/notifications/read-all` | Passenger | Mark all read |
| 11.4 | POST | `/api/notifications/broadcast` | Staff | Broadcast alert |
| 11.5 | GET | `/api/reports/trip/:tripId` | Staff | Trip report |
| 11.6 | GET | `/api/reports/operator/summary` | Staff | Operator report |

**Total: 39 planned endpoints**
