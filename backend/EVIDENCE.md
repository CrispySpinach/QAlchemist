# Evidence Module (Local Storage)

Status: implemented with `LocalStorageProvider`. No cloud/object-storage SDK or R2/S3/Supabase integration exists in this phase.

## 1. Architecture

```text
HTTP request
  └─ EvidenceController        backend/src/modules/evidence/evidence.controller.ts
       └─ EvidenceService      backend/src/modules/evidence/evidence.service.ts
            ├─ EvidenceValidator (validation; no I/O)
            ├─ EvidenceRepository (PostgreSQL metadata)
            └─ ObjectStorageProvider (provider-independent interface)
                 └─ LocalStorageProvider (all Node fs/path handling)
```

| Responsibility | File | Notes |
|---|---|---|
| HTTP request/response | `evidence.controller.ts` | Thin controller; never touches fs or storage paths. |
| Business rules / lifecycle | `evidence.service.ts` | Ownership checks, validation orchestration, server-generated keys, compensation on failure, retrieval/deletion. |
| Metadata persistence | `evidence.repository.ts` | Only SQL for evidence metadata; returns public metadata without storage keys. |
| Storage contract + DTOs | `storage/object-storage.provider.ts` | `putObject`, `getObject`, `objectExists`, `deleteObject`; `StorageError`. |
| Local adapter | `storage/local-storage.provider.ts` | Root confinement, atomic temp-write + rename, mode `0600` files / `0700` dirs, idempotent delete. |
| Provider registration | `storage/index.ts` | `createStorageProvider` / `initializeStorageProvider` / `getStorageProvider`. |
| Validation | `evidence.validator.ts` | Content sniffing, MIME/extension checks, size/count limits, filename sanitization. |
| Multipart transport | `evidence.upload.ts` | Per-file streaming limit memory storage + declared-MIME early filter. |
| Routes | `evidence.routes.ts` | Authenticated upload, download and delete routes. |

Services and controllers depend only on `ObjectStorageProvider`. `node:fs` appears only in
`storage/local-storage.provider.ts` (and the unrelated migration runner).

## 2. Configuration

Environment variables (`backend/src/config/env.ts`, documented in `backend/.env.example`):

| Variable | Default | Purpose |
|---|---|---|
| `STORAGE_PROVIDER` | `local` | Storage adapter selector. Only `local` is valid now. |
| `UPLOAD_DIR` | `./storage/uploads` | Local storage root directory; not served statically. |
| `IMAGE_MAX_BYTES` | `10485760` (10 MB) | Maximum image evidence size. |
| `LOG_MAX_BYTES` | `2097152` (2 MB) | Maximum log evidence size. |
| `EVIDENCE_MAX_FILES` | `10` | Maximum files per upload request. |

Startup validation happens through the Zod env schema and `LocalStorageProvider` constructor
(non-empty directory, resolved path must not be the filesystem root). `createApp()` initializes
the provider so misconfiguration fails fast. No Express static middleware serves `UPLOAD_DIR`,
and `backend/storage/` is already ignored by `.gitignore`; temporary files are written beside
the final object and removed on failure.

## 3. Upload lifecycle

Dashboard (`POST /api/bug-reports/:reportId/evidence`, session auth, multipart field `files`):

1. Multer limits stream bytes as they arrive using the per-category limit and rejects unsupported declared MIME types.
2. `EvidenceService` verifies report ownership through the project owner (`404 REPORT_NOT_FOUND`).
3. `EvidenceValidator` validates every file before any write; any invalid file fails the whole request.
4. Server generates an evidence UUID and object key `<reportId>/<evidenceId>.<server-extension>`; the client filename is display metadata only and is sanitized.
5. Each object is written through `ObjectStorageProvider.putObject`.
6. Metadata rows are inserted in one statement (`evidence_files`).
7. On a storage failure, already-written objects are deleted. On a metadata failure, all written objects are deleted. Cleanup failures are logged as structured JSON and never hide the original error.
8. Response: `201 { "evidence": [...] }` with `id`, `bug_report_id`, `file_name`, `mime_type`, `file_size`, `category`, `created_at`. Object keys and provider ids stay internal.

Widget (`POST /api/public/widget/reports`): the optional `screenshot` is validated before any report row is created, then stored through the same evidence service after the report insert. If storing fails, the newly created report is deleted so the public submission is atomic from the caller's perspective. A report with no screenshot is accepted and never requires an evidence request.

Reports are never required to have evidence; the optional-attachment rule is preserved.

## 4. Validation rules

Supported formats:

| Category | Accepted MIME types | Content check | Extension | Limit |
|---|---|---|---|---:|
| Image | `image/png`, `image/jpeg`, `image/webp` | Magic bytes; PNG requires signature + `IHDR`, JPEG `FF D8 FF`, WebP `RIFF....WEBP` | `.png`, `.jpg`/`.jpeg`, `.webp` | 10 MB |
| Log | `text/plain`, `application/json`, `text/log` | Valid UTF-8, no NUL bytes, non-empty; JSON must parse | `.txt`, `.json`, `.log` | 2 MB |

An existing extension must match the declared/detected format. Empty files, malformed image/log content, unsupported declared MIME types and extension/MIME mismatches are rejected. Filenames are reduced to a safe basename and restricted to `[A-Za-z0-9._-]`, capped at 255 chars; fallback `evidence`. Storage keys never contain the client filename, so duplicate filenames are safe and path traversal is impossible; the local adapter additionally rejects absolute keys, backslashes, NUL bytes and keys escaping the root.

Per-file limits are enforced while the multipart stream is being consumed by `LimitedMemoryStorage`, not only after the entire request is buffered.

## 5. Metadata schema

Migration `backend/src/database/migrations/002_evidence_storage_metadata.sql`:

- Renames `evidence_files.storage_path` to `storage_key`.
- Backfills legacy absolute paths to the relative `<reportId>/<filename>` key (last two path segments).
- Adds `storage_provider VARCHAR(50) NOT NULL DEFAULT 'local'`.
- Adds `category VARCHAR(20) NOT NULL CHECK (category IN ('image','log'))` and backfills from `mime_type`.

The database stores no binary contents and no absolute filesystem path. The object key is provider-independent and resolved by whichever adapter is registered.

## 6. Retrieval and deletion

Routes (session auth, ownership enforced):

- `GET /api/bug-reports/:reportId/evidence/:evidenceId` — streams bytes from storage through the provider. Sets the validated `Content-Type`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, and a safe `Content-Disposition` (`inline` for images, `attachment` for logs). Missing metadata or a missing underlying object returns `404 EVIDENCE_NOT_FOUND`.
- `DELETE /api/bug-reports/:reportId/evidence/:evidenceId` — deletes the storage object first (idempotent if already missing), then deletes metadata. Returns `204`. If storage deletion fails, metadata is kept and `500 STORAGE_ERROR` is returned.

Deletion strategy and limitation: storage and PostgreSQL cannot participate in one transaction. Object-first deletion means a crash between the two calls leaves metadata pointing to a missing object; the resource then returns 404 on download and a retry of DELETE removes the metadata safely. A metadata delete failure after object deletion surfaces as an error rather than silent success. There is no background cleanup job.

Authorization failures use `404 REPORT_NOT_FOUND` / `404 EVIDENCE_NOT_FOUND` rather than leaking existence across projects.

## 7. Error handling

| Status | Code | When |
|---:|---|---|
| 400 | `INVALID_FILE_CONTENT` | Empty file, malformed image, binary/invalid UTF-8 log, empty text log, invalid JSON log |
| 400 | `TOO_MANY_FILES` | More than `EVIDENCE_MAX_FILES` files |
| 400 | `VALIDATION_ERROR` | Malformed widget payload JSON |
| 404 | `REPORT_NOT_FOUND` | Report missing or not owned by caller |
| 404 | `EVIDENCE_NOT_FOUND` | Evidence metadata missing or underlying object missing |
| 413 | `FILE_TOO_LARGE` | Stream or validator size limit exceeded |
| 415 | `UNSUPPORTED_FILE_TYPE` | Unsupported MIME, mismatch between declared MIME/content/extension |
| 500 | `STORAGE_ERROR` | Provider read/write/delete failure; details stay in server logs |

Storage adapter errors are normalized to `STORAGE_ERROR` so absolute paths or adapter internals never reach clients. Cleanup failures and storage operation failures are logged as structured JSON (`event`, `reportId`, error name).

## 8. Tests

```bash
npm run typecheck --workspace @qalchemist/backend
npm run test --workspace @qalchemist/backend
```

Test files:

- `tests/evidence.validator.test.ts` — formats, MIME/extension mismatches, malformed content, empty/binary files, exact 10 MB/2 MB limits, max file count, filename sanitization/traversal.
- `tests/local-storage.provider.test.ts` — temp-directory local adapter: write/read/exists/delete, missing objects, path escape rejection, root validation.
- `tests/evidence.service.test.ts` — mocked provider/repository: ownership, validation-before-write, storage failure cleanup, metadata failure cleanup, duplicates, retrieval, deletion failure modes.
- `tests/evidence.http.test.ts` — real Express + PostgreSQL with isolated temp storage: optional attachments, upload persistence, cross-user rejection, traversal filename, duplicate names, all validation errors, retrieval headers/missing file, deletion and cross-report rejection.

`tests/setup.ts` forces `UPLOAD_DIR` to an OS temp directory so the suite never touches developer storage.

## 9. Future Cloudflare R2 integration

No API, controller, service or database contract change is needed to swap the adapter:

1. Add provider-specific config fields under the existing Zod config schema and validate them at startup (keep credentials server-side only; never expose in shared contracts).
2. Extend `STORAGE_PROVIDER` enum with the new provider name.
3. Implement `ObjectStorageProvider` in `storage/r2-storage.provider.ts`: `providerId`, `putObject` (upload buffer + content type), `getObject` (return bytes or `null` when absent), `objectExists`, `deleteObject` (idempotent). Throw `StorageError` on provider failures.
4. Add the case in `storage/index.ts` `createStorageProvider`.
5. Ensure the production environment sets `STORAGE_PROVIDER` and its provider-specific credentials. No controller/service imports change; object keys are already provider-independent; metadata already records `storage_provider`.

The current workflow is backend-proxied upload/retrieval: an R2 adapter can implement `putObject`/`getObject` directly behind this interface. If a future phase wants browser direct-to-R2 presigned uploads, that would be a separate API-contract extension; it must still generate keys server-side and verify actual object metadata after upload.

## 10. Limitations and open decisions

- **Database access layer conflict:** the earlier API-contract task specifies stored-procedure-only runtime access, but the current repository and `AGENT.md` use direct TypeScript SQL (`database/db.ts`). No stored procedures or restricted runtime role exist. This module follows the existing repository convention (`evidence.repository.ts` uses `query()`), and the DB access layer was not silently converted. Full procedure-only migration remains a separate architectural decision affecting every backend module.
- Uploads are buffered in memory per request (bounded by the streaming limits) before the provider writes them; there is no virus scanning beyond format/content validation.
- Public widget evidence remains Premium/allowlist-gated by the existing widget endpoint; no v1 `/v1/reports` contract was implemented in this task.
- No frontend download/delete controls were added; existing upload/detail display remains compatible.
- Log format detection is UTF-8/JSON content validation; it does not parse structured log frameworks.
- The legacy path backfill assumes stored absolute paths end with `<reportId>/<file>`; unusual legacy layouts should be inspected before production migration.
