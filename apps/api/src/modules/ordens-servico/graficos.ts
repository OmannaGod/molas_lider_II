import { Prisma, type PrismaClient } from "@prisma/client";
import type { OsGraficoMensal } from "@molas/shared";

interface Row {
  mes: number;
  total_os: number;
  servicos: Prisma.Decimal | null;
  materiais: Prisma.Decimal | null;
  desconto: Prisma.Decimal | null;
  solda: Prisma.Decimal | null;
}

const n = (d: Prisma.Decimal | null) => (d ? d.toNumber() : 0);
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Totais por mês do ano (só OS de serviço, pela data da OS). Sempre 12 meses. */
export async function graficoMensal(prisma: PrismaClient, ano: number): Promise<OsGraficoMensal> {
  const rows = await prisma.$queryRaw<Row[]>(Prisma.sql`
    SELECT EXTRACT(MONTH FROM "data")::int AS mes,
           COUNT(*)::int AS total_os,
           SUM("totalServicos") AS servicos,
           SUM("totalMateriais") AS materiais,
           SUM("descontoValor") AS desconto,
           SUM("totalSolda") AS solda
      FROM "ordem_servico"
     WHERE "tipo" = 'SERVICO'
       AND "data" >= ${new Date(Date.UTC(ano, 0, 1))}::date
       AND "data" <  ${new Date(Date.UTC(ano + 1, 0, 1))}::date
     GROUP BY 1`);
  const byMes = new Map(rows.map((r) => [r.mes, r]));
  return {
    data: Array.from({ length: 12 }, (_, i) => {
      const r = byMes.get(i + 1);
      const totalServicos = n(r?.servicos ?? null);
      const totalMateriais = n(r?.materiais ?? null);
      const desconto = n(r?.desconto ?? null);
      const totalGeral = r2(totalServicos + totalMateriais);
      return {
        mes: i + 1,
        totalOs: r?.total_os ?? 0,
        totalServicos,
        totalMateriais,
        totalGeral,
        desconto,
        totalComDesconto: r2(totalGeral - desconto),
        totalSolda: n(r?.solda ?? null),
      };
    }),
  };
}
