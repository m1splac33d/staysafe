import type { Source as PmtilesSource } from 'pmtiles';
import { PMTiles, Protocol } from 'pmtiles';
import { DARK, LIGHT, layers as protomapsLayers } from '@protomaps/basemaps';
import { GREATER_KOLKATA_ZONES, HOOGHLY_RIVER_CORRIDOR } from '../data/kolkataBoundaries';

export type MapProviderId = 'openfreemap' | 'pmtiles' | 'maptiler' | 'offline_geojson';
export type MapTheme = 'light' | 'dark';

export interface BasemapResolution {
  style: any;
  providerUsed: MapProviderId;
  attribution: string;
  isFallback: boolean;
  notice?: string;
}

export interface OfflineBasemapInfo {
  id: string;
  name: string;
  bbox: [number, number, number, number];
  minZoom: number;
  maxZoom: number;
  sizeBytes: number;
  sha256: string;
  downloadUrl: string;
  attribution: string;
}

export interface CachedBasemapRecord {
  id: string;
  blob: Blob;
  sha256: string;
  sizeBytes: number;
  cachedAt: string;
}

const RAW_BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').trim().replace(/\/+$/, '');
const BASE_PATH = RAW_BASE_PATH ? `/${RAW_BASE_PATH.replace(/^\/+/, '')}` : '';
const CONFIGURED_PROVIDER = ((process.env.NEXT_PUBLIC_MAP_PROVIDER || 'openfreemap').trim().toLowerCase() ||
  'openfreemap') as MapProviderId;
const MAPTILER_KEY = (process.env.NEXT_PUBLIC_MAPTILER_KEY || '').trim();
const CUSTOM_PMTILES_URL = (process.env.NEXT_PUBLIC_PMTILES_URL || '').trim();

const BASEMAP_IDB_NAME = 'bengal-safety-map-basemap';
const BASEMAP_IDB_STORE = 'archives';
const BASEMAP_RECORD_ID = 'kolkata_metro_basemap_v1';

export const OFFLINE_BASEMAP_PACKAGE: OfflineBasemapInfo = {
  id: BASEMAP_RECORD_ID,
  name: 'Greater Kolkata Offline Basemap (OpenStreetMap Vector Tiles, Zoom 0-14)',
  bbox: [88.2, 22.4, 88.55, 22.75],
  minZoom: 0,
  maxZoom: 14,
  sizeBytes: 8689973,
  sha256: 'f28b72ab316768f6736f3346c97d04d02e0186a03dcd6d2222f804ff522b4dca',
  downloadUrl: `${BASE_PATH}/data/kolkata_metro_basemap.pmtiles`,
  attribution: 'Protomaps © OpenStreetMap contributors (ODbL)',
};

const OPENFREEMAP_POSITRON_URL = 'https://tiles.openfreemap.org/styles/positron';
const STYLE_TIMEOUT_MS = 5000;

let cachedPositronStyle: any | null = null;
let sharedPmtilesProtocol: Protocol | null = null;

/**
 * Custom PMTiles source reading random byte slices directly from an offline IndexedDB Blob.
 * Avoids requiring HTTP Range request support once the regional archive is downloaded.
 */
class CachedBlobPmtilesSource implements PmtilesSource {
  private readonly blob: Blob;
  private readonly key: string;

  constructor(key: string, blob: Blob) {
    this.key = key;
    this.blob = blob;
  }

  getKey(): string {
    return this.key;
  }

  async getBytes(offset: number, length: number): Promise<{ data: ArrayBuffer }> {
    const end = Math.min(offset + length, this.blob.size);
    const slice = this.blob.slice(offset, end);
    const data = await slice.arrayBuffer();
    return { data };
  }
}

export function getConfiguredMapProvider(): MapProviderId {
  if (
    CONFIGURED_PROVIDER === 'openfreemap' ||
    CONFIGURED_PROVIDER === 'pmtiles' ||
    CONFIGURED_PROVIDER === 'maptiler' ||
    CONFIGURED_PROVIDER === 'offline_geojson'
  ) {
    return CONFIGURED_PROVIDER;
  }
  return 'openfreemap';
}

export function ensurePmtilesProtocol(maplibreModule: any): Protocol {
  if (!sharedPmtilesProtocol) {
    sharedPmtilesProtocol = new Protocol();
    maplibreModule.addProtocol('pmtiles', sharedPmtilesProtocol.tile);
  }
  return sharedPmtilesProtocol;
}

function openBasemapIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(BASEMAP_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BASEMAP_IDB_STORE)) {
        db.createObjectStore(BASEMAP_IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function getCachedBasemapArchive(): Promise<CachedBasemapRecord | null> {
  try {
    const db = await openBasemapIdb();
    const record = await new Promise<CachedBasemapRecord | null>((resolve, reject) => {
      const tx = db.transaction(BASEMAP_IDB_STORE, 'readonly');
      const req = tx.objectStore(BASEMAP_IDB_STORE).get(BASEMAP_RECORD_ID);
      req.onsuccess = () => resolve((req.result as CachedBasemapRecord | undefined) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

export async function clearCachedBasemapArchive(): Promise<void> {
  try {
    const db = await openBasemapIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BASEMAP_IDB_STORE, 'readwrite');
      tx.objectStore(BASEMAP_IDB_STORE).delete(BASEMAP_RECORD_ID);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IDB errors
  }
}

async function computeBufferSha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('WebCrypto SHA-256 unavailable');
  }
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function downloadAndCachePmtilesBasemap(): Promise<CachedBasemapRecord> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  try {
    const res = await fetch(OFFLINE_BASEMAP_PACKAGE.downloadUrl, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching offline basemap archive`);
    }
    const buf = await res.arrayBuffer();
    const sha256 = await computeBufferSha256Hex(buf);
    if (sha256.toLowerCase() !== OFFLINE_BASEMAP_PACKAGE.sha256.toLowerCase()) {
      throw new Error(`Basemap SHA-256 mismatch (expected ${OFFLINE_BASEMAP_PACKAGE.sha256.slice(0, 12)}...)`);
    }
    const blob = new Blob([buf], { type: 'application/vnd.pmtiles' });
    const record: CachedBasemapRecord = {
      id: BASEMAP_RECORD_ID,
      blob,
      sha256,
      sizeBytes: buf.byteLength,
      cachedAt: new Date().toISOString(),
    };
    const db = await openBasemapIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BASEMAP_IDB_STORE, 'readwrite');
      tx.objectStore(BASEMAP_IDB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return record;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Restyles OpenFreeMap's Positron OpenMapTiles style into a calm, legible Night-Time civic dark palette
 * without dropping road hierarchy, Hooghly waterways, railways, boundaries, sprites, or glyph URLs.
 */
export function applyNightCivicTheme(positronStyle: any): any {
  const clone = JSON.parse(JSON.stringify(positronStyle));
  if (Array.isArray(clone.layers)) {
    clone.layers = clone.layers.map((layer: any) => {
      const id = String(layer.id || '');
      const paint = { ...(layer.paint || {}) };

      if (id === 'background') {
        paint['background-color'] = '#0b1220';
      } else if (id === 'water') {
        paint['fill-color'] = '#132744';
      } else if (id === 'waterway') {
        paint['line-color'] = '#1e3a5f';
      } else if (id === 'park' || id === 'landcover_wood') {
        paint['fill-color'] = '#10211c';
      } else if (id === 'landuse_residential') {
        paint['fill-color'] = '#111b2d';
      } else if (id === 'building') {
        paint['fill-color'] = '#192438';
        paint['fill-outline-color'] = '#24324a';
      } else if (id.includes('motorway_casing') || id.includes('major_casing')) {
        paint['line-color'] = '#0f172a';
      } else if (id.includes('motorway_inner') || id.includes('motorway_subtle') || id.includes('bridge_inner')) {
        paint['line-color'] = '#475569';
      } else if (id.includes('major_inner') || id.includes('major_subtle')) {
        paint['line-color'] = '#334155';
      } else if (id === 'highway_minor' || id === 'highway_path' || id === 'road_pier') {
        paint['line-color'] = '#243147';
      } else if (id.startsWith('railway')) {
        paint['line-color'] = id.includes('dashline') ? '#475569' : '#64748b';
      } else if (id.startsWith('boundary')) {
        paint['line-color'] = '#64748b';
      } else if (layer.type === 'symbol') {
        paint['text-color'] = id.startsWith('water') ? '#93c5fd' : '#e2e8f0';
        paint['text-halo-color'] = '#0b1220';
        paint['text-halo-width'] = 1.5;
      }
      return { ...layer, paint };
    });
  }
  return clone;
}

export function buildProtomapsStyle(theme: MapTheme, pmtilesSourceUrl: string): any {
  const flavor = theme === 'dark' ? DARK : LIGHT;
  const spriteFlavor = theme === 'dark' ? 'dark' : 'light';
  return {
    version: 8,
    glyphs: `${BASE_PATH}/map-assets/fonts/{fontstack}/{range}.pbf`,
    sprite: `${BASE_PATH}/map-assets/sprites/v4/${spriteFlavor}`,
    sources: {
      protomaps: {
        type: 'vector',
        url: pmtilesSourceUrl,
        attribution: 'Protomaps © OpenStreetMap contributors',
      },
    },
    layers: protomapsLayers('protomaps', flavor, { lang: 'en' }),
  };
}

export function buildOfflineGeoJsonFallbackStyle(theme: MapTheme): any {
  const isDark = theme === 'dark';
  return {
    version: 8,
    glyphs: `${BASE_PATH}/map-assets/fonts/{fontstack}/{range}.pbf`,
    sources: {
      'offline-zones': {
        type: 'geojson',
        data: GREATER_KOLKATA_ZONES,
      },
      'offline-water': {
        type: 'geojson',
        data: HOOGHLY_RIVER_CORRIDOR,
      },
    },
    layers: [
      {
        id: 'offline-background',
        type: 'background',
        paint: { 'background-color': isDark ? '#0b1220' : '#f1f5f9' },
      },
      {
        id: 'offline-zones-fill',
        type: 'fill',
        source: 'offline-zones',
        paint: {
          'fill-color': isDark ? '#162033' : '#ffffff',
          'fill-opacity': 0.9,
        },
      },
      {
        id: 'offline-zones-outline',
        type: 'line',
        source: 'offline-zones',
        paint: {
          'line-color': isDark ? '#475569' : '#94a3b8',
          'line-width': 1.5,
        },
      },
      {
        id: 'offline-water-fill',
        type: 'fill',
        source: 'offline-water',
        paint: {
          'fill-color': isDark ? '#132744' : '#bfdbfe',
          'fill-opacity': 0.9,
        },
      },
      {
        id: 'offline-water-outline',
        type: 'line',
        source: 'offline-water',
        paint: {
          'line-color': isDark ? '#1e40af' : '#60a5fa',
          'line-width': 1,
        },
      },
      {
        id: 'offline-zone-labels',
        type: 'symbol',
        source: 'offline-zones',
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
          'text-max-width': 10,
        },
        paint: {
          'text-color': isDark ? '#cbd5e1' : '#334155',
          'text-halo-color': isDark ? '#0b1220' : '#ffffff',
          'text-halo-width': 1.5,
        },
      },
      {
        id: 'offline-water-labels',
        type: 'symbol',
        source: 'offline-water',
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
        },
        paint: {
          'text-color': isDark ? '#93c5fd' : '#1d4ed8',
          'text-halo-color': isDark ? '#0b1220' : '#ffffff',
          'text-halo-width': 1.5,
        },
      },
    ],
  };
}

async function fetchJsonWithTimeout(url: string, timeoutMs = STYLE_TIMEOUT_MS): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveBasemapStyle(
  theme: MapTheme,
  maplibreModule: any
): Promise<BasemapResolution> {
  const configured = getConfiguredMapProvider();
  const isBrowserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  // 1. Always prefer verified local offline PMTiles when user downloaded it or offline_geojson isn't forced
  if (configured !== 'offline_geojson') {
    const cachedArchive = await getCachedBasemapArchive();
    if (cachedArchive && (isBrowserOffline || configured === 'pmtiles')) {
      const protocol = ensurePmtilesProtocol(maplibreModule);
      const localKey = 'bsm-kolkata-offline';
      const pmt = new PMTiles(new CachedBlobPmtilesSource(localKey, cachedArchive.blob));
      protocol.add(pmt);
      return {
        style: buildProtomapsStyle(theme, `pmtiles://${localKey}`),
        providerUsed: 'pmtiles',
        attribution: OFFLINE_BASEMAP_PACKAGE.attribution,
        isFallback: isBrowserOffline,
        notice: 'Rendering Greater Kolkata from local offline PMTiles archive (Zoom 0-14).',
      };
    }
  }

  // 2. Explicit remote/local PMTiles URL if configured
  if (configured === 'pmtiles' && !isBrowserOffline) {
    ensurePmtilesProtocol(maplibreModule);
    const pmtilesUrl = CUSTOM_PMTILES_URL || OFFLINE_BASEMAP_PACKAGE.downloadUrl;
    const absoluteUrl =
      typeof window !== 'undefined' && pmtilesUrl.startsWith('/')
        ? `${window.location.origin}${pmtilesUrl}`
        : pmtilesUrl;
    return {
      style: buildProtomapsStyle(theme, `pmtiles://${absoluteUrl}`),
      providerUsed: 'pmtiles',
      attribution: OFFLINE_BASEMAP_PACKAGE.attribution,
      isFallback: false,
    };
  }

  // 3. Optional MapTiler Cloud provider (requires NEXT_PUBLIC_MAPTILER_KEY)
  if (configured === 'maptiler' && !isBrowserOffline) {
    if (!MAPTILER_KEY) {
      // Missing API key degrades gracefully to OpenFreeMap without breaking UI
      return resolveOpenFreeMapOrFallback(theme, maplibreModule, 'NEXT_PUBLIC_MAPTILER_KEY unset; using OpenFreeMap.');
    }
    const styleId = theme === 'dark' ? 'dataviz-dark' : 'streets-v2';
    const mtUrl = `https://api.maptiler.com/maps/${styleId}/style.json?key=${encodeURIComponent(MAPTILER_KEY)}`;
    try {
      const styleJson = await fetchJsonWithTimeout(mtUrl);
      return {
        style: styleJson,
        providerUsed: 'maptiler',
        attribution: '© MapTiler © OpenStreetMap contributors',
        isFallback: false,
      };
    } catch {
      return resolveOpenFreeMapOrFallback(
        theme,
        maplibreModule,
        'MapTiler unavailable or quota exceeded; fell back to OpenFreeMap.'
      );
    }
  }

  if (configured === 'offline_geojson') {
    return {
      style: buildOfflineGeoJsonFallbackStyle(theme),
      providerUsed: 'offline_geojson',
      attribution: 'OpenStreetMap (ODbL) & DataMeet (CC BY 4.0)',
      isFallback: true,
      notice: 'Offline boundary mode active (local DataMeet/OSM polygons).',
    };
  }

  return resolveOpenFreeMapOrFallback(theme, maplibreModule);
}

async function resolveOpenFreeMapOrFallback(
  theme: MapTheme,
  maplibreModule: any,
  priorNotice?: string
): Promise<BasemapResolution> {
  const isBrowserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (!isBrowserOffline) {
    try {
      if (!cachedPositronStyle) {
        cachedPositronStyle = await fetchJsonWithTimeout(OPENFREEMAP_POSITRON_URL);
      }
      const styled = theme === 'dark' ? applyNightCivicTheme(cachedPositronStyle) : JSON.parse(JSON.stringify(cachedPositronStyle));
      return {
        style: styled,
        providerUsed: 'openfreemap',
        attribution: '© OpenFreeMap © OpenMapTiles Data from OpenStreetMap',
        isFallback: false,
        notice: priorNotice,
      };
    } catch {
      // Fall through to cached PMTiles or offline GeoJSON
    }
  }

  // Fallback to cached PMTiles archive if available in IndexedDB
  const cachedArchive = await getCachedBasemapArchive();
  if (cachedArchive) {
    const protocol = ensurePmtilesProtocol(maplibreModule);
    const localKey = 'bsm-kolkata-offline';
    protocol.add(new PMTiles(new CachedBlobPmtilesSource(localKey, cachedArchive.blob)));
    return {
      style: buildProtomapsStyle(theme, `pmtiles://${localKey}`),
      providerUsed: 'pmtiles',
      attribution: OFFLINE_BASEMAP_PACKAGE.attribution,
      isFallback: true,
      notice: 'Offline mode: rendering local Greater Kolkata PMTiles basemap.',
    };
  }

  return {
    style: buildOfflineGeoJsonFallbackStyle(theme),
    providerUsed: 'offline_geojson',
    attribution: 'OpenStreetMap (ODbL) & DataMeet (CC BY 4.0)',
    isFallback: true,
    notice:
      'Basemap tiles unavailable offline. Showing genuine Greater Kolkata boundaries; download the Offline Basemap in Offline Packages for full street-level offline coverage.',
  };
}
