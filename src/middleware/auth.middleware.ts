import type { RequestHandler } from "express";
import type { Role } from "../../generated/prisma/client";
import type { createAuthService } from "../services/auth.service";

type AuthService = ReturnType<typeof createAuthService>;

export function createAuthMiddleware(authService: AuthService) {
  const verifyJWT: RequestHandler = async (request, response, next) => {
    const authorization = request.get("authorization");
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) {
      response.status(401).json({ message: "Authentication token is required" });
      return;
    }

    const authenticatedUser = await authService.authenticate(token);
    if (!authenticatedUser) {
      response.status(401).json({ message: "Account is inactive or token is invalid or expired" });
      return;
    }

    request.auth = authenticatedUser;
    next();
  };

  const requireRole = (role: Role): RequestHandler => (request, response, next) => {
    if (!request.auth) {
      response.status(401).json({ message: "Authentication is required" });
      return;
    }
    if (request.auth.role !== role) {
      response.status(403).json({ message: "You do not have permission to perform this action" });
      return;
    }
    next();
  };

  const requireAnyRole = (...roles: Role[]): RequestHandler => (request, response, next) => {
    if (!request.auth) {
      response.status(401).json({ message: "Authentication is required" });
      return;
    }
    if (!roles.includes(request.auth.role)) {
      response.status(403).json({ message: "You do not have permission to perform this action" });
      return;
    }
    next();
  };

  return { verifyJWT, requireRole, requireAnyRole };
}
