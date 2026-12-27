import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client";
import { createCustomerController } from "../controllers/customer.controller";
import { createAuthMiddleware } from "../middleware/auth.middleware";
import { createAuthService } from "../services/auth.service";
import { createCustomerService } from "../services/customer.service";

export function createCustomerRoutes(prisma: PrismaClient) {
  const router = Router();
  const customerController = createCustomerController(createCustomerService(prisma));
  const { verifyJWT, requireRole, requireAnyRole } = createAuthMiddleware(createAuthService(prisma));

  router.post("/:id/pay-credit", verifyJWT, requireRole("ADMIN"), customerController.payCredit);
  router.use(verifyJWT, requireAnyRole("ADMIN", "CASHIER"));
  router.post("/", customerController.create);
  router.get("/", customerController.list);

  return router;
}
