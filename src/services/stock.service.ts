import { MovementType, Prisma } from "../../generated/prisma/client";
import type { PrismaClient } from "../../generated/prisma/client";

export class StockProductNotFoundError extends Error {}
export class InsufficientStockError extends Error {}

function throwForMissingProduct(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    throw new StockProductNotFoundError("Product not found");
  }
  throw error;
}

export function createStockService(prisma: PrismaClient) {
  return {
    async stockIn(input: {
      productId: number;
      quantity: number;
      userId: number;
      note?: string | undefined;
      billImageUrl?: string | undefined;
    }) {
      try {
        return await prisma.$transaction(async (transaction) => {
          const product = await transaction.product.update({
            where: { id: input.productId },
            data: { currentStock: { increment: input.quantity } },
            select: { id: true, name: true, barcode: true, currentStock: true },
          });
          const movement = await transaction.stockMovement.create({
            data: {
              type: MovementType.IN,
              quantity: input.quantity,
              ...(input.note !== undefined ? { note: input.note } : {}),
              ...(input.billImageUrl !== undefined ? { billImageUrl: input.billImageUrl } : {}),
              productId: input.productId,
              userId: input.userId,
            },
          });
          return { product, movement };
        });
      } catch (error) {
        throwForMissingProduct(error);
      }
    },

    async adjust(input: {
      productId: number;
      quantity: number;
      userId: number;
      note: string;
    }) {
      return prisma.$transaction(async (transaction) => {
        const result = await transaction.product.updateMany({
          where: { id: input.productId, currentStock: { gte: input.quantity } },
          data: { currentStock: { decrement: input.quantity } },
        });
        if (result.count === 0) {
          const product = await transaction.product.findUnique({
            where: { id: input.productId },
            select: { id: true },
          });
          if (!product) throw new StockProductNotFoundError("Product not found");
          throw new InsufficientStockError("Adjustment quantity exceeds current stock");
        }

        const product = await transaction.product.findUniqueOrThrow({
          where: { id: input.productId },
          select: { id: true, name: true, barcode: true, currentStock: true },
        });
        const movement = await transaction.stockMovement.create({
          data: {
            type: MovementType.ADJUSTMENT,
            quantity: input.quantity,
            note: input.note,
            productId: input.productId,
            userId: input.userId,
          },
        });
        return { product, movement };
      });
    },

    list(filters: { productId?: number | undefined; type?: MovementType | undefined }) {
      return prisma.stockMovement.findMany({
        where: {
          ...(filters.productId !== undefined ? { productId: filters.productId } : {}),
          ...(filters.type !== undefined ? { type: filters.type } : {}),
        },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
          product: { select: { id: true, name: true, barcode: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
    },
  };
}
