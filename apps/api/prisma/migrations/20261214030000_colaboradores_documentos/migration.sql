-- CreateEnum
CREATE TYPE "DocEscopo" AS ENUM ('COLABORADOR', 'CLIENTE');

-- CreateTable
CREATE TABLE "colaborador" (
    "id" TEXT NOT NULL,
    "nomeCompleto" VARCHAR(150) NOT NULL,
    "cpf" VARCHAR(11),
    "rg" VARCHAR(20),
    "celular" VARCHAR(11),
    "email" VARCHAR(150),
    "cep" CHAR(8),
    "rua" VARCHAR(150),
    "numero" VARCHAR(20),
    "bairro" VARCHAR(100),
    "dataNascimento" DATE,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "colaborador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doc_tipo" (
    "id" TEXT NOT NULL,
    "escopo" "DocEscopo" NOT NULL,
    "nome" VARCHAR(80) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "doc_tipo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documento" (
    "id" TEXT NOT NULL,
    "escopo" "DocEscopo" NOT NULL,
    "colaboradorId" TEXT,
    "clienteId" TEXT,
    "tipoId" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "observacao" VARCHAR(500),
    "fileName" VARCHAR(255) NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" VARCHAR(100) NOT NULL,
    "size" INTEGER NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "documento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "colaborador_ativo_nomeCompleto_idx" ON "colaborador"("ativo", "nomeCompleto");

-- CreateIndex
CREATE INDEX "colaborador_nome_trgm_idx" ON "colaborador" USING GIN ("nomeCompleto" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "colaborador_cpf_trgm_idx" ON "colaborador" USING GIN ("cpf" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "colaborador_celular_trgm_idx" ON "colaborador" USING GIN ("celular" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "doc_tipo_escopo_nome_key" ON "doc_tipo"("escopo", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "documento_storageKey_key" ON "documento"("storageKey");

-- CreateIndex
CREATE INDEX "documento_colaboradorId_data_idx" ON "documento"("colaboradorId", "data" DESC);

-- CreateIndex
CREATE INDEX "documento_clienteId_data_idx" ON "documento"("clienteId", "data" DESC);

-- CreateIndex
CREATE INDEX "documento_tipoId_idx" ON "documento"("tipoId");

-- AddForeignKey
ALTER TABLE "documento" ADD CONSTRAINT "documento_colaboradorId_fkey" FOREIGN KEY ("colaboradorId") REFERENCES "colaborador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento" ADD CONSTRAINT "documento_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento" ADD CONSTRAINT "documento_tipoId_fkey" FOREIGN KEY ("tipoId") REFERENCES "doc_tipo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento" ADD CONSTRAINT "documento_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Dono do documento conforme o escopo (exatamente um).
ALTER TABLE "documento" ADD CONSTRAINT "documento_dono_check" CHECK (
  ("escopo" = 'COLABORADOR' AND "colaboradorId" IS NOT NULL AND "clienteId" IS NULL)
  OR ("escopo" = 'CLIENTE' AND "clienteId" IS NOT NULL AND "colaboradorId" IS NULL)
);

-- Ordenação alfabética pt-BR (ver 20261214020000_collation_ptbr).
ALTER TABLE "colaborador" ALTER COLUMN "nomeCompleto" TYPE VARCHAR(150) COLLATE "pt-BR-x-icu";
ALTER TABLE "doc_tipo" ALTER COLUMN "nome" TYPE VARCHAR(80) COLLATE "pt-BR-x-icu";
