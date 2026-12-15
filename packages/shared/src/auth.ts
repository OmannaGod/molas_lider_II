import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("E-mail inválido")),
  password: z.string().min(8, "A senha deve ter pelo menos 8 caracteres").max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const meResponseSchema = z.object({
  user: z.object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
  }),
  /** Grupo do usuário (null = sem grupo, sem permissões). */
  group: z.object({ id: z.string(), name: z.string(), isSystem: z.boolean() }).nullable(),
  /** @deprecated use `group`. Mantido por compatibilidade (key interna + nome). */
  role: z
    .object({
      key: z.string(),
      name: z.string(),
    })
    .nullable(),
  permissions: z.array(z.string()),
  /** true = usuário do grupo Administrador (único que acessa Usuários e Grupos). */
  isAdmin: z.boolean(),
});

export type MeResponse = z.infer<typeof meResponseSchema>;
