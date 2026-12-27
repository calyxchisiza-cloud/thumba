import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { KeyboardAvoidingView, PermissionsAndroid, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import money from '@money';
import { Bag } from '@/components/bag';
import { Icon } from '@/components/icon';
import { AmountField, Button, Card, Field, T } from '@/components/ui';
import { askForSms } from '@/lib/access';
import { accountBalance, kwacha, parseAmount } from '@/lib/money';
import { useMoney } from '@/lib/state';
import { color, colorOf } from '@/lib/theme';
import { count, when } from '@/lib/words';

type Step = 'hello' | 'balances' | 'payday';

export default function Setup() {
  const { data, now, unknown, refresh, reload, save } = useMoney();
  const { top, bottom } = useSafeAreaInsets();
  const [step, setStep] = useState<Step>('hello');
  const [denied, setDenied] = useState(false);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [bad, setBad] = useState<string | null>(null);
  const [day, setDay] = useState('');
  const [dayError, setDayError] = useState('');

  const read = async () => {
    if (!(await askForSms())) return setDenied(true);
    await refresh();
    setStep('balances');
  };
  const balances = async () => {
    const all = [...data.accounts.map((a) => a.id), ...(data.accounts.some((a) => a.id === 'cash') ? [] : ['cash'])];
    const wrong = all.find((id) => typed[id]?.trim() && parseAmount(typed[id]) === null);
    if (wrong) return setBad(wrong);
    if (!data.accounts.some((a) => a.id === 'cash')) await save('accounts', { id: 'cash', name: 'Cash', kind: 'cash', provider: '' });
    for (const id of all) {
      const amount = typed[id]?.trim() ? parseAmount(typed[id]) : null;
      if (amount !== null) await save('balances', { account: id, at: Date.now(), amount, manual: 1 });
    }
    setStep('payday');
  };
  const finish = async () => {
    const d = Number(day);
    if (day && (!Number.isInteger(d) || d < 1 || d > 31)) return setDayError('Enter a day from 1 to 31.');
    money.setSetting('payday', d || 0);
    await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never);
    money.setSetting('setup', 1);
    await reload();
    router.replace('/');
  };

  if (step === 'hello') return (
    <View style={[s.hello, { paddingTop: top + 20, paddingBottom: bottom + 20 }]}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={s.helloBody}>
        <Bag size={188} onBlue fill={0.62} />
        <T size="huge" tint={color.onBlue}>Know where your money goes</T>
        <T size="lead" tint={color.onBlueSoft} style={s.normal}>Thumba reads payment messages from your bank, Airtel Money and Mpamba, and adds them up for you.</T>
        <View style={s.promise}><Icon name="lock" color={color.maize} /><T tint={color.onBlue} style={s.fill}>It looks through your SMS inbox and keeps only payment messages from banks and wallets. They stay on this phone, and nothing is uploaded.</T></View>
        {denied && <T bold tint={color.maize} accessibilityRole="alert">Android has not allowed SMS yet. If the choice is greyed out, open Settings, Apps, Thumba, tap the three dots, then “Allow restricted settings”.</T>}
      </ScrollView>
      <Button kind="maize" title="Read my payment messages" onPress={read} />
      <Button kind="plain" title="I will add payments by hand" onPress={() => setStep('balances')} style={s.onBlue} />
    </View>
  );

  const rows = data.accounts.filter((a) => a.id !== 'cash');
  return (
    <KeyboardAvoidingView behavior="padding" style={s.page}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.body, { paddingTop: top + 24 }]}>
        {step === 'balances' ? (
          <>
            <T size="big" accessibilityRole="header">{rows.length ? `Found ${count(data.tx.length, 'payment')}` : 'What do you have now?'}</T>
            <T tint={color.soft}>{rows.length ? 'Check these balances. Type a new number only where one is wrong or missing.' : 'No bank or wallet messages were found. Start with your cash. You can add accounts later.'}</T>
            {rows.map((a) => {
              const b = accountBalance(data, a);
              return (
                <Card key={a.id}>
                  <View style={s.pair}><View style={[s.dot, { backgroundColor: colorOf(a.provider, a.id) }]} /><T size="lead" style={s.fill}>{a.name}</T><T size="lead">{b.amount === null ? 'Not known' : kwacha(b.amount)}</T></View>
                  {b.amount !== null && <T size="small" tint={color.soft}>From its message {when(b.at, now)}</T>}
                  <AmountField label={b.amount === null ? 'Balance now' : 'Correct it (optional)'} value={typed[a.id] ?? ''} error={bad === a.id ? 'Enter an amount, such as 45,000.' : ''} onChangeText={(v) => { setTyped({ ...typed, [a.id]: v }); setBad(null); }} />
                </Card>
              );
            })}
            <Card>
              <View style={s.pair}><View style={[s.dot, { backgroundColor: colorOf('', 'cash') }]} /><T size="lead" style={s.fill}>Cash</T></View>
              <AmountField label="Cash you have now" value={typed.cash ?? ''} error={bad === 'cash' ? 'Enter an amount, such as 5,000.' : ''} onChangeText={(v) => { setTyped({ ...typed, cash: v }); setBad(null); }} />
            </Card>
            {unknown.length > 0 && <T size="small" tint={color.soft}>{count(unknown.length, 'more sender')} may be a bank. Home will ask you about them.</T>}
          </>
        ) : (
          <>
            <T size="big" accessibilityRole="header">When do you get paid?</T>
            <T tint={color.soft}>Thumba divides your money by the days left until then, so you know what you can spend today.</T>
            <Field label="Day of the month" help="Leave it empty if it changes" inputMode="numeric" maxLength={2} value={day} error={dayError} onChangeText={(v) => { setDay(v); setDayError(''); }} />
            <T tint={color.soft}>Next, Android asks about notifications. Thumba uses them to ask what a payment was for, and to warn you on heavy spending days.</T>
          </>
        )}
      </ScrollView>
      <View style={[s.foot, { paddingBottom: bottom + 16 }]}><Button title={step === 'balances' ? 'Continue' : 'Open my bag'} onPress={step === 'balances' ? balances : finish} /></View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 }, normal: { fontWeight: '500' }, onBlue: { backgroundColor: '#FFFFFF' },
  hello: { flex: 1, backgroundColor: color.cobalt, paddingHorizontal: 24, gap: 10 }, helloBody: { flexGrow: 1, justifyContent: 'center', gap: 16, paddingBottom: 16 },
  promise: { flexDirection: 'row', gap: 14, backgroundColor: color.cobaltDark, borderRadius: 20, padding: 16 },
  page: { flex: 1, backgroundColor: color.page }, body: { paddingHorizontal: 20, paddingBottom: 24, gap: 16 },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 12 }, dot: { width: 14, height: 14, borderRadius: 7 }, foot: { paddingHorizontal: 20, paddingTop: 12 },
});
