import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client";
import { createHealthService } from "../services/health.service";

export function createHealthController(prisma: PrismaClient) {
  const healthService = createHealthService(prisma);

  const root: RequestHandler = (_request, response) => {
    response.json({ message: "IMS API is running" });
  };

  const health: RequestHandler = (_request, response) => {
    response.json({ status: "ok" });
  };

  const database: RequestHandler = async (_request, response) => {
    try {
      await healthService.checkDatabase();
      response.json({ status: "ok", database: "connected" });
    } catch (error) {
      console.error("Database health check failed:", error);
      response.status(503).json({ status: "error", database: "unavailable" });
    }
  };

  return { root, health, database };
}
