import { describe, expect, it } from "vitest";
import {
  createClienteSchema,
  createVeiculoSchema,
  isValidCpf,
  listClientesQuerySchema,
  placaSchema,
  updateClienteSchema,
} from "../src";

const issuePaths = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  r.error?.issues.map((i) => i.path.join(".")) ?? [];

describe("CPF", () => {
  it("confere dígitos verificadores", () => {
    expect(isValidCpf("123.456.789-09")).toBe(true);
    expect(isValidCpf("52998224725")).toBe(true);
    expect(isValidCpf("52998224724")).toBe(false);
    expect(isValidCpf("11111111111")).toBe(false);
    expect(isValidCpf("1234567890")).toBe(false);
  });
});

describe("createClienteSchema", () => {
  it("normaliza e aplica padrões", () => {
    const c = createClienteSchema.parse({
      nome: "  Transportes Silva ",
      razaoSocial: "Silva LTDA",
      documento: "11.222.333/0001-81",
      telefone: "(12) 99876-5432",
      cep: "12300-000",
      uf: "sp",
      email: "",
      codigoMunicipioIbge: "3524402",
    });
    expect(c).toMatchObject({
      nome: "Transportes Silva",
      tipo: "JURIDICA",
      documento: "11222333000181",
      telefone: "12998765432",
      cep: "12300000",
      uf: "SP",
      email: null,
      inscricaoEstadual: null,
      regimeTributario: null,
      simplesNacional: false,
      retemIss: false,
      consumidorFinal: false,
      indicadorIe: 9,
    });
  });

  it("JURIDICA exige razão social; FISICA grava razão social null", () => {
    expect(issuePaths(createClienteSchema.safeParse({ nome: "X" }))).toContain("razaoSocial");
    const f = createClienteSchema.parse({ nome: "João", tipo: "FISICA", razaoSocial: "Ignorada", documento: "529.982.247-25" });
    expect(f).toMatchObject({ razaoSocial: null, documento: "52998224725" });
  });

  it("documento precisa casar com o tipo e ter DV válido", () => {
    expect(issuePaths(createClienteSchema.safeParse({ nome: "X", razaoSocial: "X", documento: "52998224725" }))).toContain("documento");
    expect(issuePaths(createClienteSchema.safeParse({ nome: "X", tipo: "FISICA", documento: "11222333000181" }))).toContain("documento");
    expect(issuePaths(createClienteSchema.safeParse({ nome: "X", razaoSocial: "X", documento: "11222333000182" }))).toContain("documento");
    expect(createClienteSchema.parse({ nome: "X", razaoSocial: "X", documento: "" }).documento).toBeNull();
  });

  it("valida enums e formatos", () => {
    const bad = createClienteSchema.safeParse({
      nome: "X",
      razaoSocial: "X",
      indicadorIe: 3,
      regimeTributario: "LUCRO",
      codigoMunicipioIbge: "123",
      uf: "XX",
      email: "nao-email",
      cep: "123",
    });
    expect(issuePaths(bad).sort()).toEqual(["cep", "codigoMunicipioIbge", "email", "indicadorIe", "regimeTributario", "uf"]);
    expect(createClienteSchema.parse({ nome: "X", razaoSocial: "X", regimeTributario: "PRESUMIDO", indicadorIe: 1 })).toMatchObject({
      regimeTributario: "PRESUMIDO",
      indicadorIe: 1,
    });
  });

  it("nome obrigatório", () => {
    expect(issuePaths(createClienteSchema.safeParse({ nome: "  ", razaoSocial: "X" }))).toContain("nome");
  });
});

describe("updateClienteSchema", () => {
  it("é parcial e não aplica padrões", () => {
    expect(updateClienteSchema.parse({ cidade: "Jacareí" })).toEqual({ cidade: "Jacareí" });
    expect(updateClienteSchema.parse({ email: "" })).toEqual({ email: null });
  });
});

describe("listClientesQuerySchema", () => {
  it("padrões e filtros", () => {
    expect(listClientesQuerySchema.parse({})).toEqual({ page: 1, pageSize: 15 });
    expect(listClientesQuerySchema.parse({ tipo: "FISICA", cidade: " Jacareí ", search: " silva " })).toMatchObject({
      tipo: "FISICA",
      cidade: "Jacareí",
      search: "silva",
    });
    expect(listClientesQuerySchema.safeParse({ tipo: "OUTRO" }).success).toBe(false);
  });
});

describe("veículo", () => {
  it("placa: maiúsculas, sem hífen/espaço, 7 caracteres", () => {
    expect(placaSchema.parse(" abc-1d23 ")).toBe("ABC1D23");
    expect(placaSchema.parse("abc 1234")).toBe("ABC1234");
    expect(placaSchema.safeParse("AB1234").success).toBe(false);
    expect(placaSchema.safeParse("ABC-12345").success).toBe(false);
  });
  it("modelo em maiúsculas e obrigatório", () => {
    expect(createVeiculoSchema.parse({ modelo: " scania r450 ", placa: "abc1234" })).toEqual({ modelo: "SCANIA R450", placa: "ABC1234" });
    expect(createVeiculoSchema.safeParse({ modelo: "", placa: "ABC1234" }).success).toBe(false);
  });
});
