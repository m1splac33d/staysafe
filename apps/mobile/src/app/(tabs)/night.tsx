import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, HelpCircle, Moon, ShieldCheck, Sun } from 'lucide-react-native';
import MobileMap from '../../components/MobileMap';
import { t } from '../../data/i18n';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';

export default function NightLensScreen() {
  const { categoryFilter, appLanguage } = useAppStore();

  // Query ALL times so night share and unknown-time missingness percentages reflect the real denominator
  const { data: allData, isLoading } = useQuery({
    queryKey: ['incidents', 'all', categoryFilter],
    queryFn: () => api.getIncidents('all', categoryFilter),
  });

  const { data: aggregatesData } = useQuery({
    queryKey: ['aggregates', 'night', categoryFilter],
    queryFn: () => api.getAggregates('night', categoryFilter),
  });

  const allIncidents = allData?.items || [];
  const nightIncidents = allIncidents.filter((i) => i.is_night === true);
  const dayIncidents = allIncidents.filter((i) => i.is_night === false);
  const unknownIncidents = allIncidents.filter((i) => i.is_night === null);

  const knownTotal = nightIncidents.length + dayIncidents.length;
  const nightSharePct = knownTotal > 0 ? Math.round((nightIncidents.length / knownTotal) * 100) : null;
  const unknownPct = allIncidents.length > 0 ? Math.round((unknownIncidents.length / allIncidents.length) * 100) : 0;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <View style={styles.heroHeader}>
          <Moon size={18} color="#fbbf24" />
          <Text style={styles.heroTitle}>{t(appLanguage, 'nightTitle')}</Text>
        </View>
        <Text style={styles.heroSubtitle}>{t(appLanguage, 'nightSubtitle')}</Text>

        <View style={styles.policyRow}>
          <ShieldCheck size={14} color="#34d399" />
          <Text style={styles.policyText}>Never inferred from publication or reporting timestamps.</Text>
        </View>

        <View style={styles.metricsRow}>
          <View style={styles.metricBox}>
            <Moon size={14} color="#fbbf24" />
            <Text style={styles.metricValue}>{nightIncidents.length}</Text>
            <Text style={styles.metricLabel}>Night (20-05)</Text>
            <Text style={styles.metricSub}>
              {nightSharePct !== null ? `${nightSharePct}% known` : 'N/A'}
            </Text>
          </View>

          <View style={styles.metricBox}>
            <Sun size={14} color="#38bdf8" />
            <Text style={styles.metricValue}>{dayIncidents.length}</Text>
            <Text style={styles.metricLabel}>Day (05-20)</Text>
            <Text style={styles.metricSub}>
              {nightSharePct !== null ? `${100 - nightSharePct}% known` : 'N/A'}
            </Text>
          </View>

          <View style={styles.metricBox}>
            <HelpCircle size={14} color="#94a3b8" />
            <Text style={styles.metricValue}>{unknownIncidents.length}</Text>
            <Text style={styles.metricLabel}>Unknown Time</Text>
            <Text style={styles.metricSub}>{unknownPct}% missing</Text>
          </View>
        </View>

        <View style={styles.caveatBox}>
          <AlertTriangle size={14} color="#fcd34d" style={{ marginTop: 2 }} />
          <Text style={styles.caveatText}>
            Observed temporal shares reflect reporting latency, shift schedules, and transit hours, not intrinsic area safety.
          </Text>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator size="large" color="#1e3a8a" />
          <Text style={styles.loaderText}>Loading night-time spatial lens...</Text>
        </View>
      ) : (
        <MobileMap
          incidents={nightIncidents}
          aggregates={aggregatesData?.features || []}
          isNightMode={true}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 12, gap: 12 },
  heroCard: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  heroHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  heroTitle: { color: '#ffffff', fontSize: 15, fontWeight: '700', flexShrink: 1 },
  heroSubtitle: { color: '#cbd5e1', fontSize: 11, lineHeight: 16, marginBottom: 10 },
  policyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1e293b',
    padding: 8,
    borderRadius: 8,
    marginBottom: 12,
  },
  policyText: { color: '#e2e8f0', fontSize: 11, flexShrink: 1 },
  metricsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  metricBox: {
    flex: 1,
    backgroundColor: '#1e293b',
    padding: 10,
    borderRadius: 8,
    alignItems: 'flex-start',
    gap: 2,
  },
  metricValue: { color: '#ffffff', fontSize: 18, fontWeight: '800', marginTop: 2 },
  metricLabel: { color: '#cbd5e1', fontSize: 10, fontWeight: '600' },
  metricSub: { color: '#94a3b8', fontSize: 10 },
  caveatBox: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#451a03',
    borderColor: '#92400e',
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  caveatText: { color: '#fef3c7', fontSize: 11, lineHeight: 16, flex: 1 },
  loaderBox: {
    height: 280,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  loaderText: { fontSize: 12, color: '#475569', marginTop: 8 },
});
