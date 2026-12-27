import "dotenv/config";
import compression from "compression";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { createRouter } from "./routes";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must be configured with at least 32 characters");
}

const port = Number(process.env.PORT ?? 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535");
}

const adapter = new PrismaPg({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter });
const app = express();

app.use(helmet());
app.use(compression());
app.use(morgan("dev"));
app.use(express.json({ limit: "1mb" }));
app.use("/uploads", express.static(resolve(process.cwd(), "uploads")));
app.use("/", createRouter(prisma));

async function startServer() {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;

  const server = app.listen(port, () => {
    console.log(`IMS API listening on port ${port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`${signal} received; shutting down`);
    server.close(async (error) => {
      if (error) {
        console.error("Failed to close HTTP server:", error);
        process.exitCode = 1;
      }

      try {
        await prisma.$disconnect();
      } catch (disconnectError) {
        console.error("Failed to disconnect from database:", disconnectError);
        process.exitCode = 1;
      }
    });
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

startServer().catch(async (error: unknown) => {
  console.error("Failed to start IMS API:", error);
  try {
    await prisma.$disconnect();
  } catch (disconnectError) {
    console.error("Failed to disconnect from database:", disconnectError);
  }
  process.exitCode = 1;
});
