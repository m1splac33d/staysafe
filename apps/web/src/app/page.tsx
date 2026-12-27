'use client';

import React, { useEffect, useState } from 'react';
import {
  Map as MapIcon,
  Moon,
  Building2,
  HardDrive,
  BookOpen,
  MessageSquare,
  Search,
  Filter,
  Wifi,
  WifiOff,
  Database,
} from 'lucide-react';

import MapComponent from '../components/MapComponent';
import NightLensView from '../components/NightLensView';
import AreaSummaryView from '../components/AreaSummaryView';
import OfflineHub from '../components/OfflineHub';
import CaseDetailModal from '../components/CaseDetailModal';
import SourcesModal from '../components/SourcesModal';
import FeedbackModal from '../components/FeedbackModal';

import taxonomyData from '../../../../packages/shared/taxonomy.json';
import { AggregateFeature, PublicIncident } from '../../../../packages/shared/types';
import {
  DataSourceOrigin,
  fetchAggregatesWithFallback,
  fetchIncidentsWithFallback,
  fetchMetadataWithFallback,
} from '../lib/offlineData';

type ActiveTab = 'map' | 'night' | 'summary' | 'offline';

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('map');
  const [timeFilter, setTimeFilter] = useState<'all' | 'night' | 'day'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [incidents, setIncidents] = useState<PublicIncident[]>([]);
  const [allTimeIncidents, setAllTimeIncidents] = useState<PublicIncident[]>([]);
  const [aggregates, setAggregates] = useState<AggregateFeature[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataOrigin, setDataOrigin] = useState<DataSourceOrigin>('bundled_demo');
  const [isStaleData, setIsStaleData] = useState(false);
  const [releaseLabel, setReleaseLabel] = useState('synthetic_demo_v1');

  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [showSourcesModal, setShowSourcesModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [selectedAreaId, setSelectedAreaId] = useState<string>('ward_kmc_central');

  // Support PWA shortcut links (/?tab=night, /?tab=offline)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (tabParam === 'night') {
      setActiveTab('night');
      setTimeFilter('night');
    } else if (tabParam === 'summary' || tabParam === 'offline' || tabParam === 'map') {
      setActiveTab(tabParam);
    }

    fetchMetadataWithFallback().then((res) => {
      setReleaseLabel(res.data.active_release_version || 'synthetic_demo_v1');
    });
  }, []);

  // Fetch filtered incidents + aggregates AND unfiltered-time dataset for Night-Time Lens accuracy
  useEffect(() => {
    let active = true;
    setLoading(true);

    const loadAllTime =
      timeFilter === 'all'
        ? Promise.resolve(null)
        : fetchIncidentsWithFallback('all', categoryFilter);

    Promise.all([
      fetchIncidentsWithFallback(timeFilter, categoryFilter),
      fetchAggregatesWithFallback(timeFilter, categoryFilter),
      loadAllTime,
    ])
      .then(([incRes, aggRes, allRes]) => {
        if (!active) return;
        setIncidents(incRes.data);
        setAllTimeIncidents(allRes ? allRes.data : incRes.data);
        setAggregates(aggRes.data);
        setDataOrigin(incRes.origin);
        setIsStaleData(Boolean(incRes.isStale));
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [timeFilter, categoryFilter]);

  const matchesSearch = (inc: PublicIncident) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      inc.category_name.toLowerCase().includes(q) ||
      inc.administrative_area_name.toLowerCase().includes(q) ||
      inc.district_name.toLowerCase().includes(q) ||
      inc.public_id.toLowerCase().includes(q)
    );
  };

  const filteredIncidents = incidents.filter(matchesSearch);
  const filteredAllTimeIncidents = allTimeIncidents.filter(matchesSearch);

  const originStatusBadge = (() => {
    if (dataOrigin === 'live_api') {
      return (
        <span className="civic-badge bg-emerald-50 text-emerald-900 border border-emerald-200 gap-1">
          <Wifi className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
          <span>Live API ({releaseLabel})</span>
        </span>
      );
    }
    if (dataOrigin === 'cached_package') {
      return (
        <span className="civic-badge bg-blue-50 text-blue-900 border border-blue-200 gap-1">
          <Database className="w-3.5 h-3.5 text-blue-800" aria-hidden="true" />
          <span>Offline Cached Bundle{isStaleData ? ' (Expired)' : ''}</span>
        </span>
      );
    }
    return (
      <span className="civic-badge bg-amber-50 text-amber-950 border border-amber-300 gap-1">
        <WifiOff className="w-3.5 h-3.5 text-amber-900" aria-hidden="true" />
        <span>Offline Demo Bundle ({releaseLabel})</span>
      </span>
    );
  })();

  return (
    <div className="flex-1 flex flex-col max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-5">
      {/* Primary Navigation & Control Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-civic-200 pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-bengal-primary flex items-center justify-center text-white font-bold text-sm shadow-sm flex-shrink-0">
            BS
          </div>
          <div>
            <h1 className="text-xl font-bold text-civic-900 tracking-tight">Bengal Safety Map</h1>
            <p className="text-xs text-civic-600 font-medium">Public Civic Transparency &amp; Night-Time Lens</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="civic-badge bg-blue-50 text-blue-900 border border-blue-200">
              Pilot: Greater Kolkata
            </span>
            {originStatusBadge}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSourcesModal(true)}
            className="min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border border-civic-300 bg-white hover:bg-civic-50 text-civic-800 text-xs font-semibold flex items-center space-x-1.5 transition-colors shadow-sm"
          >
            <BookOpen className="w-3.5 h-3.5 text-civic-600" aria-hidden="true" />
            <span>Sources &amp; Methodology</span>
          </button>
          <button
            type="button"
            onClick={() => setShowFeedbackModal(true)}
            className="min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border border-civic-300 bg-white hover:bg-civic-50 text-civic-800 text-xs font-semibold flex items-center space-x-1.5 transition-colors shadow-sm"
          >
            <MessageSquare className="w-3.5 h-3.5 text-civic-600" aria-hidden="true" />
            <span>Report Correction</span>
          </button>
        </div>
      </header>

      {/* Screen View Mode Selector Tabs */}
      <nav aria-label="Primary application views" className="border-b border-civic-200 pb-2">
        <div role="tablist" aria-label="Dashboard sections" className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'map'}
            onClick={() => {
              setActiveTab('map');
              setTimeFilter('all');
            }}
            className={`min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg text-xs font-bold flex items-center space-x-2 transition-colors ${
              activeTab === 'map'
                ? 'bg-bengal-primary text-white shadow-sm'
                : 'text-civic-700 hover:text-civic-900 hover:bg-civic-100'
            }`}
          >
            <MapIcon className="w-4 h-4" aria-hidden="true" />
            <span>Explore Map</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'night'}
            onClick={() => {
              setActiveTab('night');
              setTimeFilter('night');
            }}
            className={`min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg text-xs font-bold flex items-center space-x-2 transition-colors ${
              activeTab === 'night'
                ? 'bg-slate-900 text-amber-200 shadow-sm border border-slate-800'
                : 'text-civic-700 hover:text-civic-900 hover:bg-civic-100'
            }`}
          >
            <Moon className="w-4 h-4 text-amber-500" aria-hidden="true" />
            <span>Night-Time Lens</span>
            <span className="text-xs bg-amber-400/20 px-1.5 py-0.5 rounded text-amber-200">20:00-05:00</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'summary'}
            onClick={() => setActiveTab('summary')}
            className={`min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg text-xs font-bold flex items-center space-x-2 transition-colors ${
              activeTab === 'summary'
                ? 'bg-bengal-primary text-white shadow-sm'
                : 'text-civic-700 hover:text-civic-900 hover:bg-civic-100'
            }`}
          >
            <Building2 className="w-4 h-4" aria-hidden="true" />
            <span>Area Summary</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'offline'}
            onClick={() => setActiveTab('offline')}
            className={`min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg text-xs font-bold flex items-center space-x-2 transition-colors ${
              activeTab === 'offline'
                ? 'bg-bengal-primary text-white shadow-sm'
                : 'text-civic-700 hover:text-civic-900 hover:bg-civic-100'
            }`}
          >
            <HardDrive className="w-4 h-4" aria-hidden="true" />
            <span>Offline Packages</span>
          </button>
        </div>
      </nav>

      {/* Filter and Search Bar */}
      {(activeTab === 'map' || activeTab === 'night') && (
        <div className="bg-white p-3.5 rounded-xl border border-civic-200 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1 sm:flex-initial">
              <label htmlFor="incident-search" className="sr-only">
                Search ward, district, ID, or category
              </label>
              <Search className="w-4 h-4 text-civic-600 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                id="incident-search"
                type="search"
                placeholder="Search ward, district, or category..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-[40px] pl-8 pr-3 py-1.5 border border-civic-300 rounded-lg text-xs text-civic-900 bg-civic-50 placeholder:text-civic-600"
              />
            </div>

            <div className="flex items-center space-x-2">
              <Filter className="w-4 h-4 text-civic-600 flex-shrink-0" aria-hidden="true" />
              <label htmlFor="category-filter" className="sr-only">
                Filter by controlled category
              </label>
              <select
                id="category-filter"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="min-h-[40px] border border-civic-300 rounded-lg px-2.5 py-1.5 bg-white text-civic-900 font-medium"
              >
                <option value="all">All Controlled Categories</option>
                {taxonomyData.categories.map((cat) => (
                  <option key={cat.code} value={cat.code}>
                    {cat.name}
                    {cat.sensitivity_tier === 'critical' ? ' (Suppressed Pins)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activeTab === 'map' && (
            <div className="flex items-center space-x-1 bg-civic-100 p-1 rounded-lg self-start md:self-auto" role="group" aria-label="Time window filter">
              <button
                type="button"
                aria-pressed={timeFilter === 'all'}
                onClick={() => setTimeFilter('all')}
                className={`min-h-[36px] px-3 py-1 rounded text-xs font-semibold transition-colors ${
                  timeFilter === 'all' ? 'bg-white text-civic-900 shadow-sm' : 'text-civic-700 hover:text-civic-900'
                }`}
              >
                All Times
              </button>
              <button
                type="button"
                aria-pressed={timeFilter === 'night'}
                onClick={() => setTimeFilter('night')}
                className={`min-h-[36px] px-3 py-1 rounded text-xs font-semibold flex items-center space-x-1 transition-colors ${
                  timeFilter === 'night'
                    ? 'bg-slate-900 text-amber-200 shadow-sm'
                    : 'text-civic-700 hover:text-civic-900'
                }`}
              >
                <Moon className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                <span>Night (20-05)</span>
              </button>
              <button
                type="button"
                aria-pressed={timeFilter === 'day'}
                onClick={() => setTimeFilter('day')}
                className={`min-h-[36px] px-3 py-1 rounded text-xs font-semibold transition-colors ${
                  timeFilter === 'day' ? 'bg-white text-civic-900 shadow-sm' : 'text-civic-700 hover:text-civic-900'
                }`}
              >
                Day (05-20)
              </button>
            </div>
          )}
        </div>
      )}

      <main className="space-y-6">
        {loading && (activeTab === 'map' || activeTab === 'night') ? (
          <div className="civic-card p-12 text-center text-xs text-civic-600" role="status">
            Loading Greater Kolkata spatial records...
          </div>
        ) : activeTab === 'map' ? (
          <MapComponent
            incidents={filteredIncidents}
            aggregates={aggregates}
            center={[22.5726, 88.3639]}
            zoom={11.5}
            onSelectCase={(caseId) => setSelectedCaseId(caseId)}
            isNightLensActive={false}
          />
        ) : activeTab === 'night' ? (
          <div className="space-y-6">
            <NightLensView incidents={filteredAllTimeIncidents} />
            <MapComponent
              incidents={filteredIncidents}
              aggregates={aggregates}
              center={[22.5726, 88.3639]}
              zoom={11.5}
              onSelectCase={(caseId) => setSelectedCaseId(caseId)}
              isNightLensActive={true}
            />
          </div>
        ) : activeTab === 'summary' ? (
          <AreaSummaryView
            selectedAreaId={selectedAreaId}
            onSelectArea={(areaId) => setSelectedAreaId(areaId)}
          />
        ) : (
          <OfflineHub />
        )}
      </main>

      {selectedCaseId && (
        <CaseDetailModal casePublicId={selectedCaseId} onClose={() => setSelectedCaseId(null)} />
      )}
      {showSourcesModal && <SourcesModal onClose={() => setShowSourcesModal(false)} />}
      {showFeedbackModal && <FeedbackModal onClose={() => setShowFeedbackModal(false)} />}
    </div>
  );
}
