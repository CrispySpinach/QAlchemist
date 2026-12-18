# QAlchemist backend

## Local development

1. Copy `.env.example` to `.env` and set a local PostgreSQL `DATABASE_URL` plus a random `SESSION_SECRET` of at least 32 characters.
2. Run `npm run migrate --workspace @qalchemist/backend`.
3. Run `npm run dev --workspace @qalchemist/backend`.

The API uses an HTTP-only `qalchemist_session` cookie. It does not place authentication tokens in localStorage.

## Evidence storage

Evidence is stored through a provider-independent `ObjectStorageProvider`; adapters implemented are local filesystem storage (`STORAGE_PROVIDER=local`, root `UPLOAD_DIR`) and Cloudflare R2 (`STORAGE_PROVIDER=r2`, configured via `R2_*` env vars). Evidence is optional for every report. See `EVIDENCE.md` for the architecture, validation rules, upload/retrieval/deletion lifecycle, error codes, tests and R2 configuration.

## AI analysis provider configuration

`AI_PROVIDER` selects the provider for Freemium analyses (`gemini`, `fake`, or `inferhub`); `AI_PREMIUM_PROVIDER` optionally selects a different provider for Premium analyses (empty = same as `AI_PROVIDER`). Gemini needs `GEMINI_API_KEY` with `GEMINI_FREEMIUM_MODEL` / `GEMINI_PREMIUM_MODEL`. InferHub uses its OpenAI-compatible endpoint (`INFERHUB_API_KEY`, `INFERHUB_BASE_URL` default `https://api.inferhub.dev/v1`, `INFERHUB_PREMIUM_MODEL` default `ali/deepseek-v4.1-flash`); images are sent as `image_url` data URLs and logs as text, so pick a model whose `/v1/models` `modality` includes `image` or the request fails with `unsupported_modality`. Client-supplied model identifiers are not used. Provider output is validated against the internal Zod schema, and provider errors are normalized without returning upstream details. No report evidence is sent until an analysis request invokes the service.

`AI_PROVIDER=fake` registers a deterministic offline provider for tests and local development without a Gemini key; it is never used in production configuration.

## Plans, entitlement, and quota

- Single source of truth for plan codes, quota limits (Freemium 10, Premium 100), and the UTC monthly period: `src/modules/plans-usage/plans.config.ts`.
- `GET /api/plans` is public and returns each plan's `quota_limit`, `widget_enabled`, plus the configured Premium price (`price_amount`, `currency`, `duration_days`, `price_configured`) read from `PREMIUM_PRICE_IDR` / `PREMIUM_DURATION_DAYS`, so the landing page and dashboard never hardcode a price.
- `entitlement.service.ts` resolves the effective plan: Premium only when an `active` subscription exists with `expires_at` in the future; otherwise Freemium. Expired Premium keeps all stored reports/results.
- `quota.service.ts` implements:
  - `getUsageSummary` for `GET /api/usage` (`plan`, `used`, `limit`, `remaining`, `period_start`, `period_end` — UTC ISO timestamps).
  - `reserveQuotaOrThrow`, which runs inside a transaction with a `pg_advisory_xact_lock` per user, counts charged records plus in-flight `processing` analyses against the effective limit, and throws `QUOTA_EXCEEDED` (403, with `plan`, `used`, `limit`, `period_start`, `period_end`, `reset_at` details) before the AI provider is called.
  - `chargeQuota`, which inserts into `ai_usage_records` only after the analysis is flipped to `completed`, in the same transaction. `ai_usage_records.ai_analysis_id` is UNIQUE with `ON CONFLICT DO NOTHING`, so one analysis can never be charged twice.
- `POST /api/bug-reports/:reportId/analyze` is idempotent: the `Idempotency-Key` header (or a key derived from the report ID) maps to `ai_analyses.idempotency_key` (UNIQUE); a repeated request returns the original analysis without a second charge.
- Quota is charged per account (project owner), never per browser or device; widget report submission does not consume quota. Client-sent plan/quota values are ignored.

Implemented routes include health, auth, projects, bug reports, evidence upload, analysis (`POST /api/bug-reports/:reportId/analyze`, `GET /api/ai-analyses/:analysisId`), plans/usage (`GET /api/usage`, `GET /api/plans`), and billing (`POST /api/billing/checkout`, `GET /api/billing/status`, `POST /api/webhooks/payment`). All AGENT.md routes are now registered.

## Billing / Midtrans Snap (sandbox)

Configuration (backend env only — the server key never reaches the browser):

```env
MIDTRANS_MODE=sandbox
MIDTRANS_SERVER_KEY=SB-Mid-server-...   # from Midtrans Sandbox dashboard (needs Snap Checkout: Write permission)
MIDTRANS_CLIENT_KEY=SB-Mid-client-...   # used by Snap.js on the frontend
MIDTRANS_SIGNATURE_SECRET_KEY=  # optional; set when the dashboard shows a Signature Secret Key different from the Server Key
MIDTRANS_IS_PRODUCTION=false
PREMIUM_PRICE_IDR=                      # empty until pricing is decided; checkout refuses while unset
PREMIUM_DURATION_DAYS=30
```

Midtrans keys created or rotated after 28 Oct 2026 carry per-product permissions: the Server Key used for `POST /snap/v1/transactions` must have **Snap Checkout = Write** (otherwise Midtrans answers `403 Access denied`), and webhook signatures are computed with the **Signature Secret Key** from Settings → Access Keys. If `MIDTRANS_SIGNATURE_SECRET_KEY` is empty, the Server Key is used (legacy accounts). `GET /api/billing/status` and `POST /api/billing/checkout` return `midtrans_environment` + `snap_js_url` so the frontend never hardcodes sandbox vs production.

Flow: `POST /api/billing/checkout` (session auth) creates a `pending` `payment_transactions` row with a unique `order_id`, requests a Snap token (`POST https://app.sandbox.midtrans.com/snap/v1/transactions`, Basic auth `base64(SERVER_KEY:)`), and returns `{ token, redirect_url, client_key, order_id }`. The frontend opens Snap with the client key + token. Premium is granted ONLY by a verified server-to-server notification to `POST /api/webhooks/payment`:

1. Signature check: `SHA512(order_id + status_code + gross_amount + SERVER_KEY)` (gross_amount hashed exactly as received, e.g. `"50000.00"`); invalid → `rejected`, nothing stored.
2. Unknown order_id → `ignored`. Amount/currency mismatch with the pending transaction → `rejected`.
3. Event fingerprint (`order_id|status_code|gross_amount|transaction_status`, UNIQUE) makes replays `duplicate` no-ops; a per-order advisory lock serializes concurrent deliveries.
4. `capture`/`settlement` (+ `fraud_status: accept`) marks the transaction `paid` and creates/extends the Premium subscription for `PREMIUM_DURATION_DAYS`. `deny`/`expire`/`cancel` only mark the transaction; `pending` changes nothing.

Frontend redirect / Snap `onSuccess` never grants entitlement. The webhook endpoint deliberately has no session auth — Midtrans has no cookie; authenticity is the signature.

Local webhook testing: expose the backend with `npx localtunnel --port 3000` (or ngrok) and set the HTTPS URL as the payment notification URL in the Midtrans Sandbox dashboard (Settings → Configuration), e.g. `https://<tunnel>/api/webhooks/payment`.

If a sandbox payment is already settled but its webhook was missed (for example, the backend had no public tunnel), reconcile it from the authoritative Midtrans status via the same verified webhook path:

```bash
npm run billing:sync --workspace @qalchemist/backend -- <order_id>
```

The command is idempotent: an already-processed order returns `{"outcome":"duplicate"}` without extending Premium again.

The local PostgreSQL container must be running for login and billing (`docker start qalchemist-pg`; it is configured with `--restart unless-stopped`).

## GitHub repository (per project)

Projects can link a GitHub repository from the project detail page. The dashboard
shows the default branch, a branch switcher, and recent commit history for the
selected branch:

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/projects/:projectId/github[?branch=name]` | Repository info, branches, commits for the selected branch. |
| `PUT` | `/api/projects/:projectId/github` | Link/replace repository (`{ "repository": "owner/repo" }` or full GitHub URL). |
| `DELETE` | `/api/projects/:projectId/github` | Unlink repository. |

All three require dashboard session auth and project ownership. Repository metadata lives in
`projects.github_repository` / `projects.github_default_branch` (migration
`003_project_github_repository.sql`). Data is read live from the GitHub REST API and cached
in memory for 60 seconds. Public repositories work without credentials; set
`GITHUB_TOKEN` for private repositories or higher rate limits (`GITHUB_API_BASE_URL` is
configurable for tests/enterprise GitHub). Failures map to `GITHUB_NOT_FOUND` (404),
`GITHUB_UNAUTHORIZED` (502), `GITHUB_RATE_LIMITED` (429), and `GITHUB_UNAVAILABLE` (502).

## Tests

`npm test` requires a local PostgreSQL matching `tests/setup.ts`. By default it uses the isolated `qalchemist_test` database (create it once and run `npm run migrate --workspace @qalchemist/backend` against it) so tests never wipe developer data in `qalchemist`; CI overrides `DATABASE_URL`. The quota suite (`tests/quota.test.ts`) covers the freemium limit, `QUOTA_EXCEEDED`, failed/invalid analyses not consuming quota, retry idempotency, concurrent requests, UTC period scoping, and expired-Premium fallback. The billing suite (`tests/billing.test.ts`) covers checkout pending/token, paid activation, non-paid statuses, invalid signature, amount mismatch, duplicate events, redirect-without-webhook, and expired-subscription fallback.
