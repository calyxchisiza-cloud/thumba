import type { Tx } from '@money';

import { startOfDay } from './money';

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const week = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const monthName = (t: number) => months[new Date(t).getMonth()];
export const time = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const shortDate = (t: number, now?: number) => {
  const d = new Date(t);
  const year = now !== undefined && new Date(now).getFullYear() !== d.getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${d.getDate()} ${months[d.getMonth()].slice(0, 3)}${year}`;
};
export function dayName(t: number, now: number): string {
  const days = Math.round((startOfDay(now) - startOfDay(t)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) return week[new Date(t).getDay()];
  return shortDate(t, now);
}
export const when = (t: number, now: number) => (dayName(t, now) === 'Today' ? `today at ${time(t)}` : dayName(t, now) === 'Yesterday' ? `yesterday at ${time(t)}` : shortDate(t, now));
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));

export function txTitle(t: Tx): string {
  if (t.party) return t.party;
  switch (t.type) {
    case 'withdrawal': return 'Cash withdrawal';
    case 'airtime': return 'Airtime';
    case 'refund': return 'Money returned';
    case 'deposit': return 'Deposit';
    default: return t.incoming ? 'Money in' : 'Money out';
  }
}
