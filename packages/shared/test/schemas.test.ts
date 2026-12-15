import { describe, expect, it } from "vitest";
import {
  ALL_PERMISSIONS,
  PERMISSION_CATALOG,
  createGroupSchema,
  createUserSchema,
  listUsersQuerySchema,
  loginSchema,
  meResponseSchema,
  updateUserSchema,
} from "../src";

describe("loginSchema", () => {
  it("normaliza e-mail (trim + minúsculas)", () => {
    expect(loginSchema.parse({ email: "  Admin@JB.Local ", password: "12345678" }).email).toBe("admin@jb.local");
  });
  it("rejeita senha curta e e-mail inválido", () => {
    const r = loginSchema.safeParse({ email: "x", password: "123" });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path[0]).sort()).toEqual(["email", "password"]);
  });
});

describe("meResponseSchema", () => {
  it("aceita group e role null", () => {
    const me = meResponseSchema.parse({ user: { id: "1", name: "a", email: "a@b.c" }, group: null, role: null, permissions: [], isAdmin: false });
    expect(me.group).toBeNull();
  });
});

describe("catálogo de permissões", () => {
  it("contém as permissões iniciais, cada uma com rótulo e módulo", () => {
    const modulos = ["ordens_servico", "cobrancas", "clientes", "colaboradores", "fornecedores", "usuarios", "grupos"];
    const acoes = ["ver", "criar", "editar", "excluir"];
    // OS como no postomolas: só ver (faz tudo, inclusive excluir)
    const esperadas = modulos.flatMap((m) => acoes.map((a) => (m === "ordens_servico" ? (a === "ver" ? `${m}.ver` : "") : `${m}.${a}`))).filter(Boolean);
    expect([...ALL_PERMISSIONS].sort()).toEqual(esperadas.sort());
    expect(new Set(PERMISSION_CATALOG.map((p) => p.module))).toEqual(new Set(modulos));
    expect(PERMISSION_CATALOG.map((p) => p.key).sort()).toEqual([...ALL_PERMISSIONS].sort());
  });
});

describe("createUserSchema", () => {
  it("exige senha 8+ e normaliza e-mail", () => {
    const ok = createUserSchema.parse({ name: "Maria", email: " Maria@JB.local", password: "12345678", groupId: "g1" });
    expect(ok.email).toBe("maria@jb.local");
    expect(createUserSchema.safeParse({ name: "Maria", email: "m@jb.local", password: "1234567", groupId: "g1" }).success).toBe(false);
  });
  it("update é parcial", () => {
    expect(updateUserSchema.parse({ active: false })).toEqual({ active: false });
  });
});

describe("createGroupSchema", () => {
  it("rejeita permissão fora do catálogo e remove duplicatas", () => {
    expect(createGroupSchema.safeParse({ name: "Caixa", permissions: ["nao.existe"] }).success).toBe(false);
    expect(createGroupSchema.parse({ name: "Caixa", permissions: ["usuarios.ver", "usuarios.ver"] }).permissions).toEqual(["usuarios.ver"]);
  });
  it("description vazia vira null", () => {
    expect(createGroupSchema.parse({ name: "Caixa", description: "" }).description).toBeNull();
  });
});

describe("listUsersQuerySchema", () => {
  it("aplica defaults e converte strings", () => {
    expect(listUsersQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(listUsersQuerySchema.parse({ page: "2", pageSize: "5", search: "  ", groupId: "g" })).toEqual({ page: 2, pageSize: 5, groupId: "g" });
    expect(listUsersQuerySchema.safeParse({ pageSize: "500" }).success).toBe(false);
  });
});
