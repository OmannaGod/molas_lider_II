import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { PERMISSIONS, cepLookupSchema, cepParamsSchema, cnpjLookupSchema, cnpjParamsSchema } from "@molas/shared";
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

export const lookupRoutes: FastifyPluginAsyncZod = async (app) => {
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
    { config: canFill, schema: { params: cepParamsSchema, response: { 200: cepLookupSchema } } },
    async (request) => app.lookup.cep(request.params.cep, request.authContext!.user.id),
  );
};
