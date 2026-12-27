import { Prisma } from "../../generated/prisma/client";
import type { PrismaClient } from "../../generated/prisma/client";

export class CustomerPhoneTakenError extends Error {}
export class CustomerNotFoundError extends Error {}
export class CustomerCreditExceededError extends Error {}

export function createCustomerService(prisma: PrismaClient) {
  return {
    list() {
      return prisma.customer.findMany({ orderBy: { name: "asc" } });
    },

    async create(input: { name: string; phone?: string | null | undefined }) {
      try {
        return await prisma.customer.create({
          data: { name: input.name, ...(input.phone !== undefined ? { phone: input.phone } : {}) },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new CustomerPhoneTakenError("A customer with this phone number already exists");
        }
        throw error;
      }
    },

    payCredit(id: number, amount: number) {
      return prisma.$transaction(async (transaction) => {
        const payment = new Prisma.Decimal(amount);
        const updated = await transaction.customer.updateMany({
          where: { id, creditBalance: { gte: payment } },
          data: { creditBalance: { decrement: payment } },
        });
        if (updated.count === 0) {
          const customer = await transaction.customer.findUnique({ where: { id }, select: { id: true } });
          if (!customer) throw new CustomerNotFoundError("Customer not found");
          throw new CustomerCreditExceededError("Payment amount exceeds the customer's credit balance");
        }
        return transaction.customer.findUniqueOrThrow({ where: { id } });
      });
    },
  };
}
