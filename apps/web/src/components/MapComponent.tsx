'use client';

import React, { useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { AggregateFeature, PublicIncident } from '../../../../packages/shared/types';
import { GREATER_KOLKATA_ZONES, HOOGHLY_RIVER_CORRIDOR } from '../data/kolkataBoundaries';
import { EyeOff, Info, Layers, List, Scale } from 'lucide-react';

interface MapComponentProps {
  incidents: PublicIncident[];
  aggregates: AggregateFeature[];
  center: [number, number]; // [lat, lon]
  zoom: number;
  onSelectCase: (casePublicId: string) => void;
  isNightLensActive: boolean;
}

export default function MapComponent({
  incidents,
  aggregates,
  center,
  zoom,
  onSelectCase,
  isNightLensActive,
}: MapComponentProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<PublicIncident | null>(null);
  const [selectedZone, setSelectedZone] = useState<AggregateFeature | null>(null);
  const [viewMode, setViewMode] = useState<'map' | 'table'>('map');

  const plottableIncidents = incidents.filter(
    (inc) => inc.latitude !== null && inc.longitude !== null
  );
  const suppressedIncidents = incidents.filter(
    (inc) => inc.latitude === null || inc.longitude === null
  );

  const incidentsGeoJson = {
    type: 'FeatureCollection' as const,
    features: plottableIncidents.map((inc) => ({
      type: 'Feature' as const,
      id: inc.public_id,
      geometry: {
        type: 'Point' as const,
        coordinates: [inc.longitude as number, inc.latitude as number],
      },
      properties: {
        public_id: inc.public_id,
        category_name: inc.category_name,
        is_night: inc.is_night === true ? 'night' : inc.is_night === false ? 'day' : 'unknown',
      },
    })),
  };

  const aggregatesGeoJson = {
    type: 'FeatureCollection' as const,
    features: aggregates.map((agg) => ({
      type: 'Feature' as const,
      id: agg.id,
      geometry: agg.geometry,
      properties: {
        ...agg.properties,
        label: String(agg.properties.total_count),
      },
    })),
  };

  // Initialize self-contained offline MapLibre GL JS vector map (zero external tiles or API keys)
  useEffect(() => {
    if (viewMode !== 'map' || !mapContainerRef.current) return;
    let isMounted = true;

    async function initMap() {
      try {
        const maplibre = await import('maplibre-gl');
        if (!isMounted || !mapContainerRef.current) return;

        const map = new maplibre.default.Map({
          container: mapContainerRef.current,
          center: [center[1], center[0]],
          zoom,
          attributionControl: false,
          style: {
            version: 8,
            sources: {
              zones: { type: 'geojson', data: GREATER_KOLKATA_ZONES as any },
              river: { type: 'geojson', data: HOOGHLY_RIVER_CORRIDOR as any },
              aggregates: { type: 'geojson', data: aggregatesGeoJson as any },
              incidents: { type: 'geojson', data: incidentsGeoJson as any },
            },
            layers: [
              {
                id: 'background',
                type: 'background',
                paint: { 'background-color': isNightLensActive ? '#0f172a' : '#f1f5f9' },
              },
              {
                id: 'zones-fill',
                type: 'fill',
                source: 'zones',
                paint: {
                  'fill-color': isNightLensActive ? '#1e293b' : '#ffffff',
                  'fill-opacity': 0.85,
                },
              },
              {
                id: 'zones-outline',
                type: 'line',
                source: 'zones',
                paint: {
                  'line-color': isNightLensActive ? '#475569' : '#94a3b8',
                  'line-width': 1.5,
                },
              },
              {
                id: 'river-line',
                type: 'line',
                source: 'river',
                paint: {
                  'line-color': isNightLensActive ? '#1e3a8a' : '#93c5fd',
                  'line-width': 14,
                  'line-opacity': 0.75,
                },
              },
              {
                id: 'aggregate-hubs',
                type: 'circle',
                source: 'aggregates',
                paint: {
                  'circle-radius': 17,
                  'circle-color': [
                    'case',
                    ['==', ['get', 'is_suppressed'], true],
                    '#475569',
                    isNightLensActive ? '#4f46e5' : '#1e3a8a',
                  ],
                  'circle-stroke-width': 2,
                  'circle-stroke-color': '#ffffff',
                },
              },
              {
                id: 'incident-points',
                type: 'circle',
                source: 'incidents',
                paint: {
                  'circle-radius': 7,
                  'circle-color': [
                    'match',
                    ['get', 'is_night'],
                    'night',
                    '#d97706',
                    'day',
                    '#2563eb',
                    '#64748b',
                  ],
                  'circle-stroke-width': 2,
                  'circle-stroke-color': '#ffffff',
                },
              },
            ],
          },
        });

        map.addControl(new maplibre.default.NavigationControl({ showCompass: false }), 'bottom-right');

        map.on('click', 'incident-points', (e: any) => {
          const pid = e.features?.[0]?.properties?.public_id;
          const matched = incidents.find((i) => i.public_id === pid) || null;
          setSelectedZone(null);
          setSelectedIncident(matched);
        });

        map.on('click', 'aggregate-hubs', (e: any) => {
          const cellId = e.features?.[0]?.properties?.cell_id;
          const matched = aggregates.find((a) => a.properties.cell_id === cellId) || null;
          setSelectedIncident(null);
          setSelectedZone(matched);
        });

        map.on('error', () => {
          // Keep non-fatal fallback intact
        });

        mapRef.current = map;
        setWebglUnavailable(false);
      } catch {
        if (isMounted) setWebglUnavailable(true);
      }
    }

    initMap();

    return () => {
      isMounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, isNightLensActive]);

  // Keep GeoJSON layers updated cleanly without recreating MapLibre instance
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const aggSrc = map.getSource('aggregates');
    const incSrc = map.getSource('incidents');
    if (aggSrc) aggSrc.setData(aggregatesGeoJson);
    if (incSrc) incSrc.setData(incidentsGeoJson);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incidents, aggregates]);

  return (
    <section
      aria-label="Spatial public safety map and accessible table"
      className="relative w-full rounded-xl overflow-hidden border border-civic-200 bg-white flex flex-col shadow-sm"
    >
      {/* Non-overlapping Top Map Control Toolbar */}
      <div className="bg-white border-b border-civic-200 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 z-10">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-civic-900">Spatial View:</span>
          <span className="text-civic-700">Greater Kolkata Pilot (500m Generalized Grids)</span>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-civic-100 text-civic-800 font-medium">
            <span className="w-2 h-2 rounded-full bg-amber-600" aria-hidden="true" /> Night
            <span className="w-2 h-2 rounded-full bg-blue-600 ml-1" aria-hidden="true" /> Day
          </span>
        </div>

        <button
          type="button"
          onClick={() => setViewMode(viewMode === 'map' ? 'table' : 'map')}
          aria-pressed={viewMode === 'table'}
          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-civic-300 bg-white hover:bg-civic-50 text-civic-800 text-xs font-semibold flex items-center space-x-1.5 transition-colors"
        >
          {viewMode === 'map' ? (
            <>
              <List className="w-4 h-4 text-civic-600" aria-hidden="true" />
              <span>Accessible Table View ({incidents.length})</span>
            </>
          ) : (
            <>
              <Layers className="w-4 h-4 text-civic-600" aria-hidden="true" />
              <span>Interactive Map View</span>
            </>
          )}
        </button>
      </div>

      {viewMode === 'map' ? (
        <div className="relative w-full flex flex-col">
          <div className="relative w-full h-[420px] sm:h-[520px] lg:h-[580px]">
            {!webglUnavailable ? (
              <div
                ref={mapContainerRef}
                role="region"
                aria-label="Greater Kolkata vector map"
                className="w-full h-full"
              />
            ) : (
              /* Non-WebGL Offline Interactive Canvas Fallback */
              <div
                role="region"
                aria-label="Greater Kolkata spatial grid canvas fallback"
                className={`w-full h-full relative ${isNightLensActive ? 'bg-slate-900' : 'bg-slate-100'}`}
              >
                <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-60" aria-hidden="true">
                  <path
                    d="M 220 0 Q 240 200 210 380 T 190 580"
                    fill="none"
                    stroke={isNightLensActive ? '#1e3a8a' : '#93c5fd'}
                    strokeWidth="36"
                    strokeLinecap="round"
                  />
                </svg>

                {aggregates.map((agg) => {
                  const coords = agg.geometry.coordinates as number[];
                  const lon = coords[0] ?? 88.36;
                  const lat = coords[1] ?? 22.57;
                  const xPct = Math.min(Math.max(((lon - 88.25) / (88.52 - 88.25)) * 100, 10), 90);
                  const yPct = Math.min(Math.max((1 - (lat - 22.45) / (22.68 - 22.45)) * 100, 10), 90);
                  const isSupp = agg.properties.is_suppressed;

                  return (
                    <button
                      key={agg.id}
                      type="button"
                      onClick={() => {
                        setSelectedIncident(null);
                        setSelectedZone(agg);
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center font-bold text-xs shadow-md border-2 border-white z-20 ${
                        isSupp
                          ? 'bg-civic-700 text-white'
                          : isNightLensActive
                          ? 'bg-indigo-600 text-white'
                          : 'bg-bengal-primary text-white'
                      }`}
                      style={{ left: `${xPct}%`, top: `${yPct}%` }}
                      aria-label={`Zone ${agg.properties.area_name || agg.id}: ${agg.properties.total_count} reported records`}
                    >
                      {agg.properties.total_count}
                    </button>
                  );
                })}

                {plottableIncidents.map((inc) => {
                  const xPct = Math.min(Math.max(((inc.longitude! - 88.25) / (88.52 - 88.25)) * 100, 12), 88);
                  const yPct = Math.min(Math.max((1 - (inc.latitude! - 22.45) / (22.68 - 22.45)) * 100, 12), 88);
                  return (
                    <button
                      key={inc.public_id}
                      type="button"
                      onClick={() => {
                        setSelectedZone(null);
                        setSelectedIncident(inc);
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center z-30 rounded-full"
                      style={{ left: `${xPct}%`, top: `${yPct}%` }}
                      aria-label={`Incident ${inc.public_id}: ${inc.category_name}`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full border-2 border-white shadow-sm block ${
                          inc.is_night === true ? 'bg-amber-600' : inc.is_night === false ? 'bg-blue-600' : 'bg-civic-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Accessible Keyboard Zone Quick-Select Chips */}
            {aggregates.length > 0 && (
              <div className="absolute top-3 left-3 z-20 flex flex-wrap gap-1.5 max-w-[calc(100%-24px)] pointer-events-none">
                {aggregates.slice(0, 7).map((agg) => (
                  <button
                    key={agg.id}
                    type="button"
                    onClick={() => {
                      setSelectedIncident(null);
                      setSelectedZone(agg);
                    }}
                    className="pointer-events-auto px-2.5 py-1 rounded-md bg-white/95 hover:bg-civic-50 text-civic-900 border border-civic-300 shadow-sm text-xs font-medium"
                  >
                    {(agg.properties.area_name || agg.id).split('(')[0].trim()}: <strong>{agg.properties.total_count}</strong>
                  </button>
                ))}
              </div>
            )}

            {/* Selected Zone Summary Drawer (Respects k-anonymity: never drills down when suppressed) */}
            {selectedZone && (
              <div className="absolute bottom-4 left-4 right-4 md:left-auto md:right-4 md:w-96 bg-white p-4 rounded-xl shadow-xl border border-civic-200 z-40">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <span className="civic-badge bg-civic-100 text-civic-800 mb-1">Zone Aggregate</span>
                    <h4 className="font-semibold text-civic-900 text-sm">
                      {selectedZone.properties.area_name || selectedZone.id}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedZone(null)}
                    className="min-w-[36px] min-h-[36px] text-civic-700 hover:text-civic-950 font-bold rounded-md hover:bg-civic-100"
                    aria-label="Close zone summary"
                  >
                    ×
                  </button>
                </div>
                <div className="mt-3 text-xs space-y-1.5 text-civic-700 border-t border-civic-100 pt-2.5">
                  <div className="flex justify-between">
                    <span>Total Reported Records:</span>
                    <span className="font-bold text-civic-900">{selectedZone.properties.total_count}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Night / Day Breakdown:</span>
                    <span className="font-medium">
                      {selectedZone.properties.night_count} night / {selectedZone.properties.day_count} day
                    </span>
                  </div>
                  {selectedZone.properties.is_suppressed && (
                    <p className="text-amber-900 bg-amber-50 border border-amber-200 rounded p-2 mt-2">
                      Small-cell privacy safeguard active (N &lt; 5). Individual drill-down disabled to protect privacy.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Selected Incident Drawer */}
            {selectedIncident && (
              <div className="absolute bottom-4 left-4 right-4 md:left-auto md:right-4 md:w-96 bg-white p-4 rounded-xl shadow-xl border border-civic-200 z-40">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <span className="civic-badge bg-civic-100 text-civic-800 mb-1">{selectedIncident.public_id}</span>
                    <h4 className="font-semibold text-civic-900 text-sm">{selectedIncident.category_name}</h4>
                    <p className="text-xs text-civic-600">
                      {selectedIncident.administrative_area_name}, {selectedIncident.district_name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedIncident(null)}
                    className="min-w-[36px] min-h-[36px] text-civic-700 hover:text-civic-950 text-sm font-bold rounded-md hover:bg-civic-100"
                    aria-label="Close incident details"
                  >
                    ×
                  </button>
                </div>

                <div className="mt-3 text-xs space-y-1.5 text-civic-700 border-t border-civic-100 pt-2.5">
                  <div className="flex justify-between">
                    <span>Time Window:</span>
                    <span className="font-medium">
                      {selectedIncident.is_night === true
                        ? 'Night-time (20:00-05:00 IST)'
                        : selectedIncident.is_night === false
                        ? 'Day-time (05:00-20:00 IST)'
                        : 'Unknown incident time'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Spatial Privacy:</span>
                    <span className="font-mono text-civic-800 font-medium">
                      {selectedIncident.spatial_precision === 'exact_suppressed'
                        ? 'Zero coordinate pins (Suppressed)'
                        : selectedIncident.spatial_precision}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Source Citation:</span>
                    <span className="text-bengal-primary font-medium truncate max-w-[190px]">
                      {selectedIncident.source_name}
                    </span>
                  </div>
                </div>

                {selectedIncident.has_case_timeline && selectedIncident.case_public_id && (
                  <div className="mt-3 pt-2.5 border-t border-civic-100">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCase(selectedIncident.case_public_id!);
                        setSelectedIncident(null);
                      }}
                      className="w-full min-h-[40px] bg-bengal-primary hover:bg-blue-800 text-white py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center space-x-1.5 transition-colors"
                    >
                      <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>View Procedural Case Status Timeline</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Disclaimer Banner */}
          <div className="bg-white border-t border-civic-200 px-4 py-2.5 text-xs text-civic-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start sm:items-center space-x-2">
              <Info className="w-4 h-4 text-civic-600 flex-shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
              <span>
                Points represent reported public records generalized to ~500m cells. This tool provides historical
                reporting data only and does <strong>not</strong> predict danger or rate any location as unsafe.
              </span>
            </div>
            {suppressedIncidents.length > 0 && (
              <div className="inline-flex items-center space-x-1 text-amber-900 bg-amber-50 px-2.5 py-1 rounded border border-amber-300 flex-shrink-0 self-start sm:self-auto">
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{suppressedIncidents.length} sensitive records coordinate-suppressed</span>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Accessible Alternative Table View */
        <div className="w-full bg-white overflow-x-auto p-4 text-civic-900">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-civic-900">Accessible Incident Records Table</h3>
            <p className="text-xs text-civic-600">
              Complete tabular listing of public incidents for screen readers and keyboard navigation.
            </p>
          </div>
          {incidents.length === 0 ? (
            <div className="py-8 text-center text-xs text-civic-600 border border-civic-200 rounded-lg">
              No public records match the active category or search filter. Reset filters to view all pilot records.
            </div>
          ) : (
            <table className="w-full text-xs text-left border border-civic-200 rounded-lg overflow-hidden">
              <caption className="sr-only">
                Public incident records with category, area, time window, spatial precision, and legal timeline links.
              </caption>
              <thead className="bg-civic-100 text-civic-800 uppercase font-semibold">
                <tr>
                  <th scope="col" className="p-2.5 border-b">Public ID</th>
                  <th scope="col" className="p-2.5 border-b">Category</th>
                  <th scope="col" className="p-2.5 border-b">Area / Zone</th>
                  <th scope="col" className="p-2.5 border-b">Time Window</th>
                  <th scope="col" className="p-2.5 border-b">Spatial Precision</th>
                  <th scope="col" className="p-2.5 border-b">Legal Timeline</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((inc) => (
                  <tr key={inc.public_id} className="border-b hover:bg-civic-50 transition-colors">
                    <td className="p-2.5 font-mono font-medium">{inc.public_id}</td>
                    <td className="p-2.5 font-medium">{inc.category_name}</td>
                    <td className="p-2.5">{inc.administrative_area_name}</td>
                    <td className="p-2.5">
                      {inc.is_night === true ? (
                        <span className="text-amber-900 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded font-medium">
                          Night (20:00-05:00)
                        </span>
                      ) : inc.is_night === false ? (
                        <span className="text-blue-900 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded font-medium">
                          Day (05:00-20:00)
                        </span>
                      ) : (
                        <span className="text-civic-700 bg-civic-100 px-1.5 py-0.5 rounded">Unknown Time</span>
                      )}
                    </td>
                    <td className="p-2.5 text-civic-700 font-mono">
                      {inc.spatial_precision === 'exact_suppressed' ? (
                        <span className="text-rose-800 font-semibold">Strictly Suppressed</span>
                      ) : (
                        inc.spatial_precision
                      )}
                    </td>
                    <td className="p-2.5">
                      {inc.has_case_timeline && inc.case_public_id ? (
                        <button
                          type="button"
                          onClick={() => onSelectCase(inc.case_public_id!)}
                          className="text-bengal-primary hover:underline font-semibold inline-flex items-center space-x-1 min-h-[36px]"
                        >
                          <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>View Timeline</span>
                        </button>
                      ) : (
                        <span className="text-civic-600">No linked case</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}
