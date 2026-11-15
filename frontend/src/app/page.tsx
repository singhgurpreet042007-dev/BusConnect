'use client';

import { useEffect, useState } from 'react';

interface HealthResponse {
  status: string;
  service: string;
  version: string;
  timestamp: string;
  uptimeSeconds: number;
  environment: string;
}

export default function Home() {
  const [healthData, setHealthData] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const checkBackendHealth = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${apiUrl}/api/health`, {
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      setHealthData(data);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to reach backend server');
      }
      setHealthData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkBackendHealth();
  }, []);

  return (
    <div className="flex flex-col flex-1">
      {/* Header / Navigation */}
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-xl shadow-sm shadow-blue-500/20">
              🚌
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight text-slate-900">
                Bus<span className="text-blue-600">Connect</span>
              </span>
              <span className="hidden sm:inline-block ml-2 text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                Foundation v1.0
              </span>
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-slate-500 hidden sm:inline">Backend API:</span>
            <code className="text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md font-mono border border-slate-200">
              {apiUrl}
            </code>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 flex flex-col justify-center">
        {/* Hero Section */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold uppercase tracking-wider mb-6">
            <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse"></span>
            Initial Foundation Setup
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight leading-tight mb-6">
            Bus<span className="text-blue-600">Connect</span>
          </h1>

          <p className="text-xl sm:text-2xl font-semibold text-slate-700 mb-4">
            Private Bus Information &amp; Tracking System
          </p>

          <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl mx-auto">
            A unified platform engineered to bridge passengers with private bus operators,
            delivering comprehensive route information, accurate schedules, timely trip updates,
            and future real-time GPS tracking.
          </p>
        </div>

        {/* Backend Connectivity Status Box */}
        <div className="max-w-2xl mx-auto w-full mb-16">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-3 h-3 rounded-full ${
                    healthData
                      ? 'bg-emerald-500'
                      : error
                      ? 'bg-rose-500'
                      : 'bg-amber-400 animate-ping'
                  }`}
                />
                <h2 className="text-base font-semibold text-slate-900">
                  Backend Health Verification
                </h2>
              </div>
              <button
                onClick={checkBackendHealth}
                disabled={loading}
                className="text-xs px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition cursor-pointer disabled:opacity-50"
              >
                {loading ? 'Testing...' : 'Retest Health Check'}
              </button>
            </div>

            <div className="pt-4 text-sm">
              {healthData ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-slate-500">Service:</span>
                    <span className="font-semibold text-slate-800">{healthData.service}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-slate-500">Status:</span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-100 text-emerald-800">
                      ONLINE ({healthData.status.toUpperCase()})
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-slate-500">API Endpoint:</span>
                    <code className="text-xs font-mono text-blue-600">/api/health</code>
                  </div>
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-slate-500">Environment:</span>
                    <span className="font-mono text-xs text-slate-700">{healthData.environment}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-slate-500">Server Uptime:</span>
                    <span className="font-mono text-xs text-slate-700">{healthData.uptimeSeconds}s</span>
                  </div>
                </div>
              ) : error ? (
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-800">
                  <p className="font-medium text-xs sm:text-sm">Backend Not Reachable Yet</p>
                  <p className="text-xs mt-1 text-amber-700">
                    To start the backend server, navigate to <code className="bg-amber-100 px-1 py-0.5 rounded font-mono">cd backend</code> and run <code className="bg-amber-100 px-1 py-0.5 rounded font-mono">npm run dev</code>.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Pinging backend health status...</p>
              )}
            </div>
          </div>
        </div>

        {/* System Foundation Architecture Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold mb-4">
                01
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">
                Decoupled Architecture
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Separate frontend and backend codebases. Frontend is powered by Next.js and Tailwind CSS; backend is powered by Node.js and Express.js.
              </p>
            </div>
            <div className="mt-4 pt-4 border-t border-slate-100">
              <span className="text-xs font-mono text-blue-600 font-semibold">Active &amp; Configured</span>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold mb-4">
                02
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">
                Type Safety &amp; Standards
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Strict TypeScript configuration across client and server. Predictable API contracts with centralized error handling and health checks.
              </p>
            </div>
            <div className="mt-4 pt-4 border-t border-slate-100">
              <span className="text-xs font-mono text-emerald-600 font-semibold">Active &amp; Configured</span>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between">
            <div>
              <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold mb-4">
                03
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">
                Upcoming Capabilities
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Prepared foundation for upcoming phases: PostgreSQL database, PostGIS spatial queries, operator authentication, and Socket.IO real-time telemetry.
              </p>
            </div>
            <div className="mt-4 pt-4 border-t border-slate-100">
              <span className="text-xs font-mono text-purple-600 font-semibold">Ready For Phase 2</span>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-4">
          <p>© 2026 BusConnect – Private Bus Information &amp; Tracking System.</p>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Foundation Stage Ready
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
