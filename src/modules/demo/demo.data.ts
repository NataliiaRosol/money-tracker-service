import type { AccountType, CategoryType } from '../../generated/prisma/enums.js';
import type { Currency } from '../../config/constants.js';

const MONTHS = 6;

type DemoAccount = {
  key: string;
  name: string;
  type: AccountType;
  currency: Currency;
  initialBalance: string;
  icon: string;
  color: string;
};

export const DEMO_ACCOUNTS = [
  {
    key: 'card',
    name: 'Main card',
    type: 'CARD',
    currency: 'UAH',
    initialBalance: '18500',
    icon: 'wallet',
    color: '#6366f1',
  },
  {
    key: 'cash',
    name: 'Cash',
    type: 'CASH',
    currency: 'UAH',
    initialBalance: '9000',
    icon: 'banknote',
    color: '#22c55e',
  },
  {
    key: 'savings',
    name: 'Savings',
    type: 'SAVINGS',
    currency: 'USD',
    initialBalance: '2400',
    icon: 'piggy-bank',
    color: '#f59e0b',
  },
] as const satisfies DemoAccount[];

type Template = {
  account: (typeof DEMO_ACCOUNTS)[number]['key'];
  type: CategoryType;
  category: string; // an English name from category.defaults.ts
  day: number; // up to 28, so it exists in every month
  amount: number;
  description: string;
  every?: number; // once in N months, every month by default
  fixed?: boolean; // the same amount every month
};

const TEMPLATES: Template[] = [
  {
    account: 'card',
    type: 'INCOME',
    category: 'Salary',
    day: 5,
    amount: 52000,
    description: 'Monthly salary',
    fixed: true,
  },
  {
    account: 'savings',
    type: 'INCOME',
    category: 'Freelance',
    day: 18,
    amount: 350,
    description: 'Landing page project',
    every: 2,
  },
  {
    account: 'savings',
    type: 'INCOME',
    category: 'Interest & cashback',
    day: 28,
    amount: 8,
    description: 'Deposit interest',
  },
  {
    account: 'card',
    type: 'EXPENSE',
    category: 'Housing',
    day: 6,
    amount: 16000,
    description: 'Rent',
    fixed: true,
  },
  {
    account: 'card',
    type: 'EXPENSE',
    category: 'Utilities',
    day: 12,
    amount: 2100,
    description: 'Electricity, water, heating',
  },
  {
    account: 'card',
    type: 'EXPENSE',
    category: 'Phone & internet',
    day: 10,
    amount: 450,
    description: 'Mobile and home internet',
    fixed: true,
  },
  {
    account: 'card',
    type: 'EXPENSE',
    category: 'Subscriptions',
    day: 3,
    amount: 320,
    description: 'Music and films',
    fixed: true,
  },
  {
    account: 'card',
    type: 'EXPENSE',
    category: 'Groceries',
    day: 2,
    amount: 1450,
    description: 'Supermarket',
  },
  {
    account: 'cash',
    type: 'EXPENSE',
    category: 'Groceries',
    day: 9,
    amount: 620,
    description: 'Farmers market',
  },
  {
    account: 'card',
    type: 'EXPENSE',
    category: 'Groceries',
    day: 16,
    amount: 1780,
    description: 'Supermarket',
  },
  {
    account: 'card',
    type: 'EXPENSE',
    category: 'Groceries',
    day: 24,
    amount: 1320,
    description: 'Supermarket',
  },
  {
    account: 'card',
    type: 'EXPENSE',
    category: 'Cafes & restaurants',
    day: 7,
    amount: 540,
    description: 'Lunch with colleagues',
  },
  {
    account: 'card',
    type: 'EXPENSE',
    category: 'Cafes & restaurants',
    day: 21,
    amount: 1150,
    description: 'Dinner',
  },
  {
    account: 'cash',
    type: 'EXPENSE',
    category: 'Transport',
    day: 4,
    amount: 400,
    description: 'Metro pass',
  },
  {
    account: 'card',
    type: 'EXPENSE',
    category: 'Transport',
    day: 19,
    amount: 260,
    description: 'Taxi',
  },
  {
    account: 'card',
    type: 'EXPENSE',
    category: 'Health',
    day: 14,
    amount: 850,
    description: 'Pharmacy',
    every: 2,
  },
  {
    account: 'card',
    type: 'EXPENSE',
    category: 'Entertainment',
    day: 22,
    amount: 700,
    description: 'Cinema',
  },
  {
    account: 'card',
    type: 'EXPENSE',
    category: 'Clothes & shoes',
    day: 15,
    amount: 3200,
    description: 'New sneakers',
    every: 3,
  },
  {
    account: 'card',
    type: 'EXPENSE',
    category: 'Education',
    day: 11,
    amount: 1900,
    description: 'Online course',
    every: 3,
  },
  {
    account: 'savings',
    type: 'EXPENSE',
    category: 'Travel',
    day: 20,
    amount: 480,
    description: 'Weekend trip',
    every: 4,
  },
];

// dates are relative to today, so the demo never looks abandoned
export function buildDemoTransactions(today: Date) {
  return Array.from({ length: MONTHS }, (_, monthsAgo) =>
    TEMPLATES.filter((t) => monthsAgo % (t.every ?? 1) === 0).map((t) => {
      // ±12% depending on the month and day: varied, but the same on every reset
      const factor = t.fixed ? 1 : 0.88 + ((monthsAgo * 7 + t.day * 3) % 25) / 100;
      return {
        account: t.account,
        type: t.type,
        category: t.category,
        amount: (t.amount * factor).toFixed(2),
        date: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - monthsAgo, t.day)),
        description: t.description,
      };
    }),
  )
    .flat()
    .filter((t) => t.date <= today);
}
