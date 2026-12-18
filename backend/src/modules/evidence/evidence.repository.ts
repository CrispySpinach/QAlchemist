import { query } from '../../database/db.js';
import type { EvidenceCategory, EvidenceMimeType } from './evidence.validator.js';

export interface EvidenceRecord {
  id: string;
  bug_report_id: string;
  file_name: string;
  storage_key: string;
  storage_provider: string;
  mime_type: string;
  file_size: number;
  category: EvidenceCategory;
  created_at: string;
}

export interface EvidencePublicRecord {
  id: string;
  bug_report_id: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  category: EvidenceCategory;
  created_at: string;
}

export interface NewEvidenceRecord {
  id: string;
  bug_report_id: string;
  file_name: string;
  storage_key: string;
  storage_provider: string;
  mime_type: EvidenceMimeType;
  file_size: number;
  category: EvidenceCategory;
}

export interface EvidenceRepository {
  reportOwnedByUser(reportId: string, userId: string): Promise<boolean>;
  createMany(records: readonly NewEvidenceRecord[]): Promise<EvidencePublicRecord[]>;
  findById(reportId: string, evidenceId: string): Promise<EvidenceRecord | null>;
  deleteById(reportId: string, evidenceId: string): Promise<boolean>;
}

function toPublic(record: EvidenceRecord): EvidencePublicRecord {
  return {
    id: record.id,
    bug_report_id: record.bug_report_id,
    file_name: record.file_name,
    mime_type: record.mime_type,
    file_size: Number(record.file_size),
    category: record.category,
    created_at: record.created_at,
  };
}

export const evidenceRepository: EvidenceRepository = {
  async reportOwnedByUser(reportId, userId) {
    const result = await query(
      'SELECT br.id FROM bug_reports br JOIN projects p ON p.id = br.project_id WHERE br.id = $1 AND p.owner_user_id = $2',
      [reportId, userId],
    );
    return result.rows.length > 0;
  },

  async createMany(records) {
    if (records.length === 0) return [];
    const values: unknown[] = [];
    records.forEach((record) => {
      values.push(
        record.id,
        record.bug_report_id,
        record.file_name,
        record.storage_key,
        record.storage_provider,
        record.mime_type,
        record.file_size,
        record.category,
      );
    });
    // 8 columns above -> use 8 placeholders per row.
    const fixedPlaceholders = records.map((_, index) => {
      const base = index * 8;
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8})`;
    });
    const result = await query<EvidenceRecord>(
      `INSERT INTO evidence_files
        (id, bug_report_id, file_name, storage_key, storage_provider, mime_type, file_size, category)
       VALUES ${fixedPlaceholders.join(', ')}
       RETURNING id, bug_report_id, file_name, storage_key, storage_provider, mime_type, file_size, category, created_at`,
      values,
    );
    return result.rows.map(toPublic);
  },

  async findById(reportId, evidenceId) {
    const result = await query<EvidenceRecord>(
      `SELECT id, bug_report_id, file_name, storage_key, storage_provider, mime_type, file_size, category, created_at
       FROM evidence_files WHERE id = $1 AND bug_report_id = $2`,
      [evidenceId, reportId],
    );
    return result.rows[0] ?? null;
  },

  async deleteById(reportId, evidenceId) {
    const result = await query('DELETE FROM evidence_files WHERE id = $1 AND bug_report_id = $2', [evidenceId, reportId]);
    return (result.rowCount ?? 0) > 0;
  },
};
