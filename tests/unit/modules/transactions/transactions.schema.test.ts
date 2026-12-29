import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  createTransactionSchema,
  listTransactionsQuerySchema,
  transactionIdParamsSchema,
  updateTransactionSchema,
} from '../../../../src/modules/transactions/transactions.schema.js';

// a valid body: each test changes one field, so a failure is about that field only
const valid = { categoryId: randomUUID(), amount: '250.50', date: '2026-11-16' };

// Zod 4 checks the UUID version, so made-up ids like 1234...-1234 don't pass
const id1 = randomUUID();
const id2 = randomUUID();

describe('createTransactionSchema', () => {
  it('accepts a body without accountId: the default account is used then', () => {
    expect(createTransactionSchema.safeParse(valid).error).toBeUndefined();
  });

  it.each(['categoryId', 'amount', 'date'])('requires %s', (field) => {
    const body: Record<string, unknown> = { ...valid };
    delete body[field];
    expect(createTransactionSchema.safeParse(body).success).toBe(false);
  });

  describe('amount', () => {
    it.each<[string | number, string]>([
      ['250.50', '250.50'],
      [250.5, '250.5'], // a number becomes a string, so Prisma stores it without float rounding
      [' 250.50 ', '250.50'],
      ['0.0001', '0.0001'], // the smallest amount
      ['123456789012345', '123456789012345'], // 15 digits, the most Decimal(19, 4) holds
    ])('accepts %s as %s', (amount, expected) => {
      const result = createTransactionSchema.safeParse({ ...valid, amount });
      expect(result.error).toBeUndefined();
      expect(result.data?.amount).toBe(expected);
    });

    it.each([
      '0', // the type comes from the category, so the amount is always positive
      '-5',
      '1.12345', // 5 decimal places
      '1234567890123456', // 16 digits
      '1,5',
      0.1 + 0.2, // 0.30000000000000004: 17 decimal places
    ])('rejects %s', (amount) => {
      expect(createTransactionSchema.safeParse({ ...valid, amount }).success).toBe(false);
    });
  });

  describe('date', () => {
    // transaction.date is @db.Date, which Prisma stores as UTC midnight
    it('turns the date into UTC midnight', () => {
      const result = createTransactionSchema.safeParse(valid);
      expect(result.data?.date.toISOString()).toBe('2026-11-16T00:00:00.000Z');
    });

    it('accepts February 29 in a leap year', () => {
      const result = createTransactionSchema.safeParse({ ...valid, date: '2024-02-29' });
      expect(result.error).toBeUndefined();
    });

    it.each(['2026-02-30', '16.11.2026', '2026-11-16T10:00:00Z'])('rejects %s', (date) => {
      expect(createTransactionSchema.safeParse({ ...valid, date }).success).toBe(false);
    });
  });

  describe('description', () => {
    // the service then stores an empty description as null
    it('trims it, so spaces only become an empty string', () => {
      const result = createTransactionSchema.safeParse({ ...valid, description: '   ' });
      expect(result.data?.description).toBe('');
    });

    it('allows up to 255 characters', () => {
      const parse = (description: string) =>
        createTransactionSchema.safeParse({ ...valid, description });
      expect(parse('a'.repeat(255)).success).toBe(true);
      expect(parse('a'.repeat(256)).success).toBe(false);
    });

    it('rejects null: a new transaction has no description to clear', () => {
      const result = createTransactionSchema.safeParse({ ...valid, description: null });
      expect(result.success).toBe(false);
    });
  });
});

describe('updateTransactionSchema', () => {
  it('accepts a single field', () => {
    expect(updateTransactionSchema.safeParse({ amount: '10' }).error).toBeUndefined();
  });

  it('rejects an empty body', () => {
    expect(updateTransactionSchema.safeParse({}).success).toBe(false);
  });

  // unknown fields are stripped, so this body ends up empty
  it('rejects a body with unknown fields only', () => {
    expect(updateTransactionSchema.safeParse({ foo: 1 }).success).toBe(false);
  });

  it('accepts a null description: it clears the description', () => {
    const result = updateTransactionSchema.safeParse({ description: null });
    expect(result.error).toBeUndefined();
    expect(result.data?.description).toBeNull();
  });

  it('checks the fields with the same rules as create', () => {
    expect(updateTransactionSchema.safeParse({ amount: '0' }).success).toBe(false);
  });
});

describe('listTransactionsQuerySchema', () => {
  it('fills in the defaults', () => {
    expect(listTransactionsQuerySchema.safeParse({}).data).toEqual({
      sort: 'date_desc',
      page: 1,
      limit: 20,
    });
  });

  // everything in a query string comes as a string
  it('turns page and limit into numbers', () => {
    const result = listTransactionsQuerySchema.safeParse({ page: '2', limit: '50' });
    expect(result.data?.page).toBe(2);
    expect(result.data?.limit).toBe(50);
  });

  it.each([
    { page: '0' },
    { page: '1.5' },
    { limit: '101' },
    { sort: 'name' },
    { type: 'income' }, // only INCOME or EXPENSE
  ])('rejects %j', (query) => {
    expect(listTransactionsQuerySchema.safeParse(query).success).toBe(false);
  });

  describe('accountIds and categoryIds', () => {
    it('splits a comma-separated value and trims the spaces', () => {
      const result = listTransactionsQuerySchema.safeParse({ accountIds: `${id1}, ${id2}` });
      expect(result.data?.accountIds).toEqual([id1, id2]);
    });

    it('accepts repeated params, also mixed with commas', () => {
      const result = listTransactionsQuerySchema.safeParse({ accountIds: [`${id1},${id2}`, id1] });
      expect(result.data?.accountIds).toEqual([id1, id2, id1]);
    });

    it('treats an empty value as no filter', () => {
      const result = listTransactionsQuerySchema.safeParse({ accountIds: '' });
      expect(result.error).toBeUndefined();
      expect(result.data?.accountIds).toBeUndefined();
    });

    it('points at the id that is not a UUID', () => {
      const result = listTransactionsQuerySchema.safeParse({ accountIds: `${id1},bad` });
      expect(result.error?.issues[0]?.path).toEqual(['accountIds', 1]);
    });

    it('parses categoryIds the same way', () => {
      const result = listTransactionsQuerySchema.safeParse({ categoryIds: `${id1},${id2}` });
      expect(result.data?.categoryIds).toEqual([id1, id2]);
    });
  });

  // the path tells the frontend which field to show the error under
  describe('ranges', () => {
    it('rejects "from" after "to", on the "to" field', () => {
      const result = listTransactionsQuerySchema.safeParse({
        from: '2026-11-30',
        to: '2026-11-01',
      });
      expect(result.error?.issues[0]?.path).toEqual(['to']);
    });

    it('accepts "from" equal to "to": the range is inclusive', () => {
      const result = listTransactionsQuerySchema.safeParse({
        from: '2026-11-01',
        to: '2026-11-01',
      });
      expect(result.error).toBeUndefined();
    });

    it('rejects minAmount above maxAmount, on the maxAmount field', () => {
      const result = listTransactionsQuerySchema.safeParse({ minAmount: '10', maxAmount: '9' });
      expect(result.error?.issues[0]?.path).toEqual(['maxAmount']);
    });

    // as strings '9' > '10', like words in a dictionary
    it('compares the amounts as numbers, not as strings', () => {
      const result = listTransactionsQuerySchema.safeParse({ minAmount: '9', maxAmount: '10' });
      expect(result.error).toBeUndefined();
    });
  });
});

describe('transactionIdParamsSchema', () => {
  it('accepts only a UUID', () => {
    expect(transactionIdParamsSchema.safeParse({ id: id1 }).success).toBe(true);
    expect(transactionIdParamsSchema.safeParse({ id: 'abc' }).success).toBe(false);
  });
});
