import { AppError } from '../../errors/AppError.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { Language } from '../../lib/i18n.js';
import { prisma } from '../../lib/prisma.js';
import { getDefaultCategories } from './category.defaults.js';
import type {
  CreateCategoryInput,
  ListCategoriesQuery,
  UpdateCategoryInput,
} from './category.schema.js';

// the fields a client gets (categorySchema in category.docs.ts). Listed one by one, so a new column
// in the table stays out of responses until it's added here on purpose
const categorySelect = {
  id: true,
  userId: true,
  name: true,
  type: true,
  icon: true,
  color: true,
  isDefault: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CategorySelect;

export async function createDefaultCategories(userId: string, lang: Language) {
  await prisma.category.createMany({
    data: getDefaultCategories(lang).map((c) => ({ ...c, userId })),
    skipDuplicates: true,
  });
}

export async function createCategory(userId: string, data: CreateCategoryInput) {
  const existing = await prisma.category.findFirst({
    where: {
      userId,
      name: { equals: data.name, mode: 'insensitive' },
      type: data.type,
    },
  });
  if (existing)
    throw AppError.conflict('Category with this name already exists', 'CATEGORY_NAME_TAKEN');

  return prisma.category.create({
    data: {
      userId,
      name: data.name,
      type: data.type,
      icon: data.icon ?? null,
      color: data.color ?? null,
    },
    select: categorySelect,
  });
}

export async function getCategories(userId: string, query: ListCategoriesQuery) {
  return prisma.category.findMany({
    where: {
      userId,
      ...(query.type && { type: query.type }),
    },
    orderBy: [{ type: 'asc' }, { name: 'asc' }],
    select: categorySelect,
  });
}

export async function getCategoryById(userId: string, categoryId: string) {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
    select: categorySelect,
  });
  if (!category) throw AppError.notFound('Category not found', 'CATEGORY_NOT_FOUND');
  return category;
}

export async function updateCategory(
  userId: string,
  categoryId: string,
  data: UpdateCategoryInput,
) {
  const category = await getCategoryById(userId, categoryId);

  if (data.name !== undefined) {
    const duplicate = await prisma.category.findFirst({
      where: {
        userId,
        type: category.type,
        name: { equals: data.name, mode: 'insensitive' },
        id: { not: categoryId },
      },
    });
    if (duplicate)
      throw AppError.conflict('Category with this name already exists', 'CATEGORY_NAME_TAKEN');
  }

  return prisma.category.update({
    where: { id: categoryId },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.icon !== undefined && { icon: data.icon }),
      ...(data.color !== undefined && { color: data.color }),
    },
    select: categorySelect,
  });
}

export async function deleteCategory(userId: string, categoryId: string) {
  const { count } = await prisma.category
    .deleteMany({ where: { id: categoryId, userId } })
    .catch((err: unknown) => {
      // transactions reference the category, so the DB refuses to delete it (foreign key)
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        throw AppError.conflict('Category has transactions', 'CATEGORY_HAS_TRANSACTIONS');
      }
      throw err;
    });
  if (count === 0) throw AppError.notFound('Category not found', 'CATEGORY_NOT_FOUND');
}
