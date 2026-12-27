import { localDatabase } from '../src/services/localDatabase';
import { api, normalizeApiBaseUrl } from '../src/services/api';
import { useAppStore } from '../src/store/useAppStore';

describe('Zero-Setup Offline SQLite Database & Remote Sync Persistence', () => {
  beforeAll(async () => {
    await localDatabase.init();
    useAppStore.setState({
      dataMode: 'demo',
      connectionStatus: 'offline_demo',
      apiUrl: '',
      isOfflineSimulated: false,
    });
  });

  test('bundled database initializes with complete demo dataset', async () => {
    const meta = await localDatabase.getMetadata();
    expect(meta).toBeDefined();
    expect(meta.dataset_version).toBe('synthetic_demo_v1');
    expect((meta.pilot_area as any).area_code || meta.pilot_area).toBe('kolkata_metro');
  });

  test('SQLite queries return all 18 synthetic incidents with accurate temporal filters', async () => {
    const all = await localDatabase.getIncidents('all', 'all');
    expect(all.total).toBe(18);
    expect(all.items.length).toBe(18);

    const nightOnly = await localDatabase.getIncidents('night', 'all');
    expect(nightOnly.items.length).toBeGreaterThan(0);
    expect(nightOnly.items.every((i) => i.is_night === true)).toBe(true);

    const dayOnly = await localDatabase.getIncidents('day', 'all');
    expect(dayOnly.items.length).toBeGreaterThan(0);
    expect(dayOnly.items.every((i) => i.is_night === false)).toBe(true);
  });

  test('area summary contains population normalization and census caveats', async () => {
    const summary = await localDatabase.getAreaSummary('ward_kmc_central');
    expect(summary).toBeDefined();
    expect(summary.area_name).toContain('Kolkata Central Commercial Core');
    expect(summary.caveats.length).toBeGreaterThan(0);
  });

  test('procedural case detail returns complete append-only history', async () => {
    const caseDetail = await localDatabase.getCaseDetail('CASE-2026-001');
    expect(caseDetail).not.toBeNull();
    expect(caseDetail?.public_id).toBe('CASE-2026-001');
    expect(caseDetail?.timeline.length).toBeGreaterThanOrEqual(2);
    expect(caseDetail?.disclaimer).toContain('presumed innocent');
  });

  test('updateWithRemoteData persists synced dataset and resetToBundledDemo restores it', async () => {
    const customIncident = {
      ...(await localDatabase.getIncidents('all', 'all')).items[0],
      public_id: 'INC-SYNC-001',
    };
    await localDatabase.updateWithRemoteData(
      'pilot_2027_v1',
      [customIncident],
      { type: 'FeatureCollection', features: [] },
      {},
      await localDatabase.getSources()
    );
    const synced = await localDatabase.getIncidents('all', 'all');
    expect(synced.total).toBe(1);
    expect(synced.items[0].public_id).toBe('INC-SYNC-001');

    await localDatabase.resetToBundledDemo();
    const restored = await localDatabase.getIncidents('all', 'all');
    expect(restored.total).toBe(18);
  });

  test('unified api service normalizes URLs and falls back cleanly when offline', async () => {
    expect(normalizeApiBaseUrl('https://api.staysafe-bengal.org///')).toBe('https://api.staysafe-bengal.org');
    expect(normalizeApiBaseUrl('https://api.staysafe-bengal.org/api/v1/')).toBe('https://api.staysafe-bengal.org');

    const result = await api.getIncidents('all', 'all');
    expect(result.items.length).toBe(18);

    const sources = await api.getSources();
    expect(sources.length).toBeGreaterThanOrEqual(1);

    const state = useAppStore.getState();
    expect(state.connectionStatus).toBe('offline_demo');
  });
});
