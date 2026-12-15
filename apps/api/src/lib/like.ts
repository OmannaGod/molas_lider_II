/** Escapa curingas do LIKE (`%`, `_`, `\`): o `contains` do Prisma não escapa (busca por "%" casaria tudo). */
export const escapeLike = (value: string): string => value.replace(/[\\%_]/g, (c) => `\\${c}`);
