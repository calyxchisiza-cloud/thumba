import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bag } from '@/components/bag';
import { Icon } from '@/components/icon';
import { AskCard, WarningCard } from '@/components/tx';
import { Bar, Button, Card, Heading, T } from '@/components/ui';
import { labelName } from '@/lib/labels';
import { needsLabel, warnings } from '@/lib/money';
import { useMoney } from '@/lib/state';
import { color, colorOf } from '@/lib/theme';
import { count, shortDate, when } from '@/lib/words';

export default function Home() {
  const { data, view, now, k, hidden, setHidden, refresh, unknown, save } = useMoney();
  const { top } = useSafeAreaInsets();
  const [pulling, setPulling] = useState(false);
  const ask = data.tx.filter(needsLabel);
  const alerts = warnings(data, view, now, labelName);
  const goals = view.plans.filter((p) => p.state !== 'done').sort((a, b) => Number(b.state === 'ready' && b.plan.wasGoal) - Number(a.state === 'ready' && a.plan.wasGoal) || b.progress - a.progress);
  const goal = goals[0];
  const over = view.spentToday > view.perDay;
  const known = view.accounts.length - view.unknown;

  return (
    <View style={s.fill}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={s.scroll} refreshControl={<RefreshControl refreshing={pulling} progressViewOffset={top} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
        <View style={[s.hero, { paddingTop: top + 10 }]}>
          <View style={s.top}>
            <T size="lead" tint={color.onBlue} style={s.fill}>Thumba</T>
            <Pressable accessibilityRole="button" accessibilityLabel={hidden ? 'Show amounts' : 'Hide amounts'} onPress={() => setHidden(!hidden)} style={s.round}><Icon name={hidden ? 'eye-off' : 'eye'} color={color.onBlue} /></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')} style={s.round}><Icon name="settings" color={color.onBlue} /></Pressable>
          </View>
          <T tint={color.onBlueSoft}>All your money</T>
          <T size="huge" tint={color.onBlue} numberOfLines={1} adjustsFontSizeToFit>{k(view.total)}</T>
          <T size="small" tint={color.onBlueSoft}>
            {view.unknown > 0 ? `From ${known} of ${count(view.accounts.length, 'account')}. Add the missing balance below.` : `In ${count(view.accounts.length, 'account')}${view.setAside > 0 ? `, with ${k(view.setAside)} set aside for plans` : ''}`}
          </T>
        </View>

        <View style={s.today}>
          <View style={s.split}>
            <View style={s.fill}>
              <T bold>{over ? 'Over today’s amount' : 'You can still spend today'}</T>
              <T size="big" numberOfLines={1} adjustsFontSizeToFit>{over ? k(view.spentToday - view.perDay) : k(view.leftToday)}</T>
            </View>
            <Button kind="main" icon="plus" title="Add" onPress={() => router.push('/add')} />
          </View>
          <Bar part={view.perDay > 0 ? view.spentToday / view.perDay : view.spentToday > 0 ? 1 : 0} tint={over ? color.bad : color.cobalt} back="#FFFFFF" />
          <T size="small">{`${k(view.spentToday)} spent of ${k(view.perDay)}. ${data.payday ? 'Payday' : 'The new month'} is ${shortDate(view.payday)}, ${count(view.daysLeft, 'day')} away.`}</T>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.strip}>
          {view.accounts.map(({ account, amount, at }) => (
            <Pressable key={account.id} accessibilityRole="button" onPress={() => router.push(`/account/${account.id}`)} style={({ pressed }) => [s.account, { backgroundColor: colorOf(account.provider, account.id) }, pressed && s.pressed]}>
              <View style={s.split}><Icon name={account.kind === 'bank' ? 'landmark' : account.kind === 'cash' ? 'banknote' : 'smartphone'} size={20} color="#FFFFFF" /><T bold tint="#FFFFFF" numberOfLines={1} style={s.fill}>{account.name}</T></View>
              <T size="title" tint="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit>{amount === null ? 'Add balance' : k(amount)}</T>
              <T size="small" tint="#FFFFFF" numberOfLines={1}>{amount === null ? 'No message gave it' : at ? `Updated ${when(at, now)}` : 'Tap to set it'}</T>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" onPress={() => router.push('/account/new')} style={({ pressed }) => [s.account, s.new, pressed && s.pressed]}><Icon name="plus" color={color.cobalt} /><T bold tint={color.cobalt}>Add account</T></Pressable>
        </ScrollView>

        <View style={s.body}>
          {alerts.slice(0, 2).map((w) => <WarningCard key={w.id} title={w.title} body={w.body} onPress={() => router.push(w.label ? `/limit/${w.label}` : '/spending')} />)}
          {data.loans.map((l) => (
            <Card key={l.lender}>
              <T bold>You owe {l.lender} {k(l.amount)}</T>
              <T size="small">{l.due === null ? 'From its last message.' : l.due < now ? `It was due ${shortDate(l.due)}. Paying late can add a fee.` : `Pay by ${shortDate(l.due)} to avoid a fee.`}</T>
              <Button kind="quiet" title="I have paid it" onPress={() => void save('loans', { lender: l.lender, amount: 0, at: Date.now() })} />
            </Card>
          ))}
          {!data.mail.address && view.accounts.some((a) => a.account.provider === 'nbm' && a.amount === null) && (
            <Card style={s.notice} onPress={() => router.push('/mail')}>
              <Icon name="mail" color={color.cobalt} />
              <View style={s.fill}><T bold>Bring in your National Bank emails</T><T size="small">Connect Gmail to add old and new ones, with your balance.</T></View>
              <Icon name="chevron-right" size={20} color={color.soft} />
            </Card>
          )}
          {unknown.length > 0 && (
            <Card style={s.notice} onPress={() => router.push('/senders')}>
              <Icon name="message-square-text" color={color.cobalt} />
              <View style={s.fill}><T bold>{count(unknown.length, 'sender')} may be your bank</T><T size="small">Tell Thumba which account they belong to.</T></View>
              <Icon name="chevron-right" size={20} color={color.soft} />
            </Card>
          )}

          {ask.length > 0 && (
            <>
              <Heading action={ask.length > 2 ? <Pressable accessibilityRole="button" hitSlop={12} onPress={() => router.push('/activity?show=ask')}><T bold tint={color.cobalt}>See all {ask.length}</T></Pressable> : undefined}>What was this for?</Heading>
              {ask.slice(0, 2).map((t) => <AskCard key={t.id} t={t} />)}
            </>
          )}

          <Heading>{goal?.state === 'ready' ? 'You have the money' : 'Your next goal'}</Heading>
          {goal ? (
            <Card onPress={() => router.push(`/plan/${goal.plan.id}`)}>
              <View style={s.split}>
                <Bag size={92} fill={goal.state === 'ready' ? 1 : goal.progress} />
                <View style={s.fill}>
                  <T size="lead">{goal.plan.name}</T>
                  <T tint={color.soft}>{goal.state === 'ready' ? `${k(goal.plan.amount)} is there. Set it aside before it goes.` : `${k(goal.plan.saved)} of ${k(goal.plan.amount)} in the bag`}</T>
                  {goal.state === 'goal' && <T bold tint={color.cobalt}>{k(goal.gap)} still to find</T>}
                </View>
              </View>
            </Card>
          ) : (
            <Card>
              <View style={s.split}>
                <Bag size={80} fill={0} />
                <View style={s.fill}><T bold>What do you want to do with your money?</T><T size="small" tint={color.soft}>Add a plan. If the money is not there yet, it becomes a goal.</T></View>
              </View>
              <Button title="Add a plan" icon="plus" onPress={() => router.push('/plan/new')} />
            </Card>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 }, pressed: { opacity: 0.8 },
  scroll: { paddingBottom: 32 },
  hero: { backgroundColor: color.cobalt, paddingHorizontal: 20, paddingBottom: 96 },
  top: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  round: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  today: { marginTop: -72, marginHorizontal: 20, backgroundColor: color.maize, borderRadius: 26, padding: 18, gap: 10 },
  split: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  strip: { paddingHorizontal: 20, paddingTop: 18, gap: 12 },
  account: { width: 184, minHeight: 116, borderRadius: 22, padding: 16, justifyContent: 'space-between', gap: 4 },
  new: { width: 136, backgroundColor: color.mist, justifyContent: 'center', gap: 8 },
  body: { paddingHorizontal: 20, paddingTop: 18, gap: 12 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 14 },
});
