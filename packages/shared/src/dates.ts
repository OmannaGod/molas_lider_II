import { z } from "zod";

export const TIME_ZONE = "America/Sao_Paulo";

/** Data de hoje (YYYY-MM-DD) no fuso de São Paulo. */
export function todaySP(now: Date = new Date()): string {
  // en-CA formata como YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

const isRealDate = (v: string) => {
  const [y, m, d] = v.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m! - 1 && dt.getUTCDate() === d;
};

/** Data sem hora (YYYY-MM-DD), conferindo se o dia existe. */
export const isoDateSchema = z
  .string({ error: "Informe a data" })
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data deve estar no formato AAAA-MM-DD")
  .refine(isRealDate, "Data inválida");

/** Filtro de período por ano e mês (mês exige ano). */
export const anoMesQuerySchema = z
  .object({
    ano: z.coerce.number().int().min(2000, "Ano inválido").max(2100, "Ano inválido").optional(),
    mes: z.coerce.number().int().min(1, "Mês deve ser de 1 a 12").max(12, "Mês deve ser de 1 a 12").optional(),
  });
