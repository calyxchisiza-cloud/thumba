import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { AmountField, Button, Card, Chip, Chips, Field, Page, T } from '@/components/ui';
import { planIcons } from '@/lib/labels';
import { addDays, parseAmount, planState } from '@/lib/money';
import { useMoney } from '@/lib/state';
import { color } from '@/lib/theme';

const times = [{ d: 0, name: 'No date' }, { d: 14, name: '2 weeks' }, { d: 30, name: '1 month' }, { d: 91, name: '3 months' }, { d: 182, name: '6 months' }, { d: 365, name: '1 year' }];

export default function NewPlan() {
  const { view, k, save, now } = useMoney();
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [days, setDays] = useState(0);
  const [icon, setIcon] = useState(planIcons[0]);
  const [errors, setErrors] = useState({ name: '', amount: '' });
  const amount = parseAmount(text);
  const due = days ? addDays(now, days) : null;
  const state = amount ? planState({ id: 0, name, icon, amount, saved: 0, due, createdAt: now, doneAt: null, wasGoal: 0 }, view.free, now) : null;

  const done = async () => {
    const e = { name: name.trim() ? '' : 'Give the plan a name.', amount: amount ? '' : 'Enter what it costs, such as 350,000.' };
    setErrors(e);
    if (e.name || e.amount) return;
    const id = await save('plans', { name: name.trim(), icon, amount, saved: 0, due, createdAt: now });
    router.replace(`/plan/${id}`);
  };
  return (
    <Page title="New plan" footer={<Button title={state?.state === 'goal' ? 'Make it a goal' : 'Save plan'} onPress={done} />}>
      <Field label="What do you want to do?" placeholder="Such as: buy a laptop" value={name} error={errors.name} onChangeText={(v) => { setName(v); setErrors({ ...errors, name: '' }); }} maxLength={40} autoFocus />
      <AmountField label="What does it cost?" big value={text} error={errors.amount} onChangeText={(v) => { setText(v); setErrors({ ...errors, amount: '' }); }} />
      <T bold>When do you want it?</T>
      <Chips>{times.map((t) => <Chip key={t.d} title={t.name} on={days === t.d} onPress={() => setDays(t.d)} />)}</Chips>
      <T bold>Picture</T>
      <View style={s.icons}>
        {planIcons.map((i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={i.replace(/-/g, ' ')} accessibilityState={{ selected: icon === i }} onPress={() => setIcon(i)} style={[s.icon, icon === i && s.on]}><Icon name={i} color={icon === i ? color.onMaize : color.cobalt} /></Pressable>)}
      </View>
      {state && (
        <Card style={{ backgroundColor: state.state === 'ready' ? color.goodWash : color.maizeWash }}>
          <T size="lead">{state.state === 'ready' ? 'You can afford this now' : `You are ${k(state.gap)} short, so this becomes a goal`}</T>
          <T>{state.state === 'ready' ? `After bills and other plans you have ${k(view.free)} free. This would leave ${k(view.free - amount!)}.` : state.perWeek ? `Put aside about ${k(state.perWeek)} a week and you will make it.` : 'Pick a date to see what to put aside each week.'}</T>
        </Card>
      )}
    </Page>
  );
}

const s = StyleSheet.create({
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  icon: { width: 52, height: 52, borderRadius: 26, backgroundColor: color.mist, alignItems: 'center', justifyContent: 'center' }, on: { backgroundColor: color.maize },
});
