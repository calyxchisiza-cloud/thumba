import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bag } from '@/components/bag';
import { Icon } from '@/components/icon';
import { Bar, Button, Card, Empty, Heading, Line, Row, T } from '@/components/ui';
import { billPaid, progress, type PlanState } from '@/lib/money';
import { useMoney } from '@/lib/state';
import { color } from '@/lib/theme';
import { count, ordinal, shortDate } from '@/lib/words';
import type { IconName } from '@/components/icon';

export default function Plans() {
  const { data, view, now, k } = useMoney();
  const { top } = useSafeAreaInsets();
  const g = progress(data, view, now);
  const goals = view.plans.filter((p) => p.state === 'goal');
  const ready = view.plans.filter((p) => p.state === 'ready');
  const done = view.plans.filter((p) => p.state === 'done');

  const card = (p: PlanState) => (
    <Card key={p.plan.id} onPress={() => router.push(`/plan/${p.plan.id}`)}>
      <Row icon={p.plan.icon as IconName} title={p.plan.name} sub={p.state === 'ready' ? `${k(p.plan.amount)} is there` : `${k(p.gap)} still to find${p.plan.due ? `, by ${shortDate(p.plan.due, now)}` : ''}`}
        tint={p.state === 'ready' ? color.good : color.cobalt} wash={p.state === 'ready' ? color.goodWash : color.mist} right={<Icon name="chevron-right" size={20} color={color.soft} />} />
      <Bar part={p.progress} height={12} />
      <T size="small" tint={color.soft}>{k(p.plan.saved)} of {k(p.plan.amount)} set aside</T>
    </Card>
  );

  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <StatusBar style="light" />
      <View style={[s.hero, { paddingTop: top + 14 }]}>
        <T size="big" tint={color.onBlue} accessibilityRole="header">Plans</T>
        <View style={s.split}>
          <Bag size={132} onBlue fill={g.next === null ? 1 : Math.max(0.06, (g.reached - g.from) / (g.next - g.from))} />
          <View style={s.fill}>
            <T tint={color.onBlueSoft}>Your bag so far</T>
            <T size="title" tint={color.onBlue}>{g.levelName}</T>
            <T size="small" tint={color.onBlueSoft}>{g.next === null ? `${k(g.reached)} put to your plans. This is the biggest bag.` : `${k(g.next - g.reached)} more for a bigger one`}</T>
          </View>
        </View>
        <View style={s.streak}>
          <Icon name="flame" color={g.streak > 0 ? color.maize : color.onBlueSoft} />
          <T bold tint={color.onBlue} style={s.fill}>{g.streak > 0 ? `${count(g.streak, 'day')} in a row at or under your normal spending` : 'Keep today at or under a normal day to start a streak'}</T>
        </View>
      </View>

      <View style={s.body}>
        <Heading>This week</Heading>
        <Card>
          {g.missions.map((m, i) => {
            const ok = m.goal > 0 && m.done >= m.goal;
            return (
              <View key={m.id} style={s.mission}>
                {i > 0 && <Line />}
                <View style={s.split}>
                  <Icon name={ok ? 'circle-check' : 'target'} color={ok ? color.good : color.cobalt} />
                  <T bold style={s.fill}>{m.title}</T>
                  <T size="small" bold tint={ok ? color.good : color.soft}>{m.goal === 0 ? 'None yet' : `${m.done} of ${m.goal}`}</T>
                </View>
                {m.goal > 0 && !ok && <Bar part={m.done / m.goal} height={8} />}
              </View>
            );
          })}
        </Card>

        <Button icon="plus" title="Add a plan" onPress={() => router.push('/plan/new')} style={s.gap} />
        {view.plans.length === 0 && <Empty title="No plans yet" body="Write down what you want and what it costs. Thumba checks it against your money." />}
        {ready.length > 0 && <><Heading>The money is there</Heading>{ready.length > 1 && <T tint={color.soft}>Each fits on its own. Together they may not.</T>}{ready.map(card)}</>}
        {goals.length > 0 && <><Heading>Goals to reach</Heading>{goals.map(card)}</>}

        <Heading>Monthly bills</Heading>
        <Card>
          {data.bills.length === 0 && <T tint={color.soft}>Add rent, school fees or power, and Thumba keeps that money out of your daily amount.</T>}
          {data.bills.map((b) => <Row key={b.id} icon={billPaid(b, now) ? 'circle-check' : 'calendar'} title={b.name} sub={billPaid(b, now) ? 'Paid this month' : b.day < new Date(now).getDate() ? `Not paid yet. It was due on the ${ordinal(b.day)}` : `Due on the ${ordinal(b.day)}`} right={<T bold>{k(b.amount)}</T>} onPress={() => router.push(`/bill/${b.id}`)} tint={billPaid(b, now) ? color.good : color.cobalt} wash={billPaid(b, now) ? color.goodWash : color.mist} />)}
          <Button kind="quiet" icon="plus" title="Add a bill" onPress={() => router.push('/bill/new')} />
        </Card>

        {done.length > 0 && <><Heading>Done</Heading><Card>{done.map((p) => <Row key={p.plan.id} icon="trophy" title={p.plan.name} sub={`${k(p.plan.amount)}, ${shortDate(p.plan.doneAt!, now)}`} tint={color.onMaize} wash={color.maize} onPress={() => router.push(`/plan/${p.plan.id}`)} />)}</Card></>}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 }, scroll: { paddingBottom: 32 }, gap: { marginTop: 8 },
  hero: { backgroundColor: color.cobalt, paddingHorizontal: 20, paddingBottom: 22, gap: 12 },
  split: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: color.cobaltDark, borderRadius: 18, padding: 14 },
  body: { paddingHorizontal: 20, paddingTop: 8, gap: 12 }, mission: { gap: 10 },
});
