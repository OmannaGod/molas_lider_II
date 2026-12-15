import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { PERMISSIONS } from "@molas/shared";
import { access } from "../plugins/access-control";

/** Rota de prova do controle de permissão (users.manage). */
export const adminRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/admin/ping",
    {
      config: { access: access.any(PERMISSIONS.USUARIOS_VER) },
      schema: { response: { 200: z.object({ pong: z.literal(true) }) } },
    },
    async () => ({ pong: true as const }),
  );
};
