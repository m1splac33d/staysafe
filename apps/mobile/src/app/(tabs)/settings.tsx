import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Database,
  FileText,
  Languages,
  RotateCcw,
  Server,
  Shield,
  Sparkles,
  Wifi,
} from 'lucide-react-native';
import { api, fetchWithTimeout, normalizeApiBaseUrl } from '../../services/api';
import { localDatabase } from '../../services/localDatabase';
import { useAppStore } from '../../store/useAppStore';

export default function SettingsScreen() {
  const queryClient = useQueryClient();
  const {
    dataMode,
    setDataMode,
    setConnectionStatus,
    apiUrl,
    setApiUrl,
    setDatasetVersion,
    appLanguage,
    setAppLanguage,
  } = useAppStore();

  const [inputUrl, setInputUrl] = useState(apiUrl);
  const [isTesting, setIsTesting] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);

  const notify = (title: string, message: string, type: 'ok' | 'warn' = 'ok') => {
    setStatusNotice({ type, text: `${title}: ${message}` });
    if (Platform.OS !== 'web') {
      Alert.alert(title, message);
    }
  };

  const { data: metadata } = useQuery({
    queryKey: ['metadata'],
    queryFn: () => api.getMetadata(),
  });

  const handleSelectMode = (mode: 'demo' | 'connected') => {
    setDataMode(mode);
    queryClient.invalidateQueries();
    if (mode === 'demo') {
      setConnectionStatus('offline_demo');
      notify('Offline Demo Mode Active', 'Operating offline using bundled synthetic demo records.', 'ok');
    }
  };

  const handleUrlBlur = () => {
    const normalized = normalizeApiBaseUrl(inputUrl);
    if (normalized !== inputUrl) {
      setInputUrl(normalized);
    }
  };

  const handleSaveAndSync = async () => {
    const normalized = normalizeApiBaseUrl(inputUrl);
    setInputUrl(normalized);
    if (!normalized.startsWith('http://') && !normalized.startsWith('https://')) {
      notify('Invalid Endpoint', 'API URL must begin with http:// or https://', 'warn');
      return;
    }

    setIsTesting(true);
    setApiUrl(normalized);
    setDataMode('connected');

    try {
      const metaRes = await fetchWithTimeout(`${normalized}/api/v1/metadata`, 5000);
      if (!metaRes.ok) {
        throw new Error(`Server returned HTTP ${metaRes.status}`);
      }
      const meta = await metaRes.json();
      const releaseVersion = meta.active_release_version || meta.dataset_version || 'live_api';

      // Sync real inference endpoints into SQLite so offline fallback reflects verified records
      const [incRes, aggRes, srcRes] = await Promise.all([
        fetchWithTimeout(`${normalized}/api/v1/incidents?page_size=100`, 5000),
        fetchWithTimeout(`${normalized}/api/v1/map/aggregates`, 5000),
        fetchWithTimeout(`${normalized}/api/v1/sources`, 5000),
      ]);

      if (incRes.ok && aggRes.ok && srcRes.ok) {
        const incJson = await incRes.json();
        const aggJson = await aggRes.json();
        const srcJson = await srcRes.json();
        await localDatabase.updateWithRemoteData(
          releaseVersion,
          incJson.items || [],
          aggJson,
          {},
          srcJson || [],
          undefined,
          meta
        );
      }

      setDatasetVersion(releaseVersion);
      setConnectionStatus('connected');
      notify('Connected & Synced', `Verified host reachable. Release: ${releaseVersion}`, 'ok');
    } catch (err: any) {
      setConnectionStatus('cached_fallback');
      notify(
        'Offline Fallback Active',
        `Could not reach ${normalized} (${err?.message || 'network error'}). Continuing with local SQLite records.`,
        'warn'
      );
    } finally {
      setIsTesting(false);
      queryClient.invalidateQueries();
    }
  };

  const handleResetToBundled = async () => {
    await localDatabase.resetToBundledDemo();
    setDataMode('demo');
    setConnectionStatus('offline_demo');
    setDatasetVersion('synthetic_demo_v1');
    setInputUrl('');
    setApiUrl('');
    queryClient.invalidateQueries();
    notify('Reset Complete', 'Restored initial bundled synthetic offline dataset.', 'ok');
  };

  const activeRelease = metadata?.active_release_version || metadata?.dataset_version || 'synthetic_demo_v1';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {statusNotice && (
        <View style={[styles.noticeBanner, statusNotice.type === 'warn' ? styles.noticeWarn : styles.noticeOk]}>
          <Text style={styles.noticeText}>{statusNotice.text}</Text>
        </View>
      )}

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Database size={16} color="#1e3a8a" />
          <Text style={styles.cardTitle}>Operating Mode</Text>
        </View>
        <Text style={styles.cardSubtitle}>
          Release builds start in Built-in Offline Demo Mode with zero setup required.
        </Text>

        <View style={styles.modeToggleGroup}>
          <TouchableOpacity
            style={[styles.modeButton, dataMode === 'demo' && styles.modeButtonActive]}
            onPress={() => handleSelectMode('demo')}
          >
            <Sparkles size={14} color={dataMode === 'demo' ? '#ffffff' : '#475569'} />
            <Text style={[styles.modeButtonText, dataMode === 'demo' && styles.modeButtonTextActive]}>
              Built-in Offline Demo
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.modeButton, dataMode === 'connected' && styles.modeButtonActive]}
            onPress={() => handleSelectMode('connected')}
          >
            <Wifi size={14} color={dataMode === 'connected' ? '#ffffff' : '#475569'} />
            <Text style={[styles.modeButtonText, dataMode === 'connected' && styles.modeButtonTextActive]}>
              Connected Data Mode
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {dataMode === 'demo' ? (
        <View style={[styles.card, styles.demoStatusCard]}>
          <View style={styles.cardHeader}>
            <Sparkles size={16} color="#92400e" />
            <Text style={[styles.cardTitle, { color: '#92400e' }]}>Built-in Offline Demo Active</Text>
          </View>
          <Text style={styles.demoNoticeText}>
            • <Text style={styles.bold}>Zero Setup Required:</Text> Functional offline with no server or API keys needed.
            {'\n'}• <Text style={styles.bold}>Synthetic Data:</Text> Fictional pilot fixtures. Not real incident records.
            {'\n'}• <Text style={styles.bold}>Active Release:</Text> {activeRelease}
          </Text>
        </View>
      ) : (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Server size={16} color="#0f766e" />
            <Text style={styles.cardTitle}>Production API Endpoint</Text>
          </View>
          <Text style={styles.cardSubtitle}>
            Configure the verified civic safety API host. Falls back to SQLite automatically if offline.
          </Text>

          <View style={styles.inputContainer}>
            <TextInput
              style={styles.textInput}
              value={inputUrl}
              onChangeText={setInputUrl}
              onBlur={handleUrlBlur}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="https://api.staysafe-bengal.org"
            />
            <TouchableOpacity style={styles.syncBtn} onPress={handleSaveAndSync} disabled={isTesting}>
              {isTesting ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.syncBtnText}>Test &amp; Sync</Text>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.presetRow}>
            <TouchableOpacity
              style={styles.presetChip}
              onPress={() => setInputUrl('https://api.staysafe-bengal.org')}
            >
              <Text style={styles.presetText}>Official HTTPS Endpoint</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.presetChip}
              onPress={() => setInputUrl('http://10.0.2.2:8000')}
            >
              <Text style={styles.presetText}>Dev Emulator (10.0.2.2)</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Languages size={16} color="#1e3a8a" />
          <Text style={styles.cardTitle}>App Language / ভাষা</Text>
        </View>
        <Text style={styles.cardSubtitle}>
          Switch primary navigation, emergency banner, and lens labels between English and Bengali.
        </Text>

        <View style={styles.langRow}>
          <TouchableOpacity
            style={[styles.langChip, appLanguage === 'en' && styles.langChipActive]}
            onPress={() => setAppLanguage('en')}
          >
            {appLanguage === 'en' && <Check size={12} color="#ffffff" style={{ marginRight: 4 }} />}
            <Text style={[styles.langText, appLanguage === 'en' && styles.langTextActive]}>English (EN)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.langChip, appLanguage === 'bn' && styles.langChipActive]}
            onPress={() => setAppLanguage('bn')}
          >
            {appLanguage === 'bn' && <Check size={12} color="#ffffff" style={{ marginRight: 4 }} />}
            <Text style={[styles.langText, appLanguage === 'bn' && styles.langTextActive]}>বাংলা (Bengali)</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <FileText size={16} color="#1e293b" />
          <Text style={styles.cardTitle}>Dataset &amp; Build Metadata</Text>
        </View>

        <View style={styles.metaGrid}>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Package ID:</Text>
            <Text style={styles.metaValue}>org.civictech.bengalsafetymap</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>App Release:</Text>
            <Text style={styles.metaValue}>1.0.0 (Expo SDK 52)</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Operating Mode:</Text>
            <Text style={styles.metaValue}>{dataMode === 'demo' ? 'Offline Demo (SQLite)' : 'Connected'}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Dataset Version:</Text>
            <Text style={styles.metaValue}>{activeRelease}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Privacy Threshold:</Text>
            <Text style={styles.metaValue}>~500m cells | k &gt;= 5 suppression</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.resetBtn} onPress={handleResetToBundled}>
          <RotateCcw size={13} color="#475569" style={{ marginRight: 4 }} />
          <Text style={styles.resetBtnText}>Restore Initial Bundled Demo State</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.card, styles.charterCard]}>
        <View style={styles.cardHeader}>
          <Shield size={16} color="#0f766e" />
          <Text style={[styles.cardTitle, { color: '#0f766e' }]}>Ethics &amp; Data Charter</Text>
        </View>
        <Text style={styles.charterText}>
          • <Text style={styles.bold}>Non-Stigmatization:</Text> No community or neighborhood is rated as unsafe.
          {'\n'}• <Text style={styles.bold}>No Predictive Policing:</Text> Historical reports never forecast danger.
          {'\n'}• <Text style={styles.bold}>No Dossiers:</Text> Accused or victim identities are strictly excluded.
          {'\n'}• <Text style={styles.bold}>Procedural Honesty:</Text> An allegation or FIR is never conflated with guilt.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 14 },
  noticeBanner: { padding: 10, borderRadius: 8, borderWidth: 1, marginBottom: 12 },
  noticeOk: { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' },
  noticeWarn: { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  noticeText: { fontSize: 11, color: '#0f172a', fontWeight: '600' },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  cardTitle: { fontSize: 13, fontWeight: '700', color: '#0f172a', marginLeft: 6 },
  cardSubtitle: { fontSize: 11, color: '#475569', marginBottom: 10, lineHeight: 16 },
  modeToggleGroup: { flexDirection: 'row', gap: 8 },
  modeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    gap: 6,
  },
  modeButtonActive: { backgroundColor: '#1e3a8a', borderColor: '#1e3a8a' },
  modeButtonText: { fontSize: 11, fontWeight: '600', color: '#334155' },
  modeButtonTextActive: { color: '#ffffff' },
  demoStatusCard: { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  demoNoticeText: { fontSize: 11, lineHeight: 18, color: '#92400e' },
  langRow: { flexDirection: 'row', gap: 8 },
  langChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  langChipActive: { backgroundColor: '#1e3a8a', borderColor: '#1e3a8a' },
  langText: { fontSize: 11, color: '#334155', fontWeight: '600' },
  langTextActive: { color: '#ffffff' },
  inputContainer: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  textInput: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
    fontFamily: 'monospace',
    color: '#0f172a',
  },
  syncBtn: {
    backgroundColor: '#0f766e',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderRadius: 6,
  },
  syncBtnText: { color: '#ffffff', fontSize: 11, fontWeight: '600' },
  presetRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  presetChip: { backgroundColor: '#f1f5f9', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 4 },
  presetText: { fontSize: 10, color: '#334155', fontWeight: '500' },
  metaGrid: { backgroundColor: '#f8fafc', padding: 8, borderRadius: 6, gap: 5, marginBottom: 10 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  metaLabel: { fontSize: 10, color: '#475569' },
  metaValue: { fontSize: 10, color: '#0f172a', fontWeight: '600' },
  resetBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingTop: 4 },
  resetBtnText: { fontSize: 11, color: '#475569', fontWeight: '600' },
  charterCard: { backgroundColor: '#f0fdfa', borderColor: '#ccfbf1', marginBottom: 24 },
  charterText: { fontSize: 11, lineHeight: 18, color: '#134e4a' },
  bold: { fontWeight: '700' },
});
