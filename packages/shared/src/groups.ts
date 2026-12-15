import { z } from "zod";
import { ALL_PERMISSIONS, type PermissionKey } from "./permissions";
import { paginatedSchema, paginationQuerySchema } from "./pagination";

const permissionKeySchema = z.enum(ALL_PERMISSIONS as [PermissionKey, ...PermissionKey[]], {
  error: "Permissão desconhecida",
});

const groupName = z.string().trim().min(2, "O nome deve ter pelo menos 2 caracteres").max(60, "Máximo de 60 caracteres");
const groupDescription = z.string().trim().max(255, "Máximo de 255 caracteres");

export const createGroupSchema = z.object({
  name: groupName,
  description: groupDescription.nullish().transform((v) => v || null),
  permissions: z.array(permissionKeySchema).default([]).transform((list) => [...new Set(list)]),
});
export type CreateGroupInput = z.input<typeof createGroupSchema>;

export const updateGroupSchema = z
  .object({
    name: groupName,
    description: groupDescription.nullable().transform((v) => v || null),
    permissions: z.array(permissionKeySchema).transform((list) => [...new Set(list)]),
  })
  .partial();
export type UpdateGroupInput = z.input<typeof updateGroupSchema>;

export const listGroupsQuerySchema = paginationQuerySchema;
export type ListGroupsQuery = z.input<typeof listGroupsQuerySchema>;

export const groupSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  /** Grupo de sistema (Administrador): não pode ser excluído, renomeado nem ter permissões alteradas. */
  isSystem: z.boolean(),
  permissions: z.array(z.string()),
  userCount: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Group = z.infer<typeof groupSchema>;

export const groupListResponseSchema = paginatedSchema(groupSchema);
export type GroupListResponse = z.infer<typeof groupListResponseSchema>;

export const permissionCatalogResponseSchema = z.object({
  modules: z.array(
    z.object({
      module: z.string(),
      label: z.string(),
      permissions: z.array(z.object({ key: z.string(), label: z.string() })),
    }),
  ),
});
export type PermissionCatalogResponse = z.infer<typeof permissionCatalogResponseSchema>;
