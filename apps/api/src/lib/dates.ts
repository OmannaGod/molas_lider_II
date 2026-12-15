/** Datas sem hora (@db.Date) <-> "YYYY-MM-DD". */
export const fromIsoDate = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
export const toIsoDate = (d: Date): string => d.toISOString().slice(0, 10);

/** Intervalo [início, fim) de um ano ou de um mês do ano, em datas UTC (comparar com colunas @db.Date). */
export function periodRange(ano?: number, mes?: number): { gte: Date; lt: Date } | undefined {
  if (ano === undefined) return undefined;
  if (mes === undefined) return { gte: new Date(Date.UTC(ano, 0, 1)), lt: new Date(Date.UTC(ano + 1, 0, 1)) };
  return { gte: new Date(Date.UTC(ano, mes - 1, 1)), lt: new Date(Date.UTC(ano, mes, 1)) };
}
