import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  PERMISSIONS,
  cepLookupSchema,
  cepParamsSchema,
  clienteLookupResponseSchema,
  cnpjLookupSchema,
  cnpjParamsSchema,
  lookupQuerySchema,
  osLookupResponseSchema,
  veiculoLookupResponseSchema,
} from "@molas/shared";
import { lookupClientes, lookupOsDoCliente, lookupVeiculos } from "../modules/lookup/clientes";
import { access } from "../plugins/access-control";

/** Consulta de CNPJ/CEP para preencher cadastros: quem cria ou edita clientes ou fornecedores. */
const canFill = {
  access: access.any(
    PERMISSIONS.CLIENTES_CRIAR,
    PERMISSIONS.CLIENTES_EDITAR,
    PERMISSIONS.FORNECEDORES_CRIAR,
    PERMISSIONS.FORNECEDORES_EDITAR,
  ),
};

/** Consulta de CEP: também quem cria ou edita colaboradores (endereço do colaborador; CNPJ não se aplica). */
const canFillCep = {
  access: access.any(
    PERMISSIONS.CLIENTES_CRIAR,
    PERMISSIONS.CLIENTES_EDITAR,
    PERMISSIONS.FORNECEDORES_CRIAR,
    PERMISSIONS.FORNECEDORES_EDITAR,
    PERMISSIONS.COLABORADORES_CRIAR,
    PERMISSIONS.COLABORADORES_EDITAR,
  ),
};

/** Seleção de cliente/veículo na OS: quem vê clientes ou mexe com OS (sem abrir o cadastro completo). */
const canPickCliente = {
  access: access.any(PERMISSIONS.CLIENTES_VER, PERMISSIONS.ORDENS_SERVICO_VER),
};
/** Campo OS dos documentos do cliente: quem vê OS ou vê os documentos do cliente (clientes.ver). */
const canPickOs = { access: access.any(PERMISSIONS.ORDENS_SERVICO_VER, PERMISSIONS.CLIENTES_VER) };
const clienteParams = z.object({ id: z.string().min(1) });

export const lookupRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/lookup/clientes",
    { config: canPickCliente, schema: { querystring: lookupQuerySchema, response: { 200: clienteLookupResponseSchema } } },
    async (request) => lookupClientes(app.prisma, request.query.q, request.query.limit),
  );
  app.get(
    "/api/lookup/clientes/:id/veiculos",
    { config: canPickCliente, schema: { params: clienteParams, response: { 200: veiculoLookupResponseSchema } } },
    async (request) => lookupVeiculos(app.prisma, request.params.id),
  );
  app.get(
    "/api/lookup/clientes/:id/ordens-servico",
    { config: canPickOs, schema: { params: clienteParams, querystring: lookupQuerySchema, response: { 200: osLookupResponseSchema } } },
    async (request) => lookupOsDoCliente(app.prisma, request.params.id, request.query.q, request.query.limit),
  );

  app.get(
    "/api/lookup/cnpj/:cnpj",
    { config: canFill, schema: { params: cnpjParamsSchema, response: { 200: cnpjLookupSchema } } },
    async (request) => {
      const { cnpj } = request.params;
      const [data, cliente, fornecedor] = await Promise.all([
        app.lookup.cnpj(cnpj, request.authContext!.user.id),
        app.prisma.cliente.findFirst({ where: { documento: cnpj }, select: { id: true } }),
        app.prisma.fornecedor.findUnique({ where: { cnpj }, select: { id: true } }),
      ]);
      return { ...data, existingClienteId: cliente?.id ?? null, existingFornecedorId: fornecedor?.id ?? null };
    },
  );

  app.get(
    "/api/lookup/cep/:cep",
    { config: canFillCep, schema: { params: cepParamsSchema, response: { 200: cepLookupSchema } } },
    async (request) => app.lookup.cep(request.params.cep, request.authContext!.user.id),
  );
};
