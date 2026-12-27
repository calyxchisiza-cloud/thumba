import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, useAnimatedValue, View } from 'react-native';

import type { Step } from '@money';
import { Bag } from '@/components/bag';
import { Icon } from '@/components/icon';
import { AmountField, Button, Card, Chip, Chips, Empty, Field, Heading, Page, T } from '@/components/ui';
import { labelName } from '@/lib/labels';
import { addDays, byLabel, parseAmount } from '@/lib/money';
import { useMoney } from '@/lib/state';
import { color } from '@/lib/theme';
import { shortDate } from '@/lib/words';

const ideas = ['Sell something I no longer use', 'Do a small job for a neighbour', 'Offer my skill on WhatsApp', 'Ask for money I am owed'];

export default function PlanPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, view, now, k, save, remove } = useMoney();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false);
  const p = view.plans.find((x) => String(x.plan.id) === id);
  if (!p) return <Page title="Plan"><Empty title="This plan is gone" body="It was deleted." /></Page>;
  const { plan } = p;
  const steps = data.steps.filter((x) => x.plan === plan.id);
  const free = Math.max(0, view.free);
  const missing = Math.max(0, plan.amount - plan.saved);
  const can = Math.min(free, missing);
  const full = missing === 0;

  const put = async (amount: number | null) => {
    if (!amount) return setError('Enter an amount.');
    if (amount > free) return setError(free > 0 ? `You have ${k(free)} free after bills and other plans.` : 'Nothing is free right now after bills and other plans.');
    await save('plans', { id: plan.id, saved: plan.saved + Math.min(amount, missing) });
    setText(''); setError('');
  };
  const take = async () => {
    const amount = parseAmount(text);
    if (!amount) return setError('Enter how much to take back.');
    await save('plans', { id: plan.id, saved: Math.max(0, plan.saved - amount) });
    setText(''); setError('');
  };
  const quick = [500_000, 1_000_000, 2_500_000].filter((a) => a < can);
  const cuts = byLabel(data.tx, addDays(now, -30)).filter((l) => ['fun', 'clothes', 'airtime', 'food', 'other', 'giving'].includes(l.label)).slice(0, 2);

  return (
    <Page title={plan.name}>
      <View style={s.hero}>
        <Pop on={p.state === 'done' || (p.state === 'ready' && plan.wasGoal === 1)}><Bag size={196} fill={p.state === 'done' ? 1 : p.progress} /></Pop>
        {p.state === 'done' ? <><T size="big" style={s.centre}>You did it</T><T style={s.centre} tint={color.soft}>{k(plan.amount)}, finished {shortDate(plan.doneAt!, now)}</T></>
          : p.state === 'ready' ? <>
            <T size="big" style={s.centre}>{plan.wasGoal ? 'You reached your goal' : 'The money is there'}</T>
            <T style={s.centre} tint={color.soft}>{full ? `All ${k(plan.amount)} is in the bag.` : `You have enough. Set aside the last ${k(missing)} so it is not spent.`}</T></>
          : <>
            <T size="big" style={s.centre}>{k(p.gap)} to find</T>
            <T style={s.centre} tint={color.soft}>{k(plan.saved)} of {k(plan.amount)} is in the bag{free > 0 ? `, and ${k(free)} more is free to put in` : ''}.</T>
            {p.late ? <T bold tint={color.bad} style={s.centre}>The date passed on {shortDate(plan.due!, now)}. Keep going.</T>
              : p.perWeek !== null ? <T bold tint={color.cobalt} style={s.centre}>{k(p.perWeek)} a week gets you there by {shortDate(plan.due!, now)}</T> : null}</>}
      </View>

      {p.state !== 'done' && full && <Button kind="maize" icon="trophy" title="I did it" onPress={() => save('plans', { id: plan.id, doneAt: now })} />}

      {p.state !== 'done' && !full && (
        <Card>
          <T size="lead">Put money in the bag</T>
          <T size="small" tint={color.soft}>It stays in your account. Thumba just stops counting it as money you can spend.</T>
          {can > 0 && <Chips>{quick.map((a) => <Chip key={a} title={k(a)} onPress={() => put(a)} />)}<Chip title={can === missing ? `All that is missing, ${k(can)}` : `All I have free, ${k(can)}`} onPress={() => put(can)} /></Chips>}
          <AmountField label="Another amount" value={text} error={error} onChangeText={(v) => { setText(v); setError(''); }} />
          <View style={s.pair}><Button title="Put in" style={s.fill} onPress={() => put(parseAmount(text))} />{plan.saved > 0 && <Button kind="quiet" title="Take back" style={s.fill} onPress={take} />}</View>
        </Card>
      )}

      {p.state !== 'done' && (p.state === 'goal' || steps.length > 0) && <Earn planId={plan.id} gap={p.gap} steps={steps} />}

      {p.state === 'goal' && cuts.length > 0 && (
        <><Heading>Or spend a little less</Heading>
          <Card>{cuts.map((c) => <T key={c.label}>A quarter less on {labelName(c.label).toLowerCase()} would free about <T bold>{k(Math.round(c.amount / 4))}</T> a month.</T>)}</Card></>
      )}

      <Button kind="danger" icon="trash-2" title={sure ? 'Yes, delete this plan' : 'Delete plan'} onPress={async () => { if (!sure) return setSure(true); await remove('plans', plan.id); router.back(); }} />
      {sure && plan.saved > 0 && p.state !== 'done' && <T size="small" tint={color.soft}>The {k(plan.saved)} set aside goes back to money you can spend.</T>}
    </Page>
  );
}

function Earn({ planId, gap, steps }: { planId: number; gap: number; steps: Step[] }) {
  const { k, save, remove } = useMoney();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const left = steps.filter((x) => x.doneAt === null).reduce((a, x) => a + x.amount, 0);
  const made = steps.filter((x) => x.doneAt !== null).reduce((a, x) => a + x.amount, 0);
  const add = async () => {
    const amount = parseAmount(text);
    if (!name.trim() || !amount) return setError('Write what you will do and how much it could bring.');
    await save('steps', { plan: planId, name: name.trim(), amount });
    setName(''); setText(''); setError(''); setOpen(false);
  };
  return (
    <>
      <Heading>Ways to earn it</Heading>
      <Card>
        {steps.length === 0 && <T tint={color.soft}>List small jobs or sales that could close the gap. Tick each one when the money comes in.</T>}
        {steps.map((x) => (
          <View key={x.id} style={s.pair}>
            <Pressable accessibilityRole="checkbox" accessibilityLabel={x.name} accessibilityState={{ checked: x.doneAt !== null }} hitSlop={6} onPress={() => save('steps', { id: x.id, doneAt: x.doneAt === null ? Date.now() : null })} style={[s.box, x.doneAt !== null && s.ticked]}>
              {x.doneAt !== null && <Icon name="check" size={20} color="#FFFFFF" weight={3} />}
            </Pressable>
            <View style={s.fill}><T bold>{x.name}</T><T size="small" tint={color.soft}>{x.doneAt !== null ? `Brought in ${k(x.amount)}` : `Could bring ${k(x.amount)}`}</T></View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${x.name}`} hitSlop={10} onPress={() => remove('steps', x.id)}><Icon name="x" size={20} color={color.soft} /></Pressable>
          </View>
        ))}
        {steps.length > 0 && gap > 0 && <T bold tint={left >= gap ? color.good : color.cobalt}>{left >= gap ? 'This is enough to reach your goal.' : `${k(gap - left)} still has no plan behind it.`}</T>}
        {made > 0 && <T size="small" tint={color.soft}>Finished ones brought in {k(made)}. Put it in the bag so it counts.</T>}
        {open ? (
          <>
            <Chips>{ideas.map((i) => <Chip key={i} title={i} on={name === i} onPress={() => setName(i)} />)}</Chips>
            <Field label="What will you do?" value={name} onChangeText={(v) => { setName(v); setError(''); }} maxLength={60} />
            <AmountField label="How much could it bring?" value={text} error={error} onChangeText={(v) => { setText(v); setError(''); }} />
            <Button title="Add it" onPress={add} />
          </>
        ) : <Button kind="quiet" icon="plus" title="Add a way to earn" onPress={() => setOpen(true)} />}
      </Card>
    </>
  );
}

/** The one celebration in the app: the bag lands when a goal is reached. */
function Pop({ on, children }: { on: boolean; children: React.ReactNode }) {
  const v = useAnimatedValue(on ? 0 : 1);
  useEffect(() => { if (on) Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.out(Easing.back(2.2)), useNativeDriver: true }).start(); }, [on, v]);
  return <Animated.View style={{ transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }, { rotate: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: ['-14deg', '5deg', '0deg'] }) }] }}>{children}</Animated.View>;
}

const s = StyleSheet.create({
  fill: { flex: 1 }, centre: { textAlign: 'center' }, hero: { alignItems: 'center', gap: 4 }, pair: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: 34, height: 34, borderRadius: 11, borderWidth: 2, borderColor: color.edge, alignItems: 'center', justifyContent: 'center' }, ticked: { backgroundColor: color.good, borderColor: color.good },
});
