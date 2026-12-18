import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  StorageError,
  type GetObjectInput,
  type ObjectKeyInput,
  type ObjectStorageProvider,
  type PutObjectInput,
  type StoredObject,
  type StoredObjectContent,
} from './object-storage.provider.js';

export interface R2StorageOptions {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
  /** Test seam; production creates its own S3Client. */
  client?: S3Client;
}

function isNotFound(error: unknown): boolean {
  const e = error as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } } | undefined;
  return e?.$metadata?.httpStatusCode === 404
    || e?.name === 'NoSuchKey'
    || e?.name === 'NotFound'
    || e?.Code === 'NoSuchKey'
    || e?.Code === 'NotFound';
}

function assertObjectKey(key: string): void {
  const segments = key.split('/');
  if (!key || key.startsWith('/') || key.includes('\0') || key.includes('\\')
    || segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
    throw new StorageError('Invalid storage object key');
  }
}

function normalizeEndpoint(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) throw new StorageError('R2 endpoint is required');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new StorageError('R2 endpoint must be a valid URL');
  }
  if (parsed.protocol !== 'https:') throw new StorageError('R2 endpoint must use https');
  return trimmed;
}

/**
 * Cloudflare R2 adapter over the S3-compatible API. All AWS SDK usage lives
 * here; callers only see the provider-neutral ObjectStorageProvider contract.
 */
export class R2StorageProvider implements ObjectStorageProvider {
  readonly providerId = 'r2';
  private readonly bucket: string;
  private readonly client: S3Client;

  constructor(options: R2StorageOptions) {
    const endpoint = normalizeEndpoint(options.endpoint);
    const bucket = options.bucket.trim();
    const accessKeyId = options.accessKeyId.trim();
    const secretAccessKey = options.secretAccessKey.trim();
    if (!bucket) throw new StorageError('R2_BUCKET_NAME is required');
    if (!accessKeyId || !secretAccessKey) {
      throw new StorageError('R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY are required');
    }
    this.bucket = bucket;
    this.client = options.client ?? new S3Client({
      region: options.region?.trim() || 'auto',
      endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
      // R2 does not require flexible checksums; avoid extra default checksum headers.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  async putObject(input: PutObjectInput): Promise<StoredObject> {
    assertObjectKey(input.key);
    try {
      await this.client.send(new PutObjectCommand({
        Bucket: this.bucket,
        Key: input.key,
        Body: input.data,
        ContentType: input.contentType,
        ContentLength: input.data.length,
      }));
      return { key: input.key, size: input.data.length, contentType: input.contentType };
    } catch (error) {
      throw new StorageError('Failed to write storage object', { cause: error });
    }
  }

  async getObject(input: GetObjectInput): Promise<StoredObjectContent | null> {
    assertObjectKey(input.key);
    try {
      const response = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: input.key }));
      const body = response.Body as { transformToByteArray?: () => Promise<Uint8Array> } | undefined;
      if (!body?.transformToByteArray) throw new StorageError('R2 returned an empty object body');
      const bytes = await body.transformToByteArray();
      const data = Buffer.from(bytes);
      return { data, size: data.length };
    } catch (error) {
      if (isNotFound(error)) return null;
      if (error instanceof StorageError) throw error;
      throw new StorageError('Failed to read storage object', { cause: error });
    }
  }

  async objectExists(input: ObjectKeyInput): Promise<boolean> {
    assertObjectKey(input.key);
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: input.key }));
      return true;
    } catch (error) {
      if (isNotFound(error)) return false;
      throw new StorageError('Failed to inspect storage object', { cause: error });
    }
  }

  async deleteObject(input: ObjectKeyInput): Promise<void> {
    assertObjectKey(input.key);
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: input.key }));
    } catch (error) {
      if (isNotFound(error)) return;
      throw new StorageError('Failed to delete storage object', { cause: error });
    }
  }
}
