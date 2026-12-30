'use client';

import React, { useEffect, useState } from 'react';
import { OfflinePackageMeta } from '../../../../packages/shared/types';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  HardDrive,
  Map as MapIcon,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  StoredPackageRecord,
  clearStoredPackages,
  downloadAndVerifyPackage,
  fetchOfflinePackagesWithFallback,
  listStoredPackages,
} from '../lib/offlineData';
import {
  CachedBasemapRecord,
  OFFLINE_BASEMAP_PACKAGE,
  clearCachedBasemapArchive,
  downloadAndCachePmtilesBasemap,
  getCachedBasemapArchive,
} from '../lib/mapProvider';

export default function OfflineHub() {
  const [packages, setPackages] = useState<OfflinePackageMeta[]>([]);
  const [storedRecords, setStoredRecords] = useState<StoredPackageRecord[]>([]);
  const [cachedBasemap, setCachedBasemap] = useState<CachedBasemapRecord | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string>('Checking local IndexedDB and CacheStorage...');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingBasemap, setDownloadingBasemap] = useState(false);

  const refreshLocalCache = async () => {
    try {
      const [records, basemap] = await Promise.all([listStoredPackages(), getCachedBasemapArchive()]);
      setStoredRecords(records);
      setCachedBasemap(basemap);
      if (records.length > 0) {
        const latest = records[0];
        setStatusMessage(
          `Verified package "${latest.meta.package_id}" stored locally (${latest.meta.record_count} records).`
        );
      } else {
        setStatusMessage('No downloaded package stored yet; built-in demo bundle remains active offline.');
      }
    } catch {
      setStatusMessage('Local cache inspection unavailable.');
    }
  };

  useEffect(() => {
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    fetchOfflinePackagesWithFallback()
      .then((res) => {
        setPackages(res.data);
        refreshLocalCache();
      })
      .catch(() => refreshLocalCache());

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleDownloadAndVerify = async (pkg: OfflinePackageMeta) => {
    setDownloadingId(pkg.package_id);
    setErrorMessage(null);
    try {
      const { rawText, computedSha256 } = await downloadAndVerifyPackage(pkg);

      // Export downloadable local file copy for archival / field sharing
      const blob = new Blob([rawText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${pkg.package_id}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      await refreshLocalCache();
      setStatusMessage(
        `SHA-256 verified (${computedSha256.slice(0, 16)}...) and stored locally for offline browsing.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to download and verify offline package.';
      setErrorMessage(msg);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleClearCache = async () => {
    await clearStoredPackages();
    await refreshLocalCache();
    setErrorMessage(null);
  };

  const handleDownloadBasemap = async () => {
    setDownloadingBasemap(true);
    setErrorMessage(null);
    try {
      const rec = await downloadAndCachePmtilesBasemap();
      setCachedBasemap(rec);
      setStatusMessage(
        `Offline Greater Kolkata PMTiles basemap (${(rec.sizeBytes / (1024 * 1024)).toFixed(1)} MB) verified and saved locally.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to download offline PMTiles basemap.';
      setErrorMessage(msg);
    } finally {
      setDownloadingBasemap(false);
    }
  };

  const handleClearBasemap = async () => {
    await clearCachedBasemapArchive();
    setCachedBasemap(null);
    setErrorMessage(null);
  };

  return (
    <section aria-label="Offline and Regional Package Hub" className="civic-card p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-civic-200 pb-4">
        <div>
          <div className="flex items-center space-x-2">
            <HardDrive className="w-5 h-5 text-bengal-primary" aria-hidden="true" />
            <h2 className="text-base font-bold text-civic-900">Offline &amp; Regional Package Hub</h2>
          </div>
          <p className="text-xs text-civic-600 mt-0.5">
            Download SHA-256 verified regional bundles for field work and zero-connectivity environments.
          </p>
        </div>

        <div
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border self-start sm:self-auto ${
            isOnline ? 'bg-emerald-50 text-emerald-900 border-emerald-200' : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          {isOnline ? (
            <Wifi className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-rose-700" aria-hidden="true" />
          )}
          <span>{isOnline ? 'Network Available' : 'Offline Mode (Local Data)'}</span>
        </div>
      </div>

      {errorMessage && (
        <div role="alert" className="bg-rose-50 border border-rose-300 text-rose-900 rounded-lg p-3.5 text-xs flex items-start space-x-2">
          <AlertTriangle className="w-4 h-4 text-rose-700 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="space-y-4">
        {packages.map((pkg) => {
          const cached = storedRecords.find((r) => r.meta.package_id === pkg.package_id);
          const isBusy = downloadingId === pkg.package_id;

          return (
            <div key={pkg.package_id} className="border border-civic-200 rounded-xl p-5 bg-civic-50 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-civic-900">{pkg.area_name}</h3>
                    <span className="civic-badge bg-blue-100 text-blue-900 font-mono">{pkg.release_version}</span>
                    {pkg.is_stale && (
                      <span className="civic-badge bg-rose-100 text-rose-900 border border-rose-300">
                        Expired / Stale
                      </span>
                    )}
                    {cached && (
                      <span className="civic-badge bg-emerald-100 text-emerald-900 border border-emerald-300">
                        Stored Locally
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-civic-600 mt-1">
                    Self-contained regional bundle: areas, aggregates, area summaries, case timelines, and provenance.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleDownloadAndVerify(pkg)}
                  disabled={isBusy}
                  className="min-h-[44px] bg-bengal-primary hover:bg-blue-800 text-white px-4 py-2 rounded-lg text-xs font-semibold flex items-center space-x-2 shadow-sm transition-colors disabled:opacity-50 flex-shrink-0"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>{isBusy ? 'Verifying & Caching...' : 'Download & Verify Bundle'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-t border-civic-200 pt-3">
                <div>
                  <span className="text-civic-600">Records Included:</span>
                  <p className="font-semibold text-civic-900">{pkg.record_count} incidents</p>
                </div>
                <div>
                  <span className="text-civic-600">Bundle Size:</span>
                  <p className="font-semibold text-civic-900">{Math.round(pkg.file_size_bytes / 1024)} KB</p>
                </div>
                <div>
                  <span className="text-civic-600">Data Cutoff:</span>
                  <p className="font-semibold text-civic-900">{pkg.data_cutoff.slice(0, 10)}</p>
                </div>
                <div>
                  <span className="text-civic-600">Expires:</span>
                  <p className="font-semibold text-civic-900">{pkg.expires_at.slice(0, 10)}</p>
                </div>
              </div>

              <div className="bg-white p-2.5 rounded-lg border border-civic-200 text-xs text-civic-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-mono text-xs truncate">
                  Expected SHA-256: <code className="text-civic-900">{pkg.sha256_checksum}</code>
                </span>
                <span className="text-emerald-800 flex items-center space-x-1 font-semibold flex-shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{cached ? 'WebCrypto SHA-256 Verified' : 'Checksum Manifest Ready'}</span>
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Offline Regional PMTiles Vector Basemap Archive */}
      <div className="border border-civic-200 rounded-xl p-5 bg-white space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <MapIcon className="w-4 h-4 text-bengal-primary" aria-hidden="true" />
              <h3 className="text-sm font-bold text-civic-900">{OFFLINE_BASEMAP_PACKAGE.name}</h3>
              <span className="civic-badge bg-slate-100 text-civic-800 font-mono">PMTiles v3</span>
              {cachedBasemap && (
                <span className="civic-badge bg-emerald-100 text-emerald-900 border border-emerald-300">
                  100% Offline Zoom 0-14 Ready
                </span>
              )}
            </div>
            <p className="text-xs text-civic-600 mt-1">
              Covers Kolkata, Howrah, Bidhannagar, New Town, and Hooghly riverfront roads, railways, and waterbodies
              without external tile servers. ({OFFLINE_BASEMAP_PACKAGE.attribution})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={handleDownloadBasemap}
              disabled={downloadingBasemap}
              className="min-h-[44px] bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-lg text-xs font-semibold flex items-center space-x-2 shadow-sm transition-colors disabled:opacity-50"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>
                {downloadingBasemap
                  ? 'Downloading PMTiles...'
                  : cachedBasemap
                  ? 'Refresh Offline Basemap (8.3 MB)'
                  : 'Download Offline Basemap (8.3 MB)'}
              </span>
            </button>
            {cachedBasemap && (
              <button
                type="button"
                onClick={handleClearBasemap}
                className="min-h-[44px] px-3 py-2 rounded-lg border border-rose-300 text-rose-800 hover:bg-rose-50 text-xs font-semibold inline-flex items-center space-x-1"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Remove Basemap</span>
              </button>
            )}
          </div>
        </div>

        <div className="bg-civic-50 p-2.5 rounded-lg border border-civic-200 text-xs text-civic-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="font-mono truncate">
            Expected SHA-256: <code className="text-civic-900">{OFFLINE_BASEMAP_PACKAGE.sha256}</code>
          </span>
          <span className="text-civic-700 flex-shrink-0">
            BBox: {OFFLINE_BASEMAP_PACKAGE.bbox.join(', ')}
          </span>
        </div>
      </div>

      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 flex-shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
        <div className="flex items-center gap-3">
          {storedRecords.length > 0 && (
            <button
              type="button"
              onClick={handleClearCache}
              className="min-h-[36px] text-rose-800 hover:text-rose-950 flex items-center space-x-1 text-xs font-semibold"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear Local Bundles</span>
            </button>
          )}
          <button
            type="button"
            onClick={refreshLocalCache}
            className="min-h-[36px] text-civic-700 hover:text-civic-950 flex items-center space-x-1 text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Check Status</span>
          </button>
        </div>
      </div>
    </section>
  );
}
