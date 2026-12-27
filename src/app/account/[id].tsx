import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AccountKind } from '@money';
import { TxRow } from '@/components/tx';
import { AmountField, Button, Card, Chip, Chips, Empty, Field, Heading, Page, T } from '@/components/ui';
import { accountBalance, parseAmount } from '@/lib/money';
import { useMoney } from '@/lib/state';
import { color, colorOf } from '@/lib/theme';
import { when } from '@/lib/words';

export default function AccountPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return id === 'new' ? <NewAccount /> : <OneAccount id={id} />;
}

function OneAccount({ id }: { id: string }) {
  const { data, now, k, save } = useMoney();
  const account = data.accounts.find((a) => a.id === id);
  const [text, setText] = useState('');
  const [name, setName] = useState(account?.name ?? '');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  if (!account) return <Page title="Account"><Empty title="Account not found" body="It may have been deleted." /></Page>;
  const b = accountBalance(data, account);
  const txs = data.tx.filter((t) => t.account === id).slice(0, 30);

  const set = async () => {
    const amount = parseAmount(text);
    if (amount === null) return setError('Enter the balance, such as 45,000.');
    await save('balances', { account: id, at: Date.now(), amount, manual: 1 });
    setText(''); setError(''); setSaved(true);
  };
  return (
    <Page title={account.name}>
      <View style={[s.top, { backgroundColor: colorOf(account.provider, id) }]}>
        <T tint="#FFFFFF">Balance</T>
        <T size="huge" tint="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit>{b.amount === null ? 'Not known' : k(b.amount, true)}</T>
        <T size="small" tint="#FFFFFF">{b.amount === null ? 'None of its messages gave a balance.' : b.at ? `${b.manual ? 'You set this' : 'From its messages'}. Updated ${when(b.at, now)}` : 'Set it to what you have now.'}</T>
      </View>

      <Card>
        <AmountField label={b.amount === null ? 'What is the balance now?' : 'Is it wrong? Correct it'} help="Messages that come later carry on from this number." placeholder={b.amount === null ? 'K0' : 'Type the right amount'} value={text} error={error} onChangeText={(v) => { setText(v); setError(''); setSaved(false); }} />
        <Button title="Set balance" onPress={set} />
        {saved && <T bold tint={color.good} accessibilityRole="alert">Balance updated.</T>}
      </Card>

      <Heading>Payments</Heading>
      {txs.length === 0 ? <T tint={color.soft}>No payments in this account yet.</T> : <Card style={s.list}>{txs.map((t) => <TxRow key={t.id} t={t} showDay />)}</Card>}

      <Heading>Account</Heading>
      <Card>
        <Field label="Name" value={name} onChangeText={setName} maxLength={30} />
        <Button kind="quiet" title="Save name" disabled={!name.trim() || name.trim() === account.name} onPress={() => save('accounts', { id, name: name.trim() })} />
        <Button kind="quiet" icon={account.hidden ? 'eye' : 'eye-off'} title={account.hidden ? 'Count this account again' : 'Leave out of my total'} onPress={async () => { await save('accounts', { id, hidden: account.hidden ? 0 : 1 }); if (!account.hidden) router.back(); }} />
      </Card>
    </Page>
  );
}

function NewAccount() {
  const { data, save } = useMoney();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<AccountKind>(data.accounts.some((a) => a.kind === 'cash') ? 'bank' : 'cash');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const kinds: { id: AccountKind; name: string }[] = [{ id: 'cash', name: 'Cash' }, { id: 'wallet', name: 'Mobile wallet' }, { id: 'bank', name: 'Bank' }];
  const done = async () => {
    const amount = parseAmount(text);
    if (amount === null) return setError('Enter what is in it now. 0 is fine.');
    const id = kind === 'cash' && !data.accounts.some((a) => a.id === 'cash') ? 'cash' : `own${Date.now()}`;
    await save('accounts', { id, name: name.trim() || kinds.find((x) => x.id === kind)!.name, kind, provider: '' });
    await save('balances', { account: id, at: Date.now(), amount, manual: 1 });
    router.back();
  };
  return (
    <Page title="Add an account" footer={<Button title="Add account" onPress={done} />}>
      <T tint={color.soft}>For cash, or a bank that does not send messages.</T>
      <Chips>{kinds.map((x) => <Chip key={x.id} title={x.name} on={kind === x.id} onPress={() => setKind(x.id)} />)}</Chips>
      <Field label="Name" placeholder={kind === 'cash' ? 'Cash' : 'Such as: village bank'} value={name} onChangeText={setName} maxLength={30} />
      <AmountField label="How much is in it now?" big value={text} error={error} onChangeText={(v) => { setText(v); setError(''); }} />
    </Page>
  );
}

const s = StyleSheet.create({ top: { borderRadius: 26, padding: 20, gap: 2 }, list: { gap: 4 } });
