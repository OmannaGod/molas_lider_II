import { z } from "zod";

export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
/** Padrão de anexos por registro (cada módulo pode definir o seu). */
export const ATTACHMENT_MAX_PER_ITEM = 5;

export type AttachmentKind = "pdf" | "png" | "jpeg" | "xlsx" | "xlsm";

export const ATTACHMENT_TYPES: Record<AttachmentKind, { extensions: string[]; mimeType: string; inline: boolean }> = {
  pdf: { extensions: ["pdf"], mimeType: "application/pdf", inline: true },
  png: { extensions: ["png"], mimeType: "image/png", inline: true },
  jpeg: { extensions: ["jpg", "jpeg"], mimeType: "image/jpeg", inline: true },
  xlsx: { extensions: ["xlsx"], mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", inline: false },
  xlsm: { extensions: ["xlsm"], mimeType: "application/vnd.ms-excel.sheet.macroEnabled.12", inline: false },
};

/** Extensões aceitas (para o `accept` do input): ".pdf,.png,.jpg,.jpeg,.xlsx,.xlsm". */
export const ATTACHMENT_ACCEPT = Object.values(ATTACHMENT_TYPES)
  .flatMap((t) => t.extensions.map((e) => `.${e}`))
  .join(",");

/** Tipo pelo nome do arquivo (última extensão). null = não permitido. */
export function attachmentKindFromFileName(fileName: string): { kind: AttachmentKind; mimeType: string } | null {
  const m = /\.([A-Za-z0-9]+)$/.exec(fileName.trim());
  if (!m) return null;
  const ext = m[1]!.toLowerCase();
  for (const [kind, t] of Object.entries(ATTACHMENT_TYPES) as [AttachmentKind, (typeof ATTACHMENT_TYPES)[AttachmentKind]][]) {
    if (t.extensions.includes(ext)) return { kind, mimeType: t.mimeType };
  }
  return null;
}

export const attachmentSchema = z.object({
  id: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
  size: z.number().int(),
  createdAt: z.string(),
  createdBy: z.object({ id: z.string(), name: z.string() }).nullable(),
});
export type Attachment = z.infer<typeof attachmentSchema>;

export const attachmentListResponseSchema = z.object({ data: z.array(attachmentSchema) });
export type AttachmentListResponse = z.infer<typeof attachmentListResponseSchema>;

export const attachmentDownloadQuerySchema = z.object({
  /** true = Content-Disposition inline (só PDF/PNG/JPEG). */
  inline: z
    .enum(["true", "false"], { error: "Use true ou false" })
    .transform((v) => v === "true")
    .default(false),
});
