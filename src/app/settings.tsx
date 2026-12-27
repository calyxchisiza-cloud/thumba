import { router } from 'expo-router';
import { useState } from 'react';
import { PermissionsAndroid } from 'react-native';

import money from '@money';
import { Button, Card, Field, Heading, Page, Row, T } from '@/components/ui';
import { useMoney } from '@/lib/state';
import { askForSms } from '@/lib/access';
import { color } from '@/lib/theme';
import { count, when } from '@/lib/words';

export default function Settings() {
  const { data, now, refresh, reload, unknown } = useMoney();
  const [day, setDay] = useState(data.payday ? String(data.payday) : '');
  const [message, setMessage] = useState('');
  const [found, setFound] = useState('');
  const [sure, setSure] = useState(false);
  const { access } = data;
  const mark = (on: boolean) => <T bold tint={on ? color.good : color.bad}>{on ? 'On' : 'Off'}</T>;

  const saveDay = async () => {
    const d = Number(day);
    if (day && (!Number.isInteger(d) || d < 1 || d > 31)) return setMessage('Enter a day from 1 to 31, or leave it empty.');
    money.setSetting('payday', d || 0); await reload(); setMessage('Saved.');
  };
  return (
    <Page title="Settings">
      <Heading>Where Thumba looks</Heading>
      <Card>
        <Row icon="message-square-text" title="SMS from banks and wallets" sub={access.sms ? (data.readAt ? `Last read ${when(data.readAt, now)}` : 'Not read yet') : 'Tap to allow'} right={mark(access.sms)} onPress={async () => { if (!access.sms) await askForSms(); await refresh(); }} />
        <Row icon="mail" title="Bank apps and new emails" sub="Reads their notifications as they arrive" right={mark(access.alerts)} onPress={() => money.openSettings('alerts')} />
        <Row icon="mail" title="Bank emails in Gmail" sub={data.mail.problem === 'password' ? 'Gmail refused the sign-in. Tap to fix it.' : data.mail.address ? `Last read ${when(data.mail.at, now)}` : 'Old and new National Bank emails. Tap to connect.'} right={mark(!!data.mail.address && data.mail.problem !== 'password')} onPress={() => router.push('/mail')} />
        <Row icon="bell" title="Questions and warnings" sub="Asks what a payment was for" right={mark(access.notifications)} onPress={async () => { const r = Number(await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never) === 'granted'); if (!r || access.notifications) money.openSettings('app'); await reload(); }} />
        {unknown.length > 0 && <Row icon="circle-help" title={`${count(unknown.length, 'unknown sender')}`} sub="Link them to your accounts" onPress={() => router.push('/senders')} />}
        <Button kind="quiet" title="Read my messages again" disabled={!access.sms} onPress={async () => { const n = await refresh(); setFound(n ? `${count(n, 'new payment')} added.` : 'Nothing new. You are up to date.'); }} />
        {found ? <T bold tint={color.good} accessibilityRole="alert">{found}</T> : null}
      </Card>

      <Heading>Payday</Heading>
      <Card>
        <Field label="Day of the month you get paid" help="Your daily amount lasts until this day. Leave it empty if it changes." inputMode="numeric" maxLength={2} value={day} onChangeText={(v) => { setDay(v); setMessage(''); }} />
        <Button title="Save payday" onPress={saveDay} />
        {message ? <T bold accessibilityRole="alert">{message}</T> : null}
      </Card>

      <Heading>Accounts</Heading>
      <Card>
        {data.accounts.map((a) => <Row key={a.id} icon={a.kind === 'bank' ? 'landmark' : a.kind === 'cash' ? 'banknote' : 'smartphone'} title={a.name} sub={a.hidden ? 'Left out of your total' : undefined} onPress={() => router.push(`/account/${a.id}`)} />)}
        <Button kind="quiet" icon="plus" title="Add account" onPress={() => router.push('/account/new')} />
      </Card>

      <Heading>Your privacy</Heading>
      <Card>
        <T>Your records stay on this phone. Thumba goes online only if you connect Gmail, and only to fetch your bank’s emails from Google. It never asks for a PIN and cannot move your money.</T>
        <T tint={color.soft}>Messages from ordinary phone numbers are ignored, because scammers send fake payment messages from them.</T>
        <Button kind="danger" icon="trash-2" title={sure ? 'Yes, delete everything' : 'Delete all my data'} onPress={async () => { if (!sure) return setSure(true); await money.deleteEverything(); await reload(); router.replace('/setup'); }} />
        {sure && <T size="small" tint={color.soft}>This clears your payments, labels, notes, plans and bills from Thumba. Your SMS messages are not touched.</T>}
      </Card>
    </Page>
  );
}
