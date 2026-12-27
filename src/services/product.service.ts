import { Prisma } from "../../generated/prisma/client";
import type { PrismaClient } from "../../generated/prisma/client";

export type ProductListFilters = { search?: string | undefined; categoryId?: number | undefined };

export class ProductNotFoundError extends Error {}
export class ProductConflictError extends Error {}
export class ProductCategoryNotFoundError extends Error {}
export class ProductHasHistoryError extends Error {}

function mapProductWriteError(error: unknown): never {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) throw error;
  if (error.code === "P2002") throw new ProductConflictError("Barcode or SKU already belongs to another product");
  if (error.code === "P2003") throw new ProductCategoryNotFoundError("Selected category does not exist");
  if (error.code === "P2025") throw new ProductNotFoundError("Product not found");
  throw error;
}

export function createProductService(prisma: PrismaClient) {
  return {
    async create(data: {
      name: string;
      barcode: string;
      sku?: string | null | undefined;
      purchaseCost: number;
      sellingPrice: number;
      currentStock: number;
      minThreshold: number;
      categoryId: number;
      imageUrl?: string | undefined;
    }) {
      try {
        const { sku, imageUrl, ...fields } = data;
        return await prisma.product.create({
          data: {
            ...fields,
            ...(sku !== undefined ? { sku } : {}),
            ...(imageUrl !== undefined ? { imageUrl } : {}),
          },
          include: { category: true },
        });
      } catch (error) {
        mapProductWriteError(error);
      }
    },

    list(filters: ProductListFilters) {
      const where: Prisma.ProductWhereInput = {};
      if (filters.categoryId !== undefined) where.categoryId = filters.categoryId;
      if (filters.search) {
        where.OR = [
          { name: { contains: filters.search, mode: "insensitive" } },
          { barcode: { contains: filters.search, mode: "insensitive" } },
          { sku: { contains: filters.search, mode: "insensitive" } },
        ];
      }
      return prisma.product.findMany({
        where,
        include: { category: true },
        orderBy: { name: "asc" },
      });
    },

    findByBarcode(barcode: string) {
      return prisma.product.findUnique({ where: { barcode }, include: { category: true } });
    },

    async update(id: number, data: {
      name?: string | undefined;
      barcode?: string | undefined;
      sku?: string | null | undefined;
      purchaseCost?: number | undefined;
      sellingPrice?: number | undefined;
      currentStock?: number | undefined;
      minThreshold?: number | undefined;
      categoryId?: number | undefined;
    }) {
      try {
        const updateData = Object.fromEntries(
          Object.entries(data).filter(([, value]) => value !== undefined),
        ) as Prisma.ProductUncheckedUpdateInput;
        return await prisma.product.update({ where: { id }, data: updateData, include: { category: true } });
      } catch (error) {
        mapProductWriteError(error);
      }
    },

    async delete(id: number) {
      try {
        return await prisma.product.delete({ where: { id }, select: { id: true, imageUrl: true } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
          throw new ProductHasHistoryError("Product has stock or sales history and cannot be deleted");
        }
        mapProductWriteError(error);
      }
    },
  };
}
