import './globals.css';
import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import React from 'react';
import { PhoneCall, ShieldAlert } from 'lucide-react';
import PwaController from '../components/PwaController';

const rawBasePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').trim().replace(/\/+$/, '');
const BASE_PATH = rawBasePath ? `/${rawBasePath.replace(/^\/+/, '')}` : '';

export const metadata: Metadata = {
  applicationName: 'Bengal Safety Map',
  title: 'Bengal Safety Map | Transparent Civic Decision Support',
  description:
    'Transparent public-interest mapping tool for publicly reported safety incidents, night-time patterns, and legal case timelines in West Bengal.',
  manifest: `${BASE_PATH}/manifest.json`,
  appleWebApp: {
    capable: true,
    title: 'Bengal Safety Map',
    statusBarStyle: 'default',
  },
  icons: {
    icon: [
      { url: `${BASE_PATH}/icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
      { url: `${BASE_PATH}/icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
      { url: `${BASE_PATH}/icon.svg`, type: 'image/svg+xml' },
    ],
    apple: [{ url: `${BASE_PATH}/icons/apple-touch-icon.png`, sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#1e3a8a',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-civic-50 text-civic-900">
        {/* Official Emergency Notice (Persistent Top Bar) */}
        <div className="bg-rose-900 text-rose-50 text-xs px-4 py-2 font-medium flex items-center justify-center shadow-sm z-50">
          <div className="flex items-center space-x-2 max-w-7xl mx-auto text-center">
            <PhoneCall className="w-4 h-4 text-rose-200 flex-shrink-0" aria-hidden="true" />
            <span>
              <strong>EMERGENCY NOTICE:</strong> In immediate danger, contact local emergency services via{' '}
              <a href="tel:112" className="underline font-bold text-white tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded">
                National Helpline: 112
              </a>
              . Do not rely on this civic mapping platform for emergency response.
            </span>
          </div>
        </div>

        {/* PWA Install / Update Controller */}
        <PwaController />

        {/* Synthetic Demo Mode Banner */}
        <div className="bg-amber-400 text-amber-950 text-xs font-semibold px-4 py-1.5 text-center border-b border-amber-500 flex items-center justify-center space-x-2">
          <ShieldAlert className="w-4 h-4 text-amber-950 flex-shrink-0" aria-hidden="true" />
          <span>
            SYNTHETIC DEMO MODE (synthetic_demo_v1): Operating on fictional demonstration pilot fixtures for Greater Kolkata. Not real-world incident records.
          </span>
        </div>

        <div className="flex-1 flex flex-col">{children}</div>

        <footer className="bg-white border-t border-civic-200 mt-auto py-6 px-4 sm:px-8 text-xs text-civic-600">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1.5 text-center sm:text-left">
              <p className="font-semibold text-civic-800">Bengal Safety Map &bull; Civic Transparency Initiative</p>
              <p>
                Descriptive decision-support tool. Does not predict individual danger, rate neighborhoods as unsafe, or
                imply guilt from allegations.
              </p>
              <nav aria-label="Footer legal and license links" className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1 pt-1">
                <Link href="/" className="text-civic-700 hover:text-bengal-primary underline font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bengal-primary rounded">
                  Safety Map
                </Link>
                <Link href="/privacy/" className="text-civic-700 hover:text-bengal-primary underline font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bengal-primary rounded">
                  Privacy Policy
                </Link>
                <Link href="/terms/" className="text-civic-700 hover:text-bengal-primary underline font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bengal-primary rounded">
                  Terms &amp; Disclaimers
                </Link>
                <Link href="/license/" className="text-civic-700 hover:text-bengal-primary underline font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bengal-primary rounded">
                  Licenses
                </Link>
              </nav>
            </div>
            <div className="text-center sm:text-right space-y-0.5">
              <p>Pilot Area: Greater Kolkata (KMC &bull; Bidhannagar &bull; Howrah &bull; New Town)</p>
              <p>Timezone: Asia/Kolkata (IST) &bull; Release: synthetic_demo_v1</p>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
