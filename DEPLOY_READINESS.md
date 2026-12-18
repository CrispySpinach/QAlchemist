# QAlchemist Deployment Readiness Review

Date: 2026-12-18 · Branch: `feat/api-contract` · Scope: backend, frontend, SDK, database migrations, Docker/CI, configuration.

## Verdict

**Core deployment blockers are fixed; not yet production-ready until the remaining operational items and environment configuration are completed.** Original blockers B1–B4 are remediated (see Remediation status below). If the earlier stored-procedure-only / `/v1` contract is still a requirement, those remain separate major gaps.

## Remediation status

- **B1 Docker build — fixed:** `Dockerfile` now builds `@qalchemist/bug-report` before backend; CI backend job builds SDK first; `docker build --target backend` and `--target frontend-serve` both exit 0.
- **B2 Compose dev/fake overrides — fixed:** dev/fake defaults removed; `compose.yaml` now fails fast when `NODE_ENV`, `POSTGRES_PASSWORD`, `CORS_ORIGIN`, `AI_PROVIDER`, or `VITE_API_URL` are missing; root `.env.example` documents the deploy variables; `backend/.env` still supplies app secrets.
- **B3 Widget gaps — fixed:** disabled integrations and empty/unknown origin allowlists are rejected (`WIDGET_DISABLED` / `DOMAIN_NOT_ALLOWED`); dashboard Billing page now has project selector, rotate-key/show-once, domain allowlist textarea, enable toggle, and save; backend/SDK tests updated (111 backend tests pass).
- **B4 Release state:** user committed prior work (`654a0a2`); the current fixes are still uncommitted in the working tree and must be committed/pushed before deploy. Published npm `0.1.0` remains immutable; bump to `0.1.1` if SDK changes should ship.
- **B5 stored procedures / B6 `/v1` contract:** not addressed (conditional architecture decisions). Operational risks in section 3 still apply (synchronous AI analysis, static health check, in-memory rate limits, local fallback/storage migration, etc.).

## 1. Verified gates (actual command results)

| Gate | Command | Result |
|---|---|---|
| Backend typecheck | `npm run typecheck --workspace @qalchemist/backend` | pass |
| Backend build | `npm run build --workspace @qalchemist/backend` | pass |
| Backend tests | `npm run test --workspace @qalchemist/backend` | 12 files / 108 tests passed |
| SDK typecheck/build | `npm run typecheck/build --workspace @qalchemist/bug-report` | pass |
| SDK tests | `npm run test --workspace @qalchemist/bug-report` | 2 files / 20 tests passed |
| Root test | `npm test` | SDK build + 108 backend + 20 SDK passed |
| Frontend lint | `npm run lint --workspace frontend` | 0 errors; 5 pre-existing React hook warnings |
| Frontend build | `npm run build --workspace frontend` | pass (`dist/` 319 KB JS) |
| Docker backend image | `docker build --target backend ... .` | **FAIL: exit 2** |
| Docker frontend target | `docker build --target frontend-serve ... .` | **FAIL: exit 2** (hits same backend stage)
| Compose config | `docker compose config` | resolves dev/fake overrides (below) |
| Dependency audit | `npm audit --omit=dev` | 0 vulnerabilities |
| GitHub CI | `gh run list` | latest run **failure** in `docker` job (`Build backend image`); backend/frontend/sdk jobs pass |
| SDK registry | `npm view @qalchemist/bug-report version`; temp install | 0.1.0 public, installs correctly |
| Database migrations | `schema_migrations` | `001_initial.sql`, `002_evidence_storage_metadata.sql` applied |

Probe: a scratch Dockerfile that runs `npm run build --workspace @qalchemist/bug-report` before the backend build produced a working image (`exit 0`), and that image booted, served `/health`, and handled a production-mode register request; test account was deleted afterwards. This confirms the Dockerfile fix path.

## 2. Deployment blockers (must fix)

### B1 — Docker image build fails (confirmed locally and in GitHub CI)

- `Dockerfile:6-9` builds only `@qalchemist/backend` after `npm ci`.
- `.dockerignore:4` excludes `**/dist`, so `packages/bug-report-sdk/dist` (needed for workspace types) is absent in the image context.
- `backend/tsconfig.json:14` includes `tests`, so `backend/tests/sdk.integration.test.ts:5` imports `@qalchemist/bug-report`, whose exports point to `packages/bug-report-sdk/dist/index.d.ts` (`packages/bug-report-sdk/package.json:9-14`).
- Observed error: `tests/sdk.integration.test.ts(5,30): error TS2307: Cannot find module '@qalchemist/bug-report' or its corresponding type declarations.`
- GitHub Actions run `50216039077` failed the `docker` job on `Build backend image` for the same reason; local `docker build --target frontend-serve` also exits 2 because the Dockerfile's backend stage is built too.
- Fix: in `Dockerfile` backend stage run `npm run build --workspace @qalchemist/bug-report` before building backend, **or** exclude `tests` from the production build tsconfig (better: do both). Verified scratch build succeeds with SDK build first.
- CI: backend job currently relies on the committed `dist/` (`ci.yaml:65-73`); add the SDK build before backend test/build so CI does not silently test stale declarations.

### B2 — Production Compose overrides runtime with development/fake values

`docker compose config` currently resolves:

- `NODE_ENV: development` (`compose.yaml:29`) → cookie `secure` is false (`auth.controller.ts:10`). Production must set `NODE_ENV=production` and terminate HTTPS.
- `AI_PROVIDER: fake` (`compose.yaml:33`) even though `backend/.env` has `AI_PROVIDER=gemini`; `env_file` is overridden by `environment`. `GEMINI_API_KEY` resolves to empty (`compose.yaml:34`), because it is also overridden from host interpolation.
- `CORS_ORIGIN: http://localhost:8080` (`compose.yaml:32`) — cannot match a real frontend domain.
- `VITE_API_URL: http://localhost:3000` (`compose.yaml:54`, baked by `Dockerfile:20` into the SPA; frontend fallback is also `http://localhost:3000` at `frontend/src/apiClient.ts:3`).
- `POSTGRES_PASSWORD` defaults to `qalchemist` (`compose.yaml:11`); `DATABASE_URL` is built from it (`compose.yaml:31`).
- Local `backend/.env` is dev config (`NODE_ENV=development`, `MIDTRANS_MODE=sandbox`, `MIDTRANS_IS_PRODUCTION=false`); `PREMIUM_PRICE_IDR=99900` is set in the local env (`.env.example` leaves it empty deliberately).

Fix: provide a production env/compose profile with `NODE_ENV=production`, strong `POSTGRES_PASSWORD`, real `CORS_ORIGIN`, real `VITE_API_URL`, `AI_PROVIDER`/`AI_PREMIUM_PROVIDER` + keys, and production Midtrans settings. Do not rely on the current Compose defaults.

### B3 — Widget authorization gaps and missing owner configuration UI

- `backend/src/modules/widget/widget.routes.ts:128`: `if (integ.enabled && allowed.length > 0 && !allowed.includes(origin))`. If `enabled=false`, submissions are still accepted (provided the owner has Premium); if `enabled=true` with `allowed_domains: []`, any origin is accepted. Both should be rejected explicitly.
- The backend has widget management endpoints (`rotate-key` at `widget.routes.ts:36`, get at `:52`, configure at `:65`), but the dashboard renders only a placeholder: `frontend/src/pages/dashboard/Billing.tsx:100-106` ("will be managed here once the integration module is available"). A Premium customer cannot rotate the public key or set allowed domains through the UI (FR-18/UC-08 not complete).
- Widget key format (`qa_wid_`, `widget.routes.ts:25-30`) and endpoint (`/api/public/widget/reports`, `:111`) match the published SDK, not the alternate `/v1` contract.

### B4 — Release state is uncommitted and published artifact diverges from HEAD

- `git status` is dirty: 15 modified files (SDK source/dist/tests/README, backend test setup/cleanup, backend README/package/tsconfig) plus untracked `backend/scripts/sync-midtrans-payment.ts`.
- `HEAD` (`06b56c7`) does **not** contain the later SDK fixes (`mount()`, metadata display, URL sanitization); the published npm `0.1.0` was built from the dirty working tree. Deploying from Git or a clean CI checkout uses different SDK code than the published package.
- Fix: commit/push all changes and rerun gates. `@qalchemist/bug-report@0.1.0` is immutable; bump to `0.1.1` for any further fix. `package.json:5` still has `"license": "UNLICENSED"`.

### B5 — Conditional: strict stored-procedure DB requirement is unmet

- Earlier API-contract spec required every runtime DB operation via `CALL` stored procedures and a restricted runtime role.
- Current backend uses direct SQL everywhere: `backend/src/database/db.ts:5-7` exports `pool/query`; modules use `query(...)`; `migrate.ts:6-18` runs migrations as the single `DATABASE_URL` role; migrations `001`/`002` contain tables only, no procedures/roles.
- If that spec is still binding, this blocks deployment; if deploying the current MVP semantics, document the deviation.

### B6 — Conditional: `/v1` API contract not implemented

- `backend/src/app.ts:30-38` mounts only legacy `/api/...` routes; no `/v1` endpoints exist.
- SDK posts to `/api/public/widget/reports` (`packages/bug-report-sdk/src/api.ts:89-91`).
- If `/v1/reports` + signed direct uploads + camelCase metadata is required, it is not ready.

## 3. Operational risks (fix or accept explicitly)

| Area | Evidence | Risk / action |
|---|---|---|
| AI analysis is synchronous in HTTP request | `analysis.routes.ts:10-15` awaits `analyzeReport`; `analysis.orchestrator.ts:76-120` calls provider inline | Long request (30s timeout `env.ts:24`); proxy timeout/crash loses work; no job queue/worker. Task spec wanted async worker. |
| Analysis retry bug | `ReportDetail.tsx:55` always uses `analyze-${reportId}`; orchestrator fast-path returns existing row (`analysis.orchestrator.ts:80-88`) | After first run, "Retry analysis" reuses old result instead of creating a new analysis. |
| `/health` ignores database/storage | `backend/src/app.ts:29` returns static `{status:'ok'}`; compose healthcheck `compose.yaml:42-43` | Compose reports healthy while DB is down; login then 500s (`AggregateError` observed). Add DB readiness probe. |
| Rate limits are in-memory | `auth.routes.ts:7-17`, `widget.routes.ts:100-108` | Reset on restart, per-process only; single-instance assumption (comments acknowledge shortcut). Register endpoint has no limiter (`auth.routes.ts:20`). |
| No graceful shutdown | `backend/src/server.ts:2` | SIGTERM drops in-flight requests; drain/close server and pool on deploy. |
| Local storage only fallback | `env.ts:9`, `evidence/storage/index.ts` | Local storage remains available; Cloudflare R2 adapter is now implemented (`STORAGE_PROVIDER=r2`, `R2_*` env). Multi-replica deployments must use R2; switching providers does not auto-migrate existing local objects. |
| Migrations run at every app start | `Dockerfile:14`, `migrate.ts:8-17` | Non-locking check can race with multiple replicas; prefer a separate migration job and one app starter. |
| No TLS/reverse-proxy config | `frontend/nginx.conf:2-8` (port 80 only); `auth.controller.ts:10` Secure cookies in production | Need HTTPS terminator; otherwise login cookies fail. Midtrans notification URL must be public HTTPS. |
| Midtrans production config | local `.env` is `sandbox`/`false`; `env.ts:25-32`; README documents Signature Secret Key | Set production credentials/mode, signature key, price, and notification URL before launch; local webhook misses need `billing:sync`. |
| AI provider keys/models | `env.ts:14-24`; Compose overrides Gemini key to empty | Verify production `GEMINI_API_KEY` / InferHub key and actual model IDs; verify model availability. |
| SDK default base URL points at `https://api.qalchemist.app` | `packages/bug-report-sdk/src/api.ts:23` | Consumers must pass `apiBaseUrl`; default may not be your deployed backend. |
| Test DB separation | `backend/tests/setup.ts:4-11` now defaults to `qalchemist_test` | Verified; CI still overrides with its own `DATABASE_URL` (`ci.yaml:53-57`). Keep this; otherwise tests wipe dev data. |
| SDK dist tracked in Git | `git ls-files packages/bug-report-sdk/dist` | Rebuild before release/CI; currently tracked and stale relative to source if not committed. |

## 4. What is working / ready

- Backend modular monolith boots and answers `/health`; auth ownership checks are present across projects/reports/evidence/analysis/widget/billing routes (`authenticate` per route plus `owner_user_id` joins).
- Evidence module: real content validation, size/type limits, sanitized filenames, provider-independent local adapter, metadata migration, retrieval/deletion authorization, tests.
- Billing: checkout pending → verified webhook → idempotent entitlement update; signature/idempotency tests exist.
- Quota: advisory-locked reservation, UTC period, failure no-charge; tests pass.
- Frontend builds and API client routes match backend routes; CORS preflight works for configured origin.
- SDK 0.1.0 is published publicly and installable; fresh install verified exports and files.
- Secrets are not tracked: `.dockerignore:8-10` excludes env files; `backend/.env` is untracked.

## 5. Minimum path to production

1. Commit/push the dirty tree; add `backend/scripts/sync-midtrans-payment.ts`; bump SDK version only if republishing.
2. Fix `Dockerfile` to build the SDK before backend; verify `docker build --target backend` and `--target frontend-serve`; update CI to build SDK before backend tests.
3. Fix widget checks (`!integ.enabled` and empty/unknown origin rejection) and either implement Billing widget UI or document manual API/DB configuration.
4. Replace Compose dev defaults with a production env: `NODE_ENV=production`, strong DB credentials, real `CORS_ORIGIN`, real `VITE_API_URL`, production `AI_PROVIDER`/keys, production `MIDTRANS_*`, `PREMIUM_PRICE_IDR`, persistent `UPLOAD_DIR` volume.
5. Add a DB-aware readiness check; add graceful shutdown; consider moving migrations to a one-shot job.
6. Put TLS/reverse proxy in front of frontend/backend; set Midtrans notification URL to `https://<api-host>/api/webhooks/payment`.
7. Decide explicitly whether stored-procedure-only DB and `/v1` API contract are required; if yes, schedule them as separate work.
8. Post-deploy smoke: register → login → project → report → evidence upload/download → analyze (with real provider) → export; widget submit from allowed origin; billing checkout + webhook → Premium active.

## 6. Known limitations / decisions to accept

- Cloudflare R2 object storage adapter implemented; local storage remains available as fallback. Existing local objects are not migrated automatically when switching to R2.
- No async AI worker; analysis is in-request and retry idempotency prevents re-running the same report from the UI.
- No frontend widget management UI; backend endpoints exist.
- SDK license `UNLICENSED`; ESM-only package; default API base must be overridden.
- Frontend has no unit/E2E test suite (lint + build only); backend/SDK integration coverage is strong.
- Bypass-2FA npm tokens are being deprecated; use 2FA/OTP for future npm publishes.
