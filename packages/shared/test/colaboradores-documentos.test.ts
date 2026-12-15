import { describe, expect, it } from "vitest";
import {
  createColaboradorSchema,
  createDocTipoSchema,
  documentoFieldsSchema,
  isoDateSchema,
  listColaboradoresQuerySchema,
  listDocumentosQuerySchema,
  todaySP,
  updateColaboradorSchema,
  updateDocumentoSchema,
} from "../src";

const paths = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  r.error?.issues.map((i) => i.path.join(".")).sort() ?? [];

describe("datas", () => {
  it("todaySP usa o fuso de São Paulo", () => {
    // 02:30 UTC de 15/12 = 23:30 de 14/12 em SP
    expect(todaySP(new Date("2026-12-15T02:30:00Z"))).toBe("2026-12-14");
    expect(todaySP(new Date("2026-12-15T03:30:00Z"))).toBe("2026-12-15");
  });
  it("isoDateSchema confere formato e dia real", () => {
    expect(isoDateSchema.parse("2024-02-29")).toBe("2024-02-29");
    expect(isoDateSchema.safeParse("2023-02-29").success).toBe(false);
    expect(isoDateSchema.safeParse("14/12/2026").success).toBe(false);
  });
});

describe("colaborador", () => {
  it("rg: tira ponto, traço e espaço, X maiúsculo; vazio → null; máx. 20", () => {
    expect(createColaboradorSchema.parse({ nomeCompleto: "A", rg: " 12.345.678-x " }).rg).toBe("12345678X");
    expect(updateColaboradorSchema.parse({ rg: "MG 12.345" }).rg).toBe("MG12345");
    expect(updateColaboradorSchema.parse({ rg: " .- " }).rg).toBeNull();
    expect(updateColaboradorSchema.parse({ rg: null }).rg).toBeNull();
    expect(updateColaboradorSchema.safeParse({ rg: "1".repeat(21) }).success).toBe(false);
    expect(updateColaboradorSchema.parse({ rg: "1.".repeat(20) }).rg).toBe("1".repeat(20));
  });
  it("normaliza, aplica padrões e valida", () => {
    expect(
      createColaboradorSchema.parse({ nomeCompleto: " João da Silva ", cpf: "529.982.247-25", celular: "(12) 99876-5432", rg: "", dataNascimento: "1990-05-01" }),
    ).toMatchObject({ nomeCompleto: "João da Silva", cpf: "52998224725", celular: "12998765432", rg: null, ativo: true, email: null, dataNascimento: "1990-05-01" });
    expect(paths(createColaboradorSchema.safeParse({ nomeCompleto: "", cpf: "52998224724", celular: "123", cep: "1", dataNascimento: "1990-13-01" }))).toEqual([
      "celular",
      "cep",
      "cpf",
      "dataNascimento",
      "nomeCompleto",
    ]);
  });
  it("update parcial; lista com filtro ativo", () => {
    expect(updateColaboradorSchema.parse({ ativo: false })).toEqual({ ativo: false });
    expect(listColaboradoresQuerySchema.parse({ ativo: "false" })).toEqual({ page: 1, pageSize: 15, ativo: false });
    expect(listColaboradoresQuerySchema.parse({})).toEqual({ page: 1, pageSize: 15 });
  });
});

describe("documentos", () => {
  it("campos do upload: data padrão hoje (SP), observação ≤ 500", () => {
    const f = documentoFieldsSchema.parse({ tipoId: "t1", observacao: " " });
    expect(f).toEqual({ tipoId: "t1", data: todaySP(), observacao: null, osNumero: null });
    expect(paths(documentoFieldsSchema.safeParse({ observacao: "x".repeat(501), data: "2026-02-30" }))).toEqual(["data", "observacao", "tipoId"]);
  });
  it("PATCH parcial; tipo com nome ≤ 80; lista 10 por página e mês exige ano", () => {
    expect(updateDocumentoSchema.parse({ observacao: "" })).toEqual({ observacao: null });
    expect(createDocTipoSchema.parse({ nome: "  CNH " })).toEqual({ nome: "CNH" });
    expect(createDocTipoSchema.safeParse({ nome: "x".repeat(81) }).success).toBe(false);
    expect(listDocumentosQuerySchema.parse({ ano: "2026", mes: "3" })).toEqual({ page: 1, pageSize: 10, ano: 2026, mes: 3 });
    expect(paths(listDocumentosQuerySchema.safeParse({ mes: "3" }))).toEqual(["ano"]);
  });
});
