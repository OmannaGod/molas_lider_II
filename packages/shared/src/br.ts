import { z } from "zod";

// ---------- Documentos / endereço (Brasil) ----------

export const onlyDigits = (value: string): string => value.replace(/\D/g, "");

/** CNPJ com 14 dígitos e dígitos verificadores válidos (aceita máscara). */
export function isValidCnpj(value: string): boolean {
  const d = onlyDigits(value);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const dv = (len: number) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((acc, w, i) => acc + Number(d[i]) * w, 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
}

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;
export type Uf = (typeof UFS)[number];

/** CNPJ na entrada: com ou sem máscara; sai só dígitos. */
export const cnpjSchema = z
  .string({ error: "CNPJ inválido" })
  .transform(onlyDigits)
  .refine((v) => v.length === 14, "CNPJ deve ter 14 dígitos")
  .refine(isValidCnpj, "CNPJ inválido (dígitos verificadores não conferem)");

export const cepSchema = z
  .string({ error: "CEP inválido" })
  .transform(onlyDigits)
  .refine((v) => v.length === 8, "CEP deve ter 8 dígitos");
