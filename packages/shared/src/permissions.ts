/**
 * Catálogo de permissões: fonte única (código). Chave = "<modulo>.<acao>".
 * Nova permissão = nova linha em PERMISSION_CATALOG (o bootstrap sincroniza no grupo Administrador).
 */
export const PERMISSIONS = {
  // Ordens de serviço (inclui orçamentos)
  ORDENS_SERVICO_VER: "ordens_servico.ver",
  ORDENS_SERVICO_CRIAR: "ordens_servico.criar",
  ORDENS_SERVICO_EDITAR: "ordens_servico.editar",
  ORDENS_SERVICO_EXCLUIR: "ordens_servico.excluir",
  // Cobranças
  COBRANCAS_VER: "cobrancas.ver",
  COBRANCAS_CRIAR: "cobrancas.criar",
  COBRANCAS_EDITAR: "cobrancas.editar",
  COBRANCAS_EXCLUIR: "cobrancas.excluir",
  // Clientes (inclui veículos)
  CLIENTES_VER: "clientes.ver",
  CLIENTES_CRIAR: "clientes.criar",
  CLIENTES_EDITAR: "clientes.editar",
  CLIENTES_EXCLUIR: "clientes.excluir",
  // Colaboradores (inclui arquivos)
  COLABORADORES_VER: "colaboradores.ver",
  COLABORADORES_CRIAR: "colaboradores.criar",
  COLABORADORES_EDITAR: "colaboradores.editar",
  COLABORADORES_EXCLUIR: "colaboradores.excluir",
  // Fornecedores (Compras)
  FORNECEDORES_VER: "fornecedores.ver",
  FORNECEDORES_CRIAR: "fornecedores.criar",
  FORNECEDORES_EDITAR: "fornecedores.editar",
  FORNECEDORES_EXCLUIR: "fornecedores.excluir",
  // Usuários
  USUARIOS_VER: "usuarios.ver",
  USUARIOS_CRIAR: "usuarios.criar",
  USUARIOS_EDITAR: "usuarios.editar",
  USUARIOS_EXCLUIR: "usuarios.excluir",
  // Grupos e permissões
  GRUPOS_VER: "grupos.ver",
  GRUPOS_CRIAR: "grupos.criar",
  GRUPOS_EDITAR: "grupos.editar",
  GRUPOS_EXCLUIR: "grupos.excluir",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS: readonly PermissionKey[] = Object.values(PERMISSIONS);

/** Módulos do catálogo, na ordem em que a tela deve mostrar. */
export const PERMISSION_MODULES = {
  ordens_servico: "Ordens de serviço e orçamentos",
  cobrancas: "Cobranças",
  clientes: "Clientes e veículos",
  colaboradores: "Colaboradores",
  fornecedores: "Fornecedores",
  usuarios: "Usuários",
  grupos: "Grupos e permissões",
} as const;

export type PermissionModuleKey = keyof typeof PERMISSION_MODULES;

export interface PermissionDefinition {
  key: PermissionKey;
  label: string;
  module: PermissionModuleKey;
}

export const PERMISSION_CATALOG: readonly PermissionDefinition[] = [
  { key: "ordens_servico.ver", label: "Ver ordens de serviço e orçamentos", module: "ordens_servico" },
  { key: "ordens_servico.criar", label: "Criar ordens de serviço e orçamentos", module: "ordens_servico" },
  { key: "ordens_servico.editar", label: "Editar ordens de serviço e orçamentos", module: "ordens_servico" },
  { key: "ordens_servico.excluir", label: "Excluir ordens de serviço e orçamentos", module: "ordens_servico" },
  { key: "cobrancas.ver", label: "Ver cobranças", module: "cobrancas" },
  { key: "cobrancas.criar", label: "Criar cobranças", module: "cobrancas" },
  { key: "cobrancas.editar", label: "Editar cobranças", module: "cobrancas" },
  { key: "cobrancas.excluir", label: "Excluir cobranças", module: "cobrancas" },
  { key: "clientes.ver", label: "Ver clientes e veículos", module: "clientes" },
  { key: "clientes.criar", label: "Criar clientes e veículos", module: "clientes" },
  { key: "clientes.editar", label: "Editar clientes e veículos", module: "clientes" },
  { key: "clientes.excluir", label: "Excluir clientes e veículos", module: "clientes" },
  { key: "colaboradores.ver", label: "Ver colaboradores e arquivos", module: "colaboradores" },
  { key: "colaboradores.criar", label: "Criar colaboradores", module: "colaboradores" },
  { key: "colaboradores.editar", label: "Editar colaboradores e arquivos", module: "colaboradores" },
  { key: "colaboradores.excluir", label: "Excluir colaboradores", module: "colaboradores" },
  { key: "fornecedores.ver", label: "Ver fornecedores", module: "fornecedores" },
  { key: "fornecedores.criar", label: "Criar fornecedores", module: "fornecedores" },
  { key: "fornecedores.editar", label: "Editar fornecedores", module: "fornecedores" },
  { key: "fornecedores.excluir", label: "Excluir fornecedores", module: "fornecedores" },
  { key: "usuarios.ver", label: "Ver usuários", module: "usuarios" },
  { key: "usuarios.criar", label: "Criar usuários", module: "usuarios" },
  { key: "usuarios.editar", label: "Editar usuários (dados, grupo, senha, ativo)", module: "usuarios" },
  { key: "usuarios.excluir", label: "Excluir usuários", module: "usuarios" },
  { key: "grupos.ver", label: "Ver grupos e permissões", module: "grupos" },
  { key: "grupos.criar", label: "Criar grupos", module: "grupos" },
  { key: "grupos.editar", label: "Editar grupos e permissões", module: "grupos" },
  { key: "grupos.excluir", label: "Excluir grupos", module: "grupos" },
];

export const PERMISSION_LABELS: Record<PermissionKey, string> = Object.fromEntries(
  PERMISSION_CATALOG.map((p) => [p.key, p.label]),
) as Record<PermissionKey, string>;

export const isPermissionKey = (value: string): value is PermissionKey =>
  (ALL_PERMISSIONS as readonly string[]).includes(value);

/** Chave interna do grupo de sistema "Administrador". */
export const ROLES = {
  ADMIN: "ADMIN",
} as const;

export type RoleKey = (typeof ROLES)[keyof typeof ROLES];
