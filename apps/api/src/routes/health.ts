import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { access } from "../plugins/access-control";

export const healthRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/api/health", { config: { access: access.admin() } }, async () => ({ status: "ok" as const, time: new Date().toISOString() }));
};
