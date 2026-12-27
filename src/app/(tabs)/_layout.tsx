import { Redirect, Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { useMoney } from '@/lib/state';
import { color, font } from '@/lib/theme';

const tabIcon = (name: IconName) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return <View style={[s.pill, focused && s.on]}><Icon name={name} color={focused ? color.onMaize : color.soft} /></View>;
  };

export default function TabLayout() {
  const { data } = useMoney();
  const { bottom } = useSafeAreaInsets();
  if (!data.setup) return <Redirect href="/setup" />;
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: color.ink, tabBarInactiveTintColor: color.soft,
      tabBarStyle: { backgroundColor: color.card, borderTopWidth: 0, elevation: 12, height: 72 + bottom, paddingTop: 8 },
      tabBarLabelStyle: { ...font.bold, fontSize: 13 }, tabBarIconStyle: { width: 64, height: 32 }, sceneStyle: { backgroundColor: color.page },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: tabIcon('house') }} />
      <Tabs.Screen name="activity" options={{ title: 'Activity', tabBarIcon: tabIcon('list') }} />
      <Tabs.Screen name="plans" options={{ title: 'Plans', tabBarIcon: tabIcon('target') }} />
      <Tabs.Screen name="spending" options={{ title: 'Spending', tabBarIcon: tabIcon('chart-column') }} />
    </Tabs>
  );
}

const s = StyleSheet.create({ pill: { width: 64, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }, on: { backgroundColor: color.maize } });
