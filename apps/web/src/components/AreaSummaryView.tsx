'use client';

import React, { useEffect, useState } from 'react';
import { AdministrativeArea, AreaSummary } from '../../../../packages/shared/types';
import { AlertCircle, Building2, Calendar, ShieldAlert, Users } from 'lucide-react';
import { fetchAreaSummaryWithFallback, fetchAreasWithFallback } from '../lib/offlineData';

interface AreaSummaryViewProps {
  selectedAreaId: string;
  onSelectArea: (areaId: string) => void;
}

const FALLBACK_AREAS: AdministrativeArea[] = [
  { id: 'dist_kolkata', name: 'Kolkata District', area_type: 'district', center_lat: 22.5697, center_lon: 88.3697 },
  { id: 'ward_kmc_central', name: 'Kolkata Central Commercial Core (B.B.D. Bagh / Esplanade)', area_type: 'ward', center_lat: 22.5718, center_lon: 88.3512 },
  { id: 'ward_kmc_north', name: 'Kolkata North Heritage Zone (Shyambazar / Hatibagan)', area_type: 'ward', center_lat: 22.6015, center_lon: 88.3712 },
  { id: 'ward_kmc_south', name: 'Kolkata South Residential Hub (Ballygunge / Gariahat)', area_type: 'ward', center_lat: 22.528, center_lon: 88.365 },
  { id: 'ward_kmc_port', name: 'Kolkata Port & Kidderpore Zone', area_type: 'ward', center_lat: 22.535, center_lon: 88.32 },
  { id: 'ward_saltlake_sector5', name: 'Bidhannagar Sector V IT Hub', area_type: 'ward', center_lat: 22.5768, center_lon: 88.4344 },
  { id: 'ward_newtown_actionarea1', name: 'New Town Action Area 1', area_type: 'ward', center_lat: 22.589, center_lon: 88.472 },
  { id: 'ward_howrah_station', name: 'Howrah Station & Riverfront Zone', area_type: 'ward', center_lat: 22.586, center_lon: 88.341 },
];

export default function AreaSummaryView({ selectedAreaId, onSelectArea }: AreaSummaryViewProps) {
  const [areas, setAreas] = useState<AdministrativeArea[]>(FALLBACK_AREAS);
  const [summary, setSummary] = useState<AreaSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAreasWithFallback().then((res) => {
      if (res.data.length > 0) setAreas(res.data);
    });
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchAreaSummaryWithFallback(selectedAreaId)
      .then((res) => {
        if (active) {
          setSummary(res.data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedAreaId]);

  return (
    <section aria-label="Administrative Area Descriptive Summary" className="civic-card p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-civic-200 pb-4">
        <div>
          <h2 className="text-base font-bold text-civic-900 flex items-center space-x-2">
            <Building2 className="w-5 h-5 text-bengal-primary" aria-hidden="true" />
            <span>Administrative Area Descriptive Summary</span>
          </h2>
          <p className="text-xs text-civic-600 mt-0.5">
            Non-alarmist overview of publicly documented records and institutional outcomes.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <label htmlFor="area-summary-select" className="text-xs font-semibold text-civic-700">
            Zone:
          </label>
          <select
            id="area-summary-select"
            value={selectedAreaId}
            onChange={(e) => onSelectArea(e.target.value)}
            className="min-h-[40px] border border-civic-300 rounded-lg px-3 py-1.5 text-xs text-civic-900 bg-white font-medium"
          >
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.area_type === 'district' ? `[District] ${a.name}` : a.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-civic-600" role="status">
          Loading area summary...
        </div>
      ) : summary ? (
        <div className="space-y-6">
          {summary.is_suppressed && (
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-3.5 text-xs text-amber-950 flex items-start space-x-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-800 mt-0.5 flex-shrink-0" aria-hidden="true" />
              <div>
                <strong>Small-Cell Privacy Threshold Active (k = 5):</strong> Because fewer than 5 records exist for{' '}
                <strong>{summary.area_name}</strong>, exact counts and per-capita rates are masked as{' '}
                <code>&lt;5</code>. Select a parent District (e.g. Kolkata District) to inspect unmasked aggregates.
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-civic-50 p-3.5 rounded-lg border border-civic-200">
              <span className="text-xs text-civic-600 font-medium">Reported Records</span>
              <div className="text-xl font-bold text-civic-900 mt-1">{summary.total_records}</div>
              <span className="text-xs text-civic-600">Publicly filed</span>
            </div>

            <div className="bg-civic-50 p-3.5 rounded-lg border border-civic-200">
              <span className="text-xs text-civic-600 font-medium">Court-Recorded Outcomes</span>
              <div className="text-xl font-bold text-emerald-800 mt-1">{summary.available_court_outcomes_count}</div>
              <span className="text-xs text-civic-600">Verdicts / dispositions</span>
            </div>

            <div className="bg-civic-50 p-3.5 rounded-lg border border-civic-200">
              <span className="text-xs text-civic-600 font-medium">Night-Time Share</span>
              <div className="text-xl font-bold text-amber-800 mt-1">
                {summary.night_time_share_pct !== null ? `${summary.night_time_share_pct}%` : 'Masked / N/A'}
              </div>
              <span className="text-xs text-civic-600">20:00-05:00 IST</span>
            </div>

            <div className="bg-civic-50 p-3.5 rounded-lg border border-civic-200">
              <span className="text-xs text-civic-600 font-medium">Data Freshness</span>
              <div className="text-xs font-semibold text-civic-900 mt-2 flex items-center space-x-1">
                <Calendar className="w-3.5 h-3.5 text-civic-600" aria-hidden="true" />
                <span>Cutoff: {summary.data_cutoff_date}</span>
              </div>
              <span className="text-xs text-civic-600">From {summary.sources_count} sources</span>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs space-y-2">
            <div className="flex items-center space-x-2 font-semibold text-slate-900">
              <Users className="w-4 h-4 text-slate-700" aria-hidden="true" />
              <span>Sourced Population Normalization</span>
            </div>
            {summary.denominator_used && summary.rate_per_capita !== null ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-slate-700">
                  Rate per 100,000 residents: <strong className="text-slate-950">{summary.rate_per_capita}</strong>
                </span>
                <span className="text-xs text-slate-700 bg-white px-2.5 py-0.5 rounded border border-slate-200">
                  Denominator: {summary.denominator_used}
                </span>
              </div>
            ) : (
              <p className="text-slate-700">
                Population-normalized rates are withheld where cell counts fall below privacy thresholds (N &lt; 5) or
                when an authoritative denominator is unavailable.
              </p>
            )}
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-950 space-y-2">
            <div className="flex items-center space-x-2 font-semibold text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-800 flex-shrink-0" aria-hidden="true" />
              <span>Uncertainty &amp; Data-Quality Caveats</span>
            </div>
            <ul className="list-disc pl-5 space-y-1 text-amber-900">
              {summary.caveats.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
              {summary.uncertainty_notes.map((u, i) => (
                <li key={`u-${i}`} className="font-medium">
                  {u}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <div className="text-center py-6 text-xs text-civic-700">Summary unavailable for {selectedAreaId}.</div>
      )}
    </section>
  );
}
