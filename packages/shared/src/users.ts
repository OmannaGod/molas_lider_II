import { z } from "zod";
import { paginatedSchema, paginationQuerySchema } from "./pagination";

const userName = z.string().trim().min(2, "O nome deve ter pelo menos 2 caracteres").max(100, "Máximo de 100 caracteres");
const userEmail = z.string().trim().toLowerCase().pipe(z.email("E-mail inválido"));
export const passwordSchema = z
  .string()
  .min(8, "A senha deve ter pelo menos 8 caracteres")
  .max(128, "Máximo de 128 caracteres");
const groupId = z.string().min(1, "Selecione um grupo");

export const createUserSchema = z.object({
  name: userName,
  email: userEmail,
  password: passwordSchema,
  groupId,
});
export type CreateUserInput = z.input<typeof createUserSchema>;

export const updateUserSchema = z
  .object({
    name: userName,
    email: userEmail,
    groupId,
    /** false = inativo: não consegue logar e as sessões abertas caem. */
    active: z.boolean(),
  })
  .partial();
export type UpdateUserInput = z.input<typeof updateUserSchema>;

export const setUserPasswordSchema = z.object({ password: passwordSchema });
export type SetUserPasswordInput = z.input<typeof setUserPasswordSchema>;

export const listUsersQuerySchema = paginationQuerySchema.extend({
  groupId: z.string().min(1).optional(),
});
export type ListUsersQuery = z.input<typeof listUsersQuerySchema>;

export const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  active: z.boolean(),
  group: z.object({ id: z.string(), name: z.string(), isSystem: z.boolean() }).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type User = z.infer<typeof userSchema>;

export const userListResponseSchema = paginatedSchema(userSchema);
export type UserListResponse = z.infer<typeof userListResponseSchema>;
