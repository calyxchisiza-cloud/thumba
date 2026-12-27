import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import money, { type Understood } from '@money';
import { AmountField, Button, Card, Chip, Chips, Field, Page, T } from '@/components/ui';
import { inLabels, outLabels } from '@/lib/labels';
import { kwacha, parseAmount } from '@/lib/money';
import { useMoney } from '@/lib/state';
import { shortDate } from '@/lib/words';
import { color } from '@/lib/theme';

const days = [{ id: 0, name: 'Today' }, { id: 1, name: 'Yesterday' }, { id: 2, name: '2 days ago' }, { id: 7, name: 'A week ago' }];

export default function Add() {
  const { text } = useLocalSearchParams<{ text?: string }>();
  return text ? <FromText text={text} /> : <ByHand />;
}

function ByHand() {
  const { data, save } = useMoney();
  const accounts = data.accounts.filter((a) => !a.hidden);
  const [incoming, setIncoming] = useState(0);
  const [amount, setAmount] = useState('');
  const [party, setParty] = useState('');
  const [account, setAccount] = useState(accounts.find((a) => a.kind === 'cash')?.id ?? accounts[0]?.id ?? 'cash');
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [ago, setAgo] = useState(0);
  const [error, setError] = useState('');

  const done = async () => {
    const value = parseAmount(amount);
    if (!value) return setError('Enter an amount, such as 2,500.');
    if (!accounts.some((a) => a.id === account)) await save('accounts', { id: 'cash', name: 'Cash', kind: 'cash', provider: '' });
    await save('tx', { account, at: Date.now() - ago * 86_400_000, amount: value, incoming, type: incoming ? 'received' : 'payment', party: party.trim(), label, note: note.trim(), source: 'manual' });
    router.back();
  };
  return (
    <Page title="Add a payment" footer={<Button title="Save" onPress={done} />}>
      <Chips><Chip title="Money out" icon="arrow-up-right" on={!incoming} onPress={() => { setIncoming(0); setLabel(''); }} /><Chip title="Money in" icon="arrow-down-left" on={!!incoming} onPress={() => { setIncoming(1); setLabel(''); }} /></Chips>
      <AmountField label="Amount" big autoFocus value={amount} onChangeText={(v) => { setAmount(v); setError(''); }} error={error} />
      <T bold>{incoming ? 'Where did it go?' : 'Where did you pay from?'}</T>
      <Chips>{accounts.length ? accounts.map((a) => <Chip key={a.id} title={a.name} on={account === a.id} onPress={() => setAccount(a.id)} />) : <Chip title="Cash" on onPress={() => {}} />}</Chips>
      <T bold>{incoming ? 'What kind of money?' : 'What was it for?'}</T>
      <Chips>{(incoming ? inLabels : outLabels).filter((l) => l.id !== 'cash').map((l) => <Chip key={l.id} title={l.name} icon={l.icon} on={label === l.id} onPress={() => setLabel(l.id)} />)}</Chips>
      <T bold>When?</T>
      <Chips>{days.map((d) => <Chip key={d.id} title={d.name} on={ago === d.id} onPress={() => setAgo(d.id)} />)}</Chips>
      <Field label={incoming ? 'From (optional)' : 'Paid to (optional)'} value={party} onChangeText={setParty} maxLength={48} />
      <Field label="Note (optional)" value={note} onChangeText={setNote} maxLength={200} />
    </Page>
  );
}

/** Text shared from an email or another app. Shown first, saved only when the owner agrees. */
function FromText({ text }: { text: string }) {
  const { data, reload } = useMoney();
  const [read] = useState<Understood | null>(() => money.understand(text));
  const [providers] = useState(() => money.providers());
  const [account, setAccount] = useState(read?.account ?? '');
  const [ago, setAgo] = useState(read?.at ? -1 : 0);
  const [message, setMessage] = useState('');
  const mine = data.accounts.filter((a) => !a.hidden && a.kind !== 'cash');
  const choices = [...mine, ...providers.filter((p) => !mine.some((a) => a.id === p.id))];

  if (!read) return (
    <Page title="Add from text" footer={<Button title="Add it by hand" onPress={() => router.replace('/add')} />}>
      <T size="title">No payment found in this text</T>
      <T tint={color.soft}>Select the part of the email with the amount and words such as “debited” or “received”, then share it again.</T>
      <Card><T size="small" tint={color.soft}>{text.slice(0, 600)}</T></Card>
    </Page>
  );
  const done = async () => {
    if (!account) return setMessage('Choose the account first.');
    const id = await money.addRead(text, account, ago < 0 && read.at ? read.at : Date.now() - ago * 86_400_000);
    await reload();
    if (id) router.replace(`/tx/${id}`); else setMessage('Thumba already has this payment.');
  };
  return (
    <Page title="Add from text" footer={<Button title="Add this payment" onPress={done} />}>
      <T size="big" tint={read.incoming ? color.good : color.ink}>{(read.incoming ? '+' : '-') + kwacha(read.amount, true)}</T>
      <T>{read.party || 'No name found'}{read.fee ? `. Fee ${kwacha(read.fee, true)}` : ''}{read.balance !== null ? `. Balance ${kwacha(read.balance, true)}` : ''}</T>
      <T bold>Which account?</T>
      <Chips>{choices.map((a) => <Chip key={a.id} title={a.name} on={account === a.id} onPress={() => { setAccount(a.id); setMessage(''); }} />)}</Chips>
      <T bold>When?</T>
      <Chips>{read.at ? <Chip title={shortDate(read.at)} on={ago < 0} onPress={() => setAgo(-1)} /> : null}{days.map((d) => <Chip key={d.id} title={d.name} on={ago === d.id} onPress={() => setAgo(d.id)} />)}</Chips>
      {message ? <T bold tint={color.bad} accessibilityRole="alert">{message}</T> : null}
      <Card><T size="small" tint={color.soft}>{text.slice(0, 600)}</T></Card>
    </Page>
  );
}
