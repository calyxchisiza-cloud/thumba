import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AmountField, Button, Field, Page, T } from '@/components/ui';
import { billPaid, kwacha, parseAmount } from '@/lib/money';
import { useMoney } from '@/lib/state';
import { color } from '@/lib/theme';

export default function BillPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, now, save, remove } = useMoney();
  const bill = data.bills.find((b) => String(b.id) === id);
  const [name, setName] = useState(bill?.name ?? '');
  const [amount, setAmount] = useState(bill ? kwacha(bill.amount) : '');
  const [day, setDay] = useState(bill ? String(bill.day) : '');
  const [error, setError] = useState('');
  const paid = bill ? billPaid(bill, now) : false;
  const done = async () => {
    const a = parseAmount(amount);
    const d = Number(day);
    if (!name.trim()) return setError('Give the bill a name.');
    if (!a) return setError('Enter the amount, such as 60,000.');
    if (!Number.isInteger(d) || d < 1 || d > 31) return setError('Enter the day of the month, from 1 to 31.');
    // A bill added after its day has most likely been paid. The bill page can say otherwise.
    const past = !bill && d < new Date(now).getDate();
    await save('bills', { ...(bill ? { id: bill.id } : {}), ...(past ? { paidAt: now } : {}), name: name.trim(), amount: a, day: d });
    router.back();
  };
  return (
    <Page title={bill ? 'Bill' : 'Add a bill'} footer={<Button title="Save" onPress={done} />}>
      <Field label="What is it for?" placeholder="Such as: rent" value={name} onChangeText={(v) => { setName(v); setError(''); }} maxLength={40} />
      <AmountField label="How much each month?" value={amount} onChangeText={(v) => { setAmount(v); setError(''); }} />
      <Field label="Which day is it due?" help="A number from 1 to 31" inputMode="numeric" value={day} onChangeText={(v) => { setDay(v); setError(''); }} maxLength={2} />
      {!bill && Number(day) >= 1 && Number(day) < new Date(now).getDate() && <T size="small" tint={color.soft}>That day has passed, so this month is marked as paid. Open the bill to change it.</T>}
      {error ? <T bold tint={color.bad} accessibilityRole="alert">{error}</T> : null}
      {bill && <>
        <Button kind={paid ? 'quiet' : 'maize'} icon="check" title={paid ? 'Not paid yet' : 'I paid it this month'} onPress={() => save('bills', { id: bill.id, paidAt: paid ? null : Date.now() })} />
        <Button kind="danger" icon="trash-2" title="Delete bill" onPress={async () => { await remove('bills', bill.id); router.back(); }} />
      </>}
    </Page>
  );
}
