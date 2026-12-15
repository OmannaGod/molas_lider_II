import type { FastifyError, FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { hasZodFastifySchemaValidationErrors } from "fastify-type-provider-zod";
import { ERROR_CODES } from "@molas/shared";
import { AppError } from "../lib/errors";

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

const STATUS_CODES: Record<number, string> = {
  400: "BAD_REQUEST",
  401: ERROR_CODES.UNAUTHORIZED,
  403: ERROR_CODES.FORBIDDEN,
  404: ERROR_CODES.NOT_FOUND,
  405: "METHOD_NOT_ALLOWED",
  409: ERROR_CODES.CONFLICT,
  413: "PAYLOAD_TOO_LARGE",
  415: "UNSUPPORTED_MEDIA_TYPE",
  429: ERROR_CODES.RATE_LIMITED,
};

const body = (code: string, message: string, details?: unknown): ErrorBody => ({
  error: details === undefined ? { code, message } : { code, message, details },
});

const pathOf = (instancePath: string) => instancePath.replace(/^\//, "").replaceAll("/", ".");

function toResponse(error: unknown): { status: number; payload: ErrorBody } {
  if (error instanceof AppError) {
    return { status: error.statusCode, payload: body(error.code, error.message, error.details) };
  }

  if (hasZodFastifySchemaValidationErrors(error)) {
    const details = error.validation.map((v) => ({ path: pathOf(v.instancePath), message: v.message }));
    return { status: 400, payload: body(ERROR_CODES.VALIDATION_ERROR, "Dados inválidos", details) };
  }

  if (error instanceof ZodError) {
    const details = error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    return { status: 400, payload: body(ERROR_CODES.VALIDATION_ERROR, "Dados inválidos", details) };
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return {
        status: 409,
        payload: body(ERROR_CODES.CONFLICT, "Registro já existe", { target: error.meta?.target }),
      };
    }
    if (error.code === "P2025") {
      return { status: 404, payload: body(ERROR_CODES.NOT_FOUND, "Registro não encontrado") };
    }
  }

  const status = (error as FastifyError | undefined)?.statusCode;
  if (typeof status === "number" && status >= 400 && status < 500) {
    const message = (error as Error).message || "Requisição inválida";
    return { status, payload: body(STATUS_CODES[status] ?? "BAD_REQUEST", message) };
  }

  return { status: 500, payload: body(ERROR_CODES.INTERNAL_ERROR, "Erro interno do servidor") };
}

/** Handler central de erros e 404. Registrar no app raiz (sem encapsulamento). */
export function registerErrorHandling(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    const { status, payload } = toResponse(error);
    if (status >= 500) request.log.error({ err: error }, "erro não tratado");
    if (error instanceof AppError && error.headers) reply.headers(error.headers);
    if (status < 500) request.log.info({ statusCode: status, code: payload.error.code }, payload.error.message);
    return reply.status(status).send(payload);
  });

  app.setNotFoundHandler((request, reply) => {
    return reply
      .status(404)
      .send(body(ERROR_CODES.NOT_FOUND, `Rota ${request.method} ${request.url.split("?")[0]} não encontrada`));
  });
}
