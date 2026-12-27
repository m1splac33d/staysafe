import React from 'react';
import { Tabs } from 'expo-router';
import { BookOpen, Building2, HardDrive, Map, Moon, Settings } from 'lucide-react-native';
import { t } from '../../data/i18n';
import { useAppStore } from '../../store/useAppStore';

export default function TabLayout() {
  const { appLanguage } = useAppStore();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: '#1e3a8a' },
        headerTintColor: '#ffffff',
        headerTitleStyle: { fontWeight: '700', fontSize: 16 },
        tabBarActiveTintColor: '#1e3a8a',
        tabBarInactiveTintColor: '#475569',
        tabBarStyle: {
          backgroundColor: '#ffffff',
          borderTopColor: '#e2e8f0',
          height: 60,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t(appLanguage, 'exploreTab'),
          tabBarIcon: ({ color, size }) => <Map size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="night"
        options={{
          title: t(appLanguage, 'nightTab'),
          tabBarIcon: ({ color, size }) => <Moon size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="summary"
        options={{
          title: t(appLanguage, 'summaryTab'),
          tabBarIcon: ({ color, size }) => <Building2 size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="sources"
        options={{
          title: t(appLanguage, 'sourcesTab'),
          tabBarIcon: ({ color, size }) => <BookOpen size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="offline"
        options={{
          title: t(appLanguage, 'offlineTab'),
          tabBarIcon: ({ color, size }) => <HardDrive size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t(appLanguage, 'settingsTab'),
          tabBarIcon: ({ color, size }) => <Settings size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
