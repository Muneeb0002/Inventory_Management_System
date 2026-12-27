import type { RequestHandler } from "express";
import { z } from "zod";
import { CategoryNameTakenError } from "../services/category.service";
import type { createCategoryService } from "../services/category.service";

const createCategorySchema = z.object({ name: z.string().trim().min(1).max(100) });
type CategoryService = ReturnType<typeof createCategoryService>;

export function createCategoryController(categoryService: CategoryService) {
  const create: RequestHandler = async (request, response) => {
    const parsed = createCategorySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ message: "Category name is required", errors: parsed.error.flatten() });
      return;
    }
    try {
      const category = await categoryService.create(parsed.data.name);
      response.status(201).json({ category });
    } catch (error) {
      if (error instanceof CategoryNameTakenError) {
        response.status(409).json({ message: error.message });
        return;
      }
      throw error;
    }
  };

  const list: RequestHandler = async (_request, response) => {
    const categories = await categoryService.list();
    response.json({ categories });
  };

  return { create, list };
}
