import type { PrismaClient } from "../../generated/prisma/client";

export function createHealthService(prisma: PrismaClient) {
  return {
    async checkDatabase() {
      await prisma.$queryRaw`SELECT 1`;
    },
  };
}
