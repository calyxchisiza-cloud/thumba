import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Feeling } from '@money';
import { useAccountName } from '@/components/tx';
import { Button, Card, Chip, Chips, Empty, Field, Heading, Page, T } from '@/components/ui';
import { inLabels, labelName, outLabels } from '@/lib/labels';
import { suggestion } from '@/lib/money';
import { useMoney } from '@/lib/state';
import { color } from '@/lib/theme';
import { txTitle, when } from '@/lib/words';

const feelings: { id: Feeling; name: string }[] = [{ id: 'need', name: 'I needed it' }, { id: 'want', name: 'I wanted it' }, { id: 'regret', name: 'I regret it' }];
const sources = { sms: 'an SMS', email: 'an email', app: 'an app alert', manual: 'you', cash: 'a withdrawal you kept as cash' };

export default function Payment() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, now, k, save, remove } = useMoney();
  const name = useAccountName();
  const t = data.tx.find((x) => String(x.id) === id);
  const [label, setLabel] = useState(t?.label ?? '');
  const [note, setNote] = useState(t?.note ?? '');
  const [feeling, setFeeling] = useState<Feeling>(t?.feeling ?? '');
  const [sure, setSure] = useState(false);
  if (!t) return <Page title="Payment"><Empty title="This payment is gone" body="It was removed from Thumba." /></Page>;
  const hint = t.label ? null : suggestion(data.tx, t);

  const done = async () => { await save('tx', { id: t.id, label, note: note.trim(), feeling }); router.back(); };
  return (
    <Page title={t.incoming ? 'Money in' : 'Money out'} footer={<Button title="Save" onPress={done} />}>
      <View>
        <T size="big" tint={t.incoming ? color.good : color.ink}>{(t.incoming ? '+' : '-') + k(t.amount, true)}</T>
        <T size="lead">{txTitle(t)}</T>
        <T tint={color.soft}>{name(t.account)}, {when(t.at, now)}{t.fee > 0 ? `. Fee ${k(t.fee, true)}` : ''}</T>
      </View>

      <Heading>{t.incoming ? 'Where did it come from?' : 'What was it for?'}</Heading>
      {hint && !label && <Card style={s.hint}><T>Last time you chose {labelName(hint)} for {t.party}.</T><Button kind="maize" title={`Use ${labelName(hint)}`} onPress={() => setLabel(hint)} /></Card>}
      <Chips>{(t.incoming ? inLabels : outLabels).map((l) => <Chip key={l.id} title={l.name} icon={l.icon} on={label === l.id} onPress={() => setLabel(label === l.id ? '' : l.id)} />)}</Chips>
      {label === 'cash' && <T size="small" tint={color.soft}>This adds {k(t.amount)} to your Cash account. Add what you buy with it as you go.</T>}
      {t.party === 'Electronic transfer' && !['', 'cash', 'transfer'].includes(label) && <T size="small" tint={color.soft}>Your other electronic transfers without a label get this one too, and so do new ones.</T>}
      {label === 'transfer' && <T size="small" tint={color.soft}>Moving money between your own accounts does not count as {t.incoming ? 'earning' : 'spending'}.</T>}

      <Field label="Note" placeholder="Such as: lunch with Grace" value={note} onChangeText={setNote} maxLength={200} multiline />

      {!t.incoming && <><Heading>Was it worth it?</Heading><Chips>{feelings.map((f) => <Chip key={f.id} title={f.name} on={feeling === f.id} onPress={() => setFeeling(feeling === f.id ? '' : f.id)} />)}</Chips></>}

      <Heading>Where this came from</Heading>
      <Card>
        <T>Added from {sources[t.source]}.{t.ref ? ` Reference ${t.ref}.` : ''}</T>
        {t.raw ? <T size="small" tint={color.soft}>{t.raw}</T> : null}
        <Button kind="danger" icon="trash-2" title={sure ? 'Yes, remove it' : 'Remove this payment'} onPress={async () => { if (!sure) return setSure(true); await remove('tx', t.id); router.back(); }} />
        {sure && <T size="small" tint={color.soft}>It will stop counting anywhere in Thumba. This does not touch your real money.</T>}
      </Card>
    </Page>
  );
}

const s = StyleSheet.create({ hint: { backgroundColor: color.maizeWash } });
