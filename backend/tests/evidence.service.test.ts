import { describe, expect, it, vi } from 'vitest';
import { EvidenceService } from '../src/modules/evidence/evidence.service.js';
import type { EvidenceRecord, EvidenceRepository, NewEvidenceRecord } from '../src/modules/evidence/evidence.repository.js';
import type { ObjectStorageProvider } from '../src/modules/evidence/storage/object-storage.provider.js';

const limits = { imageMaxBytes: 1000, logMaxBytes: 200, maxFiles: 3, maxFilenameLength: 255 };
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const incoming = (name: string, type = 'image/png', data: Buffer | string = PNG) => {
  const buffer = typeof data === 'string' ? Buffer.from(data) : data;
  return { originalname: name, mimetype: type, buffer, size: buffer.length };
};

function fakeStorage() {
  const objects = new Map<string, Buffer>();
  const state = {
    objects,
    putCalls: [] as string[],
    deleteCalls: [] as string[],
    failPutOn: 0,
    failDelete: false,
    failGet: false,
  };
  const provider: ObjectStorageProvider = {
    providerId: 'mock',
    async putObject(input) {
      state.putCalls.push(input.key);
      if (state.failPutOn > 0 && state.putCalls.length === state.failPutOn) throw new Error('disk full');
      objects.set(input.key, input.data);
      return { key: input.key, size: input.data.length, contentType: input.contentType };
    },
    async getObject(input) {
      if (state.failGet) throw new Error('read failed');
      const data = objects.get(input.key);
      return data ? { data: Buffer.from(data), size: data.length } : null;
    },
    async objectExists(input) {
      return objects.has(input.key);
    },
    async deleteObject(input) {
      state.deleteCalls.push(input.key);
      if (state.failDelete) throw new Error('delete failed');
      objects.delete(input.key);
    },
  };
  return { provider, state };
}

function fakeRepository() {
  const rows = new Map<string, EvidenceRecord>();
  const state = {
    rows,
    owned: true,
    ownerId: 'user-1',
    failCreate: false,
    failDelete: false,
  };
  const repository: EvidenceRepository = {
    async reportOwnedByUser(_reportId, userId) { return state.owned && userId === state.ownerId; },
    async createMany(inputs: readonly NewEvidenceRecord[]) {
      if (state.failCreate) throw new Error('database unavailable');
      return inputs.map((input) => {
        const record: EvidenceRecord = { ...input, created_at: '2026-12-18T00:00:00.000Z' };
        rows.set(record.id, record);
        return {
          id: record.id,
          bug_report_id: record.bug_report_id,
          file_name: record.file_name,
          mime_type: record.mime_type,
          file_size: record.file_size,
          category: record.category,
          created_at: record.created_at,
        };
      });
    },
    async findById(reportId, evidenceId) {
      const row = rows.get(evidenceId);
      return row && row.bug_report_id === reportId ? row : null;
    },
    async deleteById(reportId, evidenceId) {
      if (state.failDelete) throw new Error('database delete failed');
      const row = rows.get(evidenceId);
      if (!row || row.bug_report_id !== reportId) return false;
      rows.delete(evidenceId);
      return true;
    },
  };
  return { repository, state };
}

function setup() {
  const storage = fakeStorage();
  const repo = fakeRepository();
  const service = new EvidenceService({
    repository: repo.repository,
    storage: () => storage.provider,
    limits,
  });
  return { service, storage, repo };
}

describe('EvidenceService upload lifecycle', () => {
  it('validates, writes objects, and persists provider-independent metadata', async () => {
    const { service, storage, repo } = setup();
    const evidence = await service.uploadEvidence('user-1', 'report-1', [
      incoming('shot.png'),
      incoming('app.log', 'text/plain', 'log line'),
    ]);

    expect(evidence).toHaveLength(2);
    expect(evidence[0]).toMatchObject({ bug_report_id: 'report-1', file_name: 'shot.png', mime_type: 'image/png', category: 'image' });
    expect(evidence[1]).toMatchObject({ file_name: 'app.log', mime_type: 'text/plain', category: 'log' });
    expect(JSON.stringify(evidence)).not.toContain('storage_key');
    expect(JSON.stringify(evidence)).not.toContain('storage_provider');

    expect(storage.state.putCalls).toHaveLength(2);
    const stored = [...repo.state.rows.values()];
    expect(stored).toHaveLength(2);
    for (const row of stored) {
      expect(row.storage_key).toMatch(new RegExp(`^report-1/${row.id}\\.(png|log)$`));
      expect(row.storage_key).not.toContain('shot.png');
      expect(row.storage_provider).toBe('mock');
    }
    expect(repo.state.rows.size).toBe(2);
    expect(storage.state.objects.size).toBe(2);
  });

  it('rejects uploads for a report the user does not own before writing anything', async () => {
    const { service, storage, repo } = setup();
    repo.state.owned = false;
    await expect(service.uploadEvidence('user-2', 'report-1', [incoming('shot.png')]))
      .rejects.toMatchObject({ statusCode: 404, code: 'REPORT_NOT_FOUND' });
    expect(storage.state.putCalls).toHaveLength(0);
    expect(repo.state.rows.size).toBe(0);
  });

  it('rejects invalid files before creating storage objects or metadata', async () => {
    const { service, storage, repo } = setup();
    await expect(service.uploadEvidence('user-1', 'report-1', [incoming('shot.png', 'image/png', Buffer.from('x'))]))
      .rejects.toMatchObject({ statusCode: 400, code: 'INVALID_FILE_CONTENT' });
    expect(storage.state.putCalls).toHaveLength(0);
    expect(repo.state.rows.size).toBe(0);
  });

  it('accepts an empty upload without touching storage', async () => {
    const { service, storage, repo } = setup();
    await expect(service.uploadEvidence('user-1', 'report-1', [])).resolves.toEqual([]);
    expect(storage.state.putCalls).toHaveLength(0);
    expect(repo.state.rows.size).toBe(0);
  });

  it('cleans up earlier objects when storage fails mid-upload', async () => {
    const { service, storage, repo } = setup();
    storage.state.failPutOn = 2;
    await expect(service.uploadEvidence('user-1', 'report-1', [incoming('a.png'), incoming('b.png')]))
      .rejects.toMatchObject({ statusCode: 500, code: 'STORAGE_ERROR' });
    expect(storage.state.putCalls).toHaveLength(2);
    expect(storage.state.deleteCalls).toEqual([storage.state.putCalls[0]]);
    expect(storage.state.objects.size).toBe(0);
    expect(repo.state.rows.size).toBe(0);
  });

  it('deletes written objects when metadata persistence fails', async () => {
    const { service, storage, repo } = setup();
    repo.state.failCreate = true;
    await expect(service.uploadEvidence('user-1', 'report-1', [incoming('a.png'), incoming('b.png')]))
      .rejects.toThrow('database unavailable');
    expect(storage.state.putCalls).toHaveLength(2);
    expect(storage.state.deleteCalls.sort()).toEqual([...storage.state.putCalls].sort());
    expect(storage.state.objects.size).toBe(0);
  });

  it('keeps duplicate filenames distinct through server-generated keys', async () => {
    const { service, storage, repo } = setup();
    const first = await service.uploadEvidence('user-1', 'report-1', [incoming('same.png')]);
    const second = await service.uploadEvidence('user-1', 'report-1', [incoming('same.png')]);
    expect(first[0].id).not.toBe(second[0].id);
    const keys = [...repo.state.rows.values()].map((r) => r.storage_key);
    expect(new Set(keys).size).toBe(2);
    expect(storage.state.objects.size).toBe(2);
  });
});

describe('EvidenceService retrieval', () => {
  it('returns the bytes for an authorized owner', async () => {
    const { service } = setup();
    const [evidence] = await service.uploadEvidence('user-1', 'report-1', [incoming('shot.png')]);
    const download = await service.getEvidenceForDownload('user-1', 'report-1', evidence.id);
    expect(download.data.equals(PNG)).toBe(true);
    expect(download.record.file_name).toBe('shot.png');
  });

  it('rejects unauthorized retrieval and missing evidence', async () => {
    const { service, repo } = setup();
    const [evidence] = await service.uploadEvidence('user-1', 'report-1', [incoming('shot.png')]);
    await expect(service.getEvidenceForDownload('user-2', 'report-1', evidence.id))
      .rejects.toMatchObject({ statusCode: 404, code: 'REPORT_NOT_FOUND' });
    await expect(service.getEvidenceForDownload('user-1', 'report-1', 'missing'))
      .rejects.toMatchObject({ statusCode: 404, code: 'EVIDENCE_NOT_FOUND' });
    repo.state.owned = true;
    await expect(service.getEvidenceForDownload('user-1', 'other-report', evidence.id))
      .rejects.toMatchObject({ statusCode: 404, code: 'EVIDENCE_NOT_FOUND' });
  });

  it('reports a missing underlying file as not found', async () => {
    const { service, storage } = setup();
    const [evidence] = await service.uploadEvidence('user-1', 'report-1', [incoming('shot.png')]);
    storage.state.objects.clear();
    await expect(service.getEvidenceForDownload('user-1', 'report-1', evidence.id))
      .rejects.toMatchObject({ statusCode: 404, code: 'EVIDENCE_NOT_FOUND' });
  });

  it('normalizes retrieval storage failures without leaking details', async () => {
    const { service, storage } = setup();
    const [evidence] = await service.uploadEvidence('user-1', 'report-1', [incoming('shot.png')]);
    storage.state.failGet = true;
    const error = await service.getEvidenceForDownload('user-1', 'report-1', evidence.id).catch((e) => e);
    expect(error).toMatchObject({ statusCode: 500, code: 'STORAGE_ERROR' });
    expect(error.message).not.toContain('read failed');
  });
});

describe('EvidenceService deletion', () => {
  it('deletes the object and metadata for the owner', async () => {
    const { service, storage, repo } = setup();
    const [evidence] = await service.uploadEvidence('user-1', 'report-1', [incoming('shot.png')]);
    await service.deleteEvidence('user-1', 'report-1', evidence.id);
    expect(storage.state.objects.size).toBe(0);
    expect(repo.state.rows.size).toBe(0);
  });

  it('rejects unauthorized deletion without touching the object or metadata', async () => {
    const { service, storage, repo } = setup();
    const [evidence] = await service.uploadEvidence('user-1', 'report-1', [incoming('shot.png')]);
    await expect(service.deleteEvidence('user-2', 'report-1', evidence.id))
      .rejects.toMatchObject({ statusCode: 404, code: 'REPORT_NOT_FOUND' });
    expect(storage.state.objects.size).toBe(1);
    expect(repo.state.rows.size).toBe(1);
  });

  it('deletes metadata safely when the underlying file is already missing', async () => {
    const { service, storage, repo } = setup();
    const [evidence] = await service.uploadEvidence('user-1', 'report-1', [incoming('shot.png')]);
    storage.state.objects.clear();
    await expect(service.deleteEvidence('user-1', 'report-1', evidence.id)).resolves.toBeUndefined();
    expect(repo.state.rows.size).toBe(0);
  });

  it('leaves metadata intact when storage deletion fails', async () => {
    const { service, storage, repo } = setup();
    const [evidence] = await service.uploadEvidence('user-1', 'report-1', [incoming('shot.png')]);
    storage.state.failDelete = true;
    await expect(service.deleteEvidence('user-1', 'report-1', evidence.id))
      .rejects.toMatchObject({ statusCode: 500, code: 'STORAGE_ERROR' });
    expect(repo.state.rows.size).toBe(1);
  });

  it('surfaces metadata deletion failure instead of reporting success', async () => {
    const { service, repo } = setup();
    const [evidence] = await service.uploadEvidence('user-1', 'report-1', [incoming('shot.png')]);
    repo.state.failDelete = true;
    await expect(service.deleteEvidence('user-1', 'report-1', evidence.id)).rejects.toThrow('database delete failed');
  });
});

// Keep the spy import used to make future logging assertions straightforward.
void vi;
