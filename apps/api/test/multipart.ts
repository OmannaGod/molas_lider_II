import { Readable } from "node:stream";
import type { Storage } from "../src/lib/storage";
/** Helpers de teste para uploads multipart (reaproveitar nos módulos com anexos). */

const pad = (head: Buffer | string, size = 2048) => {
  const h = typeof head === "string" ? Buffer.from(head, "latin1") : head;
  return Buffer.concat([h, Buffer.alloc(Math.max(0, size - h.length), 0x20)]);
};
export { pad };
export const PDF = pad("%PDF-1.7\n1 0 obj\n");
export const PNG = pad(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
export const JPEG = pad(Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
export const ZIP = pad(Buffer.from([0x50, 0x4b, 0x03, 0x04]));

export type FilePart = { name: string; content: Buffer; field?: string };
let boundaryN = 0;

export function multipart(files: FilePart[], fields: Record<string, string> = {}) {
  const boundary = `----molastest${++boundaryN}`;
  const chunks: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  for (const f of files) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${f.field ?? "files"}"; filename="${f.name}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
      ),
      f.content,
      Buffer.from("\r\n"),
    );
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { payload: Buffer.concat(chunks), headers: { "content-type": `multipart/form-data; boundary=${boundary}` } };
}

/** Storage em memória para testes de upload/download. */
export function memoryStorage(): Storage & { objects: Map<string, Buffer> } {
  const objects = new Map<string, Buffer>();
  return {
    bucket: "mem",
    objects,
    async put(key, body) {
      objects.set(key, body);
    },
    async get(key) {
      const buf = objects.get(key);
      return buf ? { body: Readable.from(buf), contentLength: buf.length } : null;
    },
    async delete(key) {
      objects.delete(key);
    },
    async deleteMany(keys) {
      keys.forEach((k) => objects.delete(k));
      return [];
    },
    async ensureBucket() {},
  };
}
