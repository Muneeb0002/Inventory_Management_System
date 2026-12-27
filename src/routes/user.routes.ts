import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client";
import { createUserController } from "../controllers/user.controller";
import { createAuthMiddleware } from "../middleware/auth.middleware";
import { createAuthService } from "../services/auth.service";
import { createUserService } from "../services/user.service";

export function createUserRoutes(prisma: PrismaClient) {
  const router = Router();
  const authService = createAuthService(prisma);
  const userService = createUserService(prisma);
  const userController = createUserController(userService);
  const { verifyJWT, requireRole } = createAuthMiddleware(authService);

  router.use(verifyJWT, requireRole("ADMIN"));
  router.post("/", userController.create);
  router.get("/", userController.list);

  return router;
}
