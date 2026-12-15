import { z } from "zod";
import { onlyDigits } from "./br";

/** Helpers de campos de cadastro: vazio ("") vira null; dígitos gravados sem máscara. */

export const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

/** Texto opcional (trim, máx.), vazio → null. */
export const optionalText = (max: number) =>
  z.preprocess(blankToNull, z.string().trim().max(max, `Máximo de ${max} caracteres`).nullable());

/** Só dígitos (aceita máscara na entrada); vazio → null. */
export const optionalDigits = (check: (d: string) => boolean, message: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? onlyDigits(v) || null : v),
    z.string().refine(check, message).nullable(),
  );

/** RG sem máscara: tira ponto, traço e espaços, letras maiúsculas (ex.: "12.345.678-x" → "12345678X"). */
export const normalizeRg = (value: string): string => value.replace(/[.\-\s]/g, "").toUpperCase();

/** RG opcional, gravado normalizado (`normalizeRg`, máx. 20); vazio → null. Aceita RG de outros estados. */
export const optionalRg = () =>
  z.preprocess(
    (v) => (typeof v === "string" ? normalizeRg(v) || null : v),
    z.string().max(20, "Máximo de 20 caracteres").nullable(),
  );

export const optionalEmail = () =>
  z.preprocess(blankToNull, z.string().trim().toLowerCase().max(150).pipe(z.email("E-mail inválido")).nullable());

export const phoneDigits = () =>
  optionalDigits((d) => d.length === 10 || d.length === 11, "Telefone deve ter 10 ou 11 dígitos com DDD");

export const cepDigits = () => optionalDigits((d) => d.length === 8, "CEP deve ter 8 dígitos");

/** Booleano vindo de querystring ("true"/"false"). */
export const queryBoolean = () =>
  z.enum(["true", "false"], { error: "Use true ou false" }).transform((v) => v === "true");
