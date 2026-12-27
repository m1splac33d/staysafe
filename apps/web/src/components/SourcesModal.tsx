'use client';

import React, { useEffect, useState } from 'react';
import { SourceMetadata } from '../../../../packages/shared/types';
import { BookOpen, ShieldCheck, X } from 'lucide-react';
import { fetchSourcesAndMethodologyWithFallback } from '../lib/offlineData';

interface SourcesModalProps {
  onClose: () => void;
}

export default function SourcesModal({ onClose }: SourcesModalProps) {
  const [sources, setSources] = useState<SourceMetadata[]>([]);
  const [methodology, setMethodology] = useState<Record<string, unknown> | null>(null);
  const [activeTab, setActiveTab] = useState<'sources' | 'methodology'>('sources');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    fetchSourcesAndMethodologyWithFallback()
      .then((res) => {
        if (active) {
          setSources(res.data.sources);
          setMethodology(res.data.methodology);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'synthetic_demo':
        return <span className="civic-badge bg-blue-100 text-blue-900">Synthetic Demo Fixture</span>;
      case 'active_pilot':
        return <span className="civic-badge bg-emerald-100 text-emerald-900">Active Pilot Verified</span>;
      case 'unconfigured':
        return (
          <span className="civic-badge bg-amber-100 text-amber-900">
            Not Yet Connected (Pending Legal Review)
          </span>
        );
      case 'disabled':
        return <span className="civic-badge bg-civic-100 text-civic-700">Disabled</span>;
      default:
        return <span className="civic-badge bg-civic-100 text-civic-800">{status}</span>;
    }
  };

  const principles = Array.isArray(methodology?.principles) ? (methodology.principles as string[]) : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sources-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
    >
      <div className="bg-white rounded-xl shadow-2xl border border-civic-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-civic-200 bg-civic-50">
          <div className="flex items-center space-x-2">
            <BookOpen className="w-5 h-5 text-bengal-primary" aria-hidden="true" />
            <h3 id="sources-modal-title" className="text-sm font-bold text-civic-900">
              Sources Registry &amp; Methodology
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-md text-civic-700 hover:text-civic-950 hover:bg-civic-200"
            aria-label="Close sources modal"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div role="tablist" aria-label="Sources and methodology tabs" className="flex border-b border-civic-200 bg-civic-100/60 px-6 pt-2">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sources'}
            onClick={() => setActiveTab('sources')}
            className={`min-h-[40px] pb-2.5 px-4 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'sources'
                ? 'border-bengal-primary text-bengal-primary'
                : 'border-transparent text-civic-600 hover:text-civic-900'
            }`}
          >
            Source Registry ({sources.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'methodology'}
            onClick={() => setActiveTab('methodology')}
            className={`min-h-[40px] pb-2.5 px-4 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'methodology'
                ? 'border-bengal-primary text-bengal-primary'
                : 'border-transparent text-civic-600 hover:text-civic-900'
            }`}
          >
            Methodology &amp; Ethical Safeguards
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {loading ? (
            <div className="py-8 text-center text-xs text-civic-600" role="status">
              Loading source registry and methodology...
            </div>
          ) : activeTab === 'sources' ? (
            <div className="space-y-4">
              <p className="text-xs text-civic-700">
                Transparent registry of all active and prospective data sources. Prospective official feeds remain labeled
                &quot;Not Yet Connected&quot; until legal terms, API permissions, and privacy redactions are certified.
              </p>

              <div className="space-y-3">
                {sources.map((src) => (
                  <div key={src.id} className="border border-civic-200 rounded-lg p-4 bg-civic-50 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-civic-900">{src.name}</h4>
                      {getStatusBadge(src.status)}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-civic-700 pt-1 border-t border-civic-200">
                      <div>
                        <span className="font-semibold text-civic-800">Organization:</span> {src.organization}
                      </div>
                      <div>
                        <span className="font-semibold text-civic-800">Jurisdiction:</span> {src.coverage_jurisdiction}
                      </div>
                      <div>
                        <span className="font-semibold text-civic-800">License / Terms:</span> {src.license_terms}
                      </div>
                      <div>
                        <span className="font-semibold text-civic-800">Verification:</span> {src.verification_status}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5 text-xs text-civic-800 leading-relaxed">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3.5 space-y-1.5">
                <span className="font-bold text-blue-950 flex items-center space-x-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-800" aria-hidden="true" />
                  <span>Descriptive Civic Tool Guarantee</span>
                </span>
                <p className="text-blue-900">
                  Bengal Safety Map produces purely descriptive aggregate patterns. It strictly prohibits risk scores,
                  danger rankings, predictive crime forecasting, or traveler advice.
                </p>
              </div>

              {principles.length > 0 && (
                <div>
                  <h4 className="font-bold text-civic-900 mb-1.5">Published Methodology Principles</h4>
                  <ul className="list-disc pl-5 space-y-1 text-civic-700">
                    {principles.map((p, idx) => (
                      <li key={idx}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <h4 className="font-bold text-civic-900 mb-1">Small-Cell Privacy Suppression (k-Anonymity)</h4>
                <p>
                  Any spatial grid cell or ward polygon containing fewer than <strong>5 documented records</strong> is
                  masked and displayed as <code className="bg-civic-100 px-1 py-0.5 rounded">&lt;5</code>.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-civic-900 mb-1">Zero PII Policy &amp; Coordinate Generalization</h4>
                <p>
                  Complainants, victims, and accused names are stripped at ingestion. High-risk offenses
                  (sexual violence, domestic abuse, POCSO) are strictly coordinate-suppressed (zero map pins published).
                </p>
              </div>

              <div>
                <h4 className="font-bold text-civic-900 mb-1">Night-Time Temporal Lens Definition</h4>
                <p>
                  Night-time is defined as <strong>20:00:00 to 04:59:59 IST</strong> based strictly on documented event
                  occurrence timestamps. Incomplete records (date-only) are reported as &quot;unknown occurrence time&quot;
                  and never guessed.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-civic-200 bg-civic-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-1.5 bg-civic-200 hover:bg-civic-300 text-civic-900 text-xs font-semibold rounded-lg"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
