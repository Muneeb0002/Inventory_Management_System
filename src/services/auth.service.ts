import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { Role, PrismaClient } from "../../generated/prisma/client";

export type LoginInput = { email: string; password: string };
export type AuthenticatedUser = { userId: number; role: Role };

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters");
  }
  return secret;
}

export function createAuthService(prisma: PrismaClient) {
  return {
    async login(input: LoginInput) {
      const email = input.email.trim().toLowerCase();
      const user = await prisma.user.findUnique({ where: { email } });
      if (!user || !user.isActive || !(await bcrypt.compare(input.password, user.passwordHash))) {
        return null;
      }

      const token = jwt.sign({}, getJwtSecret(), {
        subject: String(user.id),
        expiresIn: "8h",
      });

      return {
        token,
        tokenType: "Bearer" as const,
        expiresIn: 28800,
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
      };
    },

    async authenticate(token: string): Promise<AuthenticatedUser | null> {
      try {
        const claims = jwt.verify(token, getJwtSecret());
        if (typeof claims === "string") return null;

        const userId = Number(claims.sub);
        if (!Number.isSafeInteger(userId) || userId <= 0) return null;

        const user = await prisma.user.findUnique({
          where: { id: userId },
          select: { id: true, role: true, isActive: true },
        });
        if (!user?.isActive) return null;
        return { userId: user.id, role: user.role };
      } catch {
        return null;
      }
    },
  };
}
