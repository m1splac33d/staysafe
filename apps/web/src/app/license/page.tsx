import type { Metadata } from 'next';
import React from 'react';
import StaticPolicyPage from '../../components/StaticPolicyPage';

export const metadata: Metadata = {
  title: 'Open Source & Data Licenses | Bengal Safety Map',
  description:
    'MIT Software License, CC0 synthetic fixtures, GODL-India attribution framework, and open-source software notices.',
};

export default function LicensePage() {
  return (
    <StaticPolicyPage
      title="Open Source & Data Licenses"
      subtitle="Licensing separation between application software, synthetic demonstration fixtures, and prospective public records."
      lastUpdated="2026-12-27"
      activePath="/license/"
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-civic-900">1. Application Source Code (MIT License)</h2>
        <p>
          The source code for the Web PWA, Native Android app, and FastAPI backend in the Bengal Safety Map repository is
          licensed under the permissive <strong>MIT License</strong> (`LICENSE`), allowing civic audits, forks, and
          self-hosted public-interest deployments free of licensing fees.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-civic-900">2. Demonstration Fixtures &amp; Prospective Official Data</h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Synthetic Pilot Fixtures (`synthetic_demo_v1`):</strong> Fictional demonstration data bundled for
            offline verification is dedicated under <code>CC0 1.0 Universal</code>.
          </li>
          <li>
            <strong>Prospective Government Datasets:</strong> Future official statistical feeds (such as Open
            Government Data Platform India / NCRB aggregates) require attribution under their originating licenses
            (including <code>Open Government Data License - India [GODL-India]</code>) and documented review before
            activation.
          </li>
          <li>
            <strong>Judicial &amp; Boundary References:</strong> Court disposition timelines and administrative boundary
            polygons follow their respective judicial public domain and open civic boundary licenses (<code>CC-BY</code>
            ).
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-civic-900">3. Key Open-Source Components &amp; Independence</h2>
        <p>
          Bengal Safety Map is built with open-source components including <strong>Next.js</strong>,{' '}
          <strong>React</strong>, <strong>MapLibre GL JS</strong>, <strong>Tailwind CSS</strong>,{' '}
          <strong>Lucide Icons</strong>, <strong>FastAPI</strong>, <strong>SQLAlchemy</strong>, and{' '}
          <strong>Expo / React Native</strong>, using self-hosted Greater Kolkata GeoJSON boundaries without
          proprietary commercial map tile API keys or Google Play Services SDK dependencies.
        </p>
      </section>
    </StaticPolicyPage>
  );
}
