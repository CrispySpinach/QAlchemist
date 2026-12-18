-- Evidence metadata becomes provider-independent: an object key resolved by the
-- configured storage adapter instead of an absolute local filesystem path.
ALTER TABLE evidence_files RENAME COLUMN storage_path TO storage_key;
UPDATE evidence_files
  SET storage_key = COALESCE(substring(storage_key from '([^/]+/[^/]+)$'), storage_key)
  WHERE storage_key LIKE '/%';
ALTER TABLE evidence_files
  ADD COLUMN storage_provider VARCHAR(50) NOT NULL DEFAULT 'local',
  ADD COLUMN category VARCHAR(20) NOT NULL DEFAULT 'image' CHECK (category IN ('image', 'log'));
UPDATE evidence_files
  SET category = CASE WHEN mime_type LIKE 'image/%' THEN 'image' ELSE 'log' END;
