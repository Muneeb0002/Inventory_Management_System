import type { RequestHandler } from "express";
import type { createDashboardService } from "../services/dashboard.service";

type DashboardService = ReturnType<typeof createDashboardService>;

export function createDashboardController(dashboardService: DashboardService) {
  const lowStock: RequestHandler = async (_request, response) => {
    const products = await dashboardService.lowStock();
    response.json({ products });
  };

  const dailySummary: RequestHandler = async (_request, response) => {
    const summary = await dashboardService.dailySummary();
    response.json({ summary });
  };

  return { lowStock, dailySummary };
}
