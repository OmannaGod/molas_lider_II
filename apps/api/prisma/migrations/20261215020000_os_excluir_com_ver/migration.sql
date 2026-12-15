-- OS como no postomolas: quem acessa a OS (ordens_servico.ver) também exclui. ordens_servico.excluir sai do catálogo.
-- Os vínculos em role_permission saem junto (ON DELETE CASCADE); quem tinha ver continua com ver.
DELETE FROM "permission" WHERE "key" = 'ordens_servico.excluir';
