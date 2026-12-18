import crypto from 'node:crypto';
import { loadConfig } from '../../config/env.js';
import { AppError } from '../../middleware/errors.js';
import { evidenceRepository, type EvidencePublicRecord, type EvidenceRecord, type EvidenceRepository, type NewEvidenceRecord } from './evidence.repository.js';
import { EvidenceValidator, MAX_FILENAME_LENGTH, type EvidenceLimits, type IncomingEvidenceFile, type ValidatedEvidenceFile } from './evidence.validator.js';
import { getStorageProvider } from './storage/index.js';
import type { ObjectStorageProvider } from './storage/object-storage.provider.js';

export interface EvidenceServiceOptions {
  repository: EvidenceRepository;
  storage: (providerId?: string) => ObjectStorageProvider;
  limits: EvidenceLimits;
}

export interface EvidenceDownload {
  record: EvidenceRecord;
  data: Buffer;
}

export class EvidenceService {
  private readonly validator: EvidenceValidator;

  constructor(private readonly options: EvidenceServiceOptions) {
    this.validator = new EvidenceValidator(options.limits);
  }

  validateFiles(files: readonly IncomingEvidenceFile[]): ValidatedEvidenceFile[] {
    return this.validator.validateFiles(files);
  }

  /** Persist already-validated files; used by the widget route before/around report creation. */
  async storeValidatedFiles(reportId: string, files: readonly ValidatedEvidenceFile[]): Promise<EvidencePublicRecord[]> {
    if (files.length === 0) return [];
    const provider = this.options.storage();
    const writtenKeys: string[] = [];
    const rows: NewEvidenceRecord[] = files.map((file) => {
      const id = crypto.randomUUID();
      return {
        id,
        bug_report_id: reportId,
        file_name: file.fileName,
        storage_key: `${reportId}/${id}${this.validator.storageExtension(file)}`,
        storage_provider: provider.providerId,
        mime_type: file.mimeType,
        file_size: file.size,
        category: file.category,
      };
    });

    try {
      for (const [index, row] of rows.entries()) {
        await provider.putObject({
          key: row.storage_key,
          data: files[index].buffer,
          contentType: row.mime_type,
        });
        writtenKeys.push(row.storage_key);
      }
    } catch (error) {
      await this.cleanupObjects(provider, writtenKeys, reportId);
      throw this.storageFailure(error);
    }

    try {
      return await this.options.repository.createMany(rows);
    } catch (error) {
      await this.cleanupObjects(provider, writtenKeys, reportId);
      throw error;
    }
  }

  async uploadEvidence(userId: string, reportId: string, files: readonly IncomingEvidenceFile[]): Promise<EvidencePublicRecord[]> {
    await this.assertReportOwned(userId, reportId);
    const validated = this.validateFiles(files);
    return this.storeValidatedFiles(reportId, validated);
  }

  async getEvidenceForDownload(userId: string, reportId: string, evidenceId: string): Promise<EvidenceDownload> {
    await this.assertReportOwned(userId, reportId);
    const record = await this.options.repository.findById(reportId, evidenceId);
    if (!record) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Evidence not found');
    let content;
    try {
      content = await this.options.storage(record.storage_provider).getObject({ key: record.storage_key });
    } catch (error) {
      throw this.storageFailure(error);
    }
    if (!content) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Evidence file not found in storage');
    return { record, data: content.data };
  }

  async deleteEvidence(userId: string, reportId: string, evidenceId: string): Promise<void> {
    await this.assertReportOwned(userId, reportId);
    const record = await this.options.repository.findById(reportId, evidenceId);
    if (!record) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Evidence not found');
    try {
      await this.options.storage(record.storage_provider).deleteObject({ key: record.storage_key });
    } catch (error) {
      throw this.storageFailure(error);
    }
    const deleted = await this.options.repository.deleteById(reportId, evidenceId);
    if (!deleted) throw new AppError(404, 'EVIDENCE_NOT_FOUND', 'Evidence not found');
  }

  private async assertReportOwned(userId: string, reportId: string): Promise<void> {
    const owned = await this.options.repository.reportOwnedByUser(reportId, userId);
    if (!owned) throw new AppError(404, 'REPORT_NOT_FOUND', 'Bug report not found');
  }

  private async cleanupObjects(provider: ObjectStorageProvider, keys: readonly string[], reportId: string): Promise<void> {
    for (const key of keys) {
      try {
        await provider.deleteObject({ key });
      } catch (error) {
        // Never hide the original failure; surface cleanup failure in server logs only.
        console.error(JSON.stringify({
          level: 'error',
          event: 'evidence_cleanup_failed',
          reportId,
          error: error instanceof Error ? error.name : 'unknown',
        }));
      }
    }
  }

  private storageFailure(error: unknown): AppError {
    console.error(JSON.stringify({
      level: 'error',
      event: 'evidence_storage_operation_failed',
      error: error instanceof Error ? error.name : 'unknown',
    }));
    return new AppError(500, 'STORAGE_ERROR', 'Evidence storage operation failed');
  }
}

export function createEvidenceService(options: EvidenceServiceOptions): EvidenceService {
  return new EvidenceService(options);
}

export function getEvidenceService(): EvidenceService {
  const config = loadConfig();
  return createEvidenceService({
    repository: evidenceRepository,
    storage: getStorageProvider,
    limits: {
      imageMaxBytes: config.IMAGE_MAX_BYTES,
      logMaxBytes: config.LOG_MAX_BYTES,
      maxFiles: config.EVIDENCE_MAX_FILES,
      maxFilenameLength: MAX_FILENAME_LENGTH,
    },
  });
}
