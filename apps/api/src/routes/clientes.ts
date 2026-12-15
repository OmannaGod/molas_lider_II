import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  PERMISSIONS,
  clienteDetailSchema,
  clienteListResponseSchema,
  createClienteSchema,
  createVeiculoSchema,
  updateVeiculoSchema,
  veiculoListResponseSchema,
  veiculoSchema,
  listClientesQuerySchema,
  updateClienteSchema,
} from "@molas/shared";
import { access } from "../plugins/access-control";
import { removeObjects } from "../lib/uploads";
import { clienteDocumentKeys } from "../modules/documentos/service";
import {
  createCliente,
  createVeiculo,
  deleteCliente,
  deleteVeiculo,
  getCliente,
  listClientes,
  listVeiculos,
  updateCliente,
  updateVeiculo,
} from "../modules/clientes/service";

const idParams = z.object({ id: z.string().min(1) });

export const clientesCan = {
  ver: { access: access.any(PERMISSIONS.CLIENTES_VER) },
  criar: { access: access.any(PERMISSIONS.CLIENTES_CRIAR) },
  editar: { access: access.any(PERMISSIONS.CLIENTES_EDITAR) },
  excluir: { access: access.any(PERMISSIONS.CLIENTES_EXCLUIR) },
};

export const clienteRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/clientes",
    { config: clientesCan.ver, schema: { querystring: listClientesQuerySchema, response: { 200: clienteListResponseSchema } } },
    async (request) => listClientes(app.prisma, request.query),
  );

  app.get(
    "/api/clientes/:id",
    { config: clientesCan.ver, schema: { params: idParams, response: { 200: clienteDetailSchema } } },
    async (request) => getCliente(app.prisma, request.params.id),
  );

  app.post(
    "/api/clientes",
    { config: clientesCan.criar, schema: { body: createClienteSchema, response: { 201: clienteDetailSchema } } },
    async (request, reply) => reply.status(201).send(await createCliente(app.prisma, request.body)),
  );

  app.patch(
    "/api/clientes/:id",
    { config: clientesCan.editar, schema: { params: idParams, body: updateClienteSchema, response: { 200: clienteDetailSchema } } },
    async (request) => updateCliente(app.prisma, request.params.id, request.body),
  );

  app.delete(
    "/api/clientes/:id",
    { config: clientesCan.excluir, schema: { params: idParams } },
    async (request, reply) => {
      // documentos saem do banco em cascata; os arquivos são apagados do storage depois (best effort)
      const keys = await clienteDocumentKeys(app.prisma, request.params.id);
      await deleteCliente(app.prisma, request.params.id);
      await removeObjects(app.storage, request.log, keys);
      return reply.status(204).send();
    },
  );

  // ---------- veículos (fazem parte do cadastro do cliente: escrita exige clientes.editar) ----------

  app.get(
    "/api/clientes/:id/veiculos",
    { config: clientesCan.ver, schema: { params: idParams, response: { 200: veiculoListResponseSchema } } },
    async (request) => listVeiculos(app.prisma, request.params.id),
  );

  app.post(
    "/api/clientes/:id/veiculos",
    { config: clientesCan.editar, schema: { params: idParams, body: createVeiculoSchema, response: { 201: veiculoSchema } } },
    async (request, reply) => reply.status(201).send(await createVeiculo(app.prisma, request.params.id, request.body)),
  );

  app.patch(
    "/api/veiculos/:id",
    { config: clientesCan.editar, schema: { params: idParams, body: updateVeiculoSchema, response: { 200: veiculoSchema } } },
    async (request) => updateVeiculo(app.prisma, request.params.id, request.body),
  );

  app.delete(
    "/api/veiculos/:id",
    { config: clientesCan.editar, schema: { params: idParams } },
    async (request, reply) => {
      await deleteVeiculo(app.prisma, request.params.id);
      return reply.status(204).send();
    },
  );
};
