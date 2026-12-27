import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client";
import { createAuthController } from "../controllers/auth.controller";
import { createAuthService } from "../services/auth.service";

export function createAuthRoutes(prisma: PrismaClient) {
  const router = Router();
  const authService = createAuthService(prisma);
  const authController = createAuthController(authService);

  router.post("/login", authController.login);
  return router;
}
