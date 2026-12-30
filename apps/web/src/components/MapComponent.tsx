'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { AggregateFeature, PublicIncident } from '../../../../packages/shared/types';
import { GREATER_KOLKATA_ZONES } from '../data/kolkataBoundaries';
import { PILOT_QUICK_ZONES, buildPrivacySafeMapData } from '../lib/mapData';
import { MapProviderId, resolveBasemapStyle } from '../lib/mapProvider';
import { ChevronDown, ChevronUp, EyeOff, Info, Layers, List, MapPin, Scale, WifiOff } from 'lucide-react';

interface MapComponentProps {
  incidents: PublicIncident[];
  aggregates: AggregateFeature[];
  center: [number, number]; // [lat, lon]
  zoom: number;
  onSelectCase: (casePublicId: string) => void;
  isNightLensActive: boolean;
}

const RAW_BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').trim().replace(/\/+$/, '');
const BASE_PATH = RAW_BASE_PATH ? `/${RAW_BASE_PATH.replace(/^\/+/, '')}` : '';

function findFirstSymbolLayerId(map: any): string | undefined {
  const style = map.getStyle();
  const layers = style?.layers || [];
  const found = layers.find((l: any) => l.type === 'symbol' && !String(l.id).startsWith('bsm-'));
  return found?.id;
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
  const maplibreModuleRef = useRef<any>(null);
  const cameraRef = useRef<{ center: [number, number]; zoom: number; bearing: number; pitch: number }>({
    center: [center[1], center[0]],
    zoom,
    bearing: 0,
    pitch: 0,
  });
  const latestDataRef = useRef({ incidents, aggregates, isNightLensActive });

  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<PublicIncident | null>(null);
  const [selectedZone, setSelectedZone] = useState<AggregateFeature | null>(null);
  const [selectedQuickZoneId, setSelectedQuickZoneId] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'map' | 'table'>('map');
  const [showKmcWards, setShowKmcWards] = useState(false);
  const [showLegend, setShowLegend] = useState(true);
  const [kmcWardsData, setKmcWardsData] = useState<any | null>(null);
  const [providerMeta, setProviderMeta] = useState<{
    id: MapProviderId;
    notice?: string;
    isFallback: boolean;
  }>({ id: 'openfreemap', isFallback: false });

  const safeMapData = useMemo(
    () => buildPrivacySafeMapData(incidents, aggregates),
    [incidents, aggregates]
  );

  useEffect(() => {
    latestDataRef.current = { incidents, aggregates, isNightLensActive };
  }, [incidents, aggregates, isNightLensActive]);

  const attachCivicOverlays = useCallback(
    (
      map: any,
      providerId: MapProviderId,
      dataSnapshot: ReturnType<typeof buildPrivacySafeMapData>,
      nightMode: boolean,
      wardsGeoJson: any | null,
      wardsVisible: boolean,
      highlightAreaId: string
    ) => {
      const beforeSymbolId = findFirstSymbolLayerId(map);
      const useNotoFont = providerId !== 'maptiler';

      if (!map.getSource('bsm-municipalities')) {
        map.addSource('bsm-municipalities', {
          type: 'geojson',
          data: GREATER_KOLKATA_ZONES,
        });
      }
      if (!map.getLayer('bsm-municipalities-fill')) {
        map.addLayer(
          {
            id: 'bsm-municipalities-fill',
            type: 'fill',
            source: 'bsm-municipalities',
            paint: {
              'fill-color': nightMode ? '#3b82f6' : '#1e3a8a',
              'fill-opacity': [
                'case',
                ['==', ['get', 'area_id'], highlightAreaId],
                0.14,
                0.03,
              ],
            },
          },
          beforeSymbolId
        );
      }
      if (!map.getLayer('bsm-municipalities-line')) {
        map.addLayer(
          {
            id: 'bsm-municipalities-line',
            type: 'line',
            source: 'bsm-municipalities',
            paint: {
              'line-color': nightMode ? '#60a5fa' : '#1d4ed8',
              'line-width': ['case', ['==', ['get', 'area_id'], highlightAreaId], 2.2, 1.3],
              'line-opacity': 0.65,
              'line-dasharray': [3, 2],
            },
          },
          beforeSymbolId
        );
      }

      if (wardsGeoJson && !map.getSource('bsm-kmc-wards')) {
        map.addSource('bsm-kmc-wards', {
          type: 'geojson',
          data: wardsGeoJson,
        });
      }
      if (wardsGeoJson && !map.getLayer('bsm-kmc-wards-line')) {
        map.addLayer(
          {
            id: 'bsm-kmc-wards-line',
            type: 'line',
            source: 'bsm-kmc-wards',
            layout: {
              visibility: wardsVisible ? 'visible' : 'none',
            },
            paint: {
              'line-color': nightMode ? '#94a3b8' : '#475569',
              'line-width': 0.9,
              'line-opacity': 0.5,
            },
          },
          beforeSymbolId
        );
      }

      if (!map.getSource('bsm-aggregates')) {
        map.addSource('bsm-aggregates', {
          type: 'geojson',
          data: dataSnapshot.aggregatesGeoJson,
        });
      }
      if (!map.getLayer('bsm-aggregate-hubs')) {
        map.addLayer({
          id: 'bsm-aggregate-hubs',
          type: 'circle',
          source: 'bsm-aggregates',
          maxzoom: 12.6,
          paint: {
            'circle-radius': 15,
            'circle-color': [
              'case',
              ['==', ['get', 'is_suppressed'], true],
              nightMode ? '#334155' : '#475569',
              nightMode ? '#4338ca' : '#1e3a8a',
            ],
            'circle-opacity': 0.88,
            'circle-stroke-width': 2,
            'circle-stroke-color': '#ffffff',
          },
        });
      }
      if (!map.getLayer('bsm-aggregate-labels')) {
        map.addLayer({
          id: 'bsm-aggregate-labels',
          type: 'symbol',
          source: 'bsm-aggregates',
          maxzoom: 12.6,
          layout: {
            'text-field': ['get', 'label'],
            ...(useNotoFont ? { 'text-font': ['Noto Sans Regular'] } : {}),
            'text-size': 11,
            'text-allow-overlap': true,
          },
          paint: {
            'text-color': '#ffffff',
          },
        });
      }

      if (!map.getSource('bsm-incidents')) {
        map.addSource('bsm-incidents', {
          type: 'geojson',
          data: dataSnapshot.incidentsGeoJson,
          cluster: true,
          clusterMaxZoom: 12,
          clusterRadius: 42,
        });
      }
      if (!map.getLayer('bsm-incident-clusters')) {
        map.addLayer({
          id: 'bsm-incident-clusters',
          type: 'circle',
          source: 'bsm-incidents',
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': nightMode ? '#4f46e5' : '#1e3a8a',
            'circle-radius': ['step', ['get', 'point_count'], 17, 5, 21, 15, 25],
            'circle-stroke-width': 2.5,
            'circle-stroke-color': '#ffffff',
          },
        });
      }
      if (!map.getLayer('bsm-incident-cluster-count')) {
        map.addLayer({
          id: 'bsm-incident-cluster-count',
          type: 'symbol',
          source: 'bsm-incidents',
          filter: ['has', 'point_count'],
          layout: {
            'text-field': ['get', 'point_count_abbreviated'],
            ...(useNotoFont ? { 'text-font': ['Noto Sans Regular'] } : {}),
            'text-size': 12,
            'text-allow-overlap': true,
          },
          paint: {
            'text-color': '#ffffff',
          },
        });
      }
      if (!map.getLayer('bsm-incident-points')) {
        map.addLayer({
          id: 'bsm-incident-points',
          type: 'circle',
          source: 'bsm-incidents',
          filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-radius': 7.5,
            'circle-color': [
              'match',
              ['get', 'is_night'],
              'night',
              '#d97706',
              'day',
              '#2563eb',
              '#64748b',
            ],
            'circle-stroke-width': 2.5,
            'circle-stroke-color': '#ffffff',
          },
        });
      }
    },
    []
  );

  // Initialize MapLibre once for map view
  useEffect(() => {
    if (viewMode !== 'map' || !mapContainerRef.current) return;
    let isMounted = true;

    async function initMap() {
      try {
        const maplibre = await import('maplibre-gl');
        if (!isMounted || !mapContainerRef.current) return;
        maplibreModuleRef.current = maplibre.default;

        const theme = isNightLensActive ? 'dark' : 'light';
        const resolved = await resolveBasemapStyle(theme, maplibre.default);
        if (!isMounted || !mapContainerRef.current) return;

        setProviderMeta({
          id: resolved.providerUsed,
          notice: resolved.notice,
          isFallback: resolved.isFallback,
        });

        const map = new maplibre.default.Map({
          container: mapContainerRef.current,
          center: cameraRef.current.center,
          zoom: cameraRef.current.zoom,
          bearing: cameraRef.current.bearing,
          pitch: cameraRef.current.pitch,
          attributionControl: false,
          style: resolved.style,
        });

        map.addControl(
          new maplibre.default.NavigationControl({ showCompass: true, visualizePitch: true }),
          'bottom-right'
        );
        map.addControl(
          new maplibre.default.ScaleControl({ maxWidth: 110, unit: 'metric' }),
          'bottom-left'
        );
        map.addControl(
          new maplibre.default.AttributionControl({
            compact: true,
            customAttribution: resolved.attribution,
          }),
          'bottom-right'
        );

        const syncOverlays = () => {
          const snapshot = buildPrivacySafeMapData(
            latestDataRef.current.incidents,
            latestDataRef.current.aggregates
          );
          attachCivicOverlays(
            map,
            resolved.providerUsed,
            snapshot,
            latestDataRef.current.isNightLensActive,
            kmcWardsData,
            showKmcWards,
            selectedQuickZoneId
          );
        };

        map.on('load', syncOverlays);
        map.on('style.load', syncOverlays);

        map.on('moveend', () => {
          const c = map.getCenter();
          cameraRef.current = {
            center: [c.lng, c.lat],
            zoom: map.getZoom(),
            bearing: map.getBearing(),
            pitch: map.getPitch(),
          };
        });

        map.on('click', 'bsm-incident-clusters', async (e: any) => {
          const features = map.queryRenderedFeatures(e.point, { layers: ['bsm-incident-clusters'] });
          const clusterId = features?.[0]?.properties?.cluster_id;
          const src = map.getSource('bsm-incidents') as any;
          const clusterGeom = features?.[0]?.geometry as { coordinates?: [number, number] } | undefined;
          if (!src || clusterId === undefined || !clusterGeom?.coordinates) return;
          try {
            const expansionZoom = await src.getClusterExpansionZoom(clusterId);
            map.easeTo({
              center: clusterGeom.coordinates,
              zoom: Math.min(expansionZoom, 15),
            });
          } catch {
            // Ignore cluster expansion cancellation
          }
        });

        map.on('click', 'bsm-incident-points', (e: any) => {
          const pid = e.features?.[0]?.properties?.public_id;
          const matched = latestDataRef.current.incidents.find((i) => i.public_id === pid) || null;
          setSelectedZone(null);
          setSelectedIncident(matched);
        });

        map.on('click', 'bsm-aggregate-hubs', (e: any) => {
          const cellId = e.features?.[0]?.properties?.cell_id;
          const matched =
            latestDataRef.current.aggregates.find((a) => a.properties.cell_id === cellId) || null;
          setSelectedIncident(null);
          setSelectedZone(matched);
        });

        for (const layerId of ['bsm-incident-clusters', 'bsm-incident-points', 'bsm-aggregate-hubs']) {
          map.on('mouseenter', layerId, () => {
            map.getCanvas().style.cursor = 'pointer';
          });
          map.on('mouseleave', layerId, () => {
            map.getCanvas().style.cursor = '';
          });
        }

        map.on('error', () => {
          // Keep resilient against individual missing tile glyphs while preserving overlays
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
  }, [viewMode]);

  // Smoothly switch Day/Night basemap theme without destroying MapLibre camera state
  useEffect(() => {
    const map = mapRef.current;
    const maplibre = maplibreModuleRef.current;
    if (!map || !maplibre || viewMode !== 'map') return;

    let cancelled = false;
    async function switchTheme() {
      const theme = isNightLensActive ? 'dark' : 'light';
      const resolved = await resolveBasemapStyle(theme, maplibre);
      if (cancelled || !mapRef.current) return;
      setProviderMeta({
        id: resolved.providerUsed,
        notice: resolved.notice,
        isFallback: resolved.isFallback,
      });
      mapRef.current.setStyle(resolved.style);
    }
    switchTheme();

    return () => {
      cancelled = true;
    };
  }, [isNightLensActive, viewMode]);

  // Update GeoJSON sources smoothly when incident filters change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const aggSrc = map.getSource('bsm-aggregates');
    const incSrc = map.getSource('bsm-incidents');
    if (aggSrc) aggSrc.setData(safeMapData.aggregatesGeoJson);
    if (incSrc) incSrc.setData(safeMapData.incidentsGeoJson);
  }, [safeMapData]);

  // Load DataMeet 141 KMC Wards lazily when toggled on
  useEffect(() => {
    const map = mapRef.current;
    if (!showKmcWards) {
      if (map && map.getLayer('bsm-kmc-wards-line')) {
        map.setLayoutProperty('bsm-kmc-wards-line', 'visibility', 'none');
      }
      return;
    }

    let cancelled = false;
    async function ensureWards() {
      let geo = kmcWardsData;
      if (!geo) {
        try {
          const res = await fetch(`${BASE_PATH}/data/kmc_wards.geojson`);
          if (res.ok) {
            geo = await res.json();
            if (!cancelled) setKmcWardsData(geo);
          }
        } catch {
          return;
        }
      }
      if (!cancelled && mapRef.current && geo) {
        attachCivicOverlays(
          mapRef.current,
          providerMeta.id,
          safeMapData,
          isNightLensActive,
          geo,
          true,
          selectedQuickZoneId
        );
        if (mapRef.current.getLayer('bsm-kmc-wards-line')) {
          mapRef.current.setLayoutProperty('bsm-kmc-wards-line', 'visibility', 'visible');
        }
      }
    }
    ensureWards();

    return () => {
      cancelled = true;
    };
  }, [showKmcWards, kmcWardsData, attachCivicOverlays, providerMeta.id, safeMapData, isNightLensActive, selectedQuickZoneId]);

  const handleQuickZoneChange = (zoneId: string) => {
    setSelectedQuickZoneId(zoneId);
    const target = PILOT_QUICK_ZONES.find((z) => z.id === zoneId);
    if (!target) return;

    if (zoneId === 'all') {
      setSelectedZone(null);
    } else {
      const matchedAgg = aggregates.find((a) => a.properties.area_id === zoneId) || null;
      setSelectedIncident(null);
      setSelectedZone(matchedAgg);
    }

    const map = mapRef.current;
    if (map) {
      map.flyTo({ center: target.center, zoom: target.zoom, essential: true });
      if (map.getLayer('bsm-municipalities-fill')) {
        map.setPaintProperty('bsm-municipalities-fill', 'fill-opacity', [
          'case',
          ['==', ['get', 'area_id'], zoneId],
          0.14,
          0.03,
        ]);
      }
    }
  };

  const providerBadgeLabel = (() => {
    if (providerMeta.id === 'pmtiles') return 'Protomaps Offline Tiles';
    if (providerMeta.id === 'maptiler') return 'MapTiler Vector';
    if (providerMeta.id === 'offline_geojson') return 'Offline Boundaries';
    return 'OSM Vector (OpenFreeMap)';
  })();

  return (
    <section
      aria-label="Spatial public safety map and accessible table"
      className="relative w-full rounded-xl overflow-hidden border border-civic-200 bg-white flex flex-col shadow-sm"
    >
      {/* Non-overlapping Top Map Control Toolbar */}
      <div className="bg-white border-b border-civic-200 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 z-10">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center space-x-1.5">
            <MapPin className="w-4 h-4 text-bengal-primary flex-shrink-0" aria-hidden="true" />
            <label htmlFor="quick-zone-jump" className="sr-only">
              Fly to municipality or zone
            </label>
            <select
              id="quick-zone-jump"
              value={selectedQuickZoneId}
              onChange={(e) => handleQuickZoneChange(e.target.value)}
              className="min-h-[36px] border border-civic-300 rounded-lg px-2.5 py-1 bg-civic-50 text-civic-900 font-semibold text-xs"
            >
              {PILOT_QUICK_ZONES.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowKmcWards((prev) => !prev)}
            aria-pressed={showKmcWards}
            className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors ${
              showKmcWards
                ? 'bg-bengal-primary text-white border-bengal-primary'
                : 'bg-white text-civic-800 border-civic-300 hover:bg-civic-50'
            }`}
          >
            KMC Wards (141)
          </button>

          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border ${
              providerMeta.isFallback
                ? 'bg-amber-50 text-amber-900 border-amber-300'
                : 'bg-civic-50 text-civic-800 border-civic-200'
            }`}
          >
            {providerMeta.isFallback && <WifiOff className="w-3 h-3" aria-hidden="true" />}
            <span>{providerBadgeLabel}</span>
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

      {providerMeta.notice && viewMode === 'map' && (
        <div className="bg-amber-50 border-b border-amber-200 px-3 sm:px-4 py-1.5 text-xs text-amber-950 flex items-center space-x-2">
          <Info className="w-3.5 h-3.5 text-amber-800 flex-shrink-0" aria-hidden="true" />
          <span>{providerMeta.notice}</span>
        </div>
      )}

      {viewMode === 'map' ? (
        <div className="relative w-full flex flex-col">
          <div className="relative w-full h-[430px] sm:h-[540px] lg:h-[600px]">
            {!webglUnavailable ? (
              <div
                ref={mapContainerRef}
                role="region"
                aria-label="Greater Kolkata interactive geographic map"
                className="w-full h-full"
              />
            ) : (
              /* Non-WebGL Offline Interactive Boundary Fallback */
              <div
                role="region"
                aria-label="Greater Kolkata spatial fallback canvas"
                className={`w-full h-full relative ${isNightLensActive ? 'bg-slate-900' : 'bg-slate-100'}`}
              >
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
              </div>
            )}

            {/* Collapsible Compact Cartographic Legend */}
            <div className="absolute top-3 left-3 z-20 max-w-[230px]">
              <button
                type="button"
                onClick={() => setShowLegend((v) => !v)}
                aria-expanded={showLegend}
                className="px-2.5 py-1.5 rounded-lg bg-white/95 hover:bg-white border border-civic-300 shadow-sm text-xs font-semibold text-civic-900 flex items-center space-x-1.5"
              >
                <span>Map Legend</span>
                {showLegend ? (
                  <ChevronUp className="w-3.5 h-3.5 text-civic-600" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-civic-600" aria-hidden="true" />
                )}
              </button>

              {showLegend && (
                <div className="mt-1.5 p-2.5 rounded-lg bg-white/95 border border-civic-200 shadow-md text-xs text-civic-800 space-y-1.5">
                  <div className="flex items-center space-x-2">
                    <span className="w-3 h-3 rounded-full bg-amber-600 border border-white shadow-sm flex-shrink-0" aria-hidden="true" />
                    <span>Night (20:00–05:00 IST)</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="w-3 h-3 rounded-full bg-blue-600 border border-white shadow-sm flex-shrink-0" aria-hidden="true" />
                    <span>Day (05:00–20:00 IST)</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="w-3.5 h-3.5 rounded-full bg-bengal-primary border border-white shadow-sm flex-shrink-0" aria-hidden="true" />
                    <span>Generalized Cluster / Cell</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="w-3.5 h-0.5 border-t-2 border-dashed border-blue-700 flex-shrink-0" aria-hidden="true" />
                    <span>Municipal Boundary</span>
                  </div>
                  <p className="text-[11px] text-civic-600 border-t border-civic-100 pt-1">
                    {safeMapData.plottableCount} plotted (~500m / ward centroid); {safeMapData.suppressedCount} restricted-category records hidden.
                  </p>
                </div>
              )}
            </div>

            {/* Selected Zone Summary Drawer (Respects k-anonymity: never drills down when suppressed) */}
            {selectedZone && (
              <div className="absolute bottom-10 left-3 right-3 sm:left-auto sm:right-12 sm:w-96 bg-white p-4 rounded-xl shadow-xl border border-civic-200 z-40">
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
                      Small-cell privacy safeguard active (N &lt; 5). Sub-ward coordinates are snapped to ward centroid
                      and drill-down is disabled.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Selected Incident Drawer */}
            {selectedIncident && (
              <div className="absolute bottom-10 left-3 right-3 sm:left-auto sm:right-12 sm:w-96 bg-white p-4 rounded-xl shadow-xl border border-civic-200 z-40">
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
                Points represent reported public records generalized to ~500m cells or ward centroids. Historical
                reporting data only; does <strong>not</strong> predict danger or rate areas as unsafe.
              </span>
            </div>
            {safeMapData.suppressedCount > 0 && (
              <div className="inline-flex items-center space-x-1 text-amber-900 bg-amber-50 px-2.5 py-1 rounded border border-amber-300 flex-shrink-0 self-start sm:self-auto">
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{safeMapData.suppressedCount} sensitive records coordinate-suppressed</span>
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
