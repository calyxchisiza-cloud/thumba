import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { WarningCard } from '@/components/tx';
import { Bar, Card, Chip, Chips, Empty, Heading, Line, Row, T } from '@/components/ui';
import { labelName, labelOf } from '@/lib/labels';
import { addDays, byLabel, earned, fees, spent, startOfMonth, startOfWeek, warnings } from '@/lib/money';
import { useMoney } from '@/lib/state';
import { color } from '@/lib/theme';
import { monthName } from '@/lib/words';

export default function Spending() {
  const { data, view, now, k } = useMoney();
  const { top } = useSafeAreaInsets();
  const [back, setBack] = useState(0);
  const month = startOfMonth(now);
  const from = back ? startOfMonth(month - 1) : month;
  const to = back ? month : Infinity;
  const txs = data.tx;
  const came = earned(txs, from, to);
  const went = spent(txs, from, to);
  const kept = came - went;
  const labels = byLabel(txs, from, to);
  const most = Math.max(1, ...labels.map((l) => l.amount));
  const inMonth = txs.filter((t) => t.at >= from && t.at < to);
  const regret = inMonth.filter((t) => t.feeling === 'regret');
  const fee = fees(txs, from, to);

  const week = startOfWeek(now);
  const thisWeek = spent(txs, week);
  // Compare the same number of days, or the new week would always look better.
  const lastWeek = spent(txs, addDays(week, -7), now - 7 * 86_400_000);
  const alerts = back ? [] : warnings(data, view, now, labelName);
  const lent = txs.filter((t) => !t.incoming && t.label === 'loan').reduce((a, t) => a + t.amount, 0) - txs.filter((t) => t.incoming && t.label === 'repaid').reduce((a, t) => a + t.amount, 0);

  return (
    <ScrollView contentContainerStyle={[s.scroll, { paddingTop: top + 14 }]}>
      <T size="big" accessibilityRole="header">Spending</T>
      <Chips><Chip title={monthName(month)} on={!back} onPress={() => setBack(0)} /><Chip title={monthName(startOfMonth(month - 1))} on={!!back} onPress={() => setBack(1)} /></Chips>

      <Card>
        <View style={s.pair}><T style={s.fill}>Came in</T><T size="lead" tint={color.good}>{k(came)}</T></View>
        <Bar part={came / Math.max(came, went, 1)} tint={color.good} height={14} />
        <View style={s.pair}><T style={s.fill}>Went out</T><T size="lead">{k(went)}</T></View>
        <Bar part={went / Math.max(came, went, 1)} tint={color.cobalt} height={14} />
        <Line />
        <T bold tint={kept < 0 ? color.bad : color.ink}>{kept < 0 ? `${k(-kept)} more went out than came in` : `You kept ${k(kept)}`}</T>
      </Card>

      {alerts.map((w) => <WarningCard key={w.id} title={w.title} body={w.body} onPress={w.label ? () => router.push(`/limit/${w.label!}`) : undefined} />)}

      <Heading>Where it went</Heading>
      {labels.length === 0 ? <Empty title="No spending yet" body="Payments show here by label, with the biggest first." /> : (
        <Card>
          {labels.map((l) => {
            const limit = back ? undefined : data.limits.find((x) => x.label === l.label)?.amount;
            const over = limit !== undefined && l.amount > limit;
            return (
              <Pressable key={l.label || 'none'} accessibilityRole="button" onPress={() => router.push(l.label ? `/limit/${l.label}` : '/activity?show=ask')} style={({ pressed }) => [s.label, pressed && s.pressed]}>
                <View style={s.pair}>
                  <Icon name={labelOf(l.label).icon} size={20} color={color.cobalt} /><T bold style={s.fill}>{labelName(l.label)}</T><T bold tint={over ? color.bad : color.ink}>{k(l.amount)}</T>
                </View>
                <Bar part={limit ? l.amount / limit : l.amount / most} tint={over ? color.bad : limit ? color.maize : color.cobalt} />
                {limit !== undefined && <T size="small" tint={over ? color.bad : color.soft}>{over ? `${k(l.amount - limit)} over your ${k(limit)} limit` : `${k(limit - l.amount)} left of ${k(limit)}`}</T>}
              </Pressable>
            );
          })}
          <Line />
          <T size="small" tint={color.soft}>Tap a label to set a monthly limit.</T>
        </Card>
      )}

      <Heading>Worth knowing</Heading>
      <Card>
        <Row icon="calendar" title={lastWeek === 0 ? `${k(thisWeek)} spent this week` : thisWeek <= lastWeek ? `${k(lastWeek - thisWeek)} less than last week` : `${k(thisWeek - lastWeek)} more than last week`} sub={lastWeek === 0 ? 'Next week you can compare' : `${k(thisWeek)} so far, ${k(lastWeek)} by this point last week`} />
        <Row icon="percent" title={`${k(fee)} went to fees`} sub="Charges for sending and withdrawing" />
        <Row icon="heart-pulse" title={regret.length ? `${k(regret.reduce((a, t) => a + t.amount, 0))} you regret` : 'No regrets marked'} sub={regret.length ? 'Payments you marked as a regret' : 'Open a payment and mark it as a need, a want or a regret'} />
        {lent > 0 && <Row icon="hand-coins" title={`People owe you ${k(lent)}`} sub="Money you lent, less what was paid back" />}
      </Card>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 }, pressed: { opacity: 0.7 }, scroll: { paddingHorizontal: 20, paddingBottom: 32, gap: 14 },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 10 }, label: { gap: 8, paddingVertical: 4 },
});
