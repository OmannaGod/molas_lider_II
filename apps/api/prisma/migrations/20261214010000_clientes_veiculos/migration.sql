-- CreateEnum
CREATE TYPE "TipoCliente" AS ENUM ('FISICA', 'JURIDICA');

-- CreateEnum
CREATE TYPE "RegimeTributario" AS ENUM ('SIMPLES', 'PRESUMIDO', 'REAL');

-- CreateTable
CREATE TABLE "cliente" (
    "id" TEXT NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "tipo" "TipoCliente" NOT NULL DEFAULT 'JURIDICA',
    "razaoSocial" VARCHAR(150),
    "documento" VARCHAR(14),
    "inscricaoEstadual" VARCHAR(30),
    "inscricaoMunicipal" VARCHAR(30),
    "telefone" VARCHAR(11),
    "email" VARCHAR(150),
    "cep" CHAR(8),
    "rua" VARCHAR(150),
    "numero" VARCHAR(20),
    "complemento" VARCHAR(100),
    "bairro" VARCHAR(100),
    "cidade" VARCHAR(100),
    "uf" CHAR(2),
    "codigoMunicipioIbge" CHAR(7),
    "regimeTributario" "RegimeTributario",
    "simplesNacional" BOOLEAN NOT NULL DEFAULT false,
    "retemIss" BOOLEAN NOT NULL DEFAULT false,
    "consumidorFinal" BOOLEAN NOT NULL DEFAULT false,
    "indicadorIe" SMALLINT NOT NULL DEFAULT 9,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "veiculo" (
    "id" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "modelo" VARCHAR(60) NOT NULL,
    "placa" VARCHAR(7) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "veiculo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cliente_nome_idx" ON "cliente"("nome");

-- CreateIndex
CREATE INDEX "cliente_tipo_nome_idx" ON "cliente"("tipo", "nome");

-- CreateIndex
CREATE INDEX "cliente_nome_trgm_idx" ON "cliente" USING GIN ("nome" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "cliente_razao_social_trgm_idx" ON "cliente" USING GIN ("razaoSocial" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "cliente_documento_trgm_idx" ON "cliente" USING GIN ("documento" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "cliente_cidade_trgm_idx" ON "cliente" USING GIN ("cidade" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "veiculo_placa_key" ON "veiculo"("placa");

-- CreateIndex
CREATE INDEX "veiculo_clienteId_modelo_idx" ON "veiculo"("clienteId", "modelo");

-- CreateIndex
CREATE INDEX "veiculo_placa_trgm_idx" ON "veiculo" USING GIN ("placa" gin_trgm_ops);

-- AddForeignKey
ALTER TABLE "veiculo" ADD CONSTRAINT "veiculo_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "cliente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

