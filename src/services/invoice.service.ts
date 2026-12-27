import { randomUUID } from "node:crypto";
import { MovementType, PaymentMode, Prisma } from "../../generated/prisma/client";
import type { PrismaClient } from "../../generated/prisma/client";

export type InvoiceItemInput = { productId: number; quantity: number };
export class InvoiceProductNotFoundError extends Error {}
export class InvoiceCustomerNotFoundError extends Error {}
export class InvoiceCustomerRequiredError extends Error {}
export class InvoiceInsufficientStockError extends Error {}
export class InvoiceNumberConflictError extends Error {}

function invoiceNumber() {
  return `INV-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

export function createInvoiceService(prisma: PrismaClient) {
  return {
    async create(input: {
      cashierId: number;
      paymentMode: PaymentMode;
      customerId?: number | undefined;
      items: InvoiceItemInput[];
    }) {
      if (input.paymentMode === PaymentMode.CREDIT && input.customerId === undefined) {
        throw new InvoiceCustomerRequiredError("A customer is required for credit invoices");
      }

      const quantities = new Map<number, number>();
      for (const item of input.items) {
        quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
      }
      const productIds = [...quantities.keys()];
      const number = invoiceNumber();

      try {
        return await prisma.$transaction(async (transaction) => {
          if (input.customerId !== undefined) {
            const customer = await transaction.customer.findUnique({
              where: { id: input.customerId },
              select: { id: true },
            });
            if (!customer) throw new InvoiceCustomerNotFoundError("Customer not found");
          }

          const products = await transaction.product.findMany({ where: { id: { in: productIds } } });
          const productsById = new Map(products.map((product) => [product.id, product]));
          if (products.length !== productIds.length) {
            throw new InvoiceProductNotFoundError("One or more products were not found");
          }

          const items = productIds.map((productId) => {
            const product = productsById.get(productId);
            if (!product) throw new InvoiceProductNotFoundError("Product not found");
            return {
              productId,
              quantity: quantities.get(productId)!,
              unitPrice: new Prisma.Decimal(product.sellingPrice),
              costPriceAtSale: new Prisma.Decimal(product.purchaseCost),
            };
          });

          for (const item of items) {
            const result = await transaction.product.updateMany({
              where: { id: item.productId, currentStock: { gte: item.quantity } },
              data: { currentStock: { decrement: item.quantity } },
            });
            if (result.count === 0) {
              const product = productsById.get(item.productId)!;
              throw new InvoiceInsufficientStockError(
                `Insufficient stock for ${product.name}; available quantity is ${product.currentStock}`,
              );
            }
          }

          const totalAmount = items.reduce(
            (total, item) => total.plus(item.unitPrice.mul(item.quantity)),
            new Prisma.Decimal(0),
          );

          if (input.paymentMode === PaymentMode.CREDIT && input.customerId !== undefined) {
            await transaction.customer.update({
              where: { id: input.customerId },
              data: { creditBalance: { increment: totalAmount } },
            });
          }

          const invoice = await transaction.invoice.create({
            data: {
              invoiceNumber: number,
              cashierId: input.cashierId,
              paymentMode: input.paymentMode,
              totalAmount,
              ...(input.customerId !== undefined ? { customerId: input.customerId } : {}),
              items: {
                create: items.map((item) => ({
                  productId: item.productId,
                  quantity: item.quantity,
                  unitPrice: item.unitPrice,
                  costPriceAtSale: item.costPriceAtSale,
                })),
              },
            },
            include: {
              cashier: { select: { id: true, name: true, email: true, role: true } },
              customer: true,
              items: { include: { product: { select: { id: true, name: true, barcode: true } } } },
            },
          });

          await transaction.stockMovement.createMany({
            data: items.map((item) => ({
              type: MovementType.OUT,
              quantity: item.quantity,
              note: `Sale ${number}`,
              productId: item.productId,
              userId: input.cashierId,
            })),
          });

          return invoice;
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new InvoiceNumberConflictError("Could not generate a unique invoice number; please retry");
        }
        throw error;
      }
    },

    list() {
      return prisma.invoice.findMany({
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: {
          cashier: { select: { id: true, name: true, email: true, role: true } },
          customer: true,
          items: { include: { product: { select: { id: true, name: true, barcode: true } } } },
        },
      });
    },

    findById(id: number) {
      return prisma.invoice.findUnique({
        where: { id },
        include: {
          cashier: { select: { id: true, name: true, email: true, role: true } },
          customer: true,
          items: { include: { product: { select: { id: true, name: true, barcode: true } } } },
        },
      });
    },
  };
}
