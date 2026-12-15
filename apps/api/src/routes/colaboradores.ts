import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  PERMISSIONS,
  colaboradorListResponseSchema,
  colaboradorOptionsResponseSchema,
  colaboradorSchema,
  createColaboradorSchema,
  listColaboradoresQuerySchema,
  updateColaboradorSchema,
} from "@molas/shared";
import { access } from "../plugins/access-control";
import {
  createColaborador,
  getColaborador,
  listColaboradores,
  listColaboradoresAtivos,
  updateColaborador,
} from "../modules/colaboradores/service";

const idParams = z.object({ id: z.string().min(1) });

const can = {
  ver: { access: access.any(PERMISSIONS.COLABORADORES_VER) },
  criar: { access: access.any(PERMISSIONS.COLABORADORES_CRIAR) },
  editar: { access: access.any(PERMISSIONS.COLABORADORES_EDITAR) },
  /** Seleção de funcionários na OS. */
  ativos: {
    access: access.any(
      PERMISSIONS.COLABORADORES_VER,
      PERMISSIONS.ORDENS_SERVICO_VER,
      PERMISSIONS.ORDENS_SERVICO_CRIAR,
      PERMISSIONS.ORDENS_SERVICO_EDITAR,
    ),
  },
};

/** Colaboradores não são excluídos: PATCH { ativo: false } inativa. */
export const colaboradorRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/colaboradores",
    { config: can.ver, schema: { querystring: listColaboradoresQuerySchema, response: { 200: colaboradorListResponseSchema } } },
    async (request) => listColaboradores(app.prisma, request.query),
  );

  app.get(
    "/api/colaboradores/ativos",
    { config: can.ativos, schema: { response: { 200: colaboradorOptionsResponseSchema } } },
    async () => listColaboradoresAtivos(app.prisma),
  );

  app.get(
    "/api/colaboradores/:id",
    { config: can.ver, schema: { params: idParams, response: { 200: colaboradorSchema } } },
    async (request) => getColaborador(app.prisma, request.params.id),
  );

  app.post(
    "/api/colaboradores",
    { config: can.criar, schema: { body: createColaboradorSchema, response: { 201: colaboradorSchema } } },
    async (request, reply) => reply.status(201).send(await createColaborador(app.prisma, request.body)),
  );

  app.patch(
    "/api/colaboradores/:id",
    { config: can.editar, schema: { params: idParams, body: updateColaboradorSchema, response: { 200: colaboradorSchema } } },
    async (request) => updateColaborador(app.prisma, request.params.id, request.body),
  );
};
