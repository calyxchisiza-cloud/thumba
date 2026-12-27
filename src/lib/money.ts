import type { Account, Bill, Data, Plan, Tx } from '../../modules/thumba-money/types';

/** All the sums. Plain rules: the same messages always give the same answer. Amounts are in tambala. */

export const DAY = 86_400_000;

export function kwacha(amount: number, exact = false): string {
  const whole = exact && amount % 100 !== 0;
  const n = Math.abs(amount) / 100;
  const text = whole ? n.toFixed(2) : String(Math.round(n));
  return (amount < 0 && text !== '0' ? '-K' : 'K') + text.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** "12,500" or "12500.50" as tambala. Null when it is not an amount. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[\s,]|MWK|MK|K/gi, '');
  if (!/^\d{1,11}(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(parseFloat(clean) * 100);
}

export const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0);
/** Calendar arithmetic, so a clock change never moves a day. */
export const addDays = (t: number, n: number) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
export const startOfWeek = (t: number) => { const d = startOfDay(t); return addDays(d, -((new Date(d).getDay() + 6) % 7)); };
export const startOfMonth = (t: number) => { const d = new Date(startOfDay(t)); d.setDate(1); return d.getTime(); };

const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const onDay = (y: number, m: number, day: number) => new Date(y, m, Math.min(day, lastDay(y, m))).getTime();

/** The next time this day of the month comes round, after today. */
export function nextMonthly(day: number, now: number): number {
  const d = new Date(now);
  const here = onDay(d.getFullYear(), d.getMonth(), day);
  return here > startOfDay(now) ? here : onDay(d.getFullYear(), d.getMonth() + 1, day);
}

export type AccountBalance = { account: Account; amount: number | null; at: number; manual: boolean };

const effect = (t: Tx) => (t.incoming ? t.amount : -(t.amount + t.fee));

/**
 * The newest balance anyone told us (a message, or you), plus everything that happened after it.
 * Null when nobody has told us yet: a guess would be worse than asking.
 */
export function accountBalance(data: Pick<Data, 'tx' | 'balances'>, account: Account): AccountBalance {
  const txs = data.tx.filter((t) => t.account === account.id);
  let at = -1;
  let amount: number | null = null;
  let manual = false;
  let fromTx = 0;
  for (const t of txs) if (t.balance !== null && (t.at > at || (t.at === at && t.id > fromTx))) { at = t.at; amount = t.balance; fromTx = t.id; }
  for (const b of data.balances) if (b.account === account.id && b.at >= at) { at = b.at; amount = b.amount; manual = b.manual === 1; fromTx = 0; }
  if (amount === null && account.kind === 'cash') amount = 0;
  if (amount === null) return { account, amount, at: 0, manual: false };
  let last = at;
  for (const t of txs) {
    if (t.at > at || (t.at === at && fromTx > 0 && t.id > fromTx)) { amount += effect(t); last = Math.max(last, t.at); }
  }
  return { account, amount, at: Math.max(last, 0), manual };
}

/** Labels that move money around without spending or earning it. */
const notSpending = new Set(['transfer', 'cash', 'saving', 'loan', 'loanpaid']);
const notIncome = new Set(['transfer', 'refund', 'borrowed', 'repaid']);

export const isSpending = (t: Tx) => !t.incoming && !notSpending.has(t.label);
export const isIncome = (t: Tx) => !!t.incoming && !notIncome.has(t.label);
export const needsLabel = (t: Tx) => t.label === '';

export const spent = (txs: Tx[], from: number, to = Infinity) => {
  let sum = 0;
  for (const t of txs) if (t.at >= from && t.at < to) {
    if (isSpending(t)) sum += t.amount + t.fee;
    else if (t.label === 'refund') sum -= t.amount;
    else if (!t.incoming) sum += t.fee; // Moving money is not spending, but its fee is.
  }
  return Math.max(0, sum);
};
export const earned = (txs: Tx[], from: number, to = Infinity) => txs.reduce((s, t) => (t.at >= from && t.at < to && isIncome(t) ? s + t.amount : s), 0);
export const fees = (txs: Tx[], from: number, to = Infinity) => txs.reduce((s, t) => (t.at >= from && t.at < to && !t.incoming ? s + t.fee : s), 0);

export type LabelTotal = { label: string; amount: number; count: number };
export function byLabel(txs: Tx[], from: number, to = Infinity): LabelTotal[] {
  const map = new Map<string, LabelTotal>();
  for (const t of txs) {
    if (t.at < from || t.at >= to || !isSpending(t)) continue;
    const row = map.get(t.label) ?? { label: t.label, amount: 0, count: 0 };
    row.amount += t.amount; row.count += 1;
    map.set(t.label, row);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

/** Has this month's bill been paid? */
export const billPaid = (b: Bill, now: number) => b.paidAt !== null && b.paidAt >= startOfMonth(now);

export type PlanState = {
  plan: Plan;
  /** ready: the money is there. goal: it is not, so it becomes something to reach. */
  state: 'ready' | 'goal' | 'done';
  gap: number;
  progress: number;
  /** What to bring in each week to make it by the date. Null without a date. */
  perWeek: number | null;
  late: boolean;
};

export type Picture = {
  accounts: AccountBalance[];
  total: number;
  unknown: number;
  setAside: number;
  billsDue: number;
  /** Loans to pay back before payday, late ones included. */
  loansDue: number;
  /** Not promised to a plan or a bill. Negative when more is promised than exists. */
  free: number;
  payday: number;
  daysLeft: number;
  /** What each day can cost until payday, worked out from this morning's money so it does not shrink as you spend. */
  perDay: number;
  spentToday: number;
  leftToday: number;
  plans: PlanState[];
};

export function picture(data: Data, now: number): Picture {
  const accounts = data.accounts.filter((a) => !a.hidden).map((a) => accountBalance(data, a));
  const total = accounts.reduce((s, a) => s + (a.amount ?? 0), 0);
  const unknown = accounts.filter((a) => a.amount === null).length;
  const open = data.plans.filter((p) => p.doneAt === null);
  const setAside = open.reduce((s, p) => s + p.saved, 0);
  const payday = data.payday ? nextMonthly(data.payday, now) : nextMonthly(1, now);
  const today = startOfDay(now);
  const daysLeft = Math.max(1, Math.round((payday - today) / DAY));
  const billsDue = data.bills.reduce((s, b) => {
    const d = new Date(now);
    const thisMonth = onDay(d.getFullYear(), d.getMonth(), b.day);
    // This month's unpaid bill still has to be paid, even when it is late.
    const owedNow = !billPaid(b, now) && thisMonth < payday;
    const next = onDay(d.getFullYear(), d.getMonth() + 1, b.day);
    return s + (owedNow ? b.amount : 0) + (next < payday ? b.amount : 0);
  }, 0);
  const loansDue = data.loans.reduce((s, l) => s + (l.due === null || l.due < payday ? l.amount : 0), 0);
  const free = total - setAside - billsDue - loansDue;
  const shown = new Set(accounts.map((a) => a.account.id));
  const spentToday = spent(data.tx.filter((t) => shown.has(t.account)), today);
  const perDay = Math.max(0, Math.floor((free + spentToday) / daysLeft));
  return {
    accounts, total, unknown, setAside, billsDue, loansDue, free, payday, daysLeft, perDay, spentToday,
    leftToday: Math.max(0, Math.min(perDay - spentToday, Math.max(0, free))),
    plans: data.plans.map((p) => planState(p, free, now)),
  };
}

export function planState(plan: Plan, free: number, now: number): PlanState {
  if (plan.doneAt !== null) return { plan, state: 'done', gap: 0, progress: 1, perWeek: null, late: false };
  const have = plan.saved + Math.max(0, free);
  const gap = Math.max(0, plan.amount - have);
  const missing = Math.max(0, plan.amount - plan.saved);
  const late = plan.due !== null && plan.due < startOfDay(now);
  const weeks = plan.due === null || late ? null : Math.max(1, Math.ceil((plan.due - now) / (7 * DAY)));
  return {
    plan, gap, late,
    state: gap === 0 ? 'ready' : 'goal',
    progress: plan.amount > 0 ? Math.min(1, plan.saved / plan.amount) : 1,
    perWeek: weeks === null || missing === 0 ? null : Math.ceil(missing / weeks),
  };
}

export type Warning = { id: string; title: string; body: string; label?: string };

/** Only things worth acting on. Each one says what happened and what it means. */
export function warnings(data: Data, p: Picture, now: number, labelName: (id: string) => string): Warning[] {
  const out: Warning[] = [];
  const month = startOfMonth(now);
  const today = startOfDay(now);
  if (p.free < 0 && p.unknown === 0) out.push({ id: 'short', title: `You are ${kwacha(-p.free)} short`, body: 'Your bills, loans and the money you set aside add up to more than you have.' });

  const first = data.tx.reduce((m, t) => Math.min(m, t.at), Infinity);
  const days = Math.min(30, Math.floor((today - first) / DAY));
  if (days >= 7) {
    const normal = spent(data.tx, addDays(today, -days), today) / days;
    if (normal > 0 && p.spentToday >= normal * 2) out.push({ id: 'double', title: `You have spent ${kwacha(p.spentToday)} today`, body: `A normal day for you is ${kwacha(Math.round(normal))}. Can the next one wait until tomorrow?` });
  }

  const labels = byLabel(data.tx, month);
  const dayOfMonth = new Date(now).getDate();
  const monthDays = lastDay(new Date(now).getFullYear(), new Date(now).getMonth());
  for (const l of data.limits) {
    const used = labels.find((x) => x.label === l.label)?.amount ?? 0;
    const name = labelName(l.label);
    if (used > l.amount) out.push({ id: `over-${l.label}`, label: l.label, title: `${name} is ${kwacha(used - l.amount)} over`, body: `You planned ${kwacha(l.amount)} this month and have spent ${kwacha(used)}.` });
    else if (l.amount > 0 && used / l.amount >= 0.8 && dayOfMonth < monthDays) out.push({ id: `near-${l.label}`, label: l.label, title: `${name} money is running low`, body: `${kwacha(l.amount - used)} left for the next ${monthDays - dayOfMonth} days.` });
  }

  const airtime = labels.find((x) => x.label === 'airtime');
  if (airtime && airtime.count >= 8) out.push({ id: 'airtime', label: 'airtime', title: `${airtime.count} airtime purchases this month`, body: `Together they cost ${kwacha(airtime.amount)}. One bigger bundle may cost less.` });

  const f = fees(data.tx, month);
  const out30 = spent(data.tx, month);
  if (f >= 200_000 && f / out30 >= 0.03) out.push({ id: 'fees', title: `Fees took ${kwacha(f)} this month`, body: 'Fewer, bigger withdrawals usually cost less than many small ones.' });
  return out;
}

export type Mission = { id: string; title: string; done: number; goal: number };

export type Progress = { missions: Mission[]; streak: number; reached: number; level: number; levelName: string; from: number; next: number | null };

/** Bag sizes grow with money really set aside or already used for a finished plan. */
export const levels: { name: string; at: number }[] = [
  { name: 'Empty pocket', at: 0 }, { name: 'Small pouch', at: 1_000_000 }, { name: 'Market bag', at: 5_000_000 }, { name: 'Shopping bag', at: 15_000_000 },
  { name: 'Heavy sack', at: 50_000_000 }, { name: 'Two sacks', at: 100_000_000 }, { name: 'Whole granary', at: 300_000_000 },
];

export function progress(data: Data, p: Picture, now: number): Progress {
  const week = startOfWeek(now);
  const thisWeek = data.tx.filter((t) => t.at >= week);
  const outs = thisWeek.filter((t) => t.source !== 'cash');
  const labelled = outs.filter((t) => !needsLabel(t)).length;

  // A normal day comes from your own last 30 days, so the target is fair to you.
  const today = startOfDay(now);
  const first = data.tx.reduce((m, t) => Math.min(m, t.at), Infinity);
  const known = Math.min(30, Math.floor((today - first) / DAY));
  const normal = known >= 7 ? spent(data.tx, addDays(today, -known), today) / known : 0;
  const calm = (d: number) => spent(data.tx, d, addDays(d, 1)) <= normal;
  let streak = 0;
  if (normal > 0) for (let i = 1; i <= known && calm(addDays(today, -i)); i++) streak++;
  let calmDays = 0;
  if (normal > 0) for (let d = week; d < today; d = addDays(d, 1)) if (calm(d)) calmDays++;

  const steps = data.steps.filter((s) => s.doneAt !== null && s.doneAt >= week).length;
  const missions: Mission[] = [
    { id: 'label', title: 'Label every payment this week', done: labelled, goal: outs.length },
    { id: 'calm', title: 'Four days at or under your normal spending', done: Math.min(4, calmDays), goal: 4 },
    { id: 'earn', title: 'Finish one way to earn', done: Math.min(1, steps), goal: 1 },
  ];
  const reached = data.plans.reduce((s, x) => s + (x.doneAt !== null ? x.amount : x.saved), 0);
  let level = 0;
  levels.forEach((l, i) => { if (reached >= l.at) level = i; });
  return { missions, streak, reached, level, levelName: levels[level].name, from: levels[level].at, next: levels[level + 1]?.at ?? null };
}

/** The label used last time for the same person or shop. */
export function suggestion(txs: Tx[], t: Tx): string | null {
  if (!t.party) return null;
  const match = txs.find((x) => x.id !== t.id && x.party === t.party && x.incoming === t.incoming && x.label !== '' && x.label !== 'transfer');
  return match?.label ?? null;
}

/** A starting limit from your own past: the average of up to three finished months, or null with no full month. */
export function suggestLimit(txs: Tx[], label: string, now: number): number | null {
  const first = txs.reduce((m, t) => Math.min(m, t.at), Infinity);
  let to = startOfMonth(now);
  const sums: number[] = [];
  for (let i = 0; i < 3; i++) {
    const from = startOfMonth(to - DAY);
    if (first > from + 3 * DAY) break;
    sums.push(byLabel(txs, from, to).find((x) => x.label === label)?.amount ?? 0);
    to = from;
  }
  if (!sums.length) return null;
  const mean = sums.reduce((a, b) => a + b, 0) / sums.length;
  return mean > 0 ? Math.round(mean / 50_000) * 50_000 || 50_000 : null;
}
