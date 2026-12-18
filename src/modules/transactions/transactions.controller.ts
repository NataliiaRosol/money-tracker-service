import type { Request, Response } from 'express';
import { transactionSchema } from './transactions.docs.js';
import { sendOk, sendPage } from '../../lib/respond.js';
import {
  createTransactionSchema,
  listTransactionsQuerySchema,
  transactionIdParamsSchema,
  updateTransactionSchema,
} from './transactions.schema.js';
import {
  createTransaction,
  deleteTransaction,
  getTransactionById,
  getTransactions,
  updateTransaction,
} from './transactions.service.js';

export async function getTransactionsController(req: Request, res: Response) {
  const query = listTransactionsQuerySchema.parse(req.query);
  const page = await getTransactions(req.userId, query);
  sendPage(res, transactionSchema, page);
}

export async function createTransactionController(req: Request, res: Response) {
  const data = createTransactionSchema.parse(req.body);
  const transaction = await createTransaction(req.userId, data);
  sendOk(res, 201, transactionSchema, transaction);
}

export async function getTransactionController(req: Request, res: Response) {
  const { id } = transactionIdParamsSchema.parse(req.params);
  const transaction = await getTransactionById(req.userId, id);
  sendOk(res, 200, transactionSchema, transaction);
}

export async function updateTransactionController(req: Request, res: Response) {
  const { id } = transactionIdParamsSchema.parse(req.params);
  const data = updateTransactionSchema.parse(req.body);
  const transaction = await updateTransaction(req.userId, id, data);
  sendOk(res, 200, transactionSchema, transaction);
}

export async function deleteTransactionController(req: Request, res: Response) {
  const { id } = transactionIdParamsSchema.parse(req.params);
  await deleteTransaction(req.userId, id);
  res.status(204).send();
}
