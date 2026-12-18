import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalStorageProvider } from '../src/modules/evidence/storage/local-storage.provider.js';
import { StorageError } from '../src/modules/evidence/storage/object-storage.provider.js';

let dir: string;
let provider: LocalStorageProvider;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'qalchemist-storage-test-'));
  provider = new LocalStorageProvider(dir);
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('LocalStorageProvider', () => {
  it('writes and reads an object under a nested key', async () => {
    const data = Buffer.from('payload');
    const stored = await provider.putObject({ key: 'report-1/evidence-1.png', data, contentType: 'image/png' });
    expect(stored).toEqual({ key: 'report-1/evidence-1.png', size: data.length, contentType: 'image/png' });
    expect(await provider.objectExists({ key: 'report-1/evidence-1.png' })).toBe(true);
    const object = await provider.getObject({ key: 'report-1/evidence-1.png' });
    expect(object?.data.equals(data)).toBe(true);
  });

  it('returns null for a missing object and treats delete as idempotent', async () => {
    expect(await provider.getObject({ key: 'missing/file.png' })).toBeNull();
    expect(await provider.objectExists({ key: 'missing/file.png' })).toBe(false);
    await expect(provider.deleteObject({ key: 'missing/file.png' })).resolves.toBeUndefined();
  });

  it('deletes an existing object', async () => {
    await provider.putObject({ key: 'a/b.png', data: Buffer.from('x'), contentType: 'image/png' });
    await provider.deleteObject({ key: 'a/b.png' });
    expect(await provider.objectExists({ key: 'a/b.png' })).toBe(false);
  });

  it('rejects keys that traverse outside the storage root', async () => {
    await expect(provider.putObject({ key: '../escape.png', data: Buffer.from('x'), contentType: 'image/png' }))
      .rejects.toBeInstanceOf(StorageError);
    await expect(provider.getObject({ key: '/etc/passwd' })).rejects.toBeInstanceOf(StorageError);
    await expect(provider.deleteObject({ key: 'a/../../escape.png' })).rejects.toBeInstanceOf(StorageError);
    await expect(provider.getObject({ key: 'a\\b.png' })).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects an empty directory or the filesystem root', () => {
    expect(() => new LocalStorageProvider('   ')).toThrow(StorageError);
    expect(() => new LocalStorageProvider('/')).toThrow(StorageError);
  });

  it('does not expose absolute paths in results', async () => {
    const stored = await provider.putObject({ key: 'r/f.txt', data: Buffer.from('x'), contentType: 'text/plain' });
    expect(JSON.stringify(stored)).not.toContain(dir);
  });

  it('normalizes underlying read failures into StorageError', async () => {
    // A directory where a file is expected causes a non-ENOENT read error.
    const blocker = new LocalStorageProvider(dir);
    await expect(blocker.getObject({ key: '' })).rejects.toBeInstanceOf(StorageError);
    await writeFile(path.join(dir, 'nested'), 'x');
    await expect(blocker.putObject({ key: 'nested/child.txt', data: Buffer.from('x'), contentType: 'text/plain' }))
      .rejects.toBeInstanceOf(StorageError);
  });
});
