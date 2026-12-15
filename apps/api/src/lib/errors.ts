import { ERROR_CODES, type ErrorCode } from "@molas/shared";

/** Erro de domínio: vira resposta { error: { code, message, details? } } com o status dado. */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
    /** Cabeçalhos extras da resposta (ex.: Retry-After). */
    public readonly headers?: Record<string, string>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const unauthorized = (message = "Não autenticado") =>
  new AppError(401, ERROR_CODES.UNAUTHORIZED, message);

export const forbidden = (message = "Sem permissão para esta ação") =>
  new AppError(403, ERROR_CODES.FORBIDDEN, message);
