-- Índices das listagens: igualdade de documento (lookup de CNPJ), colaboradores por nome, OS do cliente por número
-- desc (substitui o índice simples de clienteId, que vira prefixo) e trigram em nf/nfs para o filtro contém das cobranças.

-- DropIndex
DROP INDEX "ordem_servico_clienteId_idx";

-- CreateIndex
CREATE INDEX "cliente_documento_idx" ON "cliente"("documento");

-- CreateIndex
CREATE INDEX "colaborador_nomeCompleto_idx" ON "colaborador"("nomeCompleto");

-- CreateIndex
CREATE INDEX "ordem_servico_clienteId_numero_idx" ON "ordem_servico"("clienteId", "numero" DESC);

-- CreateIndex
CREATE INDEX "ordem_servico_nf_trgm_idx" ON "ordem_servico" USING GIN ("nf" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "ordem_servico_nfs_trgm_idx" ON "ordem_servico" USING GIN ("nfs" gin_trgm_ops);

