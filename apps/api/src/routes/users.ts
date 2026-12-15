import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  PERMISSIONS,
  createUserSchema,
  listUsersQuerySchema,
  setUserPasswordSchema,
  updateUserSchema,
  userListResponseSchema,
  userSchema,
} from "@molas/shared";
import { access } from "../plugins/access-control";
import type { FastifyRequest } from "fastify";
import { ROLES } from "@molas/shared";
import { createUser, deleteUser, getUser, listUsers, setUserPassword, updateUser } from "../modules/users/service";

const idParams = z.object({ id: z.string().min(1) });
// Regra do usuário: usuários só para o grupo Administrador (além da permissão).
/** Gestão de usuários: só o grupo Administrador (adminOnly) e com a permissão da ação. */
const can = {
  ver: { access: access.admin(PERMISSIONS.USUARIOS_VER) },
  criar: { access: access.admin(PERMISSIONS.USUARIOS_CRIAR) },
  editar: { access: access.admin(PERMISSIONS.USUARIOS_EDITAR) },
  excluir: { access: access.admin(PERMISSIONS.USUARIOS_EXCLUIR) },
};

/** Ator da requisição (guard já carregou sessão e acesso). */
const actorOf = (request: FastifyRequest) => ({
  id: request.authContext!.user.id,
  isAdmin: request.access?.role?.key === ROLES.ADMIN,
});

export const userRoutes: FastifyPluginAsyncZod = async (app) => {
  const deps = { prisma: app.prisma, auth: app.auth };

  app.get(
    "/api/users",
    { config: can.ver, schema: { querystring: listUsersQuerySchema, response: { 200: userListResponseSchema } } },
    async (request) => listUsers(app.prisma, request.query),
  );

  app.get(
    "/api/users/:id",
    { config: can.ver, schema: { params: idParams, response: { 200: userSchema } } },
    async (request) => getUser(app.prisma, request.params.id),
  );

  app.post(
    "/api/users",
    { config: can.criar, schema: { body: createUserSchema, response: { 201: userSchema } } },
    async (request, reply) => reply.status(201).send(await createUser(deps, actorOf(request), request.body)),
  );

  app.patch(
    "/api/users/:id",
    { config: can.editar, schema: { params: idParams, body: updateUserSchema, response: { 200: userSchema } } },
    async (request) => updateUser(deps, actorOf(request), request.params.id, request.body),
  );

  app.patch(
    "/api/users/:id/password",
    { config: can.editar, schema: { params: idParams, body: setUserPasswordSchema } },
    async (request, reply) => {
      await setUserPassword(deps, actorOf(request), request.params.id, request.body.password);
      return reply.status(204).send();
    },
  );

  app.delete(
    "/api/users/:id",
    { config: can.excluir, schema: { params: idParams } },
    async (request, reply) => {
      await deleteUser(deps, actorOf(request), request.params.id);
      return reply.status(204).send();
    },
  );
};
