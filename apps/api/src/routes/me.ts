import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { ROLES, meResponseSchema } from "@molas/shared";
import { loadAccess } from "../plugins/auth-guard";
import { access } from "../plugins/access-control";

export const meRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/me",
    { config: { access: access.authenticated }, schema: { response: { 200: meResponseSchema } } },
    async (request) => {
      const { group, role, permissions } = await loadAccess(request);
      return { user: request.authContext!.user, group, role, permissions, isAdmin: role?.key === ROLES.ADMIN };
    },
  );
};
