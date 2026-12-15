-- RG gravado normalizado (só dígitos, último pode ser X maiúsculo), como a API passa a gravar.
-- Só mexe nos RGs que, sem ponto/traço/espaços, viram 8-9 caracteres no padrão; os demais ficam como estão.
UPDATE "colaborador"
SET "rg" = upper(regexp_replace("rg", '[.\-[:space:]]', '', 'g'))
WHERE upper(regexp_replace("rg", '[.\-[:space:]]', '', 'g')) ~ '^[0-9]{7,8}[0-9X]$'
  AND "rg" <> upper(regexp_replace("rg", '[.\-[:space:]]', '', 'g'));
