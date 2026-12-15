import type { Readable } from "node:stream";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { Env } from "../config/env";

/** Storage de objetos (S3/RustFS) usado pelos anexos. */
export interface Storage {
  readonly bucket: string;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** null = objeto não existe. */
  get(key: string): Promise<{ body: Readable; contentLength?: number } | null>;
  delete(key: string): Promise<void>;
  /** Apaga vários; devolve as chaves que falharam. */
  deleteMany(keys: string[]): Promise<string[]>;
  /** Cria o bucket se não existir (testes / dev). */
  ensureBucket(): Promise<void>;
}

type S3Env = Pick<Env, "S3_ENDPOINT" | "S3_REGION" | "S3_BUCKET" | "S3_ACCESS_KEY" | "S3_SECRET_KEY" | "S3_FORCE_PATH_STYLE">;

const isNotFound = (err: unknown) => {
  const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
  return e?.name === "NoSuchKey" || e?.name === "NotFound" || e?.$metadata?.httpStatusCode === 404;
};

/** null se o S3 não estiver configurado (rotas de anexo respondem 503). */
export function createStorage(env: S3Env): Storage | null {
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY } = env;
  if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY || !S3_SECRET_KEY) return null;

  const client = new S3Client({
    endpoint: S3_ENDPOINT,
    region: env.S3_REGION,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    credentials: { accessKeyId: S3_ACCESS_KEY, secretAccessKey: S3_SECRET_KEY },
    // RustFS: checksums opcionais do SDK novo só quando exigidos
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  const Bucket = S3_BUCKET;

  return {
    bucket: Bucket,
    async put(key, body, contentType) {
      await client.send(new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType, ContentLength: body.length }));
    },
    async get(key) {
      try {
        const res = await client.send(new GetObjectCommand({ Bucket, Key: key }));
        return { body: res.Body as Readable, contentLength: res.ContentLength };
      } catch (err) {
        if (isNotFound(err)) return null;
        throw err;
      }
    },
    async delete(key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },
    async deleteMany(keys) {
      if (keys.length === 0) return [];
      try {
        const res = await client.send(
          new DeleteObjectsCommand({ Bucket, Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true } }),
        );
        return (res.Errors ?? []).map((e) => e.Key ?? "?");
      } catch {
        // fallback: um por um
        const failed: string[] = [];
        for (const key of keys) {
          await client.send(new DeleteObjectCommand({ Bucket, Key: key })).catch(() => failed.push(key));
        }
        return failed;
      }
    },
    async ensureBucket() {
      try {
        await client.send(new HeadBucketCommand({ Bucket }));
      } catch (err) {
        if (!isNotFound(err)) throw err;
        await client.send(new CreateBucketCommand({ Bucket }));
      }
    },
  };
}
