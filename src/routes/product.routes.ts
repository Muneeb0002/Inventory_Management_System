import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client";
import { createProductController } from "../controllers/product.controller";
import { createAuthMiddleware } from "../middleware/auth.middleware";
import { uploadProductImage } from "../middleware/product-upload.middleware";
import { createAuthService } from "../services/auth.service";
import { createProductService } from "../services/product.service";

export function createProductRoutes(prisma: PrismaClient) {
  const router = Router();
  const productController = createProductController(createProductService(prisma));
  const { verifyJWT, requireRole, requireAnyRole } = createAuthMiddleware(createAuthService(prisma));

  router.get("/", productController.list);
  router.get("/barcode/:code", verifyJWT, requireAnyRole("ADMIN", "CASHIER"), productController.getByBarcode);
  router.post("/", verifyJWT, requireRole("ADMIN"), uploadProductImage, productController.create);
  router.put("/:id", verifyJWT, requireRole("ADMIN"), productController.update);
  router.delete("/:id", verifyJWT, requireRole("ADMIN"), productController.remove);

  return router;
}
