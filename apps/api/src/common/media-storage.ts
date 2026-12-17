import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { Readable } from "node:stream";

/**
 * Private S3 bucket (Garage) for uploaded files. Objects are never public: the API
 * streams them back after its own permission check.
 */
@Injectable()
export class MediaStorage {
  private readonly logger = new Logger(MediaStorage.name);
  private client: S3Client | null = null;

  private get bucket(): string {
    return process.env.S3_BUCKET ?? "";
  }

  private s3(): S3Client {
    const { S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
    if (!S3_ENDPOINT || !this.bucket || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) {
      throw new ServiceUnavailableException("ยังไม่ได้ตั้งค่าที่เก็บรูปภาพ");
    }
    this.client ??= new S3Client({
      endpoint: S3_ENDPOINT,
      region: process.env.S3_REGION || "garage",
      forcePathStyle: true,
      credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY },
    });
    return this.client;
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.s3().send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }));
  }

  async get(key: string): Promise<Readable> {
    const object = await this.s3().send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    return object.Body as Readable;
  }

  /** Best effort: a leftover object costs storage but must not fail the request that removed its row. */
  async remove(keys: readonly string[]): Promise<void> {
    for (const key of keys) {
      await this.s3().send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }))
        .catch((error: unknown) => this.logger.warn(`Could not delete ${key}: ${String(error)}`));
    }
  }
}
