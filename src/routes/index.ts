import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client";
import { createHealthController } from "../controllers/health.controller";
import { createAuthRoutes } from "./auth.routes";
import { createCategoryRoutes } from "./category.routes";
import { createCustomerRoutes } from "./customer.routes";
import { createDashboardRoutes } from "./dashboard.routes";
import { createInvoiceRoutes } from "./invoice.routes";
import { createProductRoutes } from "./product.routes";
import { createStockRoutes } from "./stock.routes";
import { createUserRoutes } from "./user.routes";

export function createRouter(prisma: PrismaClient) {
  const router = Router();
  const healthController = createHealthController(prisma);

  router.get("/", healthController.root);
  router.get("/health", healthController.health);
  router.get("/health/db", healthController.database);

  router.use("/api/auth", createAuthRoutes(prisma));
  router.use("/api/categories", createCategoryRoutes(prisma));
  router.use("/api/customers", createCustomerRoutes(prisma));
  router.use("/api/dashboard", createDashboardRoutes(prisma));
  router.use("/api/invoices", createInvoiceRoutes(prisma));
  router.use("/api/products", createProductRoutes(prisma));
  router.use("/api/stock", createStockRoutes(prisma));
  router.use("/api/users", createUserRoutes(prisma));

  return router;
}
