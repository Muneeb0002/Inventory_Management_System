import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client";
import { createStockController } from "../controllers/stock.controller";
import { createAuthMiddleware } from "../middleware/auth.middleware";
import { uploadStockBillImage } from "../middleware/stock-bill-upload.middleware";
import { createAuthService } from "../services/auth.service";
import { createStockService } from "../services/stock.service";

export function createStockRoutes(prisma: PrismaClient) {
  const router = Router();
  const stockController = createStockController(createStockService(prisma));
  const { verifyJWT, requireRole } = createAuthMiddleware(createAuthService(prisma));

  router.use(verifyJWT, requireRole("ADMIN"));
  router.post("/in", uploadStockBillImage, stockController.stockIn);
  router.post("/adjust", stockController.adjust);
  router.get("/movements", stockController.movements);

  return router;
}
