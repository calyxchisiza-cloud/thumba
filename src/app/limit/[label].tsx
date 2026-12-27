import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { TxRow } from '@/components/tx';
import { AmountField, Bar, Button, Card, Chip, Chips, Heading, Page, T } from '@/components/ui';
import { labelName, limitLabels } from '@/lib/labels';
import { byLabel, isSpending, kwacha, parseAmount, startOfMonth, suggestLimit } from '@/lib/money';
import { useMoney } from '@/lib/state';
import { color } from '@/lib/theme';

export default function LimitPage() {
  const { label } = useLocalSearchParams<{ label: string }>();
  const { data, now, k, save, remove } = useMoney();
  const limit = data.limits.find((l) => l.label === label)?.amount;
  const [text, setText] = useState(limit ? kwacha(limit) : '');
  const [error, setError] = useState('');
  const from = startOfMonth(now);
  const used = byLabel(data.tx, from).find((l) => l.label === label)?.amount ?? 0;
  const idea = suggestLimit(data.tx, label, now);
  const txs = data.tx.filter((t) => t.label === label && t.at >= from && isSpending(t));
  const over = limit !== undefined && used > limit;
  const allowed = limitLabels.some((l) => l.id === label);
  const done = async () => {
    const amount = parseAmount(text);
    if (!amount) return setError('Enter a limit, such as 40,000.');
    await save('limits', { label, amount });
    router.back();
  };
  return (
    <Page title={labelName(label)} footer={allowed ? <Button title={limit ? 'Change limit' : 'Set limit'} onPress={done} /> : undefined}>
      <View>
        <T tint={color.soft}>Spent this month</T>
        <T size="huge" tint={over ? color.bad : color.ink}>{k(used)}</T>
        {limit !== undefined && <><Bar part={used / limit} tint={over ? color.bad : color.maize} height={14} /><T bold tint={over ? color.bad : color.ink}>{over ? `${k(used - limit)} over your limit` : `${k(limit - used)} left`}</T></>}
      </View>
      {allowed && <Card>
        <AmountField label="Most you want to spend in a month" value={text} error={error} onChangeText={(v) => { setText(v); setError(''); }} />
        {idea !== null && <Chips><Chip title={`Your usual, ${k(idea)}`} onPress={() => setText(kwacha(idea))} /><Chip title={`A bit less, ${k(Math.round(idea * 0.9))}`} onPress={() => setText(kwacha(Math.round(idea * 0.9)))} /></Chips>}
        <T size="small" tint={color.soft}>Thumba warns you at 80%, and again if you go over.</T>
        {limit !== undefined && <Button kind="danger" title="Remove limit" onPress={async () => { await remove('limits', label); router.back(); }} />}
      </Card>}
      {txs.length > 0 && <><Heading>This month</Heading><Card>{txs.slice(0, 40).map((t) => <TxRow key={t.id} t={t} showDay />)}</Card></>}
    </Page>
  );
}
