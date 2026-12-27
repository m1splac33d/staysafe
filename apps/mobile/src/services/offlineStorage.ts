/**
 * Offline SQLite / Local Bundle Storage Service.
 * Persists regional packages across restarts in SQLite (native Android/iOS) and localStorage (Web),
 * and validates SHA-256 checksums using a pure JS SHA-256 implementation compatible with Hermes.
 */

import * as SQLite from 'expo-sqlite';
import { bundledDemoData } from '../data/bundledDemoData';

export interface CachedPackage {
  package_id: string;
  area_code: string;
  area_name: string;
  release_version: string;
  record_count: number;
  sha256_checksum: string;
  created_at: string;
  expires_at: string;
  bundle: any;
}

const STORAGE_KEY_PREFIX = 'bsm_offline_pkg_';

const K: number[] = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function utf8ToBytes(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const encoded = unescape(encodeURIComponent(str));
  const out = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) {
    out[i] = encoded.charCodeAt(i);
  }
  return out;
}

/** Pure JS FIPS 180-4 SHA-256 hex digest (works on Hermes without native crypto modules). */
export function sha256Hex(input: string): string {
  const bytes = utf8ToBytes(input);
  const bitLen = bytes.length * 8;
  const padLen = ((bytes.length + 9 + 63) >> 6) << 6;
  const padded = new Uint8Array(padLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  padded[padLen - 8] = (hi >>> 24) & 0xff;
  padded[padLen - 7] = (hi >>> 16) & 0xff;
  padded[padLen - 6] = (hi >>> 8) & 0xff;
  padded[padLen - 5] = hi & 0xff;
  padded[padLen - 4] = (lo >>> 24) & 0xff;
  padded[padLen - 3] = (lo >>> 16) & 0xff;
  padded[padLen - 2] = (lo >>> 8) & 0xff;
  padded[padLen - 1] = lo & 0xff;

  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const W = new Uint32Array(64);

  for (let offset = 0; offset < padLen; offset += 64) {
    for (let t = 0; t < 16; t++) {
      const i = offset + t * 4;
      W[t] = (padded[i] << 24) | (padded[i + 1] << 16) | (padded[i + 2] << 8) | padded[i + 3];
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(W[t - 15], 7) ^ rotr(W[t - 15], 18) ^ (W[t - 15] >>> 3);
      const s1 = rotr(W[t - 2], 17) ^ rotr(W[t - 2], 19) ^ (W[t - 2] >>> 10);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + W[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return H.map((v) => v.toString(16).padStart(8, '0')).join('');
}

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

let inMemoryCache: CachedPackage | null = null;
let pkgDb: any = null;

async function getPackageDb() {
  if (pkgDb) return pkgDb;
  if (SQLite && typeof (SQLite as any).openDatabaseAsync === 'function') {
    try {
      const db = await (SQLite as any).openDatabaseAsync('bengal_safety_map.db');
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS offline_bundles (
          package_id TEXT PRIMARY KEY,
          payload TEXT
        );
      `);
      pkgDb = db;
      return db;
    } catch {
      return null;
    }
  }
  return null;
}

export const offlineStorage = {
  verifyBundleChecksum(rawJsonOrObj: string | unknown, expectedSha256: string): boolean {
    if (!expectedSha256) return true;
    const expected = expectedSha256.trim().toLowerCase();
    if (typeof rawJsonOrObj === 'string') {
      if (sha256Hex(rawJsonOrObj) === expected) return true;
      try {
        const parsed = JSON.parse(rawJsonOrObj);
        return sha256Hex(JSON.stringify(sortKeysDeep(parsed))) === expected;
      } catch {
        return false;
      }
    }
    return sha256Hex(JSON.stringify(sortKeysDeep(rawJsonOrObj))) === expected;
  },

  async savePackage(pkg: CachedPackage): Promise<void> {
    inMemoryCache = pkg;
    const db = await getPackageDb();
    if (db) {
      try {
        await db.runAsync(
          'INSERT OR REPLACE INTO offline_bundles (package_id, payload) VALUES (?, ?)',
          [pkg.package_id, JSON.stringify(pkg)]
        );
      } catch {
        // Ignore and fallback
      }
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(`${STORAGE_KEY_PREFIX}${pkg.package_id}`, JSON.stringify(pkg));
      }
    } catch {
      // Memory fallback
    }
  },

  async getPackage(packageId = 'pkg_kolkata_metro_v1'): Promise<CachedPackage | null> {
    if (inMemoryCache && inMemoryCache.package_id === packageId) {
      return inMemoryCache;
    }

    const db = await getPackageDb();
    if (db) {
      try {
        const row = await db.getFirstAsync(
          'SELECT payload FROM offline_bundles WHERE package_id = ?',
          [packageId]
        );
        if (row?.payload) {
          inMemoryCache = JSON.parse(row.payload) as CachedPackage;
          return inMemoryCache;
        }
      } catch {
        // Fallback
      }
    }

    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${packageId}`);
        if (raw) {
          inMemoryCache = JSON.parse(raw) as CachedPackage;
          return inMemoryCache;
        }
      }
    } catch {
      // Fallback
    }

    return null;
  },

  async clearOfflineData(): Promise<void> {
    inMemoryCache = null;
    const db = await getPackageDb();
    if (db) {
      try {
        await db.runAsync('DELETE FROM offline_bundles');
      } catch {
        // Ignore
      }
    }
    try {
      if (typeof localStorage !== 'undefined') {
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith(STORAGE_KEY_PREFIX)) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach((k) => localStorage.removeItem(k));
      }
    } catch {
      // Ignore
    }
  },

  isPackageStale(pkg: CachedPackage): boolean {
    const now = new Date();
    const expiry = new Date(pkg.expires_at);
    return now > expiry;
  },

  getBundledFallbackPackage(): CachedPackage {
    const meta = bundledDemoData.packages[0];
    return {
      package_id: meta?.package_id || 'pkg_kolkata_metro_v1',
      area_code: meta?.area_code || 'kolkata_metro',
      area_name: meta?.area_name || 'Greater Kolkata Metropolitan Area',
      release_version: meta?.release_version || 'synthetic_demo_v1',
      record_count: meta?.record_count || bundledDemoData.incidents.length,
      sha256_checksum: meta?.sha256_checksum || '',
      created_at: meta?.created_at || '2026-09-27T10:00:00Z',
      expires_at: meta?.expires_at || '2027-09-27T10:00:00Z',
      bundle: bundledDemoData.download_bundle,
    };
  },
};
