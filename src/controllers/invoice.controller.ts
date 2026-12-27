import type { RequestHandler } from "express";
import { PaymentMode } from "../../generated/prisma/client";
import { z } from "zod";
import {
  InvoiceCustomerNotFoundError,
  InvoiceCustomerRequiredError,
  InvoiceInsufficientStockError,
  InvoiceNumberConflictError,
  InvoiceProductNotFoundError,
} from "../services/invoice.service";
import type { createInvoiceService } from "../services/invoice.service";

const createInvoiceSchema = z.object({
  paymentMode: z.enum(PaymentMode),
  customerId: z.number().int().positive().optional(),
  items: z.array(z.object({
    productId: z.number().int().positive(),
    quantity: z.number().int().positive().max(1_000_000),
  })).min(1).max(100),
}).superRefine((value, context) => {
  if (value.paymentMode === PaymentMode.CREDIT && value.customerId === undefined) {
    context.addIssue({ code: "custom", path: ["customerId"], message: "Customer is required for credit invoices" });
  }
});
const idSchema = z.coerce.number().int().positive();
type InvoiceService = ReturnType<typeof createInvoiceService>;

function sendInvoiceError(error: unknown, response: Parameters<RequestHandler>[1]): boolean {
  if (error instanceof InvoiceCustomerRequiredError) {
    response.status(400).json({ message: error.message });
  } else if (error instanceof InvoiceCustomerNotFoundError || error instanceof InvoiceProductNotFoundError) {
    response.status(404).json({ message: error.message });
  } else if (error instanceof InvoiceInsufficientStockError || error instanceof InvoiceNumberConflictError) {
    response.status(409).json({ message: error.message });
  } else {
    return false;
  }
  return true;
}

export function createInvoiceController(invoiceService: InvoiceService) {
  const create: RequestHandler = async (request, response) => {
    const parsed = createInvoiceSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ message: "Invalid invoice details", errors: parsed.error.flatten() });
      return;
    }
    if (!request.auth) {
      response.status(401).json({ message: "Authentication is required" });
      return;
    }
    try {
      const invoice = await invoiceService.create({ ...parsed.data, cashierId: request.auth.userId });
      response.status(201).json({ invoice });
    } catch (error) {
      if (sendInvoiceError(error, response)) return;
      throw error;
    }
  };

  const list: RequestHandler = async (_request, response) => {
    const invoices = await invoiceService.list();
    response.json({ invoices });
  };

  const getById: RequestHandler = async (request, response) => {
    const id = idSchema.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json({ message: "Invalid invoice ID" });
      return;
    }
    const invoice = await invoiceService.findById(id.data);
    if (!invoice) {
      response.status(404).json({ message: "Invoice not found" });
      return;
    }
    response.json({ invoice });
  };

  return { create, list, getById };
}
