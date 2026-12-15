import { ERROR_CODES, onlyDigits, type CepLookup, type CnpjLookup } from "@molas/shared";
import { AppError } from "../../lib/errors";

export type CnpjData = Omit<CnpjLookup, "existingClienteId" | "existingFornecedorId">;

export interface LookupOptions {
  fetch?: typeof fetch;
  /** Timeout de cada fonte (padrão 5 s). */
  timeoutMs?: number;
  /** Validade do cache em memória (padrão 24 h). */
  cacheTtlMs?: number;
  /** Consultas (CNPJ + CEP) por usuário por minuto (padrão 20). */
  perUserPerMinute?: number;
  now?: () => number;
}

export interface LookupService {
  cnpj(cnpj: string, userId: string): Promise<CnpjData>;
  cep(cep: string, userId: string): Promise<CepLookup>;
}

type Outcome<T> = { ok: true; value: T } | { ok: false; notFound: boolean };

const text = (v: unknown): string | null => {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const s = String(v).trim().replace(/\s+/g, " ");
  return s ? s : null;
};

/** Telefone só com dígitos (10 ou 11, com DDD); outros formatos viram null (o cadastro grava só dígitos). */
export function phoneDigits(raw: unknown): string | null {
  const t = text(raw);
  if (!t) return null;
  const d = onlyDigits(t);
  return d.length === 10 || d.length === 11 ? d : null;
}

/** Código IBGE do município com 7 dígitos (as fontes mandam número ou texto). */
function ibge(raw: unknown): string | null {
  const t = text(raw);
  const d = t ? onlyDigits(t) : "";
  return d.length === 7 ? d : null;
}

/** Tipo + logradouro ("RUA" + "FELIPE SCHMIDT"), sem repetir o tipo se o logradouro já começa com ele. */
function street(tipo: unknown, logradouro: unknown): string | null {
  const l = text(logradouro);
  const t = text(tipo);
  if (!l) return null;
  if (!t || l.toUpperCase().startsWith(`${t.toUpperCase()} `)) return l;
  return `${t} ${l}`;
}

/** BrasilAPI e minhareceita usam os mesmos nomes de campo (formato da Receita). */
function normalizeCnpj(cnpj: string, b: Record<string, unknown>): CnpjData | null {
  const razaoSocial = text(b.razao_social);
  if (!razaoSocial) return null;
  const cep = text(b.cep);
  return {
    cnpj,
    razaoSocial,
    nomeFantasia: text(b.nome_fantasia),
    telefone: phoneDigits(b.ddd_telefone_1) ?? phoneDigits(b.ddd_telefone_2),
    email: text(b.email)?.toLowerCase() ?? null,
    cep: cep ? onlyDigits(cep) || null : null,
    rua: street(b.descricao_tipo_de_logradouro, b.logradouro),
    numero: text(b.numero),
    complemento: text(b.complemento),
    bairro: text(b.bairro),
    cidade: text(b.municipio),
    uf: text(b.uf)?.toUpperCase() ?? null,
    codigoMunicipioIbge: ibge(b.codigo_municipio_ibge),
    situacaoCadastral: text(b.descricao_situacao_cadastral),
  };
}

/** CNPJa open (open.cnpja.com/office/{cnpj}): formato próprio. */
function normalizeCnpja(cnpj: string, b: Record<string, unknown>): CnpjData | null {
  const company = (b.company ?? {}) as Record<string, unknown>;
  const razaoSocial = text(company.name);
  if (!razaoSocial) return null;
  const a = (b.address ?? {}) as Record<string, unknown>;
  const phone = (Array.isArray(b.phones) ? b.phones[0] : undefined) as Record<string, unknown> | undefined;
  const email = (Array.isArray(b.emails) ? b.emails[0] : undefined) as Record<string, unknown> | undefined;
  const status = (b.status ?? {}) as Record<string, unknown>;
  const cep = text(a.zip);
  return {
    cnpj,
    razaoSocial,
    nomeFantasia: text(b.alias),
    telefone: phone ? phoneDigits(`${text(phone.area) ?? ""}${text(phone.number) ?? ""}`) : null,
    email: text(email?.address)?.toLowerCase() ?? null,
    cep: cep ? onlyDigits(cep) || null : null,
    rua: text(a.street),
    numero: text(a.number),
    complemento: text(a.details),
    bairro: text(a.district),
    cidade: text(a.city),
    uf: text(a.state)?.toUpperCase() ?? null,
    codigoMunicipioIbge: ibge(a.municipality),
    situacaoCadastral: text(status.text)?.toUpperCase() ?? null,
  };
}

const CNPJ_SOURCES: { url: (c: string) => string; normalize: (c: string, b: Record<string, unknown>) => CnpjData | null }[] = [
  { url: (c) => `https://brasilapi.com.br/api/cnpj/v1/${c}`, normalize: normalizeCnpj },
  { url: (c) => `https://minhareceita.org/${c}`, normalize: normalizeCnpj },
  { url: (c) => `https://open.cnpja.com/office/${c}`, normalize: normalizeCnpja },
];

export function createLookupService(opts: LookupOptions = {}): LookupService {
  const doFetch = opts.fetch ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 5000;
  const ttl = opts.cacheTtlMs ?? 24 * 60 * 60 * 1000;
  const limit = opts.perUserPerMinute ?? 20;
  const now = opts.now ?? Date.now;

  const cache = new Map<string, { value: unknown; expires: number }>();
  const hits = new Map<string, number[]>();

  function rateLimit(userId: string) {
    const t = now();
    const recent = (hits.get(userId) ?? []).filter((x) => t - x < 60_000);
    if (recent.length >= limit) {
      const retry = Math.max(1, Math.ceil((60_000 - (t - recent[0]!)) / 1000));
      throw new AppError(429, ERROR_CODES.RATE_LIMITED, `Muitas consultas. Tente novamente em ${retry} segundos.`, undefined, {
        "Retry-After": String(retry),
      });
    }
    recent.push(t);
    hits.set(userId, recent);
  }

  async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const hit = cache.get(key);
    if (hit && hit.expires > now()) return hit.value as T;
    const value = await load();
    if (cache.size > 5000) cache.clear(); // teto simples de memória
    cache.set(key, { value, expires: now() + ttl });
    return value;
  }

  async function getJson(url: string): Promise<Outcome<Record<string, unknown>>> {
    try {
      const res = await doFetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: "application/json" } });
      if (res.status === 404) return { ok: false, notFound: true };
      if (!res.ok) return { ok: false, notFound: false };
      const body = (await res.json()) as unknown;
      return body && typeof body === "object" ? { ok: true, value: body as Record<string, unknown> } : { ok: false, notFound: false };
    } catch {
      return { ok: false, notFound: false };
    }
  }

  return {
    async cnpj(cnpj, userId) {
      rateLimit(userId);
      return cached(`cnpj:${cnpj}`, async () => {
        let notFound = false;
        for (const source of CNPJ_SOURCES) {
          const r = await getJson(source.url(cnpj));
          if (r.ok) {
            const data = source.normalize(cnpj, r.value);
            if (data) return data;
          } else if (r.notFound) {
            notFound = true;
          }
        }
        if (notFound) throw new AppError(404, ERROR_CODES.CNPJ_NOT_FOUND, "CNPJ não encontrado na Receita Federal");
        throw new AppError(502, ERROR_CODES.CNPJ_LOOKUP_FAILED, "Não foi possível consultar o CNPJ agora. Tente de novo ou preencha manualmente.");
      });
    },

    async cep(cep, userId) {
      rateLimit(userId);
      return cached(`cep:${cep}`, async () => {
        // BrasilAPI v2 primeiro; o 404 dela não é confiável (devolve 404 quando os provedores dela falham),
        // então sempre tenta o ViaCEP antes de concluir.
        const b = await getJson(`https://brasilapi.com.br/api/cep/v2/${cep}`);
        if (b.ok && text(b.value.city)) {
          return {
            cep,
            rua: text(b.value.street),
            bairro: text(b.value.neighborhood),
            cidade: text(b.value.city),
            uf: text(b.value.state)?.toUpperCase() ?? null,
            codigoMunicipioIbge: null,
          };
        }
        const v = await getJson(`https://viacep.com.br/ws/${cep}/json/`);
        if (v.ok && !v.value.erro && text(v.value.localidade)) {
          return {
            cep,
            rua: text(v.value.logradouro),
            bairro: text(v.value.bairro),
            cidade: text(v.value.localidade),
            uf: text(v.value.uf)?.toUpperCase() ?? null,
            codigoMunicipioIbge: ibge(v.value.ibge),
          };
        }
        // "Não encontrado" só pelo ViaCEP (erro: true ou 404); o 404 da BrasilAPI sozinho vira 502.
        const notFound = v.ok ? Boolean(v.value.erro) : v.notFound;
        if (notFound) throw new AppError(404, ERROR_CODES.CEP_NOT_FOUND, "CEP não encontrado");
        throw new AppError(502, ERROR_CODES.CEP_LOOKUP_FAILED, "Não foi possível consultar o CEP agora. Preencha o endereço manualmente.");
      });
    },
  };
}
