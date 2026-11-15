import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BusConnect – Private Bus Information & Tracking System',
  description:
    'Connecting passengers with private bus operators for route information, schedules, trip updates, and live GPS tracking.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
        {children}
      </body>
    </html>
  );
}
