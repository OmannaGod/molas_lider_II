import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  PERMISSIONS,
  createFornecedorSchema,
  fornecedorListResponseSchema,
  fornecedorSchema,
  listFornecedoresQuerySchema,
  updateFornecedorSchema,
} from "@molas/shared";
import { access } from "../plugins/access-control";
import {
  createFornecedor,
  deleteFornecedor,
  getFornecedor,
  listFornecedores,
  updateFornecedor,
} from "../modules/fornecedores/service";

const idParams = z.object({ id: z.string().min(1) });

const can = {
  ver: { access: access.any(PERMISSIONS.FORNECEDORES_VER) },
  criar: { access: access.any(PERMISSIONS.FORNECEDORES_CRIAR) },
  editar: { access: access.any(PERMISSIONS.FORNECEDORES_EDITAR) },
  excluir: { access: access.any(PERMISSIONS.FORNECEDORES_EXCLUIR) },
};

export const fornecedorRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/fornecedores",
    { config: can.ver, schema: { querystring: listFornecedoresQuerySchema, response: { 200: fornecedorListResponseSchema } } },
    async (request) => listFornecedores(app.prisma, request.query),
  );
  app.get(
    "/api/fornecedores/:id",
    { config: can.ver, schema: { params: idParams, response: { 200: fornecedorSchema } } },
    async (request) => getFornecedor(app.prisma, request.params.id),
  );
  app.post(
    "/api/fornecedores",
    { config: can.criar, schema: { body: createFornecedorSchema, response: { 201: fornecedorSchema } } },
    async (request, reply) => reply.status(201).send(await createFornecedor(app.prisma, request.body)),
  );
  app.patch(
    "/api/fornecedores/:id",
    { config: can.editar, schema: { params: idParams, body: updateFornecedorSchema, response: { 200: fornecedorSchema } } },
    async (request) => updateFornecedor(app.prisma, request.params.id, request.body),
  );
  app.delete("/api/fornecedores/:id", { config: can.excluir, schema: { params: idParams } }, async (request, reply) => {
    await deleteFornecedor(app.prisma, request.params.id);
    return reply.status(204).send();
  });
};
