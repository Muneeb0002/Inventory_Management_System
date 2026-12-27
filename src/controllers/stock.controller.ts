import { unlink } from "node:fs/promises";
import { basename, resolve } from "node:path";
import type { RequestHandler } from "express";
import { MovementType } from "../../generated/prisma/client";
import { z } from "zod";
import { InsufficientStockError, StockProductNotFoundError } from "../services/stock.service";
import type { createStockService } from "../services/stock.service";

const stockInSchema = z.object({
  productId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().positive(),
  note: z.string().trim().max(500).optional(),
});
const adjustSchema = z.object({
  productId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().positive(),
  note: z.string().trim().min(1).max(500),
});
const movementQuerySchema = z.object({
  productId: z.coerce.number().int().positive().optional(),
  type: z.enum(MovementType).optional(),
});

type StockService = ReturnType<typeof createStockService>;

async function removeUploadedBill(filename: string | undefined) {
  if (!filename) return;
  try {
    await unlink(resolve(process.cwd(), "uploads", "stock-bills", basename(filename)));
  } catch {
    // Keep the original API response if cleanup itself fails.
  }
}

function sendStockError(error: unknown, response: Parameters<RequestHandler>[1]): boolean {
  if (error instanceof StockProductNotFoundError) {
    response.status(404).json({ message: error.message });
  } else if (error instanceof InsufficientStockError) {
    response.status(409).json({ message: error.message });
  } else {
    return false;
  }
  return true;
}

export function createStockController(stockService: StockService) {
  const stockIn: RequestHandler = async (request, response) => {
    const parsed = stockInSchema.safeParse(request.body);
    if (!parsed.success) {
      await removeUploadedBill(request.file?.filename);
      response.status(400).json({ message: "Invalid stock-in details", errors: parsed.error.flatten() });
      return;
    }
    if (!request.auth) {
      await removeUploadedBill(request.file?.filename);
      response.status(401).json({ message: "Authentication is required" });
      return;
    }

    try {
      const result = await stockService.stockIn({
        ...parsed.data,
        userId: request.auth.userId,
        ...(request.file ? { billImageUrl: `/uploads/stock-bills/${request.file.filename}` } : {}),
      });
      response.status(201).json(result);
    } catch (error) {
      await removeUploadedBill(request.file?.filename);
      if (sendStockError(error, response)) return;
      throw error;
    }
  };

  const adjust: RequestHandler = async (request, response) => {
    const parsed = adjustSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ message: "Invalid stock adjustment details", errors: parsed.error.flatten() });
      return;
    }
    if (!request.auth) {
      response.status(401).json({ message: "Authentication is required" });
      return;
    }
    try {
      const result = await stockService.adjust({ ...parsed.data, userId: request.auth.userId });
      response.json(result);
    } catch (error) {
      if (sendStockError(error, response)) return;
      throw error;
    }
  };

  const movements: RequestHandler = async (request, response) => {
    const parsed = movementQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json({ message: "Invalid movement filters", errors: parsed.error.flatten() });
      return;
    }
    const movements = await stockService.list(parsed.data);
    response.json({ movements });
  };

  return { stockIn, adjust, movements };
}
