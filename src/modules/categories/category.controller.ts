import type { Request, Response } from 'express';
import { z } from 'zod';
import { categorySchema } from './category.docs.js';
import { sendOk } from '../../lib/respond.js';
import {
  categoryIdParamsSchema,
  createCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
} from './category.schema.js';
import {
  createCategory,
  deleteCategory,
  getCategories,
  getCategoryById,
  updateCategory,
} from './category.service.js';

export async function createCategoryController(req: Request, res: Response) {
  const data = createCategorySchema.parse(req.body);
  const category = await createCategory(req.userId, data);
  sendOk(res, 201, categorySchema, category);
}

export async function getCategoriesController(req: Request, res: Response) {
  const query = listCategoriesQuerySchema.parse(req.query);
  const categories = await getCategories(req.userId, query);
  sendOk(res, 200, z.array(categorySchema), categories);
}

export async function getCategoryController(req: Request, res: Response) {
  const { id } = categoryIdParamsSchema.parse(req.params);
  const category = await getCategoryById(req.userId, id);
  sendOk(res, 200, categorySchema, category);
}

export async function updateCategoryController(req: Request, res: Response) {
  const { id } = categoryIdParamsSchema.parse(req.params);
  const data = updateCategorySchema.parse(req.body);
  const category = await updateCategory(req.userId, id, data);
  sendOk(res, 200, categorySchema, category);
}

export async function deleteCategoryController(req: Request, res: Response) {
  const { id } = categoryIdParamsSchema.parse(req.params);
  await deleteCategory(req.userId, id);
  res.status(204).send();
}
