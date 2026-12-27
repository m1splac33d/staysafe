/**
 * Bengal Safety Map - Resilient Unified Data Service
 *
 * Operates out of the box in Built-in Offline Demo Mode using local SQLite data.
 * When configured with a verified API URL, dispatches live queries and syncs to SQLite.
 * Normalizes user-entered URLs and automatically falls back to SQLite when offline.
 */

import {
  AreaSummary,
  CaseDetail,
  OfflinePackageMeta,
  PublicIncident,
  SourceMetadata,
} from '../types/shared';
import { useAppStore } from '../store/useAppStore';
import { localDatabase } from './localDatabase';

const FETCH_TIMEOUT_MS = 4000;

export function normalizeApiBaseUrl(rawUrl: string): string {
  let clean = (rawUrl || '').trim();
  while (clean.endsWith('/')) {
    clean = clean.slice(0, -1);
  }
  if (clean.endsWith('/api/v1')) {
    clean = clean.slice(0, -'/api/v1'.length);
  }
  if (clean.endsWith('/api')) {
    clean = clean.slice(0, -'/api'.length);
  }
  return clean;
}

export async function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(id);
    return response;
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
}

export const api = {
  async getMetadata() {
    const { dataMode, apiUrl, isOfflineSimulated, setConnectionStatus } = useAppStore.getState();
    const baseUrl = normalizeApiBaseUrl(apiUrl);

    if (dataMode === 'demo' || !baseUrl || isOfflineSimulated) {
      setConnectionStatus('offline_demo');
      return localDatabase.getMetadata();
    }

    try {
      const res = await fetchWithTimeout(`${baseUrl}/api/v1/metadata`);
      if (res.ok) {
        setConnectionStatus('connected');
        return await res.json();
      }
      throw new Error(`HTTP ${res.status}`);
    } catch {
      setConnectionStatus('cached_fallback');
      return localDatabase.getMetadata();
    }
  },

  async getIncidents(
    timeFilter = 'all',
    category = 'all',
    page = 1
  ): Promise<{ items: PublicIncident[]; total: number }> {
    const { dataMode, apiUrl, isOfflineSimulated, setConnectionStatus } = useAppStore.getState();
    const baseUrl = normalizeApiBaseUrl(apiUrl);

    if (dataMode === 'demo' || !baseUrl || isOfflineSimulated) {
      setConnectionStatus('offline_demo');
      return localDatabase.getIncidents(timeFilter, category, page);
    }

    try {
      let url = `${baseUrl}/api/v1/incidents?page=${page}&page_size=100&time_filter=${timeFilter}`;
      if (category !== 'all') {
        url += `&category=${encodeURIComponent(category)}`;
      }
      const res = await fetchWithTimeout(url);
      if (res.ok) {
        setConnectionStatus('connected');
        return await res.json();
      }
      throw new Error(`HTTP ${res.status}`);
    } catch {
      setConnectionStatus('cached_fallback');
      return localDatabase.getIncidents(timeFilter, category, page);
    }
  },

  async getAggregates(timeFilter = 'all', category = 'all') {
    const { dataMode, apiUrl, isOfflineSimulated, setConnectionStatus } = useAppStore.getState();
    const baseUrl = normalizeApiBaseUrl(apiUrl);

    if (dataMode === 'demo' || !baseUrl || isOfflineSimulated) {
      setConnectionStatus('offline_demo');
      return localDatabase.getAggregates(timeFilter, category);
    }

    try {
      let url = `${baseUrl}/api/v1/map/aggregates?time_filter=${timeFilter}`;
      if (category !== 'all') {
        url += `&category=${encodeURIComponent(category)}`;
      }
      const res = await fetchWithTimeout(url);
      if (res.ok) {
        setConnectionStatus('connected');
        return await res.json();
      }
      throw new Error(`HTTP ${res.status}`);
    } catch {
      setConnectionStatus('cached_fallback');
      return localDatabase.getAggregates(timeFilter, category);
    }
  },

  async getAreaSummary(areaId: string): Promise<AreaSummary> {
    const { dataMode, apiUrl, isOfflineSimulated, setConnectionStatus } = useAppStore.getState();
    const baseUrl = normalizeApiBaseUrl(apiUrl);

    if (dataMode === 'demo' || !baseUrl || isOfflineSimulated) {
      setConnectionStatus('offline_demo');
      return localDatabase.getAreaSummary(areaId);
    }

    try {
      const res = await fetchWithTimeout(`${baseUrl}/api/v1/areas/${encodeURIComponent(areaId)}/summary`);
      if (res.ok) {
        setConnectionStatus('connected');
        return await res.json();
      }
      throw new Error(`HTTP ${res.status}`);
    } catch {
      setConnectionStatus('cached_fallback');
      return localDatabase.getAreaSummary(areaId);
    }
  },

  async getCaseDetail(casePublicId: string): Promise<CaseDetail> {
    const { dataMode, apiUrl, isOfflineSimulated, setConnectionStatus } = useAppStore.getState();
    const baseUrl = normalizeApiBaseUrl(apiUrl);

    if (dataMode === 'demo' || !baseUrl || isOfflineSimulated) {
      setConnectionStatus('offline_demo');
      const localCase = await localDatabase.getCaseDetail(casePublicId);
      if (localCase) return localCase;
      throw new Error('Case record not found in offline dataset.');
    }

    try {
      const res = await fetchWithTimeout(`${baseUrl}/api/v1/cases/${encodeURIComponent(casePublicId)}`);
      if (res.ok) {
        setConnectionStatus('connected');
        return await res.json();
      }
      throw new Error(`HTTP ${res.status}`);
    } catch {
      setConnectionStatus('cached_fallback');
      const fallback = await localDatabase.getCaseDetail(casePublicId);
      if (fallback) return fallback;
      throw new Error('Case record not found in offline bundle.');
    }
  },

  async getSources(): Promise<SourceMetadata[]> {
    const { dataMode, apiUrl, isOfflineSimulated, setConnectionStatus } = useAppStore.getState();
    const baseUrl = normalizeApiBaseUrl(apiUrl);

    if (dataMode === 'demo' || !baseUrl || isOfflineSimulated) {
      setConnectionStatus('offline_demo');
      return localDatabase.getSources();
    }

    try {
      const res = await fetchWithTimeout(`${baseUrl}/api/v1/sources`);
      if (res.ok) {
        setConnectionStatus('connected');
        return await res.json();
      }
      throw new Error(`HTTP ${res.status}`);
    } catch {
      setConnectionStatus('cached_fallback');
      return localDatabase.getSources();
    }
  },

  async getOfflinePackages(): Promise<OfflinePackageMeta[]> {
    const { dataMode, apiUrl, isOfflineSimulated, setConnectionStatus } = useAppStore.getState();
    const baseUrl = normalizeApiBaseUrl(apiUrl);

    if (dataMode === 'demo' || !baseUrl || isOfflineSimulated) {
      setConnectionStatus('offline_demo');
      return localDatabase.getOfflinePackages();
    }

    try {
      const res = await fetchWithTimeout(`${baseUrl}/api/v1/offline-packages`);
      if (res.ok) {
        setConnectionStatus('connected');
        return await res.json();
      }
      throw new Error(`HTTP ${res.status}`);
    } catch {
      setConnectionStatus('cached_fallback');
      return localDatabase.getOfflinePackages();
    }
  },

  async downloadOfflinePackage(packageId: string): Promise<{ bundle: any; rawText: string; headerChecksum: string | null }> {
    const { dataMode, apiUrl, isOfflineSimulated, setConnectionStatus } = useAppStore.getState();
    const baseUrl = normalizeApiBaseUrl(apiUrl);

    if (dataMode === 'demo' || !baseUrl || isOfflineSimulated) {
      setConnectionStatus('offline_demo');
      const bundle = await localDatabase.getOfflineBundle(packageId);
      return { bundle, rawText: JSON.stringify(bundle), headerChecksum: null };
    }

    try {
      const res = await fetchWithTimeout(`${baseUrl}/api/v1/offline-packages/${encodeURIComponent(packageId)}/download`, 12000);
      if (res.ok) {
        setConnectionStatus('connected');
        const rawText = await res.text();
        return {
          bundle: JSON.parse(rawText),
          rawText,
          headerChecksum: res.headers.get('X-Checksum-SHA256'),
        };
      }
      throw new Error(`HTTP ${res.status}`);
    } catch {
      setConnectionStatus('cached_fallback');
      const bundle = await localDatabase.getOfflineBundle(packageId);
      return { bundle, rawText: JSON.stringify(bundle), headerChecksum: null };
    }
  },
};
