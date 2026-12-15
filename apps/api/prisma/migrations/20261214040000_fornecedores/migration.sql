-- CreateTable
CREATE TABLE "fornecedor" (
    "id" TEXT NOT NULL,
    "razaoSocial" VARCHAR(150) NOT NULL,
    "nomeFantasia" VARCHAR(150),
    "cnpj" VARCHAR(14),
    "telefone" VARCHAR(11),
    "email" VARCHAR(150),
    "responsavel" VARCHAR(100),
    "cep" CHAR(8),
    "rua" VARCHAR(150),
    "numero" VARCHAR(20),
    "bairro" VARCHAR(100),
    "cidade" VARCHAR(100),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fornecedor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fornecedor_cnpj_key" ON "fornecedor"("cnpj");

-- CreateIndex
CREATE INDEX "fornecedor_razaoSocial_idx" ON "fornecedor"("razaoSocial");

-- CreateIndex
CREATE INDEX "fornecedor_razao_social_trgm_idx" ON "fornecedor" USING GIN ("razaoSocial" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "fornecedor_nome_fantasia_trgm_idx" ON "fornecedor" USING GIN ("nomeFantasia" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "fornecedor_cnpj_trgm_idx" ON "fornecedor" USING GIN ("cnpj" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "fornecedor_cidade_trgm_idx" ON "fornecedor" USING GIN ("cidade" gin_trgm_ops);


-- Ordenação alfabética pt-BR (ver 20261214020000_collation_ptbr).
ALTER TABLE "fornecedor" ALTER COLUMN "razaoSocial" TYPE VARCHAR(150) COLLATE "pt-BR-x-icu";
