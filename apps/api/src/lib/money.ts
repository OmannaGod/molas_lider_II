import { Prisma } from "@prisma/client";

/** Decimal do Prisma -> number (R$ com 2 casas / quantidade com 3 cabem com folga no double). */
export const num = (d: Prisma.Decimal | null | undefined): number => (d == null ? 0 : d.toNumber());
export const numOrNull = (d: Prisma.Decimal | null | undefined): number | null => (d == null ? null : d.toNumber());

/** quantidade × valor unitário, arredondado em centavos (meio para cima). */
export const itemTotal = (quantidade: number, valorUnitario: number): Prisma.Decimal =>
  new Prisma.Decimal(quantidade).mul(valorUnitario).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
