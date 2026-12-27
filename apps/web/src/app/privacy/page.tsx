import type { Metadata } from 'next';
import React from 'react';
import StaticPolicyPage from '../../components/StaticPolicyPage';

export const metadata: Metadata = {
  title: 'Privacy Policy | Bengal Safety Map',
  description:
    'Privacy-by-design policy, zero user tracking guarantee, critical offense coordinate suppression, and k-anonymity rules for Bengal Safety Map.',
};

export default function PrivacyPolicyPage() {
  return (
    <StaticPolicyPage
      title="Privacy Policy"
      subtitle="Zero user tracking, zero public PII, critical offense coordinate suppression, and device-local offline storage."
      lastUpdated="2026-12-27"
      activePath="/privacy/"
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-civic-900">1. Zero User Tracking &amp; Telemetry</h2>
        <p>
          Bengal Safety Map does not require accounts, sign-in, phone numbers, or user registration. Both the Progressive
          Web App (PWA) and the Android application (`org.civictech.bengalsafetymap`) contain{' '}
          <strong>zero third-party analytics SDKs</strong>, zero advertising trackers, zero tracking cookies, and zero
          Google Play Services dependencies.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-civic-900">2. Device-Local Offline Storage Only</h2>
        <p>
          To support zero-connectivity operation, offline regional bundles downloaded explicitly by the user (or the
          built-in demonstration fixture bundle) are cached locally on your device using browser{' '}
          <code>IndexedDB</code> / <code>CacheStorage</code> on the Web PWA, or local <code>SQLite</code> storage on the
          native Android app. You may inspect or clear locally stored bundles at any time from the{' '}
          <strong>Offline Packages</strong> screen or your browser settings.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-civic-900">3. Dataset Privacy &amp; Anonymization Safeguards</h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>No Public PII:</strong> Names of victims, survivors, complainants, witnesses, private addresses,
            phone numbers, and government ID numbers are stripped prior to publication.
          </li>
          <li>
            <strong>Critical Category Coordinate Suppression:</strong> Sexual offenses and harassment, domestic
            violence, and offenses against minors (including POCSO) have all map coordinates suppressed (
            <code>latitude: null</code>, <code>longitude: null</code>, <code>spatial_precision: exact_suppressed</code>).
          </li>
          <li>
            <strong>Spatial Generalization:</strong> Non-suppressed public incidents are generalized to ~500m grid
            approximations or municipal ward centroids and never represent verified home addresses.
          </li>
          <li>
            <strong>K-Anonymity Small-Cell Suppression (N &lt; 5):</strong> Regional counts and sub-counts with fewer
            than five records are masked as <code>&lt;5</code>, and dominant categories and per-capita rates are withheld
            to prevent re-identification by subtraction.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-civic-900">4. Dataset Correction &amp; Takedown Requests</h2>
        <p>
          When connected to a live governance API instance, submissions sent through the{' '}
          <strong>Report Correction</strong> form are routed strictly to an internal operational moderation queue for
          record verification, redaction, or removal. Reports are never published automatically to the public map.
          Optional contact email fields are optional and used solely if an operator follows up on a takedown review.
        </p>
      </section>
    </StaticPolicyPage>
  );
}
