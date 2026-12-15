-- Ordenação alfabética pt-BR (sem diferenciar maiúsculas; acentos na ordem certa). A imagem alpine do postgres
-- usa musl, onde en_US.utf8 ordena como "C" (maiúsculas antes). O Prisma não modela collation: manter nas
-- próximas migrations geradas por migrate diff (ele não detecta nem remove esta mudança).
ALTER TABLE "cliente" ALTER COLUMN "nome" TYPE VARCHAR(150) COLLATE "pt-BR-x-icu";
ALTER TABLE "veiculo" ALTER COLUMN "modelo" TYPE VARCHAR(60) COLLATE "pt-BR-x-icu";
ALTER TABLE "user" ALTER COLUMN "name" TYPE TEXT COLLATE "pt-BR-x-icu";
ALTER TABLE "role" ALTER COLUMN "name" TYPE TEXT COLLATE "pt-BR-x-icu";
