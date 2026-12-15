import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/config/env";

const valid = {
  NODE_ENV: "development",
  DATABASE_URL: "postgresql://u:p@localhost:6432/db?pgbouncer=true",
  DIRECT_URL: "postgresql://u:p@localhost:5432/db",
  WEB_URL: "http://localhost:5173",
  BETTER_AUTH_URL: "http://localhost:3333",
  BETTER_AUTH_SECRET: "x".repeat(32),
};

describe("parseEnv", () => {
  it("aceita env válido e aplica defaults", () => {
    const env = parseEnv(valid);
    expect(env.API_PORT).toBe(3333);
    expect(env.API_HOST).toBe("127.0.0.1");
  });

  it("falha nomeando a variável ausente", () => {
    const { BETTER_AUTH_SECRET: _omit, ...rest } = valid;
    expect(() => parseEnv(rest)).toThrow(/BETTER_AUTH_SECRET/);
  });

  it("rejeita segredo curto (< 32)", () => {
    expect(() => parseEnv({ ...valid, BETTER_AUTH_SECRET: "curto" })).toThrow(/BETTER_AUTH_SECRET/);
  });

  it("rejeita WEB_URL inválida", () => {
    expect(() => parseEnv({ ...valid, WEB_URL: "nao-e-url" })).toThrow(/WEB_URL/);
  });
});

describe("parseEnv PgBouncer (obrigatório)", () => {
  it("DATABASE_URL sem ?pgbouncer=true derruba o boot (a app sempre passa pelo pgbouncer)", () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: "postgresql://u:p@localhost:6432/db" })).toThrow(/DATABASE_URL.*pgbouncer=true/);
    expect(() => parseEnv({ ...valid, DATABASE_URL: "postgresql://u:p@localhost:6432/db?pgbouncer=false" })).toThrow(/DATABASE_URL/);
  });

  it("DIRECT_URL com ?pgbouncer=true é rejeitada (migrations vão direto no postgres)", () => {
    expect(() => parseEnv({ ...valid, DIRECT_URL: "postgresql://u:p@localhost:6432/db?pgbouncer=true" })).toThrow(/DIRECT_URL/);
  });

  it("DATABASE_URL não pode ser igual à DIRECT_URL", () => {
    const same = "postgresql://u:p@localhost:6432/db?pgbouncer=true";
    expect(() => parseEnv({ ...valid, DATABASE_URL: same, DIRECT_URL: same })).toThrow(/DIRECT_URL/);
  });

  it("aceita parâmetros extras (connection_limit, pool_timeout)", () => {
    const env = parseEnv({ ...valid, DATABASE_URL: "postgresql://u:p@127.0.0.1:6432/db?pgbouncer=true&connection_limit=10&pool_timeout=20" });
    expect(env.DATABASE_URL).toContain("connection_limit=10");
  });
});

describe("parseEnv S3 (opcional)", () => {
  it("sem S3_* (ou vazias) a API sobe; path style e região padrão", () => {
    const env = parseEnv({ ...valid, S3_ENDPOINT: "", S3_BUCKET: "" });
    expect(env.S3_ENDPOINT).toBeUndefined();
    expect(env.S3_BUCKET).toBeUndefined();
    expect(env.S3_REGION).toBe("us-east-1");
    expect(env.S3_FORCE_PATH_STYLE).toBe(true);
  });

  it("lê as variáveis e rejeita endpoint inválido", () => {
    const env = parseEnv({
      ...valid,
      S3_ENDPOINT: "https://s3.example.com",
      S3_BUCKET: "molas-lider",
      S3_ACCESS_KEY: "ak",
      S3_SECRET_KEY: "sk",
      S3_FORCE_PATH_STYLE: "false",
    });
    expect(env).toMatchObject({ S3_ENDPOINT: "https://s3.example.com", S3_BUCKET: "molas-lider", S3_FORCE_PATH_STYLE: false });
    expect(() => parseEnv({ ...valid, S3_ENDPOINT: "nao-url" })).toThrow(/S3_ENDPOINT/);
  });
});
