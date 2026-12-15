import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  PERMISSIONS,
  createGroupSchema,
  groupListResponseSchema,
  groupSchema,
  listGroupsQuerySchema,
  updateGroupSchema,
} from "@molas/shared";
import { access } from "../plugins/access-control";
import { createGroup, deleteGroup, getGroup, listGroups, updateGroup } from "../modules/groups/service";

const idParams = z.object({ id: z.string().min(1) });
// Regra do usuário: grupos só para o grupo Administrador (além da permissão).
/** Só o grupo Administrador (adminOnly). Listar grupos também serve à tela de usuários (escolher o grupo). */
const can = {
  ver: { access: access.admin(PERMISSIONS.GRUPOS_VER, PERMISSIONS.USUARIOS_VER) },
  criar: { access: access.admin(PERMISSIONS.GRUPOS_CRIAR) },
  editar: { access: access.admin(PERMISSIONS.GRUPOS_EDITAR) },
  excluir: { access: access.admin(PERMISSIONS.GRUPOS_EXCLUIR) },
};

export const groupRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/groups",
    { config: can.ver, schema: { querystring: listGroupsQuerySchema, response: { 200: groupListResponseSchema } } },
    async (request) => listGroups(app.prisma, request.query),
  );

  app.get(
    "/api/groups/:id",
    { config: can.ver, schema: { params: idParams, response: { 200: groupSchema } } },
    async (request) => getGroup(app.prisma, request.params.id),
  );

  app.post(
    "/api/groups",
    { config: can.criar, schema: { body: createGroupSchema, response: { 201: groupSchema } } },
    async (request, reply) => reply.status(201).send(await createGroup(app.prisma, request.body)),
  );

  app.patch(
    "/api/groups/:id",
    { config: can.editar, schema: { params: idParams, body: updateGroupSchema, response: { 200: groupSchema } } },
    async (request) => updateGroup(app.prisma, request.params.id, request.body),
  );

  app.delete(
    "/api/groups/:id",
    { config: can.excluir, schema: { params: idParams } },
    async (request, reply) => {
      await deleteGroup(app.prisma, request.params.id);
      return reply.status(204).send();
    },
  );
};
