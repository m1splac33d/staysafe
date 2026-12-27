/**
 * Local SQLite & Offline Database Service
 *
 * Uses expo-sqlite for real native persistence on Android/iOS and falls back gracefully
 * to an in-memory structured store in Jest or Web environments without WASM SQLite.
 */

import * as SQLite from 'expo-sqlite';
import { bundledDemoData, BundledDemoData } from '../data/bundledDemoData';
import {
  AreaSummary,
  CaseDetail,
  OfflinePackageMeta,
  PublicIncident,
  SourceMetadata,
} from '../types/shared';

export interface LocalSyncInfo {
  dataMode: 'demo' | 'connected';
  datasetVersion: string;
  lastUpdated: string;
  sourceType: string;
  isStale: boolean;
  totalRecords: number;
}

const THRESHOLD = 5;

function cloneDemo(): BundledDemoData {
  return JSON.parse(JSON.stringify(bundledDemoData)) as BundledDemoData;
}

class LocalDatabase {
  private isInitialized = false;
  private db: any = null;
  private memoryStore: BundledDemoData = cloneDemo();
  private syncInfo: LocalSyncInfo = {
    dataMode: 'demo',
    datasetVersion:
      bundledDemoData.metadata.active_release_version ||
      bundledDemoData.metadata.dataset_version ||
      'synthetic_demo_v1',
    lastUpdated: bundledDemoData.metadata.data_cutoff || '2026-09-26T23:59:59Z',
    sourceType: 'Bundled Synthetic Demo Data',
    isStale: false,
    totalRecords: bundledDemoData.incidents.length,
  };

  async init(): Promise<void> {
    if (this.isInitialized) return;

    try {
      if (SQLite && typeof (SQLite as any).openDatabaseAsync === 'function') {
        this.db = await (SQLite as any).openDatabaseAsync('bengal_safety_map.db');
        await this.createTables();
        await this.seedIfEmpty();
        await this.loadSyncMetaFromDb();
      }
    } catch {
      this.db = null;
      this.memoryStore = cloneDemo();
    }

    this.isInitialized = true;
  }

  private async createTables(): Promise<void> {
    if (!this.db) return;
    try {
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS metadata (
          key TEXT PRIMARY KEY,
          value TEXT
        );
        CREATE TABLE IF NOT EXISTS incidents (
          id TEXT PRIMARY KEY,
          public_id TEXT UNIQUE,
          category_code TEXT,
          category_name TEXT,
          is_night INTEGER,
          occurred_at TEXT,
          latitude REAL,
          longitude REAL,
          payload TEXT
        );
        CREATE TABLE IF NOT EXISTS area_summaries (
          area_id TEXT PRIMARY KEY,
          payload TEXT
        );
        CREATE TABLE IF NOT EXISTS cases (
          public_id TEXT PRIMARY KEY,
          payload TEXT
        );
        CREATE TABLE IF NOT EXISTS sources (
          id TEXT PRIMARY KEY,
          payload TEXT
        );
        CREATE TABLE IF NOT EXISTS sync_meta (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          data_mode TEXT,
          dataset_version TEXT,
          last_updated TEXT,
          source_type TEXT
        );
      `);
    } catch (err) {
      console.warn('SQLite table creation failed, using memory store fallback:', err);
      this.db = null;
    }
  }

  private async seedIfEmpty(): Promise<void> {
    if (!this.db) return;
    try {
      const existing = await this.db.getFirstAsync('SELECT count(*) as count FROM incidents');
      if (!existing || existing.count === 0) {
        await this.persistDatasetToSqlite(
          'demo',
          this.syncInfo.datasetVersion,
          'Bundled Synthetic Demo Data',
          bundledDemoData.metadata,
          bundledDemoData.incidents,
          bundledDemoData.aggregates,
          bundledDemoData.area_summaries,
          bundledDemoData.cases,
          bundledDemoData.sources
        );
      }
    } catch (err) {
      console.warn('SQLite seed failed, using memory store fallback:', err);
      this.db = null;
    }
  }

  private async persistDatasetToSqlite(
    mode: 'demo' | 'connected',
    datasetVersion: string,
    sourceType: string,
    metadata: any,
    incidents: PublicIncident[],
    aggregates: any,
    areaSummaries: Record<string, AreaSummary>,
    cases: Record<string, CaseDetail>,
    sources: SourceMetadata[]
  ): Promise<void> {
    if (!this.db) return;
    await this.db.runAsync('DELETE FROM incidents');
    for (const inc of incidents) {
      const rowId = inc.id || inc.public_id;
      await this.db.runAsync(
        `INSERT OR REPLACE INTO incidents (id, public_id, category_code, category_name, is_night, occurred_at, latitude, longitude, payload)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          rowId,
          inc.public_id,
          inc.category_code,
          inc.category_name,
          inc.is_night === null ? null : inc.is_night ? 1 : 0,
          inc.occurred_at,
          inc.latitude,
          inc.longitude,
          JSON.stringify(inc),
        ]
      );
    }

    await this.db.runAsync('DELETE FROM area_summaries');
    for (const [areaId, summary] of Object.entries(areaSummaries)) {
      await this.db.runAsync(
        `INSERT OR REPLACE INTO area_summaries (area_id, payload) VALUES (?, ?)`,
        [areaId, JSON.stringify(summary)]
      );
    }

    await this.db.runAsync('DELETE FROM cases');
    for (const [caseId, detail] of Object.entries(cases)) {
      await this.db.runAsync(
        `INSERT OR REPLACE INTO cases (public_id, payload) VALUES (?, ?)`,
        [caseId, JSON.stringify(detail)]
      );
    }

    await this.db.runAsync('DELETE FROM sources');
    for (const src of sources) {
      await this.db.runAsync(
        `INSERT OR REPLACE INTO sources (id, payload) VALUES (?, ?)`,
        [src.id, JSON.stringify(src)]
      );
    }

    await this.db.runAsync(
      `INSERT OR REPLACE INTO metadata (key, value) VALUES ('app_metadata', ?)`,
      [JSON.stringify(metadata)]
    );
    await this.db.runAsync(
      `INSERT OR REPLACE INTO metadata (key, value) VALUES ('aggregates', ?)`,
      [JSON.stringify(aggregates)]
    );
    await this.db.runAsync(
      `INSERT OR REPLACE INTO sync_meta (id, data_mode, dataset_version, last_updated, source_type)
       VALUES (1, ?, ?, ?, ?)`,
      [mode, datasetVersion, new Date().toISOString(), sourceType]
    );
  }

  private async loadSyncMetaFromDb(): Promise<void> {
    if (!this.db) return;
    try {
      const row = await this.db.getFirstAsync('SELECT * FROM sync_meta WHERE id = 1');
      const countRow = await this.db.getFirstAsync('SELECT count(*) as count FROM incidents');
      if (row) {
        this.syncInfo = {
          dataMode: row.data_mode === 'connected' ? 'connected' : 'demo',
          datasetVersion: row.dataset_version || this.syncInfo.datasetVersion,
          lastUpdated: row.last_updated || this.syncInfo.lastUpdated,
          sourceType: row.source_type || this.syncInfo.sourceType,
          isStale: false,
          totalRecords: countRow?.count ?? this.memoryStore.incidents.length,
        };
      }
    } catch {
      // Keep default syncInfo
    }
  }

  async getSyncInfo(): Promise<LocalSyncInfo> {
    return this.syncInfo;
  }

  async getMetadata() {
    if (this.db) {
      try {
        const row = await this.db.getFirstAsync(
          "SELECT value FROM metadata WHERE key = 'app_metadata'"
        );
        if (row?.value) {
          const parsed = JSON.parse(row.value);
          return {
            ...parsed,
            dataset_version: parsed.active_release_version || parsed.dataset_version || 'synthetic_demo_v1',
          };
        }
      } catch {
        // Fallback to memoryStore
      }
    }
    return {
      ...this.memoryStore.metadata,
      dataset_version:
        this.memoryStore.metadata.active_release_version ||
        this.memoryStore.metadata.dataset_version ||
        'synthetic_demo_v1',
    };
  }

  async getSources(): Promise<SourceMetadata[]> {
    if (this.db) {
      try {
        const rows = await this.db.getAllAsync('SELECT payload FROM sources');
        if (Array.isArray(rows) && rows.length > 0) {
          return rows.map((r: any) => JSON.parse(r.payload) as SourceMetadata);
        }
      } catch {
        // Fallback to memoryStore
      }
    }
    return this.memoryStore.sources;
  }

  async getIncidents(
    timeFilter = 'all',
    category = 'all',
    page = 1,
    pageSize = 50
  ): Promise<{ items: PublicIncident[]; total: number }> {
    let items: PublicIncident[] | null = null;

    if (this.db) {
      try {
        const clauses: string[] = [];
        const params: any[] = [];
        if (timeFilter === 'night') {
          clauses.push('is_night = 1');
        } else if (timeFilter === 'day') {
          clauses.push('is_night = 0');
        }
        if (category !== 'all') {
          clauses.push('category_code = ?');
          params.push(category);
        }
        const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
        const rows = await this.db.getAllAsync(
          `SELECT payload FROM incidents ${where} ORDER BY occurred_at DESC`,
          params
        );
        if (Array.isArray(rows) && rows.length > 0) {
          items = rows.map((r: any) => JSON.parse(r.payload) as PublicIncident);
        } else if (Array.isArray(rows)) {
          // Verify table is actually seeded before treating 0 rows as authoritative
          const countCheck = await this.db.getFirstAsync('SELECT count(*) as count FROM incidents');
          if (countCheck && countCheck.count > 0) {
            items = [];
          }
        }
      } catch {
        items = null;
      }
    }

    if (items === null) {
      items = [...this.memoryStore.incidents];
      if (timeFilter === 'night') {
        items = items.filter((i) => i.is_night === true);
      } else if (timeFilter === 'day') {
        items = items.filter((i) => i.is_night === false);
      }
      if (category !== 'all') {
        items = items.filter((i) => i.category_code === category);
      }
    }

    const total = items.length;
    const startIndex = (page - 1) * pageSize;
    return {
      items: items.slice(startIndex, startIndex + pageSize),
      total,
    };
  }

  async getAggregates(timeFilter = 'all', category = 'all') {
    let rawFeatures: any[] = this.memoryStore.aggregates.features || [];
    if (this.db) {
      try {
        const row = await this.db.getFirstAsync(
          "SELECT value FROM metadata WHERE key = 'aggregates'"
        );
        if (row?.value) {
          const parsed = JSON.parse(row.value);
          if (Array.isArray(parsed?.features)) {
            rawFeatures = parsed.features;
          }
        }
      } catch {
        // Fallback to memoryStore
      }
    }

    let filtered = rawFeatures;
    if (category !== 'all') {
      filtered = rawFeatures.filter(
        (f) => !f.properties?.dominant_category || f.properties.dominant_category === category
      );
    }

    const adjusted = filtered.map((f) => {
      const props = f.properties || {};
      let countVal = props.total_count;
      if (timeFilter === 'night') countVal = props.night_count ?? `<${THRESHOLD}`;
      if (timeFilter === 'day') countVal = props.day_count ?? `<${THRESHOLD}`;
      const isSupp = typeof countVal === 'string' || Number(countVal) < THRESHOLD;
      return {
        ...f,
        properties: {
          ...props,
          total_count: isSupp ? `<${THRESHOLD}` : countVal,
          is_suppressed: isSupp,
          dominant_category: isSupp ? null : props.dominant_category,
        },
      };
    });

    return {
      type: 'FeatureCollection',
      features: adjusted,
    };
  }

  async getAreaSummary(areaId: string): Promise<AreaSummary> {
    if (this.db) {
      try {
        const row = await this.db.getFirstAsync(
          'SELECT payload FROM area_summaries WHERE area_id = ?',
          [areaId]
        );
        if (row?.payload) {
          return JSON.parse(row.payload) as AreaSummary;
        }
      } catch {
        // Fallback
      }
    }

    const summary = this.memoryStore.area_summaries[areaId];
    if (summary) return summary;

    return {
      area_id: areaId,
      area_name: areaId.replace('ward_', '').replace(/_/g, ' ').toUpperCase(),
      area_type: 'ward',
      district_name: 'Kolkata',
      total_records: `<${THRESHOLD}`,
      night_records: `<${THRESHOLD}`,
      day_records: `<${THRESHOLD}`,
      unknown_time_records: `<${THRESHOLD}`,
      night_time_share_pct: null,
      unknown_time_pct: null,
      is_suppressed: true,
      available_court_outcomes_count: 0,
      sources_count: 1,
      freshness_latest_record: '2026-09-26',
      data_cutoff_date: '2026-09-26',
      denominator_used: null,
      rate_per_capita: null,
      uncertainty_notes: [`Small-cell privacy threshold applied (N < ${THRESHOLD}).`],
      caveats: [
        'Data compiled under synthetic demonstration policy.',
        'Zero real-world crime prediction or danger assessment.',
      ],
    };
  }

  async getCaseDetail(casePublicId: string): Promise<CaseDetail | null> {
    if (this.db) {
      try {
        const row = await this.db.getFirstAsync(
          'SELECT payload FROM cases WHERE public_id = ?',
          [casePublicId]
        );
        if (row?.payload) {
          return JSON.parse(row.payload) as CaseDetail;
        }
      } catch {
        // Fallback
      }
    }

    const found = this.memoryStore.cases[casePublicId];
    if (found) return found;

    for (const key of Object.keys(this.memoryStore.cases)) {
      if (
        key.toLowerCase() === casePublicId.toLowerCase() ||
        key.replace(/[-_]/g, '') === casePublicId.replace(/[-_]/g, '')
      ) {
        return this.memoryStore.cases[key];
      }
    }
    return null;
  }

  async getOfflinePackages(): Promise<OfflinePackageMeta[]> {
    return this.memoryStore.packages;
  }

  async getOfflineBundle(packageId: string) {
    return this.memoryStore.download_bundle;
  }

  async updateWithRemoteData(
    releaseVersion: string,
    incidents: PublicIncident[],
    aggregates: any,
    areaSummaries: Record<string, AreaSummary>,
    sources: SourceMetadata[],
    cases: Record<string, CaseDetail> = this.memoryStore.cases,
    metadata: any = this.memoryStore.metadata
  ): Promise<void> {
    this.memoryStore.metadata = {
      ...metadata,
      active_release_version: releaseVersion,
      dataset_version: releaseVersion,
    };
    this.memoryStore.incidents = incidents;
    this.memoryStore.aggregates = aggregates;
    this.memoryStore.area_summaries = areaSummaries;
    this.memoryStore.sources = sources;
    this.memoryStore.cases = cases;

    if (this.db) {
      try {
        await this.persistDatasetToSqlite(
          'connected',
          releaseVersion,
          'Verified Production Open API',
          this.memoryStore.metadata,
          incidents,
          aggregates,
          areaSummaries,
          cases,
          sources
        );
      } catch (err) {
        console.warn('Failed to persist synced remote data to SQLite:', err);
      }
    }

    this.syncInfo = {
      dataMode: 'connected',
      datasetVersion: releaseVersion,
      lastUpdated: new Date().toISOString(),
      sourceType: 'Verified Production Open API',
      isStale: false,
      totalRecords: incidents.length,
    };
  }

  async resetToBundledDemo(): Promise<void> {
    this.memoryStore = cloneDemo();
    const defaultVersion =
      bundledDemoData.metadata.active_release_version ||
      bundledDemoData.metadata.dataset_version ||
      'synthetic_demo_v1';

    if (this.db) {
      try {
        await this.persistDatasetToSqlite(
          'demo',
          defaultVersion,
          'Bundled Synthetic Demo Data',
          bundledDemoData.metadata,
          bundledDemoData.incidents,
          bundledDemoData.aggregates,
          bundledDemoData.area_summaries,
          bundledDemoData.cases,
          bundledDemoData.sources
        );
      } catch (err) {
        console.warn('Failed to reset SQLite to bundled demo:', err);
      }
    }

    this.syncInfo = {
      dataMode: 'demo',
      datasetVersion: defaultVersion,
      lastUpdated: bundledDemoData.metadata.data_cutoff || '2026-09-26T23:59:59Z',
      sourceType: 'Bundled Synthetic Demo Data',
      isStale: false,
      totalRecords: bundledDemoData.incidents.length,
    };
  }
}

export const localDatabase = new LocalDatabase();
export default localDatabase;
