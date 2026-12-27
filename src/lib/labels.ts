import type { IconName } from '@/components/icon';

export type Label = { id: string; name: string; icon: IconName };

export const outLabels: Label[] = [
  { id: 'food', name: 'Food', icon: 'utensils' },
  { id: 'transport', name: 'Transport', icon: 'bus' },
  { id: 'airtime', name: 'Airtime', icon: 'phone' },
  { id: 'family', name: 'Family', icon: 'users' },
  { id: 'rent', name: 'Rent', icon: 'house' },
  { id: 'bills', name: 'Bills', icon: 'zap' },
  { id: 'business', name: 'Business', icon: 'briefcase' },
  { id: 'health', name: 'Health', icon: 'heart-pulse' },
  { id: 'school', name: 'School', icon: 'graduation-cap' },
  { id: 'clothes', name: 'Clothes', icon: 'shirt' },
  { id: 'fun', name: 'Fun', icon: 'party-popper' },
  { id: 'giving', name: 'Giving', icon: 'gift' },
  { id: 'betting', name: 'Betting', icon: 'coins' },
  { id: 'loanpaid', name: 'Loan repayment', icon: 'receipt' },
  { id: 'saving', name: 'Savings', icon: 'piggy-bank' },
  { id: 'loan', name: 'Lent to someone', icon: 'hand-coins' },
  { id: 'cash', name: 'Kept as cash', icon: 'banknote' },
  { id: 'transfer', name: 'Moved to myself', icon: 'arrow-right-left' },
  { id: 'other', name: 'Other', icon: 'tag' },
];

export const inLabels: Label[] = [
  { id: 'salary', name: 'Salary', icon: 'briefcase' },
  { id: 'business', name: 'Business', icon: 'coins' },
  { id: 'sale', name: 'Sold something', icon: 'tag' },
  { id: 'gift', name: 'Gift', icon: 'gift' },
  { id: 'family', name: 'Family', icon: 'users' },
  { id: 'betting', name: 'Betting', icon: 'coins' },
  { id: 'repaid', name: 'Loan paid back', icon: 'hand-coins' },
  { id: 'borrowed', name: 'Borrowed', icon: 'receipt' },
  { id: 'refund', name: 'Refund', icon: 'arrow-down-left' },
  { id: 'transfer', name: 'Moved to myself', icon: 'arrow-right-left' },
  { id: 'other', name: 'Other', icon: 'tag' },
];

const all = new Map([...inLabels, ...outLabels].map((l) => [l.id, l]));
export const labelOf = (id: string): Label => all.get(id) ?? { id, name: id ? id : 'No label yet', icon: 'circle-help' };
export const labelName = (id: string) => labelOf(id).name;
/** Labels that can have a monthly limit. */
export const limitLabels = outLabels.filter((l) => !['saving', 'loan', 'loanpaid', 'cash', 'transfer'].includes(l.id));

export const planIcons: IconName[] = ['target', 'house', 'smartphone', 'graduation-cap', 'briefcase', 'bus', 'heart-pulse', 'shirt', 'gift', 'party-popper'];
