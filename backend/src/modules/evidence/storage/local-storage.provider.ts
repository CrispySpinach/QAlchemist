import crypto from 'node:crypto';
import { access, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  StorageError,
  type GetObjectInput,
  type ObjectKeyInput,
  type ObjectStorageProvider,
  type PutObjectInput,
  type StoredObject,
  type StoredObjectContent,
} from './object-storage.provider.js';

function isMissingFile(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT';
}

/**
 * Local filesystem adapter. All path handling and Node fs calls live here;
 * callers only see provider-neutral object keys.
 */
export class LocalStorageProvider implements ObjectStorageProvider {
  readonly providerId = 'local';
  private readonly root: string;

  constructor(directory: string) {
    const trimmed = directory.trim();
    if (!trimmed) throw new StorageError('Local storage directory is required');
    const resolved = path.resolve(trimmed);
    if (resolved === path.parse(resolved).root) {
      throw new StorageError('Local storage directory must not be the filesystem root');
    }
    this.root = resolved;
  }

  private resolveKey(key: string): string {
    if (!key || key.includes('\0') || path.isAbsolute(key) || key.includes('\\')) {
      throw new StorageError('Invalid storage object key');
    }
    const target = path.resolve(this.root, key);
    if (target !== this.root && !target.startsWith(this.root + path.sep)) {
      throw new StorageError('Storage object key escapes the storage root');
    }
    return target;
  }

  async putObject(input: PutObjectInput): Promise<StoredObject> {
    const target = this.resolveKey(input.key);
    const directory = path.dirname(target);
    const temporary = `${target}.${crypto.randomUUID()}.tmp`;
    try {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      // Write then rename so a crash/failure never leaves a partial object at the final key.
      await writeFile(temporary, input.data, { mode: 0o600 });
      await rename(temporary, target);
      return { key: input.key, size: input.data.length, contentType: input.contentType };
    } catch (error) {
      await unlink(temporary).catch(() => undefined);
      throw new StorageError('Failed to write storage object', { cause: error });
    }
  }

  async getObject(input: GetObjectInput): Promise<StoredObjectContent | null> {
    const target = this.resolveKey(input.key);
    try {
      const data = await readFile(target);
      return { data, size: data.length };
    } catch (error) {
      if (isMissingFile(error)) return null;
      throw new StorageError('Failed to read storage object', { cause: error });
    }
  }

  async objectExists(input: ObjectKeyInput): Promise<boolean> {
    const target = this.resolveKey(input.key);
    try {
      await access(target);
      return true;
    } catch (error) {
      if (isMissingFile(error)) return false;
      throw new StorageError('Failed to inspect storage object', { cause: error });
    }
  }

  async deleteObject(input: ObjectKeyInput): Promise<void> {
    const target = this.resolveKey(input.key);
    try {
      await unlink(target);
    } catch (error) {
      if (isMissingFile(error)) return;
      throw new StorageError('Failed to delete storage object', { cause: error });
    }
  }
}
