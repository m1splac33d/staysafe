import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

interface StaticPolicyPageProps {
  title: string;
  subtitle: string;
  lastUpdated: string;
  activePath: '/privacy/' | '/terms/' | '/license/';
  children: React.ReactNode;
}

const NAV_LINKS: Array<{ href: '/privacy/' | '/terms/' | '/license/'; label: string }> = [
  { href: '/privacy/', label: 'Privacy Policy' },
  { href: '/terms/', label: 'Terms & Disclaimers' },
  { href: '/license/', label: 'Open Source & Data Licenses' },
];

export default function StaticPolicyPage({
  title,
  subtitle,
  lastUpdated,
  activePath,
  children,
}: StaticPolicyPageProps) {
  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-civic-200 pb-4">
        <Link
          href="/"
          className="min-h-[40px] inline-flex items-center space-x-2 px-3 py-1.5 rounded-lg border border-civic-300 bg-white hover:bg-civic-50 text-civic-800 text-xs font-semibold shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bengal-primary"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Bengal Safety Map</span>
        </Link>

        <nav aria-label="Governance and legal pages" className="flex flex-wrap items-center gap-2 text-xs">
          {NAV_LINKS.map((item) => {
            const isActive = item.href === activePath;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[36px] inline-flex items-center px-3 py-1 rounded-lg font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bengal-primary ${
                  isActive
                    ? 'bg-bengal-primary text-white'
                    : 'bg-civic-100 text-civic-800 hover:bg-civic-200'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <article className="civic-card p-6 sm:p-8 space-y-6 text-sm text-civic-800 leading-relaxed">
        <header className="border-b border-civic-200 pb-4 space-y-1.5">
          <h1 className="text-2xl font-bold text-civic-950">{title}</h1>
          <p className="text-xs text-civic-600">{subtitle}</p>
          <p className="text-xs font-mono text-civic-500">Policy Version 1.0.0 | Last Updated: {lastUpdated}</p>
        </header>

        <div className="space-y-5">{children}</div>
      </article>
    </main>
  );
}
