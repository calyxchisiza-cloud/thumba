import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { Tx } from '@money';
import { inLabels, labelOf, outLabels, type Label } from '@/lib/labels';
import { suggestion } from '@/lib/money';
import { useMoney } from '@/lib/state';
import { color, colorOf } from '@/lib/theme';
import { dayName, time, txTitle } from '@/lib/words';
import { Icon } from './icon';
import { Card, Chip, Chips, Row, T } from './ui';

export function useAccountName() {
  const { data } = useMoney();
  return (id: string) => data.accounts.find((a) => a.id === id)?.name ?? id;
}

export function TxRow({ t, showDay = false }: { t: Tx; showDay?: boolean }) {
  const { k, now } = useMoney();
  const name = useAccountName();
  const l = labelOf(t.label);
  const at = showDay ? dayName(t.at, now) : time(t.at);
  return (
    <Row icon={t.label ? l.icon : 'circle-help'} title={txTitle(t)} sub={`${name(t.account)}, ${at}${t.note ? `\n${t.note}` : ''}`}
      tint={t.label ? color.cobalt : color.onMaize} wash={t.label ? color.mist : color.maize} onPress={() => router.push(`/tx/${t.id}`)}
      right={
        <View style={s.right}>
          <T bold tint={t.incoming ? color.good : color.ink}>{(t.incoming ? '+' : '-') + k(t.amount)}</T>
          <T size="small" tint={color.soft}>{t.label ? l.name : 'Add label'}</T>
        </View>
      } />
  );
}

/** The labels to offer first: last time's label for this person, then the ones used most. */
export function likely(txs: Tx[], t: Tx, n: number): Label[] {
  const all = t.incoming ? inLabels : outLabels;
  const uses = new Map<string, number>();
  for (const x of txs) if (x.incoming === t.incoming && x.label) uses.set(x.label, (uses.get(x.label) ?? 0) + 1);
  const first = suggestion(txs, t);
  const base = all.filter((l) => l.id !== 'transfer' || first === 'transfer');
  const score = (l: Label) => (l.id === first ? 1e6 : 0) + (t.type === 'withdrawal' && l.id === 'cash' ? 1e5 : 0) + (uses.get(l.id) ?? 0) * 100 - all.indexOf(l);
  return [...base].sort((a, b) => score(b) - score(a)).slice(0, n);
}

/** Asks what a payment was for. One tap answers it. */
export function AskCard({ t }: { t: Tx }) {
  const { data, k, now, save } = useMoney();
  const name = useAccountName();
  const account = data.accounts.find((a) => a.id === t.account);
  const title = t.party && t.type !== 'withdrawal' ? `${k(t.amount)} ${t.incoming ? 'from' : 'to'} ${t.party}` : `${k(t.amount)} ${t.type === 'withdrawal' ? 'withdrawn' : t.incoming ? 'came in' : 'went out'}`;
  return (
    <Card>
      <View>
        <T size="lead">{title}</T>
        <View style={s.from}>
          <View style={[s.dot, { backgroundColor: colorOf(account?.provider ?? '', t.account) }]} />
          <T size="small" tint={color.soft}>{name(t.account)}, {dayName(t.at, now)} {time(t.at)}</T>
        </View>
      </View>
      <Chips>
        {likely(data.tx, t, 3).map((l) => <Chip key={l.id} title={l.name} icon={l.icon} onPress={() => save('tx', { id: t.id, label: l.id })} />)}
        <Chip title="More" icon="pencil" onPress={() => router.push(`/tx/${t.id}`)} />
      </Chips>
    </Card>
  );
}

export function WarningCard({ title, body, onPress }: { title: string; body: string; onPress?: () => void }) {
  return (
    <Card style={s.warn} onPress={onPress}>
      <Icon name="triangle-alert" color={color.bad} />
      <View style={s.fill}><T bold tint={color.bad}>{title}</T><T size="small">{body}</T></View>
    </Card>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 }, right: { alignItems: 'flex-end' },
  from: { flexDirection: 'row', alignItems: 'center', gap: 8 }, dot: { width: 10, height: 10, borderRadius: 5 },
  warn: { flexDirection: 'row', backgroundColor: color.badWash, gap: 14 },
});
