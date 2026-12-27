import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Building2, Calendar, ShieldAlert, Users } from 'lucide-react-native';
import { t } from '../../data/i18n';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';

const PILOT_ZONES = [
  { id: 'dist_kolkata', label: 'Kolkata District (All Wards)' },
  { id: 'ward_kmc_central', label: 'KMC Central Core' },
  { id: 'ward_kmc_north', label: 'KMC North Heritage' },
  { id: 'ward_kmc_south', label: 'KMC South Residential' },
  { id: 'ward_kmc_port', label: 'KMC Port & Kidderpore' },
  { id: 'ward_saltlake_sector5', label: 'Bidhannagar Sector V' },
  { id: 'ward_newtown_actionarea1', label: 'New Town Action Area 1' },
  { id: 'ward_howrah_station', label: 'Howrah Riverfront' },
];

export default function AreaSummaryScreen() {
  const { selectedAreaId, setSelectedAreaId, appLanguage } = useAppStore();

  const { data: summary, isLoading } = useQuery({
    queryKey: ['areaSummary', selectedAreaId],
    queryFn: () => api.getAreaSummary(selectedAreaId),
  });

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Building2 size={18} color="#1e3a8a" />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{t(appLanguage, 'summaryTitle')}</Text>
            <Text style={styles.subtitle}>{t(appLanguage, 'summarySubtitle')}</Text>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.zoneStrip}>
          {PILOT_ZONES.map((z) => {
            const active = selectedAreaId === z.id;
            return (
              <TouchableOpacity
                key={z.id}
                style={[styles.zoneChip, active && styles.zoneChipActive]}
                onPress={() => setSelectedAreaId(z.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.zoneChipText, active && styles.zoneChipTextActive]}>
                  {z.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {isLoading ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator size="large" color="#1e3a8a" />
          <Text style={styles.loaderText}>Loading area descriptive summary...</Text>
        </View>
      ) : summary ? (
        <>
          {summary.is_suppressed && (
            <View style={styles.privacyBanner}>
              <ShieldAlert size={16} color="#92400e" style={{ marginTop: 2 }} />
              <Text style={styles.privacyText}>
                Small-cell privacy threshold (k = 5) is active for {summary.area_name}. Exact counts and per-capita rates are masked as &lt;5. Select Kolkata District for unmasked district totals.
              </Text>
            </View>
          )}

          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Reported Records</Text>
              <Text style={styles.statValue}>{summary.total_records}</Text>
              <Text style={styles.statHint}>{summary.district_name}</Text>
            </View>

            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Court Outcomes</Text>
              <Text style={[styles.statValue, { color: '#047857' }]}>
                {summary.available_court_outcomes_count}
              </Text>
              <Text style={styles.statHint}>Convictions / Acquittals</Text>
            </View>

            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Night Share (20-05)</Text>
              <Text style={[styles.statValue, { color: '#b45309' }]}>
                {summary.night_time_share_pct !== null ? `${summary.night_time_share_pct}%` : 'Masked'}
              </Text>
              <Text style={styles.statHint}>Known occurrence times</Text>
            </View>

            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Data Cutoff</Text>
              <View style={styles.dateRow}>
                <Calendar size={12} color="#334155" />
                <Text style={styles.dateText}>{summary.data_cutoff_date.slice(0, 10)}</Text>
              </View>
              <Text style={styles.statHint}>{summary.sources_count} active sources</Text>
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.cardTitleRow}>
              <Users size={15} color="#334155" />
              <Text style={styles.cardTitle}>Sourced Population Normalization</Text>
            </View>
            {summary.denominator_used && summary.rate_per_capita !== null ? (
              <Text style={styles.bodyText}>
                Rate per 100,000 residents: <Text style={styles.bold}>{summary.rate_per_capita}</Text> ({summary.denominator_used})
              </Text>
            ) : (
              <Text style={styles.bodyText}>
                Population-normalized rate withheld because count is below k-anonymity threshold (N &lt; 5) or denominator is unavailable.
              </Text>
            )}
          </View>

          <View style={styles.caveatCard}>
            <View style={styles.cardTitleRow}>
              <AlertCircle size={15} color="#92400e" />
              <Text style={[styles.cardTitle, { color: '#92400e' }]}>Uncertainty &amp; Methodological Caveats</Text>
            </View>
            {[...summary.caveats, ...summary.uncertainty_notes].map((note, idx) => (
              <Text key={idx} style={styles.caveatItem}>
                • {note}
              </Text>
            ))}
          </View>
        </>
      ) : (
        <View style={styles.card}>
          <Text style={styles.bodyText}>Area summary unavailable.</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 12, gap: 12 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  title: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  subtitle: { fontSize: 11, color: '#475569', marginTop: 1 },
  zoneStrip: { flexDirection: 'row' },
  zoneChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    marginRight: 6,
  },
  zoneChipActive: { backgroundColor: '#1e3a8a', borderColor: '#1e3a8a' },
  zoneChipText: { fontSize: 11, fontWeight: '600', color: '#334155' },
  zoneChipTextActive: { color: '#ffffff' },
  privacyBanner: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#fef3c7',
    borderColor: '#fcd34d',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  privacyText: { flex: 1, fontSize: 11, lineHeight: 16, color: '#78350f', fontWeight: '500' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statCard: {
    width: '48.5%',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statLabel: { fontSize: 11, color: '#475569', fontWeight: '600' },
  statValue: { fontSize: 20, fontWeight: '800', color: '#0f172a', marginVertical: 2 },
  statHint: { fontSize: 10, color: '#64748b' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginVertical: 6 },
  dateText: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  cardTitle: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  bodyText: { fontSize: 11, lineHeight: 16, color: '#334155' },
  bold: { fontWeight: '700', color: '#0f172a' },
  caveatCard: {
    backgroundColor: '#fffbeb',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  caveatItem: { fontSize: 11, lineHeight: 16, color: '#78350f', marginTop: 4 },
  loaderBox: {
    height: 220,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  loaderText: { fontSize: 12, color: '#475569', marginTop: 8 },
});
