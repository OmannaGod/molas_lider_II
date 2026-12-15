import { Prisma, type PrismaClient } from "@prisma/client";

/** Parte NNNN do código: número com 4 dígitos à esquerda (sem truncar acima de 9999). */
const nnnn = Prisma.sql`CASE WHEN o."numero" < 10000 THEN lpad(o."numero"::text, 4, '0') ELSE o."numero"::text END`;
/** Código AAAA-NNNN em SQL (igual a `osCodigo` do shared). */
const codigo = Prisma.sql`(to_char(o."data", 'YYYY') || '-' || ${nnnn})`;

/** Trecho aceito na busca por número/código: só dígitos e hífen. */
export const isTrechoOs = (v: string) => /^[\d-]+$/.test(v);

/**
 * Números das OS cujo número ou código contém `trecho` (como o 'contém' do postomolas).
 * Só dígitos: casa o número puro ou com 4 dígitos (`5`, `0005`); com hífen: casa o código (`2026-0005`).
 * `trecho` precisa passar em `isTrechoOs` (sem curingas de LIKE).
 */
export async function numerosOsPorTrecho(
  prisma: PrismaClient,
  trecho: string,
  where: { clienteId?: string; tipo?: "SERVICO" | "ORCAMENTO" } = {},
): Promise<number[]> {
  if (!isTrechoOs(trecho)) return [];
  const like = `%${trecho}%`;
  const match = trecho.includes("-")
    ? Prisma.sql`${codigo} LIKE ${like}`
    : Prisma.sql`(o."numero"::text LIKE ${like} OR ${nnnn} LIKE ${like})`;
  const conds = [match];
  if (where.clienteId) conds.push(Prisma.sql`o."clienteId" = ${where.clienteId}`);
  if (where.tipo) conds.push(Prisma.sql`o."tipo" = ${where.tipo}::"TipoOs"`);
  const rows = await prisma.$queryRaw<{ numero: number }[]>(
    Prisma.sql`SELECT o."numero" FROM "ordem_servico" o WHERE ${Prisma.join(conds, " AND ")}`,
  );
  return rows.map((r) => r.numero);
}
