-- CreateEnum
CREATE TYPE "TipoOs" AS ENUM ('SERVICO', 'ORCAMENTO');

-- CreateEnum
CREATE TYPE "TipoDesconto" AS ENUM ('PERCENTUAL', 'VALOR');

-- CreateEnum
CREATE TYPE "TipoPagamento" AS ENUM ('PIX', 'BOLETO', 'DEBITO', 'CREDITO', 'DINHEIRO');

-- CreateEnum
CREATE TYPE "StatusPagamento" AS ENUM ('PENDENTE', 'PAGO');

-- CreateEnum
CREATE TYPE "StatusPendencia" AS ENUM ('PENDENTE', 'REALIZADO');

-- AlterTable
ALTER TABLE "documento" ADD COLUMN     "osNumero" INTEGER;

-- CreateTable
CREATE TABLE "ordem_servico" (
    "numero" SERIAL NOT NULL,
    "tipo" "TipoOs" NOT NULL DEFAULT 'SERVICO',
    "data" DATE NOT NULL,
    "clienteId" TEXT NOT NULL,
    "veiculoId" TEXT,
    "modelo" VARCHAR(60),
    "placa" VARCHAR(7),
    "nf" VARCHAR(30),
    "nfs" VARCHAR(30),
    "vencimento" DATE,
    "descontoTipo" "TipoDesconto",
    "descontoValor" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalServicos" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalMateriais" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalSolda" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ordem_servico_pkey" PRIMARY KEY ("numero")
);

-- CreateTable
CREATE TABLE "os_funcionario" (
    "osNumero" INTEGER NOT NULL,
    "colaboradorId" TEXT NOT NULL,

    CONSTRAINT "os_funcionario_pkey" PRIMARY KEY ("osNumero","colaboradorId")
);

-- CreateTable
CREATE TABLE "os_servico" (
    "id" TEXT NOT NULL,
    "osNumero" INTEGER NOT NULL,
    "quantidade" DECIMAL(10,3) NOT NULL,
    "descricao" VARCHAR(500) NOT NULL,
    "valorUnitario" DECIMAL(12,2) NOT NULL,
    "valorTotal" DECIMAL(12,2) NOT NULL,
    "solda" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "os_servico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "os_material" (
    "id" TEXT NOT NULL,
    "osNumero" INTEGER NOT NULL,
    "quantidade" DECIMAL(10,3) NOT NULL,
    "descricao" VARCHAR(500) NOT NULL,
    "valorUnitario" DECIMAL(12,2) NOT NULL,
    "valorTotal" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "os_material_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "os_pagamento" (
    "id" TEXT NOT NULL,
    "osNumero" INTEGER NOT NULL,
    "tipo" "TipoPagamento" NOT NULL,
    "aVista" BOOLEAN NOT NULL DEFAULT false,
    "parcelaNumero" SMALLINT NOT NULL DEFAULT 1,
    "parcelaTotal" SMALLINT NOT NULL DEFAULT 1,
    "vencimento" DATE,
    "taxaPercentual" DECIMAL(5,2),
    "valor" DECIMAL(12,2) NOT NULL,
    "valorLiquido" DECIMAL(12,2) NOT NULL,
    "status" "StatusPagamento" NOT NULL DEFAULT 'PENDENTE',
    "pagoEm" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "os_pagamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "os_pendencia" (
    "id" TEXT NOT NULL,
    "osNumero" INTEGER NOT NULL,
    "descricao" VARCHAR(500) NOT NULL,
    "dataRetorno" DATE NOT NULL,
    "status" "StatusPendencia" NOT NULL DEFAULT 'PENDENTE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "os_pendencia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ordem_servico_tipo_data_numero_idx" ON "ordem_servico"("tipo", "data" DESC, "numero" DESC);

-- CreateIndex
CREATE INDEX "ordem_servico_clienteId_idx" ON "ordem_servico"("clienteId");

-- CreateIndex
CREATE INDEX "ordem_servico_veiculoId_idx" ON "ordem_servico"("veiculoId");

-- CreateIndex
CREATE INDEX "ordem_servico_placa_trgm_idx" ON "ordem_servico" USING GIN ("placa" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "os_funcionario_colaboradorId_idx" ON "os_funcionario"("colaboradorId");

-- CreateIndex
CREATE INDEX "os_servico_osNumero_idx" ON "os_servico"("osNumero");

-- CreateIndex
CREATE INDEX "os_material_osNumero_idx" ON "os_material"("osNumero");

-- CreateIndex
CREATE INDEX "os_pagamento_osNumero_idx" ON "os_pagamento"("osNumero");

-- CreateIndex
CREATE INDEX "os_pagamento_tipo_aVista_vencimento_idx" ON "os_pagamento"("tipo", "aVista", "vencimento");

-- CreateIndex
CREATE INDEX "os_pendencia_osNumero_idx" ON "os_pendencia"("osNumero");

-- CreateIndex
CREATE INDEX "documento_osNumero_idx" ON "documento"("osNumero");

-- AddForeignKey
ALTER TABLE "documento" ADD CONSTRAINT "documento_osNumero_fkey" FOREIGN KEY ("osNumero") REFERENCES "ordem_servico"("numero") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ordem_servico" ADD CONSTRAINT "ordem_servico_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ordem_servico" ADD CONSTRAINT "ordem_servico_veiculoId_fkey" FOREIGN KEY ("veiculoId") REFERENCES "veiculo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os_funcionario" ADD CONSTRAINT "os_funcionario_osNumero_fkey" FOREIGN KEY ("osNumero") REFERENCES "ordem_servico"("numero") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os_funcionario" ADD CONSTRAINT "os_funcionario_colaboradorId_fkey" FOREIGN KEY ("colaboradorId") REFERENCES "colaborador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os_servico" ADD CONSTRAINT "os_servico_osNumero_fkey" FOREIGN KEY ("osNumero") REFERENCES "ordem_servico"("numero") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os_material" ADD CONSTRAINT "os_material_osNumero_fkey" FOREIGN KEY ("osNumero") REFERENCES "ordem_servico"("numero") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os_pagamento" ADD CONSTRAINT "os_pagamento_osNumero_fkey" FOREIGN KEY ("osNumero") REFERENCES "ordem_servico"("numero") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "os_pendencia" ADD CONSTRAINT "os_pendencia_osNumero_fkey" FOREIGN KEY ("osNumero") REFERENCES "ordem_servico"("numero") ON DELETE CASCADE ON UPDATE CASCADE;


-- Sanidade (a API já valida).
ALTER TABLE "os_servico" ADD CONSTRAINT "os_servico_valores_check" CHECK ("quantidade" > 0 AND "valorUnitario" > 0);
ALTER TABLE "os_material" ADD CONSTRAINT "os_material_valores_check" CHECK ("quantidade" > 0 AND "valorUnitario" > 0);
ALTER TABLE "os_pagamento" ADD CONSTRAINT "os_pagamento_valores_check" CHECK ("valor" > 0 AND "parcelaNumero" BETWEEN 1 AND "parcelaTotal");
ALTER TABLE "ordem_servico" ADD CONSTRAINT "ordem_servico_desconto_check" CHECK ("descontoValor" >= 0);
