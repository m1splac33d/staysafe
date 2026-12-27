'use client';

import React, { useEffect, useState } from 'react';
import { CaseDetail } from '../../../../packages/shared/types';
import { AlertTriangle, ExternalLink, Scale, X } from 'lucide-react';
import { fetchCaseDetailWithFallback } from '../lib/offlineData';

interface CaseDetailModalProps {
  casePublicId: string;
  onClose: () => void;
}

export default function CaseDetailModal({ casePublicId, onClose }: CaseDetailModalProps) {
  const [caseData, setCaseData] = useState<CaseDetail | null>(null);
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
    setLoading(true);
    fetchCaseDetailWithFallback(casePublicId)
      .then((res) => {
        if (active) {
          setCaseData(res.data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [casePublicId]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'convicted':
        return <span className="civic-badge bg-rose-100 text-rose-900 border border-rose-200">Court Conviction</span>;
      case 'acquitted':
        return <span className="civic-badge bg-emerald-100 text-emerald-900 border border-emerald-200">Court Acquittal</span>;
      case 'trial':
        return <span className="civic-badge bg-purple-100 text-purple-900 border border-purple-200">Judicial Trial</span>;
      case 'chargesheet':
        return <span className="civic-badge bg-indigo-100 text-indigo-900 border border-indigo-200">Chargesheet Filed</span>;
      case 'fir_registered':
        return <span className="civic-badge bg-amber-100 text-amber-900 border border-amber-200">FIR Registered</span>;
      case 'reported':
        return <span className="civic-badge bg-blue-100 text-blue-900 border border-blue-200">Public Report</span>;
      default:
        return <span className="civic-badge bg-civic-100 text-civic-800">{status}</span>;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="case-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
    >
      <div className="bg-white rounded-xl shadow-2xl border border-civic-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-civic-200 bg-civic-50">
          <div className="flex items-center space-x-2">
            <Scale className="w-5 h-5 text-bengal-primary" aria-hidden="true" />
            <div>
              <span className="text-xs font-mono text-civic-700 font-semibold">{casePublicId}</span>
              <h3 id="case-modal-title" className="text-sm font-bold text-civic-900">
                Procedural Legal Case Lifecycle
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-md text-civic-700 hover:text-civic-950 hover:bg-civic-200 transition-colors"
            aria-label="Close case dialog"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {loading ? (
            <div className="py-12 text-center text-xs text-civic-600" role="status">
              Loading procedural history...
            </div>
          ) : caseData ? (
            <>
              <div className="bg-amber-50 border border-amber-300 rounded-lg p-3.5 text-xs text-amber-950 flex items-start space-x-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-800 mt-0.5 flex-shrink-0" aria-hidden="true" />
                <div className="space-y-1">
                  <span className="font-semibold text-amber-900">Constitutional Presumption of Innocence</span>
                  <p className="leading-relaxed">{caseData.disclaimer}</p>
                </div>
              </div>

              <div className="bg-civic-50 p-3.5 rounded-lg border border-civic-200 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-civic-600">Offense Category:</span>
                  <p className="font-semibold text-civic-900">{caseData.category_name}</p>
                </div>
                <div>
                  <span className="text-civic-600">Current Documented Status:</span>
                  <div className="mt-0.5">{getStatusBadge(caseData.current_status)}</div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-civic-700 mb-4">
                  Chronological Milestone Timeline (Append-Only)
                </h4>
                <div className="relative border-l-2 border-civic-200 ml-4 space-y-6">
                  {caseData.timeline.map((ev, idx) => (
                    <div key={ev.id || idx} className="relative pl-6">
                      <span
                        className="absolute -left-2 top-1.5 w-3.5 h-3.5 rounded-full border-2 border-white bg-bengal-primary shadow-sm"
                        aria-hidden="true"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center space-x-2">
                          {getStatusBadge(ev.status)}
                          <span className="text-xs font-semibold text-civic-800">{ev.status_label}</span>
                        </div>
                        <span className="text-xs text-civic-600 font-mono">
                          {new Date(ev.effective_date).toLocaleDateString('en-IN', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>

                      {ev.source_excerpt && (
                        <p className="mt-2 text-xs text-civic-700 bg-civic-50 p-2.5 rounded border border-civic-200">
                          {ev.source_excerpt}
                        </p>
                      )}

                      <div className="mt-1.5 flex items-center justify-between text-xs text-civic-600">
                        <span>Source: {ev.source_name}</span>
                        {ev.source_url && (
                          <a
                            href={ev.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-bengal-primary hover:underline flex items-center space-x-1 font-medium"
                          >
                            <span>Official Reference</span>
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="text-center py-8 text-xs text-civic-700">Case details not found.</div>
          )}
        </div>

        <div className="p-4 border-t border-civic-200 bg-civic-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-1.5 bg-civic-200 hover:bg-civic-300 text-civic-900 text-xs font-semibold rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
