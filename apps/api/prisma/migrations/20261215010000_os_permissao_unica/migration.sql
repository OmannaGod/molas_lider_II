-- OS como no postomolas: quem acessa a tela (ordens_servico.ver) cria, edita, lança itens/desconto/pagamentos/pendências,
-- converte orçamento e imprime. ordens_servico.criar/editar saem do catálogo; quem tinha uma delas ganha ordens_servico.ver.
-- Só ordens_servico.excluir continua separada.

INSERT INTO "permission" ("id", "key", "description")
SELECT 'perm_' || md5(random()::text || clock_timestamp()::text), 'ordens_servico.ver', 'Acessar ordens de serviço e orçamentos'
WHERE EXISTS (SELECT 1 FROM "permission" WHERE "key" IN ('ordens_servico.criar', 'ordens_servico.editar'))
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permission" ("roleId", "permissionId")
SELECT DISTINCT rp."roleId", v."id"
FROM "role_permission" rp
JOIN "permission" p ON p."id" = rp."permissionId" AND p."key" IN ('ordens_servico.criar', 'ordens_servico.editar')
CROSS JOIN (SELECT "id" FROM "permission" WHERE "key" = 'ordens_servico.ver') v
ON CONFLICT DO NOTHING;

-- role_permission das chaves removidas sai junto (ON DELETE CASCADE)
DELETE FROM "permission" WHERE "key" IN ('ordens_servico.criar', 'ordens_servico.editar');
