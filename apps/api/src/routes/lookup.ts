import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { PERMISSIONS, cepLookupSchema, cepParamsSchema, cnpjLookupSchema, cnpjParamsSchema } from "@molas/shared";
import { access } from "../plugins/access-control";

/** Consulta de CNPJ/CEP para preencher o cadastro de clientes: quem cria ou edita clientes. */
const canFill = { access: access.any(PERMISSIONS.CLIENTES_CRIAR, PERMISSIONS.CLIENTES_EDITAR) };

export const lookupRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/lookup/cnpj/:cnpj",
    { config: canFill, schema: { params: cnpjParamsSchema, response: { 200: cnpjLookupSchema } } },
    async (request) => {
      const { cnpj } = request.params;
      const [data, existing] = await Promise.all([
        app.lookup.cnpj(cnpj, request.authContext!.user.id),
        app.prisma.cliente.findFirst({ where: { documento: cnpj }, select: { id: true } }),
      ]);
      return { ...data, existingClienteId: existing?.id ?? null };
    },
  );

  app.get(
    "/api/lookup/cep/:cep",
    { config: canFill, schema: { params: cepParamsSchema, response: { 200: cepLookupSchema } } },
    async (request) => app.lookup.cep(request.params.cep, request.authContext!.user.id),
  );
};
