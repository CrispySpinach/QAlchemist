# @qalchemist/bug-report

Floating **Report Bug** widget for web apps whose owners run a Premium QAlchemist project.
Zero dependencies, framework-agnostic (vanilla TS, Shadow DOM–isolated styles), ESM + TypeScript declarations.

## Install

```bash
npm install @qalchemist/bug-report
```

## Usage

```ts
import { createQAlchemistWidget } from '@qalchemist/bug-report'

const widget = createQAlchemistWidget({
  projectKey: import.meta.env.VITE_QALCHEMIST_PROJECT_KEY, // public key — NOT a secret
  apiBaseUrl: import.meta.env.VITE_API_URL,                // e.g. https://api.qalchemist.app
})

// When your app unmounts:
widget.destroy()
```

## API

### `createQAlchemistWidget(config: WidgetConfig): WidgetHandle`

| Config field | Type | Default | Notes |
|---|---|---|---|
| `projectKey` | `string` | — (required) | Public project key from the QAlchemist dashboard (Billing & integrations → rotate key). Identifies the project; grants no read access. |
| `apiBaseUrl` | `string` | — (required; no built-in default) | Backend base URL, e.g. from `import.meta.env.VITE_API_URL`. |
| `buttonLabel` | `string` | `"Report Bug"` | Floating button text. |

### `WidgetHandle`

- `mount()` — idempotently mounts the floating button when `document.body` is available. `createQAlchemistWidget` calls it automatically (or waits for `DOMContentLoaded` if invoked in `<head>`), so calling it again is safe and matches the SDD usage example.
- `destroy()` — removes the button and any open form from the DOM. Idempotent; in-flight submissions are discarded from the UI.

### Additional exports

- `submitReport(config, input, metadata?)` — submits a report programmatically. Resolves on success; rejects with an `Error` carrying `code` (backend error code, e.g. `PREMIUM_REQUIRED`, or `REQUEST_TIMEOUT`) and `status` (HTTP status).
- `collectMetadata()` — returns the allowlisted metadata snapshot (`page_url`, `timestamp`, `browser`, `viewport`); the URL is stripped of query parameters and fragments.
- `validateSubmission(description, screenshot)` — client-side validation mirrored from the backend limits.
- `buildPayload(input, metadata)` — builds the multipart body.

## What is collected

Only what the reporter explicitly types or attaches, plus this allowlisted metadata:

- `page_url` — URL of the page when the form opens, with query parameters and fragments stripped
- `timestamp` — submission time (ISO)
- `browser` — `navigator.userAgent`
- `viewport` — window size (`WxH`)

No DOM snapshots, cookies, localStorage, session replay, network capture, console logs, or automatic screenshots. Nothing is sent before the reporter presses **Submit**. The form displays the exact metadata snapshot before sending.

## Backend contract

Reports POST to `POST {apiBaseUrl}/api/public/widget/reports` as `multipart/form-data`:

- header `x-qalchemist-key: <projectKey>`
- field `payload` — JSON `{ title, description, client_metadata }` (metadata filtered to the allowlist; `page_url` is sanitized client-side and re-filtered server-side)
- field `screenshot` — optional PNG/JPEG/WebP ≤ 10 MB

The backend validates the key hash, Origin allowlist, Premium entitlement, and rate limit, and stores the report with `source_type: "widget"`. Report submission is fully optional for screenshots: omitting `screenshot` is a valid submission and no completion step is required.

## Domain allowlist (project owner)

In the QAlchemist dashboard: rotate the widget key, add your app's domains, and enable the integration
(Premium required). Requests from non-allowlisted origins are rejected by the backend.

## Development (monorepo)

```bash
npm run build --workspace @qalchemist/bug-report   # tsup (ESM) + tsc declarations → dist/
npm run typecheck --workspace @qalchemist/bug-report
npm test --workspace @qalchemist/bug-report        # vitest + jsdom
```

`npm publish` runs `prepublishOnly` (build + test) and publishes `dist/` + `README.md`
as a public npm package under the `@qalchemist` scope. The scope must exist on npm and
the publisher must be logged in (`npm login`) and a member of it.
