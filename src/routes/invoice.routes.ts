import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client";
import { createInvoiceController } from "../controllers/invoice.controller";
import { createAuthMiddleware } from "../middleware/auth.middleware";
import { createAuthService } from "../services/auth.service";
import { createInvoiceService } from "../services/invoice.service";

export function createInvoiceRoutes(prisma: PrismaClient) {
  const router = Router();
  const invoiceController = createInvoiceController(createInvoiceService(prisma));
  const { verifyJWT, requireAnyRole } = createAuthMiddleware(createAuthService(prisma));

  router.use(verifyJWT, requireAnyRole("ADMIN", "CASHIER"));
  router.post("/", invoiceController.create);
  router.get("/", invoiceController.list);
  router.get("/:id", invoiceController.getById);

  return router;
}
