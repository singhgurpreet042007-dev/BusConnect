# BusConnect Project Roadmap

This document outlines the phased development path for **BusConnect – Private Bus Information & Tracking System**.

---

## Phase 1: Foundation (Current - Completed)
- [x] Clean monorepo directory layout with frontend and backend decoupling.
- [x] Configure TypeScript and Tailwind CSS on Next.js 16 (App Router).
- [x] Set up Express.js backend server with TypeScript.
- [x] Secure environment variable management (`.env.example` templates, `.gitignore`).
- [x] Implement API health check endpoint (`GET /api/health`).
- [x] Create initial landing page showcasing BusConnect and its purpose.
- [x] Verify build and runtime execution for both services.

---

## Phase 2: Database Schema & Authentication (Next)
- [ ] Set up PostgreSQL database with connection pooling.
- [ ] Configure database ORM / query builder (e.g., Prisma or Drizzle ORM).
- [ ] Define user roles:
  - **Passenger**: View schedules, search routes, track buses.
  - **Bus Operator**: Manage bus fleets, assign drivers, publish schedules.
  - **Administrator**: Verify operator accounts, supervise system health.
- [ ] Implement secure authentication (Password hashing with Argon2/Bcrypt, JWT access and refresh tokens).
- [ ] Protected route middlewares on backend.

---

## Phase 3: Bus Fleet & Route Management
- [ ] Data models: Operators, Buses, Routes, Stops, StopSchedules.
- [ ] Operator portal for adding buses and publishing route timetables.
- [ ] Route search and filter UI on frontend (departure city, destination, timing, operator).
- [ ] Public passenger view for bus schedules and stop sequences.

---

## Phase 4: Geospatial Routing & Live GPS Telemetry
- [ ] Enable **PostGIS** extension in PostgreSQL for geospatial data structures.
- [ ] Store geographic stop coordinates (`ST_Point`) and route paths (`ST_LineString`).
- [ ] Spatial proximity queries (e.g., nearest bus stop within radius).
- [ ] Implement **Socket.IO** server and client integration for bidirectional real-time communication.
- [ ] Operator GPS transmitter simulation / live ping API.
- [ ] Real-time interactive map interface showing live moving buses on the route.

---

## Phase 5: Notifications & Production Hardening
- [ ] Passenger delay alerts and estimated arrival time (ETA) recalculation.
- [ ] Rate limiting, request validation (e.g. Zod), and audit logging.
- [ ] Docker containerization for frontend and backend.
- [ ] Production deployment and CI/CD pipelines.
