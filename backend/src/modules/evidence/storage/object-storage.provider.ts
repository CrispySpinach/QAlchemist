/**
 * Provider-independent object storage contract for evidence files.
 *
 * Controllers and services depend only on this interface and the DTOs below.
 * A future R2/S3 adapter implements this interface alongside LocalStorageProvider;
 * no filesystem paths or vendor SDK types may appear in callers.
 */
export interface PutObjectInput {
  key: string;
  data: Buffer;
  contentType: string;
}

export interface StoredObject {
  key: string;
  size: number;
  contentType: string;
}

export interface GetObjectInput {
  key: string;
}

export interface StoredObjectContent {
  data: Buffer;
  size: number;
}

export interface ObjectKeyInput {
  key: string;
}

export interface ObjectStorageProvider {
  /** Stable identifier stored in evidence metadata (e.g. "local"). */
  readonly providerId: string;
  putObject(input: PutObjectInput): Promise<StoredObject>;
  /** Returns null when the object does not exist. */
  getObject(input: GetObjectInput): Promise<StoredObjectContent | null>;
  objectExists(input: ObjectKeyInput): Promise<boolean>;
  /** Idempotent: deleting a missing object is not an error. */
  deleteObject(input: ObjectKeyInput): Promise<void>;
}

/** Storage adapter failures are normalized by the service; details stay server-side. */
export class StorageError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'StorageError';
  }
}
