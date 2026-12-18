import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { R2StorageProvider } from '../src/modules/evidence/storage/r2-storage.provider.js';
import { StorageError } from '../src/modules/evidence/storage/object-storage.provider.js';
import { createStorageProvider } from '../src/modules/evidence/storage/index.js';

const baseOptions = {
  endpoint: 'https://acct.r2.cloudflarestorage.com',
  bucket: 'evidence-bucket',
  accessKeyId: 'access-key',
  secretAccessKey: 'secret-key',
  region: 'auto',
};

function makeProvider() {
  const client = new S3Client({ region: 'auto', credentials: { accessKeyId: 'a', secretAccessKey: 'b' } });
  const send = vi.fn();
  client.send = send as unknown as S3Client['send'];
  const provider = new R2StorageProvider({ ...baseOptions, client });
  return { provider, send };
}

afterEach(() => vi.restoreAllMocks());

describe('R2StorageProvider', () => {
  it('uploads objects with the S3 PutObject command', async () => {
    const { provider, send } = makeProvider();
    send.mockResolvedValue({});
    const data = Buffer.from('hello');
    const result = await provider.putObject({ key: 'report-1/evidence-1.png', data, contentType: 'image/png' });
    expect(result).toEqual({ key: 'report-1/evidence-1.png', size: 5, contentType: 'image/png' });
    const command = send.mock.calls[0][0] as PutObjectCommand;
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: 'evidence-bucket',
      Key: 'report-1/evidence-1.png',
      Body: data,
      ContentType: 'image/png',
      ContentLength: 5,
    });
  });

  it('downloads objects and returns null for missing keys', async () => {
    const { provider, send } = makeProvider();
    send.mockResolvedValueOnce({
      Body: { transformToByteArray: async () => new Uint8Array(Buffer.from('file-bytes')) },
    });
    const object = await provider.getObject({ key: 'report-1/file.png' });
    expect(object?.size).toBe(10);
    expect(object?.data.toString()).toBe('file-bytes');
    expect((send.mock.calls[0][0] as GetObjectCommand).input).toMatchObject({ Bucket: 'evidence-bucket', Key: 'report-1/file.png' });

    send.mockRejectedValueOnce(Object.assign(new Error('not found'), { name: 'NoSuchKey', $metadata: { httpStatusCode: 404 } }));
    await expect(provider.getObject({ key: 'missing.png' })).resolves.toBeNull();
  });

  it('checks existence with HEAD and treats 404 as false', async () => {
    const { provider, send } = makeProvider();
    send.mockResolvedValueOnce({});
    await expect(provider.objectExists({ key: 'present.png' })).resolves.toBe(true);
    expect(send.mock.calls[0][0]).toBeInstanceOf(HeadObjectCommand);

    send.mockRejectedValueOnce(Object.assign(new Error('missing'), { name: 'NotFound', $metadata: { httpStatusCode: 404 } }));
    await expect(provider.objectExists({ key: 'missing.png' })).resolves.toBe(false);
  });

  it('deletes idempotently and wraps provider failures', async () => {
    const { provider, send } = makeProvider();
    send.mockResolvedValueOnce({});
    await expect(provider.deleteObject({ key: 'old.png' })).resolves.toBeUndefined();
    expect(send.mock.calls[0][0]).toBeInstanceOf(DeleteObjectCommand);

    send.mockRejectedValueOnce(Object.assign(new Error('missing'), { $metadata: { httpStatusCode: 404 } }));
    await expect(provider.deleteObject({ key: 'missing.png' })).resolves.toBeUndefined();

    send.mockRejectedValueOnce(new Error('network down'));
    await expect(provider.putObject({ key: 'x/y.png', data: Buffer.from('x'), contentType: 'image/png' }))
      .rejects.toBeInstanceOf(StorageError);
    send.mockRejectedValueOnce(new Error('network down'));
    await expect(provider.getObject({ key: 'x/y.png' })).rejects.toBeInstanceOf(StorageError);
    send.mockRejectedValueOnce(new Error('network down'));
    await expect(provider.objectExists({ key: 'x/y.png' })).rejects.toBeInstanceOf(StorageError);
    send.mockRejectedValueOnce(new Error('network down'));
    await expect(provider.deleteObject({ key: 'x/y.png' })).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects invalid configuration and unsafe keys', async () => {
    expect(() => new R2StorageProvider({ ...baseOptions, bucket: '' })).toThrow(StorageError);
    expect(() => new R2StorageProvider({ ...baseOptions, accessKeyId: '' })).toThrow(StorageError);
    expect(() => new R2StorageProvider({ ...baseOptions, endpoint: '' })).toThrow(StorageError);
    expect(() => new R2StorageProvider({ ...baseOptions, endpoint: 'http://insecure.example' })).toThrow(StorageError);
    const { provider } = makeProvider();
    for (const key of ['', '/absolute', '../escape', 'a//b', 'a\\b', 'a/./b']) {
      await expect(provider.putObject({ key, data: Buffer.from('x'), contentType: 'text/plain' })).rejects.toBeInstanceOf(StorageError);
    }
  });

  it('exposes the r2 provider id and endpoint configuration', () => {
    const { provider } = makeProvider();
    expect(provider.providerId).toBe('r2');
  });

  it('is selected by the storage factory without touching local disk', () => {
    const provider = createStorageProvider({
      STORAGE_PROVIDER: 'r2',
      UPLOAD_DIR: './storage/uploads',
      R2_ACCOUNT_ID: 'acct',
      R2_ACCESS_KEY_ID: 'key',
      R2_SECRET_ACCESS_KEY: 'secret',
      R2_BUCKET_NAME: 'evidence-bucket',
      R2_ENDPOINT: 'https://acct.r2.cloudflarestorage.com',
      R2_REGION: 'auto',
    });
    expect(provider.providerId).toBe('r2');
    expect(() => createStorageProvider({
      STORAGE_PROVIDER: 'r2',
      UPLOAD_DIR: './storage/uploads',
      R2_ACCOUNT_ID: '',
      R2_ACCESS_KEY_ID: '',
      R2_SECRET_ACCESS_KEY: '',
      R2_BUCKET_NAME: '',
      R2_ENDPOINT: '',
      R2_REGION: 'auto',
    })).toThrow(StorageError);
  });
});
