import { Prisma } from "../../generated/prisma/client";
import type { PrismaClient } from "../../generated/prisma/client";

export class CategoryNameTakenError extends Error {}

export function createCategoryService(prisma: PrismaClient) {
  return {
    async create(name: string) {
      try {
        return await prisma.category.create({ data: { name }, include: { _count: { select: { products: true } } } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new CategoryNameTakenError("A category with this name already exists");
        }
        throw error;
      }
    },

    list() {
      return prisma.category.findMany({
        orderBy: { name: "asc" },
        include: { _count: { select: { products: true } } },
      });
    },
  };
}
