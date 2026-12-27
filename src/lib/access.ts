import { PermissionsAndroid } from 'react-native';

import money from '@money';

/** Asks Android for SMS access. When Android no longer shows the question, opens the app's settings instead. */
export async function askForSms(): Promise<boolean> {
  const { READ_SMS, RECEIVE_SMS } = PermissionsAndroid.PERMISSIONS;
  const r = await PermissionsAndroid.requestMultiple([READ_SMS, RECEIVE_SMS]);
  if (r[READ_SMS] === 'granted') return true;
  if (r[READ_SMS] === 'never_ask_again') money.openSettings('app');
  return false;
}
