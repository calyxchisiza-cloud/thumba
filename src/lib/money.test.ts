import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Account, Data, Plan, Tx } from '../../modules/thumba-money/types.ts';
import { accountBalance, addDays, byLabel, isSpending, kwacha, nextMonthly, parseAmount, picture, progress, spent, startOfWeek, suggestion, warnings } from './money.ts';

const now = new Date(2026, 11, 16, 15, 0).getTime(); // Wednesday
const airtel: Account = { id: 'airtel', name: 'Airtel Money', kind: 'wallet', provider: 'airtel', hidden: 0 };
const nbm: Account = { id: 'nbm', name: 'National Bank', kind: 'bank', provider: 'nbm', hidden: 0 };
let n = 0;
const tx = (o: Partial<Tx>): Tx => ({ id: ++n, account: 'airtel', at: now, amount: 0, incoming: 0, type: 'sent', party: '', fee: 0, balance: null, ref: '', label: '', note: '', feeling: '', source: 'sms', raw: '', pair: null, ...o });
const plan = (o: Partial<Plan>): Plan => ({ id: ++n, name: 'Laptop', icon: 'target', amount: 0, saved: 0, due: null, createdAt: now, doneAt: null, wasGoal: 0, ...o });
const data = (o: Partial<Data>): Data => ({ accounts: [airtel], balances: [], tx: [], plans: [], steps: [], limits: [], bills: [], loans: [], mail: { address: '', at: 0, problem: '' }, setup: true, payday: 25, readAt: now, access: { sms: true, notifications: true, alerts: false }, ...o });

test('amounts', () => {
  assert.equal(kwacha(123456700), 'K1,234,567');
  assert.equal(kwacha(150050, true), 'K1,500.50');
  assert.equal(kwacha(-5000), '-K50');
  assert.equal(parseAmount('K12,500'), 1250000);
  assert.equal(parseAmount('12.505'), null);
  assert.equal(parseAmount(''), null);
});

test('balance starts at the newest stated balance and adds later movements with fees', () => {
  const d = data({ tx: [tx({ at: now - 3000, amount: 100000, balance: 500000 }), tx({ at: now - 2000, amount: 100000, fee: 5000 }), tx({ at: now - 1000, amount: 20000, incoming: 1 })] });
  assert.equal(accountBalance(d, airtel).amount, 415000);
});

test('a balance typed by the owner wins until a newer message', () => {
  const d = data({ tx: [tx({ at: now - 3000, amount: 1, balance: 500000 })], balances: [{ id: 1, account: 'airtel', at: now - 2000, amount: 700000, manual: 1 }] });
  assert.equal(accountBalance(d, airtel).amount, 700000);
  d.tx.push(tx({ at: now - 1000, amount: 1, balance: 650000 }));
  assert.equal(accountBalance(d, airtel).amount, 650000);
});

test('an unknown balance stays unknown', () => {
  assert.equal(accountBalance(data({ tx: [tx({ amount: 100 })] }), airtel).amount, null);
  assert.equal(picture(data({}), now).unknown, 1);
});

test('total covers every account, and a transfer is not spending', () => {
  const d = data({ accounts: [airtel, nbm], tx: [tx({ balance: 300000, amount: 100000, label: 'transfer', fee: 2000 }), tx({ account: 'nbm', balance: 900000, amount: 100000, incoming: 1, label: 'transfer' })] });
  const p = picture(d, now);
  assert.equal(p.total, 1200000);
  assert.equal(p.spentToday, 2000);
});

test('daily amount leaves out bills and money set aside, and holds still while you spend', () => {
  const base = { bills: [{ id: 1, name: 'Rent', amount: 100000, day: 20, paidAt: null }], plans: [plan({ amount: 500000, saved: 200000 })] };
  const a = picture(data({ ...base, tx: [tx({ at: addDays(now, -1), amount: 1, balance: 1200000 })] }), now);
  assert.equal(a.daysLeft, 9);
  assert.equal(a.free, 900000);
  assert.equal(a.perDay, 100000);
  const b = picture(data({ ...base, tx: [tx({ amount: 40000, balance: 1160000 })] }), now);
  assert.equal(b.perDay, 100000);
  assert.equal(b.leftToday, 60000);
});

test('a late unpaid bill still counts, a paid one does not', () => {
  const bill = { id: 1, name: 'Water', amount: 100, day: 5 };
  assert.equal(picture(data({ bills: [{ ...bill, paidAt: null }] }), now).billsDue, 100);
  assert.equal(picture(data({ bills: [{ ...bill, paidAt: now }] }), now).billsDue, 0);
});

test('a plan without enough money becomes a goal, and turns ready when money arrives', () => {
  const laptop = plan({ amount: 1000000, due: addDays(now, 28) });
  const poor = picture(data({ plans: [laptop], balances: [{ id: 1, account: 'airtel', at: now, amount: 400000, manual: 1 }] }), now).plans[0];
  assert.equal(poor.state, 'goal');
  assert.equal(poor.gap, 600000);
  assert.equal(poor.perWeek, 250000);
  const rich = picture(data({ plans: [laptop], balances: [{ id: 1, account: 'airtel', at: now, amount: 1000000, manual: 1 }] }), now).plans[0];
  assert.equal(rich.state, 'ready');
});

test('payday on the 31st works in short months', () => {
  assert.equal(new Date(nextMonthly(31, new Date(2027, 1, 10).getTime())).getDate(), 28);
  assert.equal(nextMonthly(16, now), new Date(2027, 0, 16).getTime());
});

test('labels, limits and warnings', () => {
  const txs = [tx({ amount: 900000, label: 'food' }), tx({ amount: 100000, label: 'food' }), tx({ amount: 300000, label: 'cash' })];
  assert.deepEqual(byLabel(txs, 0), [{ label: 'food', amount: 1000000, count: 2 }]);
  const d = data({ tx: txs, limits: [{ label: 'food', amount: 800000 }] });
  assert.ok(warnings(d, picture(d, now), now, (x) => x).some((w) => w.id === 'over-food'));
});

test('missions and streak use real spending', () => {
  const txs: Tx[] = [];
  for (let i = 1; i <= 10; i++) txs.push(tx({ at: addDays(now, -i), amount: i <= 3 ? 1000 : 20000, label: 'food' }));
  const d = data({ tx: txs });
  const g = progress(d, picture(d, now), now);
  assert.equal(g.streak, 3);
  assert.equal(g.missions[1].done, 2); // Monday and Tuesday
  assert.equal(new Date(startOfWeek(now)).getDay(), 1);
});

test('suggests the label used before for the same person', () => {
  const a = tx({ party: 'Grace', label: 'food' });
  assert.equal(suggestion([a], tx({ party: 'Grace' })), 'food');
  assert.equal(spent([a], 0), 0);
});

test('a loan due before payday is not free money, and repaying it is not spending', () => {
  const base = { balances: [{ id: 1, account: airtel.id, at: now - 1, amount: 1000000, manual: 1 }] };
  const loan = { lender: 'Kutchova', amount: 555400, at: now };
  assert.equal(picture(data({ ...base, loans: [{ ...loan, due: now - 90 * 86_400_000 }] }), now).free, 444600);
  assert.equal(picture(data({ ...base, loans: [{ ...loan, due: now + 90 * 86_400_000 }] }), now).free, 1000000);
  assert.equal(isSpending({ incoming: 0, label: 'loanpaid' } as Tx), false);
});
