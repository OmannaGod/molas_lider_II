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

export const optionalEmail = () =>
  z.preprocess(blankToNull, z.string().trim().toLowerCase().max(150).pipe(z.email("E-mail inválido")).nullable());

export const phoneDigits = () =>
  optionalDigits((d) => d.length === 10 || d.length === 11, "Telefone deve ter 10 ou 11 dígitos com DDD");

export const cepDigits = () => optionalDigits((d) => d.length === 8, "CEP deve ter 8 dígitos");

/** Booleano vindo de querystring ("true"/"false"). */
export const queryBoolean = () =>
  z.enum(["true", "false"], { error: "Use true ou false" }).transform((v) => v === "true");
