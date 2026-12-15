import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  PERMISSIONS,
  cobrancaGraficoQuerySchema,
  cobrancaGraficoSchema,
  cobrancaListResponseSchema,
  cobrancaSchema,
  listCobrancasQuerySchema,
  updatePagamentoStatusSchema,
} from "@molas/shared";
import { access } from "../plugins/access-control";
import { graficoCobrancas, listCobrancas, setCobrancaStatus } from "../modules/cobrancas/service";

const can = {
  ver: { access: access.any(PERMISSIONS.COBRANCAS_VER) },
  editar: { access: access.any(PERMISSIONS.COBRANCAS_EDITAR) },
};

export const cobrancaRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/cobrancas",
    { config: can.ver, schema: { querystring: listCobrancasQuerySchema, response: { 200: cobrancaListResponseSchema } } },
    async (request) => listCobrancas(app.prisma, request.query),
  );
  app.get(
    "/api/cobrancas/grafico",
    { config: can.ver, schema: { querystring: cobrancaGraficoQuerySchema, response: { 200: cobrancaGraficoSchema } } },
    async (request) => graficoCobrancas(app.prisma, request.query.ano, request.query.tipo),
  );
  app.patch(
    "/api/cobrancas/:id",
    { config: can.editar, schema: { params: z.object({ id: z.string().min(1) }), body: updatePagamentoStatusSchema, response: { 200: cobrancaSchema } } },
    async (request) => setCobrancaStatus(app.prisma, request.params.id, request.body.status),
  );
};
