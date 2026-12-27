import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client";
import { createDashboardController } from "../controllers/dashboard.controller";
import { createAuthMiddleware } from "../middleware/auth.middleware";
import { createAuthService } from "../services/auth.service";
import { createDashboardService } from "../services/dashboard.service";

export function createDashboardRoutes(prisma: PrismaClient) {
  const router = Router();
  const dashboardController = createDashboardController(createDashboardService(prisma));
  const { verifyJWT, requireRole } = createAuthMiddleware(createAuthService(prisma));

  router.use(verifyJWT, requireRole("ADMIN"));
  router.get("/low-stock", dashboardController.lowStock);
  router.get("/daily-summary", dashboardController.dailySummary);

  return router;
}
