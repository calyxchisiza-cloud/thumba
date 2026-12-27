import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';

import { Button, T } from '@/components/ui';
import { MoneyProvider } from '@/lib/state';
import { color } from '@/lib/theme';

// A notification can open an inner page directly, so keep Home underneath it.
export const unstable_settings = { initialRouteName: '(tabs)' };

export default function Layout() {
  return (
    <MoneyProvider fallback={(failed, retry) => (
      <View style={s.wait}>
        {failed && <><T size="lead" tint={color.onBlue}>Thumba could not open your records.</T><Button kind="maize" title="Try again" onPress={retry} /></>}
      </View>
    )}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.page } }} />
    </MoneyProvider>
  );
}

const s = StyleSheet.create({ wait: { flex: 1, backgroundColor: color.cobalt, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24 } });
