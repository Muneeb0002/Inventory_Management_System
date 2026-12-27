import bcrypt from "bcryptjs";
import { Prisma } from "../../generated/prisma/client";
import type { PrismaClient, Role } from "../../generated/prisma/client";

export type CreateUserInput = {
  name: string;
  email: string;
  password: string;
  role: Role;
};

export class UserEmailTakenError extends Error {}

export function createUserService(prisma: PrismaClient) {
  return {
    async create(input: CreateUserInput) {
      const email = input.email.trim().toLowerCase();
      const passwordHash = await bcrypt.hash(input.password, 12);
      try {
        return await prisma.user.create({
          data: { name: input.name, email, passwordHash, role: input.role },
          select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new UserEmailTakenError("A user with this email already exists");
        }
        throw error;
      }
    },

    list() {
      return prisma.user.findMany({
        orderBy: { createdAt: "desc" },
        select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
      });
    },
  };
}
