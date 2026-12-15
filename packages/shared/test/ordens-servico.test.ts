import { describe, expect, it } from "vitest";
import {
  createOsSchema,
  createPagamentoSchema,
  createServicoSchema,
  descontoSchema,
  listCobrancasQuerySchema,
  listOsQuerySchema,
  parcelasValores,
  somaPagamentos,
  osCodigo,
  todaySP,
  valorLiquido,
} from "../src";

const paths = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  r.error?.issues.map((i) => i.path.join(".")).sort() ?? [];

describe("dinheiro", () => {
  it("parcelas: floor por parcela, a última absorve a sobra", () => {
    expect(somaPagamentos([{ valor: 0.1, valorLiquido: 0.1 }, { valor: 0.2, valorLiquido: null }, { valor: 100, valorLiquido: 97 }])).toBe(97.3);
    expect(somaPagamentos([])).toBe(0);
    expect(osCodigo(5, "2026-03-01")).toBe("2026-0005");
    expect(osCodigo(12345, "2025-12-31")).toBe("2025-12345");
    expect(parcelasValores(100, 3)).toEqual([33.33, 33.33, 33.34]);
    expect(parcelasValores(1000, 1)).toEqual([1000]);
    expect(parcelasValores(0.05, 2)).toEqual([0.02, 0.03]);
    expect(parcelasValores(250.1, 4).reduce((a, b) => a + b, 0)).toBeCloseTo(250.1, 10);
  });
  it("valor líquido com taxa", () => {
    expect(valorLiquido(1000, 2.99)).toBe(970.1);
    expect(valorLiquido(100, 0)).toBe(100);
  });
});

describe("OS", () => {
  it("criar: padrões (SERVICO, hoje em SP), placa normalizada", () => {
    expect(createOsSchema.parse({ clienteId: "c1", placa: "abc-1234", modelo: " volvo " })).toEqual({
      tipo: "SERVICO",
      data: todaySP(),
      clienteId: "c1",
      veiculoId: null,
      modelo: "VOLVO",
      placa: "ABC1234",
      funcionarioIds: [],
      nf: null,
      nfs: null,
      vencimento: null,
    });
    expect(paths(createOsSchema.safeParse({ clienteId: "", placa: "X1", tipo: "OUTRO" }))).toEqual(["clienteId", "placa", "tipo"]);
  });
  it("itens: quantidade 3 casas, valor 2 casas, > 0", () => {
    expect(createServicoSchema.parse({ quantidade: 1.5, descricao: "Mola", valorUnitario: 10 })).toEqual({
      quantidade: 1.5,
      descricao: "Mola",
      valorUnitario: 10,
      solda: false,
    });
    expect(paths(createServicoSchema.safeParse({ quantidade: 0.0001, descricao: "", valorUnitario: 1.001 }))).toEqual([
      "descricao",
      "quantidade",
      "valorUnitario",
    ]);
  });
  it("desconto: percentual até 100", () => {
    expect(descontoSchema.safeParse({ tipo: "PERCENTUAL", valor: 101 }).success).toBe(false);
    expect(descontoSchema.safeParse({ tipo: "VALOR", valor: 150 }).success).toBe(true);
  });
  it("pagamento: taxa obrigatória em débito/crédito; vencimentos = parcelas", () => {
    expect(paths(createPagamentoSchema.safeParse({ tipo: "CREDITO", valor: 10 }))).toEqual(["taxaPercentual"]);
    expect(paths(createPagamentoSchema.safeParse({ tipo: "BOLETO", valor: 10, parcelas: 2, vencimentos: ["2026-01-10"] }))).toEqual(["vencimentos"]);
    expect(createPagamentoSchema.safeParse({ tipo: "PIX", valor: 10, parcelado: true, parcelas: 2, vencimentos: [null, "2026-02-10"] }).success).toBe(true);
    expect(createPagamentoSchema.safeParse({ tipo: "PIX", valor: 10 }).success).toBe(true);
  });
  it("filtros: lista padrão SERVICO 15/página; cobranças exigem tipo, 20/página", () => {
    expect(listOsQuerySchema.parse({})).toEqual({ page: 1, pageSize: 15, tipo: "SERVICO" });
    expect(paths(listOsQuerySchema.safeParse({ mes: "2" }))).toEqual(["ano"]);
    expect(listCobrancasQuerySchema.parse({ tipo: "BOLETO", os: " 12 " })).toEqual({ page: 1, pageSize: 20, tipo: "BOLETO", os: "12" });
    expect(listCobrancasQuerySchema.safeParse({ tipo: "BOLETO", os: "12a" }).success).toBe(false);
    expect(listCobrancasQuerySchema.parse({ tipo: "BOLETO", os: "2026-0005" }).os).toBe("2026-0005");
    expect(listCobrancasQuerySchema.safeParse({}).success).toBe(false);
  });
});
