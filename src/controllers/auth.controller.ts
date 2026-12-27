import type { RequestHandler } from "express";
import { z } from "zod";
import type { createAuthService } from "../services/auth.service";

const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

type AuthService = ReturnType<typeof createAuthService>;

export function createAuthController(authService: AuthService) {
  const login: RequestHandler = async (request, response) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ message: "A valid email and password are required" });
      return;
    }

    const result = await authService.login(parsed.data);
    if (!result) {
      response.status(401).json({ message: "Email or password is incorrect" });
      return;
    }

    response.json(result);
  };

  return { login };
}
