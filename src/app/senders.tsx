import { useState } from 'react';

import money from '@money';
import { Button, Card, Chip, Chips, Empty, Page, T } from '@/components/ui';
import { useMoney } from '@/lib/state';
import { color } from '@/lib/theme';
import { count } from '@/lib/words';

export default function Senders() {
  const { unknown } = useMoney();
  return (
    <Page title="Who sent these?">
      {unknown.length === 0 ? <Empty title="Nothing to sort" body="Every sender of money messages is linked to an account." /> : <T tint={color.soft}>These look like money messages, but Thumba does not know the sender. Only choose an account if you know it is really them.</T>}
      {unknown.map((u) => <Sender key={u.sender} {...u} />)}
    </Page>
  );
}

function Sender({ sender, count: n, example }: { sender: string; count: number; example: string }) {
  const { data, save, refresh } = useMoney();
  const [open, setOpen] = useState(false);
  const [providers] = useState(() => money.providers());
  const link = async (id: string) => { money.linkSender(sender, id); await refresh(); };
  const choose = async (p: { id: string; name: string; kind: string }) => {
    if (!data.accounts.some((a) => a.id === p.id)) await save('accounts', { id: p.id, name: p.name, kind: p.kind, provider: p.id });
    await link(p.id);
  };
  const own = data.accounts.filter((a) => a.kind !== 'cash' && !providers.some((p) => p.id === a.id));
  const fresh = async () => { const id = `own${Date.now()}`; await save('accounts', { id, name: sender, kind: 'bank', provider: '' }); await link(id); };
  return (
    <Card>
      <T size="lead">{sender}</T>
      <T size="small" tint={color.soft}>{count(n, 'message')}. Such as: “{example.slice(0, 180)}”</T>
      {open ? <Chips>{[...providers, ...own].map((p) => <Chip key={p.id} title={p.name} onPress={() => choose(p)} />)}<Chip title={`New account “${sender}”`} icon="plus" onPress={fresh} /></Chips> : <Button title="Choose its account" onPress={() => setOpen(true)} />}
      <Button kind="plain" title="Not a bank or wallet" onPress={() => link('')} />
    </Card>
  );
}
