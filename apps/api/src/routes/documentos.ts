import multipart from "@fastify/multipart";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  ATTACHMENT_MAX_BYTES,
  PERMISSIONS,
  attachmentDownloadQuerySchema,
  createDocTipoSchema,
  docTipoListResponseSchema,
  docTipoSchema,
  documentoCreatedResponseSchema,
  documentoListResponseSchema,
  documentoSchema,
  listDocumentosQuerySchema,
  updateDocTipoSchema,
  updateDocumentoSchema,
  type DocEscopo,
  type PermissionKey,
} from "@molas/shared";
import { access } from "../plugins/access-control";
import { contentDisposition, requireStorage } from "../lib/uploads";
import {
  DOCUMENTOS_MAX_POR_ENVIO,
  createDocTipo,
  deleteDocTipo,
  deleteDocumento,
  getDocumentoFile,
  listDocTipos,
  listDocumentos,
  updateDocTipo,
  updateDocumento,
  uploadDocumentos,
} from "../modules/documentos/service";

const ownerParams = z.object({ id: z.string().min(1) });
const docParams = z.object({ id: z.string().min(1), docId: z.string().min(1) });
const tipoParams = z.object({ tipoId: z.string().min(1) });

interface Scope {
  escopo: DocEscopo;
  /** Segmento da URL: /api/<segmento>/... */
  segment: string;
  perms: { ver: PermissionKey; editar: PermissionKey; excluir: PermissionKey };
}

const SCOPES: Scope[] = [
  {
    escopo: "COLABORADOR",
    segment: "colaboradores",
    perms: { ver: PERMISSIONS.COLABORADORES_VER, editar: PERMISSIONS.COLABORADORES_EDITAR, excluir: PERMISSIONS.COLABORADORES_EXCLUIR },
  },
  {
    escopo: "CLIENTE",
    segment: "clientes",
    perms: { ver: PERMISSIONS.CLIENTES_VER, editar: PERMISSIONS.CLIENTES_EDITAR, excluir: PERMISSIONS.CLIENTES_EXCLUIR },
  },
];

/**
 * Tipos de documento e documentos (arquivos no storage) de colaboradores e clientes.
 * Permissões do módulo dono: ver lê/baixa; editar envia/edita e cria/renomeia tipo; excluir apaga documento/tipo.
 * Plugin encapsulado: o parser multipart só existe nestas rotas.
 */
export const documentoRoutes: FastifyPluginAsyncZod = async (app) => {
  await app.register(multipart, {
    limits: { fileSize: ATTACHMENT_MAX_BYTES, files: DOCUMENTOS_MAX_POR_ENVIO + 1, fields: 20, parts: 40 },
  });

  for (const { escopo, segment, perms } of SCOPES) {
    const can = {
      ver: { access: access.any(perms.ver) },
      editar: { access: access.any(perms.editar) },
      excluir: { access: access.any(perms.excluir) },
    };
    const base = `/api/${segment}`;

    // ---------- tipos ----------
    app.get(
      `${base}/doc-tipos`,
      { config: can.ver, schema: { response: { 200: docTipoListResponseSchema } } },
      async () => listDocTipos(app.prisma, escopo),
    );
    app.post(
      `${base}/doc-tipos`,
      { config: can.editar, schema: { body: createDocTipoSchema, response: { 201: docTipoSchema } } },
      async (request, reply) => reply.status(201).send(await createDocTipo(app.prisma, escopo, request.body.nome)),
    );
    app.patch(
      `${base}/doc-tipos/:tipoId`,
      { config: can.editar, schema: { params: tipoParams, body: updateDocTipoSchema, response: { 200: docTipoSchema } } },
      async (request) => updateDocTipo(app.prisma, escopo, request.params.tipoId, request.body.nome),
    );
    app.delete(`${base}/doc-tipos/:tipoId`, { config: can.excluir, schema: { params: tipoParams } }, async (request, reply) => {
      await deleteDocTipo(app.prisma, escopo, request.params.tipoId);
      return reply.status(204).send();
    });

    // ---------- documentos ----------
    app.get(
      `${base}/:id/documentos`,
      { config: can.ver, schema: { params: ownerParams, querystring: listDocumentosQuerySchema, response: { 200: documentoListResponseSchema } } },
      async (request) => listDocumentos(app.prisma, escopo, request.params.id, request.query),
    );
    app.post(
      `${base}/:id/documentos`,
      { config: can.editar, schema: { params: ownerParams, response: { 201: documentoCreatedResponseSchema } } },
      async (request, reply) => {
        const storage = requireStorage(app.storage);
        const data = await uploadDocumentos(request, app.prisma, storage, escopo, request.params.id, request.authContext!.user.id);
        return reply.status(201).send({ data });
      },
    );
    app.patch(
      `${base}/:id/documentos/:docId`,
      { config: can.editar, schema: { params: docParams, body: updateDocumentoSchema, response: { 200: documentoSchema } } },
      async (request) => updateDocumento(app.prisma, escopo, request.params.id, request.params.docId, request.body),
    );
    app.get(
      `${base}/:id/documentos/:docId/download`,
      { config: can.ver, schema: { params: docParams, querystring: attachmentDownloadQuerySchema } },
      async (request, reply) => {
        const storage = requireStorage(app.storage);
        const file = await getDocumentoFile(app.prisma, storage, escopo, request.params.id, request.params.docId);
        const disposition = request.query.inline && file.inlineAllowed ? "inline" : "attachment";
        reply
          .type(file.doc.mimeType)
          .header("content-disposition", contentDisposition(disposition, file.doc.fileName))
          .header("cache-control", "private, no-store")
          .header("x-content-type-options", "nosniff");
        if (file.contentLength !== undefined) reply.header("content-length", file.contentLength);
        return reply.send(file.body);
      },
    );
    app.delete(`${base}/:id/documentos/:docId`, { config: can.excluir, schema: { params: docParams } }, async (request, reply) => {
      await deleteDocumento(app.prisma, app.storage, request.log, escopo, request.params.id, request.params.docId);
      return reply.status(204).send();
    });
  }
};
