'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, MessageSquare, X } from 'lucide-react';
import { submitFeedbackStrict } from '../lib/offlineData';

interface FeedbackModalProps {
  onClose: () => void;
}

export default function FeedbackModal({ onClose }: FeedbackModalProps) {
  const [subjectType, setSubjectType] = useState('incident');
  const [referenceId, setReferenceId] = useState('');
  const [reportText, setReportText] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [errorDetail, setErrorDetail] = useState<string>('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('submitting');
    setErrorDetail('');

    const result = await submitFeedbackStrict({
      subject_type: subjectType,
      reference_id: referenceId || null,
      report_text: reportText,
      contact_email: contactEmail || null,
    });

    if (result.ok) {
      setStatus('success');
    } else {
      setErrorDetail(result.error || 'Failed to submit report. Please try again.');
      setStatus('error');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
    >
      <div className="bg-white rounded-xl shadow-2xl border border-civic-200 w-full max-w-lg overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-civic-200 bg-civic-50">
          <div className="flex items-center space-x-2">
            <MessageSquare className="w-5 h-5 text-bengal-primary" aria-hidden="true" />
            <h3 id="feedback-modal-title" className="text-sm font-bold text-civic-900">
              Dataset Correction &amp; Privacy Report
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-md text-civic-700 hover:text-civic-950 hover:bg-civic-200"
            aria-label="Close feedback modal"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 text-xs text-amber-950 flex items-start space-x-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-800 mt-0.5 flex-shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <span className="font-semibold text-amber-900">Operational Data Governance Notice</span>
              <p className="leading-relaxed">
                This channel is strictly for data provenance corrections, broken links, and privacy review. It is{' '}
                <strong>never</strong> used to publish unmoderated crowd-sourced crime reports. In an emergency, dial{' '}
                <strong>112</strong> immediately.
              </p>
            </div>
          </div>

          {status === 'success' ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-700 mx-auto" aria-hidden="true" />
              <h4 className="text-sm font-bold text-civic-900">Report Successfully Queued</h4>
              <p className="text-xs text-civic-600 max-w-sm mx-auto">
                Thank you for contributing to public data accuracy. Your report has been stored in the operational review
                queue for operator verification.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 min-h-[40px] px-4 py-2 bg-bengal-primary text-white text-xs font-semibold rounded-lg"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div>
                <label htmlFor="feedback-subject-type" className="block font-semibold text-civic-800 mb-1">
                  Subject Type
                </label>
                <select
                  id="feedback-subject-type"
                  value={subjectType}
                  onChange={(e) => setSubjectType(e.target.value)}
                  className="w-full min-h-[40px] border border-civic-300 rounded-lg px-3 py-1.5 bg-white text-civic-900"
                >
                  <option value="incident">Incident Record Correction</option>
                  <option value="case">Legal Case Status Update</option>
                  <option value="source">Source Integrity / Broken Link</option>
                  <option value="boundary">Administrative Boundary Issue</option>
                  <option value="general">Privacy Concern / Takedown Request</option>
                </select>
              </div>

              <div>
                <label htmlFor="feedback-ref-id" className="block font-semibold text-civic-800 mb-1">
                  Record ID (Optional)
                </label>
                <input
                  id="feedback-ref-id"
                  type="text"
                  placeholder="e.g. INC-2026-101 or CASE-2026-002"
                  value={referenceId}
                  onChange={(e) => setReferenceId(e.target.value)}
                  className="w-full min-h-[40px] border border-civic-300 rounded-lg px-3 py-1.5 text-civic-900 font-mono placeholder:text-civic-600"
                />
              </div>

              <div>
                <label htmlFor="feedback-report-text" className="block font-semibold text-civic-800 mb-1">
                  Detailed Description *
                </label>
                <textarea
                  id="feedback-report-text"
                  rows={4}
                  required
                  minLength={10}
                  placeholder="Describe the discrepancy, official reference URL, or privacy issue..."
                  value={reportText}
                  onChange={(e) => setReportText(e.target.value)}
                  className="w-full border border-civic-300 rounded-lg p-2.5 text-civic-900 placeholder:text-civic-600"
                />
              </div>

              <div>
                <label htmlFor="feedback-email" className="block font-semibold text-civic-800 mb-1">
                  Contact Email (Optional)
                </label>
                <input
                  id="feedback-email"
                  type="email"
                  placeholder="name@example.org (For verification follow-up)"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full min-h-[40px] border border-civic-300 rounded-lg px-3 py-1.5 text-civic-900 placeholder:text-civic-600"
                />
              </div>

              {status === 'error' && (
                <div role="alert" className="bg-rose-50 border border-rose-300 text-rose-900 rounded-lg p-2.5 text-xs font-medium">
                  {errorDetail}
                </div>
              )}

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] px-3 py-1.5 border border-civic-300 rounded-lg text-civic-700 hover:bg-civic-100 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={status === 'submitting'}
                  className="min-h-[40px] px-4 py-1.5 bg-bengal-primary hover:bg-blue-800 text-white rounded-lg font-semibold shadow-sm transition-colors disabled:opacity-50"
                >
                  {status === 'submitting' ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
