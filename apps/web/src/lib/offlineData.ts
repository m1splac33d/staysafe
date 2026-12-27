import bundledDemoJson from '../../public/data/kolkata_metro_demo.json';
import type {
  AdministrativeArea,
  AggregateFeatureCollection,
  AreaSummary,
  CaseDetail,
  OfflineBundlePayload,
  OfflinePackageMeta,
  PublicIncident,
  SourceMetadata,
  SystemMetadata,
} from '../../../../packages/shared/types';

export type DataSourceOrigin = 'live_api' | 'cached_package' | 'bundled_demo';

export interface DataResult<T> {
  data: T;
  origin: DataSourceOrigin;
  isStale?: boolean;
  packageId?: string;
}

export interface StoredPackageRecord {
  meta: OfflinePackageMeta;
  bundle: OfflineBundlePayload;
  verifiedAt: string;
}

export const DATA_CACHE_NAME = 'bsm-data-v1';
const IDB_NAME = 'bengal-safety-map-offline';
const IDB_STORE = 'packages';
const API_TIMEOUT_MS = 3500;

const RAW_BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').trim().replace(/\/+$/, '');
const BASE_PATH = RAW_BASE_PATH ? `/${RAW_BASE_PATH.replace(/^\/+/, '')}` : '';
const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL || '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api\/v1$/i, '');
const STATIC_ONLY = process.env.NEXT_PUBLIC_STATIC_ONLY === '1';

export function resolveApiUrl(apiPath: string): string {
  const normalized = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  return API_ORIGIN ? `${API_ORIGIN}${normalized}` : `${BASE_PATH}${normalized}`;
}

export function resolveAssetUrl(rawUrl: string): string {
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  const normalized = rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`;
  if (normalized.startsWith('/api/')) return resolveApiUrl(normalized);
  if (BASE_PATH && normalized.startsWith(`${BASE_PATH}/`)) return normalized;
  return `${BASE_PATH}${normalized}`;
}

interface BundledDemoEnvelope {
  package_meta: OfflinePackageMeta;
  bundle: OfflineBundlePayload;
}

const BUNDLED_ENVELOPE = bundledDemoJson as unknown as BundledDemoEnvelope;

function sortKeysDeep(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortKeysDeep);
  if (val && typeof val === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(val as Record<string, unknown>).sort()) {
      sorted[key] = sortKeysDeep((val as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return val;
}

export async function computeSha256Hex(text: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('WebCrypto SHA-256 is unavailable in this environment.');
  }
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isPackageExpired(expiresAt: string): boolean {
  const ts = Date.parse(expiresAt);
  if (Number.isNaN(ts)) return false;
  return Date.now() > ts;
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'meta.package_id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

async function saveStoredPackage(record: StoredPackageRecord): Promise<void> {
  try {
    const db = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // CacheStorage fallback still applies when IDB is blocked
  }

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(DATA_CACHE_NAME);
      await cache.put(
        resolveAssetUrl(record.meta.download_url),
        new Response(JSON.stringify(record.bundle), {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'X-Checksum-SHA256': record.meta.sha256_checksum,
          },
        })
      );
    } catch {
      // Ignore cache quota errors
    }
  }
}

export async function listStoredPackages(): Promise<StoredPackageRecord[]> {
  try {
    const db = await openIdb();
    const rows = await new Promise<StoredPackageRecord[]>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => resolve((req.result || []) as StoredPackageRecord[]);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (rows.length > 0) return rows;
  } catch {
    // Fallback to CacheStorage
  }

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(DATA_CACHE_NAME);
      const keys = await cache.keys();
      const pkgReq = keys.find(
        (k) =>
          (k.url.includes('/offline-packages/') && k.url.endsWith('/download')) ||
          (k.url.includes('/data/') && k.url.endsWith('.json'))
      );
      if (pkgReq) {
        const match = await cache.match(pkgReq);
        if (match) {
          const bundle = (await match.json()) as OfflineBundlePayload;
          return [
            {
              meta: {
                package_id: bundle.package_id,
                area_code: bundle.area_code,
                area_name: bundle.area_name,
                release_version: bundle.release_version,
                data_cutoff: bundle.data_cutoff,
                record_count: bundle.incidents?.features?.length || 0,
                file_size_bytes: 0,
                sha256_checksum: match.headers.get('X-Checksum-SHA256') || '',
                created_at: bundle.created_at,
                expires_at: bundle.expires_at,
                is_stale: isPackageExpired(bundle.expires_at),
                is_synthetic: bundle.is_synthetic,
                download_url: new URL(pkgReq.url).pathname,
              },
              bundle,
              verifiedAt: new Date().toISOString(),
            },
          ];
        }
      }
    } catch {
      // Ignore
    }
  }

  return [];
}

export async function clearStoredPackages(): Promise<void> {
  try {
    const db = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }

  if (typeof caches !== 'undefined') {
    try {
      await caches.delete(DATA_CACHE_NAME);
    } catch {
      // Ignore
    }
  }
}

async function getActiveOfflineBundle(): Promise<{
  bundle: OfflineBundlePayload;
  origin: DataSourceOrigin;
  isStale: boolean;
}> {
  const stored = await listStoredPackages();
  if (stored.length > 0) {
    const latest = stored[0];
    return {
      bundle: latest.bundle,
      origin: 'cached_package',
      isStale: isPackageExpired(latest.bundle.expires_at),
    };
  }
  return {
    bundle: BUNDLED_ENVELOPE.bundle,
    origin: 'bundled_demo',
    isStale: isPackageExpired(BUNDLED_ENVELOPE.bundle.expires_at),
  };
}

async function fetchLiveJson<T>(url: string): Promise<T> {
  if (STATIC_ONLY && !API_ORIGIN) {
    throw new Error('Static zero-backend mode enabled');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  try {
    const res = await fetch(resolveApiUrl(url), { signal: controller.signal });
    if (!res.ok || res.headers.get('X-BSM-Offline') === '1') {
      throw new Error(`HTTP ${res.status}`);
    }
    const payload = (await res.json()) as T & { is_offline?: boolean };
    if (payload && typeof payload === 'object' && 'is_offline' in payload && payload.is_offline) {
      throw new Error('Offline payload sentinel');
    }
    return payload;
  } finally {
    clearTimeout(timer);
  }
}

function filterIncidentsList(
  items: PublicIncident[],
  timeFilter: 'all' | 'night' | 'day',
  categoryFilter: string
): PublicIncident[] {
  return items.filter((inc) => {
    if (timeFilter === 'night' && inc.is_night !== true) return false;
    if (timeFilter === 'day' && inc.is_night !== false) return false;
    if (categoryFilter && categoryFilter !== 'all' && inc.category_code !== categoryFilter) return false;
    return true;
  });
}

export async function fetchMetadataWithFallback(): Promise<DataResult<SystemMetadata>> {
  try {
    const data = await fetchLiveJson<SystemMetadata>('/api/v1/metadata');
    return { data, origin: 'live_api' };
  } catch {
    const { bundle, origin, isStale } = await getActiveOfflineBundle();
    return {
      data: bundle.metadata || BUNDLED_ENVELOPE.bundle.metadata!,
      origin,
      isStale,
      packageId: bundle.package_id,
    };
  }
}

export async function fetchIncidentsWithFallback(
  timeFilter: 'all' | 'night' | 'day',
  categoryFilter: string
): Promise<DataResult<PublicIncident[]>> {
  let url = `/api/v1/incidents?page_size=100&time_filter=${timeFilter}`;
  if (categoryFilter !== 'all') {
    url += `&category=${encodeURIComponent(categoryFilter)}`;
  }

  try {
    const data = await fetchLiveJson<{ items: PublicIncident[] }>(url);
    return { data: data.items || [], origin: 'live_api' };
  } catch {
    const { bundle, origin, isStale } = await getActiveOfflineBundle();
    const allItems = (bundle.incidents?.features || []).map((f) => f.properties as PublicIncident);
    return {
      data: filterIncidentsList(allItems, timeFilter, categoryFilter),
      origin,
      isStale,
      packageId: bundle.package_id,
    };
  }
}

export async function fetchAggregatesWithFallback(
  timeFilter: 'all' | 'night' | 'day',
  categoryFilter: string
): Promise<DataResult<AggregateFeatureCollection['features']>> {
  let url = `/api/v1/map/aggregates?time_filter=${timeFilter}`;
  if (categoryFilter !== 'all') {
    url += `&category=${encodeURIComponent(categoryFilter)}`;
  }

  try {
    const data = await fetchLiveJson<AggregateFeatureCollection>(url);
    return { data: data.features || [], origin: 'live_api' };
  } catch {
    const { bundle, origin, isStale } = await getActiveOfflineBundle();
    let features = bundle.aggregates?.features || [];
    if (categoryFilter !== 'all') {
      features = features.filter(
        (f) => !f.properties.dominant_category || f.properties.dominant_category === categoryFilter
      );
    }
    return {
      data: features,
      origin,
      isStale,
      packageId: bundle.package_id,
    };
  }
}

export async function fetchAreasWithFallback(): Promise<DataResult<AdministrativeArea[]>> {
  try {
    const data = await fetchLiveJson<AdministrativeArea[]>('/api/v1/areas');
    return { data, origin: 'live_api' };
  } catch {
    const { bundle, origin, isStale } = await getActiveOfflineBundle();
    return {
      data: bundle.areas || BUNDLED_ENVELOPE.bundle.areas || [],
      origin,
      isStale,
      packageId: bundle.package_id,
    };
  }
}

export async function fetchAreaSummaryWithFallback(areaId: string): Promise<DataResult<AreaSummary | null>> {
  try {
    const data = await fetchLiveJson<AreaSummary>(`/api/v1/areas/${encodeURIComponent(areaId)}/summary`);
    return { data, origin: 'live_api' };
  } catch {
    const { bundle, origin, isStale } = await getActiveOfflineBundle();
    const summary = bundle.area_summaries?.[areaId] || BUNDLED_ENVELOPE.bundle.area_summaries?.[areaId] || null;
    return { data: summary, origin, isStale, packageId: bundle.package_id };
  }
}

export async function fetchCaseDetailWithFallback(casePublicId: string): Promise<DataResult<CaseDetail | null>> {
  try {
    const data = await fetchLiveJson<CaseDetail>(`/api/v1/cases/${encodeURIComponent(casePublicId)}`);
    return { data, origin: 'live_api' };
  } catch {
    const { bundle, origin, isStale } = await getActiveOfflineBundle();
    const detail = bundle.cases?.[casePublicId] || BUNDLED_ENVELOPE.bundle.cases?.[casePublicId] || null;
    return { data: detail, origin, isStale, packageId: bundle.package_id };
  }
}

export async function fetchSourcesAndMethodologyWithFallback(): Promise<
  DataResult<{ sources: SourceMetadata[]; methodology: Record<string, unknown> | null }>
> {
  try {
    const [sources, methodology] = await Promise.all([
      fetchLiveJson<SourceMetadata[]>('/api/v1/sources'),
      fetchLiveJson<Record<string, unknown>>('/api/v1/methodology'),
    ]);
    return { data: { sources, methodology }, origin: 'live_api' };
  } catch {
    const { bundle, origin, isStale } = await getActiveOfflineBundle();
    return {
      data: {
        sources: bundle.source_manifest || BUNDLED_ENVELOPE.bundle.source_manifest,
        methodology: bundle.methodology || BUNDLED_ENVELOPE.bundle.methodology || null,
      },
      origin,
      isStale,
      packageId: bundle.package_id,
    };
  }
}

export async function fetchOfflinePackagesWithFallback(): Promise<DataResult<OfflinePackageMeta[]>> {
  try {
    const data = await fetchLiveJson<OfflinePackageMeta[]>('/api/v1/offline-packages');
    return { data, origin: 'live_api' };
  } catch {
    return {
      data: [BUNDLED_ENVELOPE.package_meta],
      origin: 'bundled_demo',
      isStale: isPackageExpired(BUNDLED_ENVELOPE.package_meta.expires_at),
      packageId: BUNDLED_ENVELOPE.package_meta.package_id,
    };
  }
}

export async function downloadAndVerifyPackage(pkg: OfflinePackageMeta): Promise<{
  record: StoredPackageRecord;
  rawText: string;
  computedSha256: string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(resolveAssetUrl(pkg.download_url), { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} downloading package`);
    }
    const rawText = await res.text();
    const parsed = JSON.parse(rawText) as OfflineBundlePayload | BundledDemoEnvelope;
    const bundle: OfflineBundlePayload = 'bundle' in parsed ? parsed.bundle : parsed;

    // Verify exact response bytes first; if formatting differs (e.g., static JSON snapshot), verify canonical sorted keys
    let computedSha256 = await computeSha256Hex(rawText);
    const expectedSha = (res.headers.get('X-Checksum-SHA256') || pkg.sha256_checksum || '').toLowerCase();
    if (expectedSha && computedSha256 !== expectedSha) {
      const canonicalText = JSON.stringify(sortKeysDeep(bundle));
      const canonicalSha = await computeSha256Hex(canonicalText);
      if (canonicalSha !== expectedSha) {
        throw new Error(
          `SHA-256 verification failed (expected ${expectedSha.slice(0, 12)}..., got ${computedSha256.slice(0, 12)}...)`
        );
      }
      computedSha256 = canonicalSha;
    }

    const record: StoredPackageRecord = {
      meta: {
        ...pkg,
        sha256_checksum: expectedSha || computedSha256,
        is_stale: isPackageExpired(bundle.expires_at || pkg.expires_at),
      },
      bundle,
      verifiedAt: new Date().toISOString(),
    };
    await saveStoredPackage(record);
    return { record, rawText, computedSha256 };
  } finally {
    clearTimeout(timer);
  }
}

export async function submitFeedbackStrict(payload: {
  subject_type: string;
  reference_id: string | null;
  report_text: string;
  contact_email: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  if (STATIC_ONLY && !API_ORIGIN) {
    return {
      ok: false,
      error:
        'This server-free static deployment operates offline/read-only without a live governance backend. Connect an API server to submit dataset corrections.',
    };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error: 'You are currently offline. Corrections require a live backend connection and were not submitted.',
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(resolveApiUrl('/api/v1/feedback'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        ok: false,
        error: `Server returned HTTP ${res.status}. Your report was not saved.`,
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Could not reach the governance backend. Your report was not submitted.',
    };
  } finally {
    clearTimeout(timer);
  }
}
