import type { RequestHandler } from "express";
import { z } from "zod";
import {
  CustomerCreditExceededError,
  CustomerNotFoundError,
  CustomerPhoneTakenError,
} from "../services/customer.service";
import type { createCustomerService } from "../services/customer.service";

const phoneSchema = z.preprocess(
  (value) => value === "" ? null : value,
  z.string().trim().min(3).max(40).nullable().optional(),
);
const createCustomerSchema = z.object({ name: z.string().trim().min(1).max(120), phone: phoneSchema });
const payCreditSchema = z.object({
  amount: z.coerce.number().finite().positive().max(99_999_999.99)
    .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8, "Amount can have at most two decimal places"),
});
const idSchema = z.coerce.number().int().positive();
type CustomerService = ReturnType<typeof createCustomerService>;

function sendCustomerError(error: unknown, response: Parameters<RequestHandler>[1]): boolean {
  if (error instanceof CustomerNotFoundError) {
    response.status(404).json({ message: error.message });
  } else if (error instanceof CustomerPhoneTakenError || error instanceof CustomerCreditExceededError) {
    response.status(409).json({ message: error.message });
  } else {
    return false;
  }
  return true;
}

export function createCustomerController(customerService: CustomerService) {
  const list: RequestHandler = async (_request, response) => {
    const customers = await customerService.list();
    response.json({ customers });
  };

  const create: RequestHandler = async (request, response) => {
    const parsed = createCustomerSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ message: "Invalid customer details", errors: parsed.error.flatten() });
      return;
    }
    try {
      const customer = await customerService.create(parsed.data);
      response.status(201).json({ customer });
    } catch (error) {
      if (sendCustomerError(error, response)) return;
      throw error;
    }
  };

  const payCredit: RequestHandler = async (request, response) => {
    const id = idSchema.safeParse(request.params.id);
    const parsed = payCreditSchema.safeParse(request.body);
    if (!id.success || !parsed.success) {
      response.status(400).json({ message: "A valid customer ID and positive payment amount are required" });
      return;
    }
    try {
      const customer = await customerService.payCredit(id.data, parsed.data.amount);
      response.json({ customer });
    } catch (error) {
      if (sendCustomerError(error, response)) return;
      throw error;
    }
  };

  return { list, create, payCredit };
}
