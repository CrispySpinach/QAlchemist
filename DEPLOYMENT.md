# Production Deployment (Vercel + qalchemist.app)

## Architecture

Use **two separate Vercel projects connected to the same GitHub repository**:

| Hostname | Vercel project | Root Directory | Framework Preset | Output |
|---|---|---|---|---|
| `qalchemist.app` (and optional `www`) | frontend | `frontend` | Vite | `dist` |
| `api.qalchemist.app` | backend | `backend` | Express (auto-detected) | Vercel Function |

Why separate projects:

- The frontend is a static Vite SPA and the backend is an Express API. Their build commands,
  environment variables and runtime models differ.
- Vercel's Express preset runs the backend as a Vercel Function from a default-exported Express
  app; it does not run a persistent Express server. `backend/src/app.ts` exports the app as
  `export default app` for Vercel, while `backend/src/server.ts` remains the local listener.
- A backend project with Root Directory `backend` does not automatically build or serve the
  frontend workspace; the frontend needs its own Vercel project.

Do not add a single project that tries to serve both apps on one deployment; it would require
rewriting the Express runtime model and Vite build outputs for no benefit.

## Frontend configuration

Vercel project settings:

- **Root Directory**: `frontend`
- **Framework Preset**: Vite
- **Build Command**: `npm run build` (default)
- **Output Directory**: `dist`
- **Environment Variable** (Production and Preview as needed):
  ```env
  VITE_API_URL=https://api.qalchemist.app
  ```
- Changing `VITE_API_URL` requires a **new build/deployment** — Vite embeds `VITE_*` values into
  the generated JavaScript bundle at build time. The repository's `vite.config.ts` reads the
  value from the deployment environment (or repo-root `.env` locally) and fails production builds
  when it is missing, so a deployment can never silently fall back to `http://localhost:3000`.

Local development:

```env
VITE_API_URL=http://localhost:3000
```

If `VITE_API_URL` is unset during `vite` dev mode, the frontend falls back to
`http://localhost:3000` via `frontend/src/services/apiConfig.ts`. Never put secrets in `VITE_*`
variables — they are public in the browser bundle.

## Backend configuration

Vercel project settings:

- **Root Directory**: `backend`
- **Framework Preset**: Express (Vercel detects `src/app.ts`)
- **Entry**: `backend/src/app.ts` must default-export the Express app (already configured)
- Because this is an npm workspace, ensure the install step installs workspace dependencies; the
  project previously used `npm install --prefix=..` (or Vercel's automatic workspace install).
  Keep the install/build settings that successfully built `@qalchemist/backend`.

Required environment variables in the backend Vercel project (Production):

```env
NODE_ENV=production
DATABASE_URL=<managed PostgreSQL connection string reachable from Vercel>
SESSION_SECRET=<at least 32 random characters>
CORS_ORIGIN=https://qalchemist.app
AI_PROVIDER=gemini
GEMINI_API_KEY=<provider key>
```

Add `https://www.qalchemist.app` to `CORS_ORIGIN` only if that hostname is active:

```env
CORS_ORIGIN=https://qalchemist.app,https://www.qalchemist.app
```

Storage: Vercel's filesystem is ephemeral/read-only outside `/tmp`, so production evidence
storage must use R2 rather than local disk:

```env
STORAGE_PROVIDER=r2
R2_ACCOUNT_ID=<account id>
R2_ACCESS_KEY_ID=<access key id>
R2_SECRET_ACCESS_KEY=<secret access key>
R2_BUCKET_NAME=<bucket name>
R2_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
R2_REGION=auto
```

Also configure the provider/billing variables your deployment uses (`GEMINI_*` / `INFERHUB_*`,
`MIDTRANS_*`, `PREMIUM_PRICE_IDR`, `PREMIUM_DURATION_DAYS`, `GITHUB_TOKEN`). Do not commit
secrets or copy them into `frontend/`.

`CORS_ORIGIN` is an explicit comma-separated allowlist. Wildcards are rejected. Local
development defaults to `http://localhost:5173`; production must set the real frontend
origin(s). The backend returns CORS headers only for allowed origins (credentialed requests get
`Access-Control-Allow-Credentials: true`).

## Authentication / cookies

The existing auth flow uses an httpOnly JWT cookie (`qalchemist_session`) with
`SameSite=Lax`, `Secure` when `NODE_ENV=production`, host-only (no `Domain` attribute), and
`credentials: 'include'` on frontend `fetch` requests. Logout clears with matching cookie
attributes. No auth behavior was changed.

`qalchemist.app` and `api.qalchemist.app` are same-site (same registrable domain), so browser
requests from the frontend to the API include the cookie with `SameSite=Lax` and CORS
credentials. If the frontend is ever hosted on a different registrable domain (for example a
`*.vercel.app` deployment URL or another domain), the cookie will not be sent on cross-site
fetches; use a same-site custom domain or change cookie settings deliberately.

## DNS (Name.com)

| Hostname | Destination |
|---|---|
| `qalchemist.app` | Frontend Vercel project |
| `www.qalchemist.app` | Frontend Vercel project or redirect (optional) |
| `api.qalchemist.app` | Backend Vercel project |

DNS for `qalchemist.app` is managed in the Name.com dashboard. Add each domain in the
corresponding Vercel project's **Domains** screen and copy the **exact A / CNAME values displayed
by Vercel**. Do not invent DNS targets or delete unrelated MX, TXT, or other records.

## Troubleshooting

- Frontend requests to `http://localhost:3000` in production mean the frontend was built without
  `VITE_API_URL` or is still serving an old deployment. Set `VITE_API_URL` in the frontend Vercel
  project and redeploy.
- `FUNCTION_INVOCATION_FAILED` (HTTP 500) on `api.qalchemist.app`: check the backend Vercel
  function logs. Ensure the deployment includes the default-exported `backend/src/app.ts` entry,
  all required backend environment variables are set, and the database URL is reachable from
  Vercel.
- CORS error from an allowed origin: confirm the exact origin (including `https://` and no
  trailing slash) is in backend `CORS_ORIGIN`, and redeploy after changing environment variables.

## Verification commands (local)

```bash
npm run typecheck --workspace @qalchemist/backend
npm run test --workspace @qalchemist/backend
npm run test --workspace frontend
npm run lint --workspace frontend
npm run build --workspace frontend
npm run build --workspace @qalchemist/backend
```
