# BusConnect – System Architecture Documentation

This document provides a comprehensive, beginner-friendly explanation of how the
BusConnect system is designed, how its parts communicate, and how data flows
between the user's browser and the server.

---

## Table of Contents

1. [High-Level System Overview](#1-high-level-system-overview)
2. [Frontend Architecture](#2-frontend-architecture)
3. [Backend Architecture](#3-backend-architecture)
4. [How Frontend Communicates with Backend](#4-how-frontend-communicates-with-backend)
5. [API Request and Response Flow](#5-api-request-and-response-flow)
6. [User Roles and Panel Access](#6-user-roles-and-panel-access)
7. [Future Real-Time Communication Flow](#7-future-real-time-communication-flow)
8. [Key Design Decisions](#8-key-design-decisions)

---

## 1. High-Level System Overview

BusConnect follows a **decoupled client-server architecture**. The frontend
(what the user sees) and the backend (the server that stores and serves data)
are two entirely separate applications that communicate over HTTP.

```
┌──────────────────────────────────────────────────────────────────────┐
│                          USER'S BROWSER                             │
│                                                                     │
│   ┌─────────────────────────────────────────────────────────────┐   │
│   │              FRONTEND  (Next.js + Tailwind CSS)             │   │
│   │                                                             │   │
│   │   Passenger Panel          │       Staff Panel              │   │
│   │   ─────────────            │       ───────────              │   │
│   │   • View routes            │       • Manage own buses       │   │
│   │   • View schedules         │       • Manage routes/stops    │   │
│   │   • Track buses live       │       • Manage schedules       │   │
│   │   • Search & filter        │       • Start/end trips        │   │
│   │                            │       • Send GPS pings         │   │
│   └────────────────────────────┼────────────────────────────────┘   │
│                                │                                    │
│                       HTTP Requests (REST API)                      │
│                       & WebSocket (future)                          │
└────────────────────────────────┼────────────────────────────────────┘
                                 │
                                 ▼
┌──────────────────────────────────────────────────────────────────────┐
│                     BACKEND  (Node.js + Express.js)                 │
│                                                                     │
│   ┌──────────┐  ┌──────────────┐  ┌───────────┐  ┌─────────────┐   │
│   │  Routes   │→│  Controllers  │→│  Services  │→│   Models     │   │
│   │ (URLs)    │  │ (Handlers)   │  │ (Logic)   │  │ (Database)  │   │
│   └──────────┘  └──────────────┘  └───────────┘  └──────┬──────┘   │
│                                                         │          │
│   ┌──────────────────┐   ┌──────────────────────────┐   │          │
│   │   Middleware      │   │    Socket.IO (future)    │   │          │
│   │  • Auth check     │   │    • Live GPS broadcast  │   │          │
│   │  • Error handler  │   │    • Trip event updates  │   │          │
│   │  • Request logger │   └──────────────────────────┘   │          │
│   └──────────────────┘                                   │          │
└──────────────────────────────────────────────────────────┼──────────┘
                                                           │
                                                           ▼
                                                ┌──────────────────┐
                                                │   PostgreSQL     │
                                                │   + PostGIS      │
                                                │   (Database)     │
                                                └──────────────────┘
```

**Why this design?**

- The frontend can be deployed to any static hosting provider or CDN (Vercel,
  Netlify, AWS Amplify) independent of the backend.
- The backend can scale horizontally — multiple server instances behind a load
  balancer — without affecting the frontend.
- The same backend API can later power a mobile application without any
  server-side changes.

---

## 2. Frontend Architecture

The frontend is a **Next.js** application using the **App Router** pattern
introduced in Next.js 13+ (our project uses Next.js 16). It is styled entirely
with **Tailwind CSS**.

### 2.1 App Router Directory Structure

Next.js App Router uses the filesystem to define pages. Every folder inside
`src/app/` with a `page.tsx` file automatically becomes a URL route.

```
frontend/
└── src/
    └── app/
        ├── globals.css          # Tailwind CSS imports and base styles
        ├── layout.tsx           # Root HTML shell (wraps every page)
        ├── page.tsx             # Home page  →  URL: /
        │
        ├── login/
        │   └── page.tsx         # Login page  →  URL: /login         (future)
        ├── register/
        │   └── page.tsx         # Register    →  URL: /register      (future)
        │
        ├── passenger/
        │   ├── layout.tsx       # Passenger panel layout              (future)
        │   ├── page.tsx         # Dashboard   →  URL: /passenger     (future)
        │   ├── routes/
        │   │   └── page.tsx     # Route list  →  URL: /passenger/routes
        │   ├── schedules/
        │   │   └── page.tsx     # Schedules   →  URL: /passenger/schedules
        │   └── tracking/
        │       └── page.tsx     # Live map    →  URL: /passenger/tracking
        │
        └── staff/
            ├── layout.tsx       # Staff panel layout                  (future)
            ├── page.tsx         # Dashboard   →  URL: /staff         (future)
            ├── buses/
            │   └── page.tsx     # Bus list    →  URL: /staff/buses
            ├── routes/
            │   └── page.tsx     # Routes      →  URL: /staff/routes
            ├── schedules/
            │   └── page.tsx     # Schedules   →  URL: /staff/schedules
            └── trips/
                └── page.tsx     # Trips       →  URL: /staff/trips
```

### 2.2 Key Frontend Concepts

| Concept | Purpose |
| :--- | :--- |
| **Pages** (`page.tsx`) | Each file defines a visible page mapped to a URL route. |
| **Layouts** (`layout.tsx`) | Shared UI wrappers (navigation bars, sidebars) that persist across child pages. |
| **Components** | Reusable UI building blocks (buttons, cards, tables, modals) stored in `src/components/`. |
| **API calls** | The frontend uses `fetch()` to call the backend's REST endpoints and display the results. |
| **Client vs Server Components** | Files marked `'use client'` run in the browser (interactive). Unmarked files render on the server (faster initial load). |

### 2.3 Styling with Tailwind CSS

Tailwind CSS is a utility-first CSS framework. Instead of writing separate CSS
files, styles are written directly in the HTML/JSX using utility class names.

```jsx
// Example: A blue button styled entirely with Tailwind classes
<button className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">
  Search Routes
</button>
```

Benefits for BusConnect:
- No CSS file sprawl as the project grows.
- Consistent responsive design across Passenger and Staff panels.
- Dark mode support can be toggled with a single `dark:` prefix.

---

## 3. Backend Architecture

The backend is a **Node.js** server built with **Express.js** and written in
**TypeScript**. It follows a layered architecture where each layer has a single,
clear responsibility.

### 3.1 Layer Breakdown

```
Incoming HTTP Request
        │
        ▼
┌─────────────────┐
│   Middleware     │   Runs BEFORE the request reaches a route.
│                  │   • Helmet (security headers)
│                  │   • CORS (allow frontend origin)
│                  │   • Morgan (request logging)
│                  │   • express.json() (parse body)
│                  │   • Auth middleware (verify JWT, future)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│    Routes        │   Maps a URL path + HTTP method to a controller.
│                  │   Example: GET /api/health → healthController
│                  │   Organized into files by feature domain.
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│   Controllers    │   Receives the request and response objects.
│                  │   Validates input, calls the appropriate service,
│                  │   and sends back a JSON response.
│                  │   Contains NO business logic or database queries.
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│    Services      │   Contains ALL business logic and rules.
│    (future)      │   Example: "Can this staff member edit this bus?"
│                  │   Calls the model layer for database operations.
│                  │   Completely independent of HTTP — can be tested
│                  │   without starting a web server.
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│    Models        │   Defines database table structures and runs
│    (future)      │   queries against PostgreSQL.
│                  │   Example: Bus.findAll(), Route.create()
└─────────────────┘
```

### 3.2 Backend Directory Structure (Planned)

```
backend/
└── src/
    ├── config/
    │   └── env.ts               # Environment variable loader
    │
    ├── middleware/
    │   ├── errorHandler.ts      # Centralized JSON error responses
    │   ├── notFound.ts          # 404 handler for undefined routes
    │   └── auth.ts              # JWT verification middleware (future)
    │
    ├── routes/
    │   ├── index.ts             # Central route aggregator (/api)
    │   ├── health.routes.ts     # GET /api/health
    │   ├── auth.routes.ts       # /api/auth/*           (future)
    │   ├── bus.routes.ts        # /api/buses/*           (future)
    │   ├── route.routes.ts      # /api/routes/*          (future)
    │   ├── schedule.routes.ts   # /api/schedules/*       (future)
    │   ├── trip.routes.ts       # /api/trips/*           (future)
    │   └── tracking.routes.ts   # /api/tracking/*        (future)
    │
    ├── controllers/
    │   ├── health.controller.ts
    │   ├── auth.controller.ts                            (future)
    │   ├── bus.controller.ts                             (future)
    │   ├── route.controller.ts                           (future)
    │   ├── schedule.controller.ts                        (future)
    │   ├── trip.controller.ts                            (future)
    │   └── tracking.controller.ts                        (future)
    │
    ├── services/                                         (future)
    │   ├── auth.service.ts
    │   ├── bus.service.ts
    │   ├── route.service.ts
    │   ├── schedule.service.ts
    │   ├── trip.service.ts
    │   └── tracking.service.ts
    │
    ├── models/                                           (future)
    │   ├── user.model.ts
    │   ├── operator.model.ts
    │   ├── bus.model.ts
    │   ├── route.model.ts
    │   ├── stop.model.ts
    │   ├── schedule.model.ts
    │   └── trip.model.ts
    │
    ├── app.ts                   # Express application assembly
    └── server.ts                # HTTP listener + graceful shutdown
```

### 3.3 Why This Layered Approach?

| Benefit | Explanation |
| :--- | :--- |
| **Separation of concerns** | Each layer does one thing. Routes don't contain business logic. Controllers don't query the database. |
| **Testability** | Services can be unit-tested by passing mock data — no need to start the server or database. |
| **Scalability** | New features (e.g., notifications) simply add a new route → controller → service → model chain. |
| **Readability** | A new developer can find where "bus creation logic" lives by looking in `services/bus.service.ts`. |

---

## 4. How Frontend Communicates with Backend

The frontend and backend are separate applications running on different ports
during development:

| Application | URL | Port |
| :--- | :--- | :--- |
| Frontend (Next.js) | http://localhost:3000 | 3000 |
| Backend (Express) | http://localhost:5000 | 5000 |

### 4.1 Communication Method: REST API over HTTP

The frontend sends **HTTP requests** to the backend's API endpoints and receives
**JSON responses**. This is done using the browser's built-in `fetch()` function.

```
┌───────────────┐         HTTP Request (JSON)         ┌───────────────┐
│               │ ──────────────────────────────────→  │               │
│   Frontend    │    GET /api/routes                   │   Backend     │
│   (Browser)   │    Authorization: Bearer <token>     │   (Server)    │
│   Port 3000   │                                      │   Port 5000   │
│               │ ←──────────────────────────────────  │               │
│               │         HTTP Response (JSON)         │               │
│               │    200 OK                            │               │
│               │    { "routes": [...] }               │               │
└───────────────┘                                      └───────────────┘
```

### 4.2 CORS (Cross-Origin Resource Sharing)

Because the frontend (port 3000) and backend (port 5000) run on different
origins, browsers block cross-origin requests by default. The backend solves
this by explicitly allowing the frontend's origin:

```typescript
// backend/src/app.ts
app.use(cors({
  origin: 'http://localhost:3000',   // Only our frontend can make requests
  credentials: true,                 // Allow cookies/auth headers
}));
```

### 4.3 Example: Frontend Fetching Data from Backend

Here is how a future Passenger page would fetch routes from the backend:

```typescript
// frontend/src/app/passenger/routes/page.tsx

'use client';

import { useEffect, useState } from 'react';

export default function RoutesPage() {
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchRoutes = async () => {
      try {
        // Step 1: Send GET request to backend API
        const response = await fetch('http://localhost:5000/api/routes');

        // Step 2: Parse the JSON response body
        const data = await response.json();

        // Step 3: Store data in component state for rendering
        setRoutes(data.routes);
      } catch (error) {
        console.error('Failed to fetch routes:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchRoutes();
  }, []);

  // Step 4: Render the data
  if (loading) return <p>Loading routes...</p>;

  return (
    <ul>
      {routes.map((route) => (
        <li key={route.id}>{route.name}</li>
      ))}
    </ul>
  );
}
```

### 4.4 Environment Variable for API URL

The backend URL is stored in an environment variable so it can be changed
between development, staging, and production without modifying code:

```bash
# frontend/.env.local
NEXT_PUBLIC_API_URL=http://localhost:5000
```

```typescript
// Usage in code
const API_URL = process.env.NEXT_PUBLIC_API_URL;
const response = await fetch(`${API_URL}/api/routes`);
```

---

## 5. API Request and Response Flow

This section walks through a complete lifecycle of a single API request, from
the moment a user clicks a button to the moment they see the result on screen.

### 5.1 Complete Request Lifecycle

**Scenario**: A passenger searches for buses on Route "City A → City B".

```
Step 1 — USER ACTION
  Passenger types "City A" and "City B" and clicks "Search"

Step 2 — FRONTEND SENDS REQUEST
  fetch("http://localhost:5000/api/routes/search?from=CityA&to=CityB")
  Headers: { "Content-Type": "application/json" }

Step 3 — BACKEND RECEIVES REQUEST
  Express router matches: GET /api/routes/search
  ↓
  Middleware chain runs:
    → Helmet (adds security headers)
    → CORS (verifies origin is allowed)
    → Morgan (logs: GET /api/routes/search 200 12ms)
    → express.json() (parses body, if any)

Step 4 — CONTROLLER
  routeController.searchRoutes(req, res)
    → Reads query parameters: req.query.from, req.query.to
    → Calls service: routeService.findRoutes("CityA", "CityB")

Step 5 — SERVICE (Business Logic)
  routeService.findRoutes("CityA", "CityB")
    → Validates the city names exist
    → Calls model: RouteModel.findByStops("CityA", "CityB")

Step 6 — MODEL (Database Query)
  RouteModel.findByStops("CityA", "CityB")
    → Runs SQL: SELECT * FROM routes WHERE ... (with JOIN on stops)
    → Returns rows from PostgreSQL

Step 7 — RESPONSE SENT
  Controller sends JSON response:
  {
    "status": "success",
    "count": 2,
    "routes": [
      { "id": 1, "name": "Express City A - City B", "operator": "StarLine" },
      { "id": 2, "name": "Local City A - City B", "operator": "QuickBus" }
    ]
  }

Step 8 — FRONTEND RENDERS
  React state updates → Component re-renders → User sees the list of routes
```

### 5.2 Standard Response Envelope

All API responses follow a consistent structure so the frontend always knows
what to expect:

**Success Response:**
```json
{
  "status": "success",
  "message": "Routes fetched successfully",
  "count": 5,
  "data": { ... }
}
```

**Error Response:**
```json
{
  "status": "error",
  "statusCode": 404,
  "message": "No routes found between the specified stops"
}
```

### 5.3 HTTP Status Codes Used

| Code | Meaning | When Used |
| :--- | :--- | :--- |
| `200` | OK | Successful GET, PUT, PATCH requests |
| `201` | Created | Successful POST that creates a new resource |
| `400` | Bad Request | Missing or invalid input data |
| `401` | Unauthorized | Missing or expired authentication token |
| `403` | Forbidden | Authenticated but insufficient permissions |
| `404` | Not Found | Resource does not exist |
| `409` | Conflict | Duplicate entry (e.g., registering an existing email) |
| `500` | Internal Server Error | Unexpected server-side failure |

---

## 6. User Roles and Panel Access

BusConnect has two user-facing panels and three user roles.

### 6.1 Roles

| Role | Panel | Description |
| :--- | :--- | :--- |
| **Passenger** | Passenger Panel | Views approved bus routes, schedules, and live tracking. Cannot modify any data. |
| **Staff (Driver / Conductor)** | Staff Panel | Manages buses, routes, schedules, and trips for **their own operator only**. Driver and Conductor have identical permissions. |
| **Operator** | — (System entity) | Represents a bus company. Staff members belong to an operator. Operators are managed at the system level. |

### 6.2 Permission Boundaries

```
┌────────────────────────────────────────────────────────────────────┐
│                       PASSENGER PANEL                              │
│                                                                    │
│  CAN:                           CANNOT:                            │
│  ✓ View all approved buses      ✗ Add, edit, or delete buses       │
│  ✓ View all published routes    ✗ Manage routes or stops           │
│  ✓ View schedules               ✗ Create or modify schedules       │
│  ✓ Track buses on a live map    ✗ Start or end trips               │
│  ✓ Search and filter            ✗ Access Staff panel               │
│  ✓ View own profile             ✗ Book tickets or make payments    │
└────────────────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────────────────┐
│                        STAFF PANEL                                 │
│                 (Driver and Conductor — same access)               │
│                                                                    │
│  CAN:                           CANNOT:                            │
│  ✓ Add/edit/delete own          ✗ Manage other operators' buses    │
│    operator's buses             ✗ Approve or reject operators      │
│  ✓ Add/edit routes & stops      ✗ Access Passenger panel features  │
│    for own operator               as a staff member                │
│  ✓ Create and manage schedules  ✗ Process payments or bookings     │
│  ✓ Start and end trips          ✗ Delete other operators' data     │
│  ✓ Send GPS location pings                                        │
│  ✓ View own operator profile                                      │
└────────────────────────────────────────────────────────────────────┘
```

### 6.3 Important Constraints

1. **No online ticket booking or payment system.** BusConnect is an information
   and tracking platform only.
2. **Staff can manage only their own operator's buses.** A staff member
   belonging to Operator A cannot see or modify buses owned by Operator B.
3. **Driver and Conductor have identical permissions.** There is no permission
   difference between a Driver and a Conductor; both are classified as "Staff".
4. **Passengers can view all approved buses** from every operator, but they
   cannot modify any data.

---

## 7. Future Real-Time Communication Flow

Once the foundation is complete, BusConnect will add **Socket.IO** for live,
bidirectional communication. This is fundamentally different from REST APIs.

### 7.1 REST vs WebSocket — When to Use Each

| Feature | REST API (HTTP) | WebSocket (Socket.IO) |
| :--- | :--- | :--- |
| **Direction** | One-way: client asks, server replies | Two-way: either side can send at any time |
| **Connection** | New connection per request | Single persistent connection |
| **Best for** | CRUD operations (create, read, update, delete) | Live streaming data (GPS coordinates, notifications) |
| **BusConnect use** | Managing buses, routes, schedules, authentication | Live bus tracking, trip status updates |

### 7.2 GPS Tracking Data Flow (Future)

```
  STAFF DEVICE (Driver/Conductor)              SERVER                  PASSENGER BROWSER
  ─────────────────────────────               ────────                 ──────────────────
          │                                       │                           │
          │  socket.emit('gps:ping', {            │                           │
          │    tripId: 42,                        │                           │
          │    lat: 28.6139,                      │                           │
          │    lng: 77.2090,                      │                           │
          │    speed: 45,                         │                           │
          │    heading: 180,                      │                           │
          │    timestamp: "..."                   │                           │
          │  })                                   │                           │
          │ ────────────────────────────────────→  │                           │
          │                                       │  1. Validate trip exists  │
          │                                       │  2. Store in database     │
          │                                       │  3. Broadcast to room     │
          │                                       │                           │
          │                                       │  socket.to('trip:42')     │
          │                                       │    .emit('gps:update', {  │
          │                                       │      lat: 28.6139,        │
          │                                       │      lng: 77.2090,        │
          │                                       │      speed: 45            │
          │                                       │    })                     │
          │                                       │ ────────────────────────→  │
          │                                       │                           │
          │                                       │               Map marker moves
          │                                       │               in real time
```

### 7.3 Socket.IO Room Architecture

Socket.IO uses **rooms** to group connections. Only passengers watching a
specific trip receive that trip's GPS updates — no unnecessary data is sent.

```
Server Socket.IO Rooms:

  Room "trip:42"
    ├── Passenger A (watching Trip 42)
    ├── Passenger B (watching Trip 42)
    └── Passenger C (watching Trip 42)

  Room "trip:87"
    ├── Passenger D (watching Trip 87)
    └── Passenger E (watching Trip 87)

When the driver of Trip 42 sends a GPS ping:
  → Server broadcasts ONLY to Room "trip:42"
  → Passengers D and E (in Room "trip:87") receive nothing
```

### 7.4 Planned Socket.IO Events

| Event Name | Direction | Description |
| :--- | :--- | :--- |
| `gps:ping` | Staff → Server | Staff device sends current coordinates and speed |
| `gps:update` | Server → Passengers | Server broadcasts location update to passengers watching the trip |
| `trip:started` | Server → Passengers | Notifies passengers that a trip has departed |
| `trip:completed` | Server → Passengers | Notifies passengers that a trip has finished |
| `trip:delayed` | Server → Passengers | Notifies passengers of a delay with updated ETA |

---

## 8. Key Design Decisions

| Decision | Rationale |
| :--- | :--- |
| **Decoupled frontend and backend** | Allows independent deployment, scaling, and the ability to add mobile apps without backend changes. |
| **REST API for CRUD, WebSocket for live data** | REST is simpler and cacheable for standard operations; WebSocket is required for real-time GPS streaming. |
| **TypeScript everywhere** | Catches bugs at compile time, provides IDE autocomplete, and makes the codebase self-documenting. |
| **Layered backend (Routes → Controllers → Services → Models)** | Enforces clean separation of concerns and makes every layer independently testable. |
| **No ticket booking or payments** | BusConnect is scoped as an information and tracking platform. Payments add significant complexity (PCI compliance, payment gateways) that is out of scope. |
| **Driver = Conductor permissions** | Simplifies the permission model. Both roles need the same capabilities for the current use case. |
| **Operator-scoped staff access** | Prevents cross-operator data leaks. Each staff member can only see and modify their own operator's resources. |
| **PostgreSQL + PostGIS** | PostgreSQL is a robust relational database. PostGIS adds native geospatial query support for GPS coordinate operations (nearest stop, distance calculations). |
