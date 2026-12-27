import { useState } from 'react';
import { Linking } from 'react-native';

import money, { type MailProblem } from '@money';
import { Button, Card, Field, Heading, Page, T } from '@/components/ui';
import { useMoney } from '@/lib/state';
import { color } from '@/lib/theme';
import { count, when } from '@/lib/words';

const problems: Record<MailProblem, string> = {
  '': '',
  password: 'Gmail refused the sign-in. Check the address, and use the 16-letter app password, not your normal one.',
  network: 'Thumba could not reach Gmail. Check your internet and try again. What was already read is kept.',
  other: 'Something went wrong while reading your emails. Try again.',
};

export default function Mail() {
  const { data, now, reload } = useMoney();
  const { mail } = data;
  const [address, setAddress] = useState(mail.address);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [found, setFound] = useState('');
  const [sure, setSure] = useState(false);

  const show = async (work: Promise<{ added: number; problem: MailProblem }>) => {
    setError(''); setFound('');
    const r = await work.catch(() => ({ added: 0, problem: 'other' as const }));
    await reload();
    if (r.problem) setError(problems[r.problem]);
    else { setPassword(''); setFound(r.added ? `${count(r.added, 'payment')} added from your emails.` : 'No new payments in your emails.'); }
  };
  const connect = async () => {
    const user = address.trim();
    const code = password.replace(/\s/g, '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user)) return setError('Enter your full Gmail address.');
    if (!/^[a-z]{16}$/i.test(code)) return setError('The app password has 16 letters. Do not use your normal Gmail password.');
    await show(money.connectMail(user, code));
  };

  if (mail.address && mail.problem !== 'password') return (
    <Page title="Bank emails">
      <Card>
        <T size="lead">Gmail is connected</T>
        <T tint={color.soft}>{mail.address}{mail.at ? `. Last read ${when(mail.at, now)}` : ''}</T>
        <T>Thumba checks for new National Bank emails each time you open it.</T>
        {found ? <T bold tint={color.good} accessibilityRole="alert">{found}</T> : null}
        {error ? <T bold tint={color.bad} accessibilityRole="alert">{error}</T> : null}
        <Button title="Check now" onPress={() => show(money.readMail())} />
        <Button kind="danger" title={sure ? 'Yes, disconnect' : 'Disconnect Gmail'} onPress={async () => { if (!sure) return setSure(true); await money.disconnectMail(); setSure(false); setFound(''); await reload(); }} />
        {sure && <T size="small" tint={color.soft}>Payments already added stay. Delete the app password in your Google Account too.</T>}
      </Card>
    </Page>
  );
  return (
    <Page title="Bank emails" footer={<Button title="Connect and read my emails" onPress={connect} />}>
      <T>Thumba can add every National Bank email in your Gmail, old and new.</T>
      <Heading>1. Get an app password</Heading>
      <Card>
        <T>This is a separate 16-letter password that Google makes for one app. Name it Thumba, then copy it.</T>
        <Button kind="quiet" title="Open Google app passwords" onPress={() => Linking.openURL('https://myaccount.google.com/apppasswords')} />
        <T size="small" tint={color.soft}>If Google says it is not available, turn on 2-Step Verification in your Google Account first.</T>
      </Card>
      <Heading>2. Paste it here</Heading>
      <Field label="Gmail address" inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" value={address} onChangeText={(v) => { setAddress(v); setError(''); }} />
      <Field label="App password" help="16 letters. Spaces are fine." secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" value={password} onChangeText={(v) => { setPassword(v); setError(''); }} />
      {error ? <T bold tint={color.bad} accessibilityRole="alert">{error}</T> : null}
      <Card>
        <T bold>What this allows</T>
        <T size="small">An app password can open your whole mailbox. Thumba opens it read-only and fetches only emails from mo626alerts@natbankmw.com. The password is stored encrypted on this phone, and you can cancel it in your Google Account at any time.</T>
      </Card>
    </Page>
  );
}
