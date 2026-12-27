import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client";
import { createCategoryController } from "../controllers/category.controller";
import { createCategoryService } from "../services/category.service";

export function createCategoryRoutes(prisma: PrismaClient) {
  const router = Router();
  const categoryController = createCategoryController(createCategoryService(prisma));

  router.post("/", categoryController.create);
  router.get("/", categoryController.list);

  return router;
}
