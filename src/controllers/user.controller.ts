import type { RequestHandler } from "express";
import { z } from "zod";
import { Role } from "../../generated/prisma/client";
import { UserEmailTakenError } from "../services/user.service";
import type { createUserService } from "../services/user.service";

const createUserSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.email().trim().toLowerCase(),
  password: z.string().min(8).max(128),
  role: z.enum(Role).default(Role.CASHIER),
});

type UserService = ReturnType<typeof createUserService>;

export function createUserController(userService: UserService) {
  const create: RequestHandler = async (request, response) => {
    const parsed = createUserSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ message: "Invalid user details", errors: parsed.error.flatten() });
      return;
    }

    try {
      const user = await userService.create(parsed.data);
      response.status(201).json({ user });
    } catch (error) {
      if (error instanceof UserEmailTakenError) {
        response.status(409).json({ message: error.message });
        return;
      }
      throw error;
    }
  };

  const list: RequestHandler = async (_request, response) => {
    const users = await userService.list();
    response.json({ users });
  };

  return { create, list };
}
