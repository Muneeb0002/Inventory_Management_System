import { unlink } from "node:fs/promises";
import { basename, resolve } from "node:path";
import type { RequestHandler } from "express";
import { z } from "zod";
import {
  ProductCategoryNotFoundError,
  ProductConflictError,
  ProductHasHistoryError,
  ProductNotFoundError,
} from "../services/product.service";
import type { createProductService } from "../services/product.service";

const optionalSku = z.preprocess(
  (value) => value === "" ? null : value,
  z.string().trim().min(1).max(100).nullable().optional(),
);

const productFields = {
  name: z.string().trim().min(1).max(200),
  barcode: z.string().trim().min(1).max(100),
  sku: optionalSku,
  purchaseCost: z.coerce.number().finite().min(0),
  sellingPrice: z.coerce.number().finite().min(0),
  currentStock: z.coerce.number().int().min(0),
  minThreshold: z.coerce.number().int().min(0),
  categoryId: z.coerce.number().int().positive(),
};

const createProductSchema = z.object({
  ...productFields,
  currentStock: productFields.currentStock.default(0),
  minThreshold: productFields.minThreshold.default(0),
});
const updateProductSchema = z.object(productFields).partial();
const productListQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
});
const idSchema = z.coerce.number().int().positive();

type ProductService = ReturnType<typeof createProductService>;

async function removeUploadedImage(filename: string | undefined) {
  if (!filename) return;
  try {
    await unlink(resolve(process.cwd(), "uploads", "products", basename(filename)));
  } catch {
    // A failed database request should not be replaced by a file cleanup error.
  }
}

async function removeStoredImage(imageUrl: string | null) {
  if (!imageUrl?.startsWith("/uploads/products/")) return;
  await removeUploadedImage(imageUrl.slice("/uploads/products/".length));
}

function sendProductError(error: unknown, response: Parameters<RequestHandler>[1]): boolean {
  if (error instanceof ProductNotFoundError) {
    response.status(404).json({ message: error.message });
  } else if (error instanceof ProductConflictError) {
    response.status(409).json({ message: error.message });
  } else if (error instanceof ProductCategoryNotFoundError) {
    response.status(400).json({ message: error.message });
  } else if (error instanceof ProductHasHistoryError) {
    response.status(409).json({ message: error.message });
  } else {
    return false;
  }
  return true;
}

export function createProductController(productService: ProductService) {
  const create: RequestHandler = async (request, response) => {
    const parsed = createProductSchema.safeParse(request.body);
    if (!parsed.success) {
      await removeUploadedImage(request.file?.filename);
      response.status(400).json({ message: "Invalid product details", errors: parsed.error.flatten() });
      return;
    }

    try {
      const product = await productService.create({
        ...parsed.data,
        ...(request.file ? { imageUrl: `/uploads/products/${request.file.filename}` } : {}),
      });
      response.status(201).json({ product });
    } catch (error) {
      await removeUploadedImage(request.file?.filename);
      if (sendProductError(error, response)) return;
      throw error;
    }
  };

  const list: RequestHandler = async (request, response) => {
    const parsed = productListQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json({ message: "Invalid product filters", errors: parsed.error.flatten() });
      return;
    }
    const products = await productService.list(parsed.data);
    response.json({ products });
  };

  const getByBarcode: RequestHandler = async (request, response) => {
    const barcode = z.string().trim().min(1).safeParse(request.params.code);
    if (!barcode.success) {
      response.status(400).json({ message: "A barcode is required" });
      return;
    }
    const product = await productService.findByBarcode(barcode.data);
    if (!product) {
      response.status(404).json({ message: "Product not found" });
      return;
    }
    response.json({ product });
  };

  const update: RequestHandler = async (request, response) => {
    const id = idSchema.safeParse(request.params.id);
    const parsed = updateProductSchema.safeParse(request.body);
    if (!id.success || !parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
      response.status(400).json({ message: "A valid product ID and at least one valid update field are required" });
      return;
    }
    try {
      const product = await productService.update(id.data, parsed.data);
      response.json({ product });
    } catch (error) {
      if (sendProductError(error, response)) return;
      throw error;
    }
  };

  const remove: RequestHandler = async (request, response) => {
    const id = idSchema.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json({ message: "Invalid product ID" });
      return;
    }
    try {
      const product = await productService.delete(id.data);
      await removeStoredImage(product.imageUrl);
      response.json({ message: "Product deleted", id: product.id });
    } catch (error) {
      if (sendProductError(error, response)) return;
      throw error;
    }
  };

  return { create, list, getByBarcode, update, remove };
}
