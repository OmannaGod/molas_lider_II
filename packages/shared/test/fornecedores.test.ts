import { describe, expect, it } from "vitest";
import { createFornecedorSchema, listFornecedoresQuerySchema, updateFornecedorSchema } from "../src";

describe("fornecedor", () => {
  it("normaliza; razão social obrigatória; CNPJ com DV", () => {
    expect(
      createFornecedorSchema.parse({ razaoSocial: " Aços Brasil LTDA ", cnpj: "11.222.333/0001-81", telefone: "(12) 3333-4444", cep: "12300-000", email: "" }),
    ).toEqual({
      razaoSocial: "Aços Brasil LTDA",
      nomeFantasia: null,
      cnpj: "11222333000181",
      telefone: "1233334444",
      email: null,
      responsavel: null,
      cep: "12300000",
      rua: null,
      numero: null,
      bairro: null,
      cidade: null,
    });
    const bad = createFornecedorSchema.safeParse({ razaoSocial: "", cnpj: "11222333000182" });
    expect(bad.error?.issues.map((i) => i.path.join(".")).sort()).toEqual(["cnpj", "razaoSocial"]);
  });
  it("update parcial; lista 15 por página", () => {
    expect(updateFornecedorSchema.parse({ responsavel: "Zé" })).toEqual({ responsavel: "Zé" });
    expect(listFornecedoresQuerySchema.parse({ cidade: " Jacareí " })).toEqual({ page: 1, pageSize: 15, cidade: "Jacareí" });
  });
});
