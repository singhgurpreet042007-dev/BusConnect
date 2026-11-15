# BusConnect – Private Bus Information & Tracking System

BusConnect is a modern digital platform designed to bridge the gap between passengers and private bus operators by providing reliable route information, schedules, trip notifications, and live GPS tracking.

---

## 🛠 Technology Stack

- **Frontend**: Next.js 16 (App Router) with TypeScript
- **Styling**: Tailwind CSS v4
- **Backend**: Node.js with Express.js & TypeScript
- **Database (Planned)**: PostgreSQL
- **Geospatial (Planned)**: PostGIS
- **Real-Time Communication (Planned)**: Socket.IO

---

## 📂 Project Structure

The project maintains a clean, decoupled structure:

```text
BusConnect/
├── .gitignore                   # Root-level ignore rules for node_modules, build artifacts & env files
├── README.md                    # Root project documentation
├── docs/                        # Project documentation & design notes
│   ├── ARCHITECTURE.md          # Architecture, system design & future scalability
│   ├── API_DOCUMENTATION.md     # REST API endpoints, schemas & error formats
│   ├── ENVIRONMENT_SETUP.md     # Setup instructions & environment configuration
│   └── PROJECT_ROADMAP.md       # Phased roadmap for future development
├── backend/                     # Node.js + Express.js API (TypeScript)
│   ├── .env.example             # Template for backend environment variables
│   ├── .env                     # Local backend environment variables
│   ├── .gitignore               # Backend gitignore
│   ├── package.json             # Backend dependencies and scripts
│   ├── tsconfig.json            # TypeScript configuration
│   └── src/
│       ├── config/
│       │   └── env.ts           # Centralized environment variable loader & validator
│       ├── controllers/
│       │   └── health.controller.ts  # Health check handler
│       ├── middleware/
│       │   ├── errorHandler.ts  # Centralized error formatting middleware
│       │   └── notFound.ts      # 404 handler for undefined routes
│       ├── routes/
│       │   ├── health.routes.ts # Health check routing
│       │   └── index.ts         # Central API route aggregator (/api)
│       ├── app.ts               # Express application configuration & middlewares
│       └── server.ts            # Server listener and graceful shutdown handlers
└── frontend/                    # Next.js 16 Application (TypeScript + Tailwind CSS)
    ├── .env.example             # Template for frontend environment variables
    ├── .env.local               # Local frontend environment variables
    ├── .gitignore               # Frontend gitignore
    ├── package.json             # Frontend dependencies and scripts
    ├── tsconfig.json            # TypeScript configuration
    ├── next.config.ts           # Next.js configuration
    └── src/
        └── app/
            ├── globals.css      # Tailwind CSS styles and base theme
            ├── layout.tsx       # Root HTML layout and metadata
            └── page.tsx         # BusConnect landing page with health check tester
```

---

## 🚀 Quick Start Guide

You run the backend and frontend in separate terminal windows.

### 1. Backend Server (Express + TypeScript)

```bash
# Navigate to the backend directory
cd backend

# Install dependencies
npm install

# Start development server (runs with hot reloading via tsx)
npm run dev
```

- **Backend API URL**: [http://localhost:5000](http://localhost:5000)
- **Health Check Endpoint**: [http://localhost:5000/api/health](http://localhost:5000/api/health)

Other available backend commands:
```bash
npm run build   # Compiles TypeScript into dist/
npm start       # Runs the compiled production server
```

---

### 2. Frontend Application (Next.js + Tailwind CSS)

```bash
# Navigate to the frontend directory
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

- **Frontend Web URL**: [http://localhost:3000](http://localhost:3000)

Other available frontend commands:
```bash
npm run build   # Creates an optimized production build
npm start       # Starts the Next.js production server
```

---

## 🩺 Health Check Endpoint

The backend provides a health-check endpoint to verify server status, uptime, and environment:

```http
GET /api/health
```

#### Example Response:
```json
{
  "status": "ok",
  "service": "BusConnect Backend API",
  "version": "1.0.0",
  "timestamp": "2026-11-14T16:35:32.922Z",
  "uptimeSeconds": 15,
  "environment": "development"
}
```

---

## 🛡️ Environment Variables

Sensitive credentials and dynamic configs are protected via `.env` files and `.gitignore`.

- Backend: Copy `backend/.env.example` to `backend/.env`
- Frontend: Copy `frontend/.env.example` to `frontend/.env.local`

---

## 📚 Further Documentation

For in-depth details on each system aspect, refer to the `docs/` folder:
- [Architecture & Design Decisions](docs/ARCHITECTURE.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Environment Setup](docs/ENVIRONMENT_SETUP.md)
- [Project Roadmap](docs/PROJECT_ROADMAP.md)
