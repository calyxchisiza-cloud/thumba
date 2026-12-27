import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Tx } from '@money';
import { TxRow } from '@/components/tx';
import { Button, Chip, Empty, T } from '@/components/ui';
import { isSpending, needsLabel, startOfDay } from '@/lib/money';
import { useMoney } from '@/lib/state';
import { color } from '@/lib/theme';
import { dayName } from '@/lib/words';

export default function Activity() {
  const { data, now, k } = useMoney();
  const { top } = useSafeAreaInsets();
  const { show } = useLocalSearchParams<{ show?: string }>();
  const [picked, setPicked] = useState<string | null>(null);
  const filter = picked ?? show ?? 'all';
  const ask = data.tx.filter(needsLabel).length;

  const sections = useMemo(() => {
    const out: { day: number; spent: number; data: Tx[] }[] = [];
    for (const t of data.tx) {
      if (filter === 'ask' ? !needsLabel(t) : filter !== 'all' && t.account !== filter) continue;
      const day = startOfDay(t.at);
      if (out.at(-1)?.day !== day) out.push({ day, spent: 0, data: [] });
      const sec = out[out.length - 1];
      sec.data.push(t);
      if (isSpending(t)) sec.spent += t.amount + t.fee;
    }
    return out;
  }, [data.tx, filter]);

  const chip = (id: string, title: string) => <Chip key={id} title={title} on={filter === id} onPress={() => setPicked(id)} />;
  return (
    <SectionList
      sections={sections} keyExtractor={(t) => String(t.id)} contentContainerStyle={{ paddingBottom: 32 }} initialNumToRender={14}
      ListHeaderComponent={
        <View style={{ paddingTop: top + 14 }}>
          <View style={s.head}><T size="big" accessibilityRole="header" style={s.fill}>Activity</T><Button icon="plus" title="Add" onPress={() => router.push('/add')} /></View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
            {chip('all', 'All')}{ask > 0 && chip('ask', `Needs a label (${ask})`)}{data.accounts.filter((a) => !a.hidden).map((a) => chip(a.id, a.name))}
          </ScrollView>
        </View>
      }
      ListEmptyComponent={<View style={s.pad}>{filter === 'ask' ? <Empty title="All labelled" body="Every payment has a label. Your spending page is complete." /> : <Empty title="Nothing here yet" body="Payments appear by themselves when a bank or wallet message arrives. You can also add one." />}</View>}
      renderSectionHeader={({ section }) => (
        <View style={s.day}><T bold style={s.fill}>{dayName(section.day, now)}</T>{section.spent > 0 && <T size="small" bold tint={color.soft}>{k(section.spent)} spent</T>}</View>
      )}
      renderItem={({ item }) => <View style={s.item}><TxRow t={item} /></View>}
    />
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 }, pad: { padding: 20 },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 }, chips: { paddingHorizontal: 20, paddingVertical: 14, gap: 8 },
  day: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8, backgroundColor: color.page },
  item: { paddingHorizontal: 20, paddingVertical: 5, backgroundColor: color.card },
});
