import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PhoneCall } from 'lucide-react-native';
import { t } from '../data/i18n';
import { useAppStore } from '../store/useAppStore';

export default function EmergencyBanner() {
  const { appLanguage } = useAppStore();

  return (
    <View style={styles.container}>
      <PhoneCall size={14} color="#fecdd3" style={styles.icon} />
      <Text style={styles.text}>
        <Text style={styles.bold}>{t(appLanguage, 'emergencyPrefix')}</Text>
        {t(appLanguage, 'emergencyBody')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#881337',
    paddingVertical: 6,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { marginRight: 6 },
  text: {
    color: '#ffe4e6',
    fontSize: 11,
    lineHeight: 15,
    flexShrink: 1,
    textAlign: 'center',
  },
  bold: { fontWeight: '700', color: '#ffffff' },
});
