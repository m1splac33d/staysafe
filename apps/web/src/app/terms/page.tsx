import type { Metadata } from 'next';
import React from 'react';
import StaticPolicyPage from '../../components/StaticPolicyPage';

export const metadata: Metadata = {
  title: 'Terms of Use & Disclaimers | Bengal Safety Map',
  description:
    'Non-emergency dispatch disclaimer, synthetic demonstration status, presumption of innocence, and non-predictive civic boundaries.',
};

export default function TermsPage() {
  return (
    <StaticPolicyPage
      title="Terms of Use & Civic Disclaimers"
      subtitle="Mandatory operational boundaries, synthetic dataset notices, and legal case-tracking safeguards."
      lastUpdated="2026-12-27"
      activePath="/terms/"
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-civic-900">1. Not an Emergency Service</h2>
        <p>
          Bengal Safety Map is an informational transparency and descriptive research interface.{' '}
          <strong>Never rely on this application during an active emergency.</strong> If you or someone else is in
          immediate danger, call the National Emergency Helpline at <strong>112</strong> or contact your local Police
          Station directly.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-civic-900">2. Synthetic Demonstration Data Status</h2>
        <p>
          Until prospective official public sources pass legal, licensing, privacy, and authenticity review, the
          platform operates exclusively on fictional demonstration pilot data clearly tagged as{' '}
          <code>synthetic_demo_v1</code> (`is_synthetic: true`). Demonstration records must never be cited or treated as
          real-world crime reports or statistics.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-civic-900">3. Descriptive Only: No Predictions or Danger Scores</h2>
        <p>
          Bengal Safety Map does not compute neighborhood &quot;safety scores,&quot; rank localities as safe or unsafe,
          or predict individual risk. Under-reporting biases, reporting delays, and missing occurrence times (distinguished
          from report/publication timestamps) mean historical counts represent formally documented filings rather than
          all real-world events.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-civic-900">4. Presumption of Innocence &amp; Append-Only Case Timelines</h2>
        <p>
          An initial complaint, media report, First Information Report (FIR), or chargesheet reflects an allegation or
          procedural step, not a determination of guilt. All legal case histories preserve chronological progression
          (<code>reported</code>, <code>fir_registered</code>, <code>investigation_update</code>,{' '}
          <code>chargesheet_filed</code>, <code>trial_ongoing</code>, <code>acquitted</code>, <code>convicted</code>)
          to ensure acquittals and dismissals remain visibly documented alongside initial filings.
        </p>
      </section>
    </StaticPolicyPage>
  );
}
