import { describe, expect, it } from "vitest";
import {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_MAX_PER_ITEM,
  attachmentKindFromFileName,
  cepSchema,
  cnpjSchema,
  isValidCnpj,
  onlyDigits,
} from "../src";

describe("CNPJ / CEP", () => {
  it("onlyDigits tira máscara", () => {
    expect(onlyDigits("11.222.333/0001-81")).toBe("11222333000181");
    expect(onlyDigits(" 88010-000 ")).toBe("88010000");
  });

  it("isValidCnpj confere tamanho e dígitos verificadores", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11222333000181")).toBe(true);
    expect(isValidCnpj("19131243000197")).toBe(true);
    expect(isValidCnpj("11222333000182")).toBe(false);
    expect(isValidCnpj("1122233300018")).toBe(false);
    expect(isValidCnpj("00000000000000")).toBe(false);
    expect(isValidCnpj("11111111111111")).toBe(false);
  });

  it("schemas normalizam para só dígitos", () => {
    expect(cnpjSchema.parse("11.222.333/0001-81")).toBe("11222333000181");
    expect(cnpjSchema.safeParse("11222333000182").success).toBe(false);
    expect(cepSchema.parse("12300-000")).toBe("12300000");
    expect(cepSchema.safeParse("1230").success).toBe(false);
  });
});

describe("anexos", () => {
  it("limites e tipos pela extensão", () => {
    expect(ATTACHMENT_MAX_BYTES).toBe(10 * 1024 * 1024);
    expect(ATTACHMENT_MAX_PER_ITEM).toBe(5);
    expect(attachmentKindFromFileName("Nota.PDF")?.mimeType).toBe("application/pdf");
    expect(attachmentKindFromFileName("foto.jpeg")?.mimeType).toBe("image/jpeg");
    expect(attachmentKindFromFileName("foto.jpg")?.mimeType).toBe("image/jpeg");
    expect(attachmentKindFromFileName("a.png")?.mimeType).toBe("image/png");
    expect(attachmentKindFromFileName("p.xlsx")?.mimeType).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(attachmentKindFromFileName("p.xlsm")?.mimeType).toBe("application/vnd.ms-excel.sheet.macroEnabled.12");
    expect(attachmentKindFromFileName("v.exe")).toBeNull();
    expect(attachmentKindFromFileName("semextensao")).toBeNull();
    expect(attachmentKindFromFileName("doc.pdf.exe")).toBeNull();
  });
});
