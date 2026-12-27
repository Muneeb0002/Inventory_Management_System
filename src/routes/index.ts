import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client";
import { createHealthController } from "../controllers/health.controller";
import { createAuthRoutes } from "./auth.routes";
import { createUserRoutes } from "./user.routes";

export function createRouter(prisma: PrismaClient) {
  const router = Router();
  const healthController = createHealthController(prisma);

  router.get("/", healthController.root);
  router.get("/health", healthController.health);
  router.get("/health/db", healthController.database);

  router.use("/api/auth", createAuthRoutes(prisma));
  router.use("/api/users", createUserRoutes(prisma));

  return router;
}
