import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  PERMISSIONS,
  PERMISSION_CATALOG,
  PERMISSION_MODULES,
  permissionCatalogResponseSchema,
  type PermissionCatalogResponse,
  type PermissionModuleKey,
} from "@molas/shared";
import { access } from "../plugins/access-control";

const catalog: PermissionCatalogResponse = {
  modules: (Object.keys(PERMISSION_MODULES) as PermissionModuleKey[]).map((module) => ({
    module,
    label: PERMISSION_MODULES[module],
    permissions: PERMISSION_CATALOG.filter((p) => p.module === module).map(({ key, label }) => ({ key, label })),
  })),
};

export const permissionRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/permissions",
    {
      config: { access: access.admin(PERMISSIONS.GRUPOS_VER) },
      schema: { response: { 200: permissionCatalogResponseSchema } },
    },
    async () => catalog,
  );
};
