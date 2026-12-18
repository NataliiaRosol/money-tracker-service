import type { Request, Response } from 'express';
import { z } from 'zod';
import { accountDetailsSchema, accountSchema, totalBalanceSchema } from './account.docs.js';
import { categorySchema } from '../categories/category.docs.js';
import { sendOk } from '../../lib/respond.js';
import { listCategoriesQuerySchema } from '../categories/category.schema.js';
import {
  accountIdParamsSchema,
  createAccountSchema,
  listAccountsQuerySchema,
  updateAccountSchema,
} from './account.schema.js';
import {
  createAccount,
  deleteAccount,
  getAccountById,
  getAccountCategories,
  getAccounts,
  getTotalBalance,
  updateAccount,
} from './account.service.js';

export async function getAccountsController(req: Request, res: Response) {
  const query = listAccountsQuerySchema.parse(req.query);
  const accounts = await getAccounts(req.userId, query);
  sendOk(res, 200, z.array(accountSchema), accounts);
}

export async function getTotalBalanceController(req: Request, res: Response) {
  const totals = await getTotalBalance(req.userId);
  sendOk(res, 200, totalBalanceSchema, totals);
}

export async function createAccountController(req: Request, res: Response) {
  const data = createAccountSchema.parse(req.body);
  const account = await createAccount(req.userId, data);
  sendOk(res, 201, accountDetailsSchema, account);
}

export async function getAccountController(req: Request, res: Response) {
  const { id } = accountIdParamsSchema.parse(req.params);
  const account = await getAccountById(req.userId, id);
  sendOk(res, 200, accountDetailsSchema, account);
}

export async function getAccountCategoriesController(req: Request, res: Response) {
  const { id } = accountIdParamsSchema.parse(req.params);
  const query = listCategoriesQuerySchema.parse(req.query);
  const categories = await getAccountCategories(req.userId, id, query);
  sendOk(res, 200, z.array(categorySchema), categories);
}

export async function updateAccountController(req: Request, res: Response) {
  const { id } = accountIdParamsSchema.parse(req.params);
  const data = updateAccountSchema.parse(req.body);
  const account = await updateAccount(req.userId, id, data);
  sendOk(res, 200, accountDetailsSchema, account);
}

export async function deleteAccountController(req: Request, res: Response) {
  const { id } = accountIdParamsSchema.parse(req.params);
  await deleteAccount(req.userId, id);
  res.status(204).send();
}
