import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, Role } from "../generated/prisma/client";

const databaseUrl = process.env.DATABASE_URL;
const name = process.env.SEED_ADMIN_NAME?.trim();
const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD;

if (!databaseUrl) throw new Error("DATABASE_URL is required");
if (!name) throw new Error("SEED_ADMIN_NAME is required");
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw new Error("SEED_ADMIN_EMAIL must be a valid email address");
}
if (!password || password.length < 12) {
  throw new Error("SEED_ADMIN_PASSWORD must be at least 12 characters");
}

const adapter = new PrismaPg({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter });

try {
  const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true } });
  if (existingUser) {
    if (existingUser.role !== Role.ADMIN) {
      throw new Error(`The configured email already belongs to a non-admin user (id ${existingUser.id})`);
    }
    console.log(`Admin account already exists: ${email}. Existing password was not changed.`);
  } else {
    const passwordHash = await bcrypt.hash(password, 12);
    const admin = await prisma.user.create({
      data: { name, email, passwordHash, role: Role.ADMIN },
      select: { id: true, name: true, email: true, role: true },
    });
    console.log(`Seed Admin created: ${admin.email} (id ${admin.id})`);
  }
} finally {
  await prisma.$disconnect();
}
