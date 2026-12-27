/** Amounts are in tambala: 100 = K1. Times are milliseconds. Yes/no columns are 1 or 0. */
export type AccountKind = 'wallet' | 'bank' | 'cash';
export type Account = { id: string; name: string; kind: AccountKind; provider: string; hidden: number };
export type Balance = { id: number; account: string; at: number; amount: number; manual: number };
export type TxType = 'received' | 'deposit' | 'refund' | 'sent' | 'payment' | 'withdrawal' | 'airtime';
export type Feeling = '' | 'need' | 'want' | 'regret';
export type Tx = {
  id: number; account: string; at: number; amount: number; incoming: number; type: TxType; party: string; fee: number;
  balance: number | null; ref: string; label: string; note: string; feeling: Feeling;
  source: 'sms' | 'email' | 'app' | 'manual' | 'cash'; raw: string; pair: number | null;
};
export type Plan = { id: number; name: string; icon: string; amount: number; saved: number; due: number | null; createdAt: number; doneAt: number | null; wasGoal: number };
export type Step = { id: number; plan: number; name: string; amount: number; doneAt: number | null };
export type Limit = { label: string; amount: number };
export type Bill = { id: number; name: string; amount: number; day: number; paidAt: number | null };
export type MailProblem = '' | 'password' | 'network' | 'other';
export type MailResult = { added: number; problem: MailProblem };
/** What a lender last said is owed. */
export type Loan = { lender: string; amount: number; due: number | null; at: number };
export type Data = {
  accounts: Account[]; balances: Balance[]; tx: Tx[]; plans: Plan[]; steps: Step[]; limits: Limit[]; bills: Bill[]; loans: Loan[];
  /** The Gmail connection. An empty address means it is off. */
  mail: { address: string; at: number; problem: MailProblem };
  setup: boolean; payday: number; readAt: number;
  access: { sms: boolean; notifications: boolean; alerts: boolean };
};
export type Unknown = { sender: string; count: number; example: string };
export type Understood = Pick<Tx, 'amount' | 'incoming' | 'type' | 'party' | 'fee' | 'balance' | 'ref'> & { account: string; /** The day written in the text. */ at: number | null };
export type Table = 'accounts' | 'balances' | 'tx' | 'plans' | 'steps' | 'limits' | 'bills' | 'loans';
export type Provider = { id: string; name: string; kind: AccountKind };

export type ThumbaMoney = {
  load(): Promise<Data>;
  readInbox(): Promise<{ added: number; unknown: Unknown[] }>;
  connectMail(address: string, password: string): Promise<MailResult>;
  readMail(): Promise<MailResult>;
  disconnectMail(): Promise<void>;
  save(table: Table, row: Record<string, string | number | null>): Promise<number>;
  remove(table: Table, id: string): Promise<void>;
  understand(text: string): Understood | null;
  addRead(text: string, account: string, at: number): Promise<number>;
  /** An empty account means "never ask me about this sender again". */
  linkSender(sender: string, account: string): void;
  providers(): Provider[];
  setSetting(key: 'setup' | 'payday', value: number): void;
  openSettings(kind: 'alerts' | 'app'): void;
  deleteEverything(): Promise<void>;
  addListener(event: 'onChange', listener: () => void): { remove(): void };
};
