# BusConnect API Documentation (Foundation Stage)

The BusConnect backend exposes a RESTful JSON API.

- **Base URL (Local)**: `http://localhost:5000`
- **Prefix**: `/api`
- **Default Format**: `application/json`

---

## 1. Endpoints

### 1.1 Root Info
Provides basic service information and directs to the health check endpoint.

- **Endpoint**: `GET /`
- **Access**: Public
- **Headers**: None required

#### Success Response (200 OK)
```json
{
  "project": "BusConnect – Private Bus Information & Tracking System",
  "description": "Backend API Foundation",
  "status": "running",
  "healthCheck": "/api/health"
}
```

---

### 1.2 Health Check Endpoint
Used for server heartbeat, uptime monitoring, container liveness checks, and client connection verification.

- **Endpoint**: `GET /api/health`
- **Access**: Public
- **Headers**: None required

#### Success Response (200 OK)
```json
{
  "status": "ok",
  "service": "BusConnect Backend API",
  "version": "1.0.0",
  "timestamp": "2026-11-14T16:35:32.922Z",
  "uptimeSeconds": 42,
  "environment": "development"
}
```

#### Fields:
- `status` (*string*): Server operational status (`"ok"`).
- `service` (*string*): Human-readable service identifier.
- `version` (*string*): API version identifier.
- `timestamp` (*string*): Current UTC ISO-8601 timestamp generated at the time of request.
- `uptimeSeconds` (*number*): Number of seconds the Node process has been running continuously.
- `environment` (*string*): Current active environment (`"development"` | `"production"` | `"test"`).

---

## 2. Error Response Standards

All errors conform to a standard JSON error envelope:

### 404 Not Found Example:
```json
{
  "status": "error",
  "message": "Cannot GET /api/unknown-endpoint - Route not found"
}
```

### 500 Internal Server Error Example:
```json
{
  "status": "error",
  "statusCode": 500,
  "message": "Internal Server Error"
}
```
*(In development mode, stack trace is appended to aid debugging. Stack traces are automatically excluded in production).*

---

## 3. Future API Specifications (Planned)
The following endpoints will be introduced in subsequent project phases:
- `POST /api/auth/register` & `POST /api/auth/login` (Authentication)
- `GET /api/buses`, `POST /api/buses` (Bus fleet management)
- `GET /api/routes`, `GET /api/routes/:id/stops` (Route & schedule queries)
- `POST /api/tracking/ping` (GPS coordinate updates from operator devices)
