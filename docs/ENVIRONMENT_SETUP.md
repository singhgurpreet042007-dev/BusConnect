# Environment Setup & Configuration Guide

This guide details how to configure and execute both the **Frontend** and **Backend** services for the **BusConnect** project.

---

## 1. Prerequisites
- **Node.js**: v18.0.0 or higher (Tested on Node v24.14.0)
- **npm**: v9.0.0 or higher (Tested on npm 11.9.0)

---

## 2. Environment Variables

Environment variables are managed separately for the client and server.

### Backend (`backend/.env`)
Create a `.env` file inside the `backend/` directory (or copy from `.env.example`):

```bash
# In backend/
cp .env.example .env
```

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `PORT` | `5000` | Port for the Express backend server |
| `NODE_ENV` | `development` | Runtime environment (`development`, `production`, `test`) |
| `CORS_ORIGIN` | `http://localhost:3000` | Allowed frontend origin for CORS |

*(Note: Future variables for `DATABASE_URL` and `JWT_SECRET` are already documented as placeholders in `backend/.env.example`).*

---

### Frontend (`frontend/.env.local`)
Create a `.env.local` file inside the `frontend/` directory (or copy from `.env.example`):

```bash
# In frontend/
cp .env.example .env.local
```

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:5000` | URL of the BusConnect Express backend API |

---

## 3. Running the Backend Server

Open a terminal at the project root:

```bash
# 1. Navigate to backend directory
cd backend

# 2. Install dependencies (if not already installed)
npm install

# 3. Start development server with hot-reloading
npm run dev
```

The backend server will start on `http://localhost:5000`.
- Root API check: [http://localhost:5000/](http://localhost:5000/)
- Health check: [http://localhost:5000/api/health](http://localhost:5000/api/health)

### Other Backend Scripts:
```bash
# Build TypeScript to JavaScript (/dist)
npm run build

# Run the compiled production build
npm start
```

---

## 4. Running the Frontend Application

Open a second terminal at the project root:

```bash
# 1. Navigate to frontend directory
cd frontend

# 2. Install dependencies (if not already installed)
npm install

# 3. Start development server
npm run dev
```

The frontend application will start on `http://localhost:3000`.
- Open your browser at: [http://localhost:3000](http://localhost:3000)

### Other Frontend Scripts:
```bash
# Build Next.js production bundle
npm run build

# Run the Next.js production server
npm start
```

---

## 5. Security & Git Best Practices
- Never commit `.env` or `.env.local` files to version control. Both `.gitignore` files at the root, frontend, and backend ignore sensitive environment files while tracking `.env.example`.
