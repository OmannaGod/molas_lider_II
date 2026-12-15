import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  PERMISSIONS,
  createMaterialSchema,
  createOsSchema,
  createPagamentoSchema,
  createPendenciaSchema,
  createServicoSchema,
  descontoSchema,
  graficoAnoQuerySchema,
  listOsQuerySchema,
  osDetailSchema,
  osGraficoMensalSchema,
  osListResponseSchema,
  updateMaterialSchema,
  updateOsSchema,
  updatePagamentoStatusSchema,
  updatePendenciaSchema,
  updateServicoSchema,
} from "@molas/shared";
import { access } from "../plugins/access-control";
import {
  converterOs,
  createOs,
  deleteOs,
  getOs,
  listOs,
  removeDesconto,
  setDesconto,
  updateOs,
} from "../modules/ordens-servico/service";
import {
  addItem,
  addPagamento,
  addPendencia,
  deleteItem,
  deletePagamento,
  deletePendencia,
  setPagamentoStatus,
  updateItem,
  updatePendencia,
} from "../modules/ordens-servico/itens";
import { graficoMensal } from "../modules/ordens-servico/graficos";

const numeroParams = z.object({ numero: z.coerce.number().int().positive("Número de OS inválido") });
const subParams = numeroParams.extend({ id: z.string().min(1) });

const can = {
  ver: { access: access.any(PERMISSIONS.ORDENS_SERVICO_VER) },
  // como no postomolas: quem acessa a OS cria e edita (só excluir é separado)
  criar: { access: access.any(PERMISSIONS.ORDENS_SERVICO_VER) },
  editar: { access: access.any(PERMISSIONS.ORDENS_SERVICO_VER) },
  excluir: { access: access.any(PERMISSIONS.ORDENS_SERVICO_EXCLUIR) },
};
const detail = { 200: osDetailSchema };
const created = { 201: osDetailSchema };

/** Ordens de serviço e orçamentos. Toda escrita em /:numero/* devolve a OS inteira. */
export const ordemServicoRoutes: FastifyPluginAsyncZod = async (app) => {
  const P = "/api/ordens-servico";

  app.get(P, { config: can.ver, schema: { querystring: listOsQuerySchema, response: { 200: osListResponseSchema } } }, async (request) =>
    listOs(app.prisma, request.query),
  );
  app.get(
    `${P}/graficos/mensal`,
    { config: can.ver, schema: { querystring: graficoAnoQuerySchema, response: { 200: osGraficoMensalSchema } } },
    async (request) => graficoMensal(app.prisma, request.query.ano),
  );
  app.get(`${P}/:numero`, { config: can.ver, schema: { params: numeroParams, response: detail } }, async (request) =>
    getOs(app.prisma, request.params.numero),
  );
  app.post(P, { config: can.criar, schema: { body: createOsSchema, response: created } }, async (request, reply) =>
    reply.status(201).send(await createOs(app.prisma, request.body)),
  );
  app.patch(`${P}/:numero`, { config: can.editar, schema: { params: numeroParams, body: updateOsSchema, response: detail } }, async (request) =>
    updateOs(app.prisma, request.params.numero, request.body),
  );
  app.delete(`${P}/:numero`, { config: can.excluir, schema: { params: numeroParams } }, async (request, reply) => {
    await deleteOs(app.prisma, request.params.numero);
    return reply.status(204).send();
  });
  app.post(`${P}/:numero/converter`, { config: can.editar, schema: { params: numeroParams, response: detail } }, async (request) =>
    converterOs(app.prisma, request.params.numero),
  );

  // desconto
  app.put(`${P}/:numero/desconto`, { config: can.editar, schema: { params: numeroParams, body: descontoSchema, response: detail } }, async (request) =>
    setDesconto(app.prisma, request.params.numero, request.body.tipo, request.body.valor),
  );
  app.delete(`${P}/:numero/desconto`, { config: can.editar, schema: { params: numeroParams, response: detail } }, async (request) =>
    removeDesconto(app.prisma, request.params.numero),
  );

  // serviços e materiais
  for (const [seg, kind, createSchema, updateSchema] of [
    ["servicos", "servico", createServicoSchema, updateServicoSchema],
    ["materiais", "material", createMaterialSchema, updateMaterialSchema],
  ] as const) {
    app.post(`${P}/:numero/${seg}`, { config: can.editar, schema: { params: numeroParams, body: createSchema, response: created } }, async (request, reply) =>
      reply.status(201).send(await addItem(app.prisma, kind, request.params.numero, request.body)),
    );
    app.patch(`${P}/:numero/${seg}/:id`, { config: can.editar, schema: { params: subParams, body: updateSchema, response: detail } }, async (request) =>
      updateItem(app.prisma, kind, request.params.numero, request.params.id, request.body),
    );
    app.delete(`${P}/:numero/${seg}/:id`, { config: can.editar, schema: { params: subParams, response: detail } }, async (request) =>
      deleteItem(app.prisma, kind, request.params.numero, request.params.id),
    );
  }

  // pagamentos
  app.post(`${P}/:numero/pagamentos`, { config: can.editar, schema: { params: numeroParams, body: createPagamentoSchema, response: created } }, async (request, reply) =>
    reply.status(201).send(await addPagamento(app.prisma, request.params.numero, request.body)),
  );
  app.patch(
    `${P}/:numero/pagamentos/:id`,
    { config: can.editar, schema: { params: subParams, body: updatePagamentoStatusSchema, response: detail } },
    async (request) => {
      await setPagamentoStatus(app.prisma, request.params.id, request.body.status, { osNumero: request.params.numero });
      return getOs(app.prisma, request.params.numero);
    },
  );
  app.delete(`${P}/:numero/pagamentos/:id`, { config: can.editar, schema: { params: subParams, response: detail } }, async (request) =>
    deletePagamento(app.prisma, request.params.numero, request.params.id),
  );

  // pendências
  app.post(`${P}/:numero/pendencias`, { config: can.editar, schema: { params: numeroParams, body: createPendenciaSchema, response: created } }, async (request, reply) =>
    reply.status(201).send(await addPendencia(app.prisma, request.params.numero, request.body)),
  );
  app.patch(`${P}/:numero/pendencias/:id`, { config: can.editar, schema: { params: subParams, body: updatePendenciaSchema, response: detail } }, async (request) =>
    updatePendencia(app.prisma, request.params.numero, request.params.id, request.body),
  );
  app.delete(`${P}/:numero/pendencias/:id`, { config: can.editar, schema: { params: subParams, response: detail } }, async (request) =>
    deletePendencia(app.prisma, request.params.numero, request.params.id),
  );
};
