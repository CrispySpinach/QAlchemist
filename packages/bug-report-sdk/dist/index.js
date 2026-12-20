// src/api.ts
var REQUEST_TIMEOUT_MS = 15e3;
function sanitizePageUrl(raw) {
  if (!raw) return "";
  try {
    const url = new URL(raw);
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return raw.split(/[?#]/)[0] ?? "";
  }
}
function collectMetadata() {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "unknown";
  return {
    page_url: typeof location !== "undefined" ? sanitizePageUrl(location.href) : "",
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    browser: ua,
    viewport: typeof window !== "undefined" ? `${window.innerWidth}x${window.innerHeight}` : "0x0"
  };
}
function validateSubmission(description, screenshot) {
  if (!description.trim()) return "Please describe the problem.";
  if (description.length > 5e4) return "Description is too long (max 50,000 characters).";
  if (screenshot && !["image/png", "image/jpeg", "image/webp"].includes(screenshot.type)) {
    return "Screenshot must be a PNG, JPEG, or WebP image.";
  }
  if (screenshot && screenshot.size > 10 * 1024 * 1024) return "Screenshot is too large (max 10 MB).";
  return null;
}
function buildPayload(input, metadata) {
  const form = new FormData();
  form.append("payload", JSON.stringify({
    title: input.title.slice(0, 200) || input.description.slice(0, 60),
    description: input.description,
    client_metadata: metadata
  }));
  if (input.screenshot) form.append("screenshot", input.screenshot);
  return form;
}
async function submitReport(config, input, metadata = collectMetadata()) {
  const base = (config.apiBaseUrl ?? "").replace(/\/+$/, "");
  if (!base) throw new Error("QAlchemist SDK: apiBaseUrl is required");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(`${base}/api/public/widget/reports`, {
      method: "POST",
      headers: { "x-qalchemist-key": config.projectKey },
      body: buildPayload(input, metadata),
      signal: controller.signal
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      const timeoutError = new Error("Request timed out. Please try again.");
      timeoutError.code = "REQUEST_TIMEOUT";
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const code = body?.error?.code ?? "REQUEST_FAILED";
    const error = new Error(body?.error?.message ?? `Submit failed (${res.status})`);
    error.code = code;
    error.status = res.status;
    throw error;
  }
}

// src/widget.ts
var STYLES = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: system-ui, sans-serif; }
  .fab {
    position: fixed; right: 20px; bottom: 20px; z-index: 2147483000;
    padding: 10px 16px; border: 0; border-radius: 999px; cursor: pointer;
    background: #14b8a6; color: #04211d; font-size: 14px; font-weight: 600;
    box-shadow: 0 4px 12px rgba(0,0,0,.25);
  }
  .panel {
    position: fixed; right: 20px; bottom: 76px; z-index: 2147483001;
    width: 320px; max-width: calc(100vw - 40px);
    background: #ffffff; color: #111827; border-radius: 12px;
    box-shadow: 0 12px 32px rgba(0,0,0,.3); padding: 16px;
  }
  .panel h3 { margin: 0 0 8px; font-size: 15px; }
  .panel textarea { width: 100%; min-height: 90px; margin: 4px 0 8px; padding: 8px;
    border: 1px solid #d1d5db; border-radius: 8px; font-size: 13px; resize: vertical; }
  .panel input[type=file] { font-size: 12px; margin: 4px 0 8px; width: 100%; }
  .disclosure { font-size: 11px; color: #6b7280; line-height: 1.4; margin: 0 0 6px; }
  .meta { display: grid; grid-template-columns: auto 1fr; gap: 2px 8px; margin: 0 0 10px;
    font-size: 10px; color: #6b7280; line-height: 1.4; }
  .meta dt { font-weight: 600; }
  .meta dd { margin: 0; word-break: break-all; }
  .error { color: #dc2626; font-size: 12px; margin: 0 0 8px; }
  .row { display: flex; gap: 8px; justify-content: flex-end; }
  button.act { padding: 8px 14px; border-radius: 8px; font-size: 13px; cursor: pointer; border: 1px solid #d1d5db; background: #fff; }
  button.act.primary { background: #14b8a6; border-color: #14b8a6; color: #04211d; font-weight: 600; }
  button.act:disabled { opacity: .6; cursor: default; }
  .success { text-align: center; font-size: 13px; padding: 8px 0; color: #047857; }
`;
function createQAlchemistWidget(config) {
  if (!config.projectKey) throw new Error("createQAlchemistWidget: projectKey is required");
  if (!config.apiBaseUrl?.trim()) throw new Error("createQAlchemistWidget: apiBaseUrl is required");
  const host = document.createElement("div");
  host.setAttribute("data-qalchemist-widget", "");
  const shadow = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = STYLES;
  shadow.appendChild(style);
  const fab = document.createElement("button");
  fab.className = "fab";
  fab.type = "button";
  fab.textContent = config.buttonLabel ?? "Report Bug";
  shadow.appendChild(fab);
  let panel = null;
  let destroyed = false;
  let mounted = false;
  let readyListener = null;
  const close = () => {
    panel?.remove();
    panel = null;
  };
  const mount = () => {
    if (destroyed || mounted) return;
    if (!document.body) {
      if (!readyListener) {
        readyListener = () => {
          readyListener = null;
          mount();
        };
        document.addEventListener("DOMContentLoaded", readyListener, { once: true });
      }
      return;
    }
    document.body.appendChild(host);
    mounted = true;
  };
  const openForm = () => {
    if (panel || destroyed) return;
    const metadata = collectMetadata();
    panel = document.createElement("div");
    panel.className = "panel";
    const title = document.createElement("h3");
    title.textContent = "Report a bug";
    const desc = document.createElement("textarea");
    desc.placeholder = "What happened? What did you expect to happen?";
    const shot = document.createElement("input");
    shot.type = "file";
    shot.accept = "image/png,image/jpeg,image/webp";
    const disclosure = document.createElement("p");
    disclosure.className = "disclosure";
    disclosure.textContent = "Submitting sends your description, the chosen screenshot (if any), and this metadata. Nothing else is collected.";
    const meta = document.createElement("dl");
    meta.className = "meta";
    const addMeta = (label, value) => {
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = value;
      meta.append(dt, dd);
    };
    addMeta("Page", metadata.page_url);
    addMeta("Time", metadata.timestamp);
    addMeta("Browser", metadata.browser);
    addMeta("Viewport", metadata.viewport);
    const err = document.createElement("p");
    err.className = "error";
    err.setAttribute("role", "alert");
    err.hidden = true;
    const row = document.createElement("div");
    row.className = "row";
    const cancel = document.createElement("button");
    cancel.className = "act";
    cancel.type = "button";
    cancel.textContent = "Cancel";
    const send = document.createElement("button");
    send.className = "act primary";
    send.type = "button";
    send.textContent = "Submit";
    row.append(cancel, send);
    panel.append(title, desc, shot, disclosure, meta, err, row);
    shadow.appendChild(panel);
    cancel.addEventListener("click", close);
    send.addEventListener("click", () => {
      const screenshot = shot.files?.[0] ?? null;
      const problem = validateSubmission(desc.value, screenshot);
      if (problem) {
        err.textContent = problem;
        err.hidden = false;
        return;
      }
      err.hidden = true;
      send.disabled = true;
      cancel.disabled = true;
      send.textContent = "Sending\u2026";
      const input = { title: "", description: desc.value, screenshot };
      submitReport(config, input, metadata).then(() => {
        if (destroyed || !panel) return;
        panel.innerHTML = '<p class="success">Thanks! Your bug report was received.</p>';
        setTimeout(() => {
          if (!destroyed) close();
        }, 2500);
      }).catch((e) => {
        if (destroyed || !panel) return;
        send.disabled = false;
        cancel.disabled = false;
        send.textContent = "Submit";
        err.textContent = e.message || "Something went wrong sending the report. Please try again.";
        err.hidden = false;
      });
    });
  };
  fab.addEventListener("click", openForm);
  mount();
  return {
    mount,
    destroy() {
      destroyed = true;
      if (readyListener) {
        document.removeEventListener("DOMContentLoaded", readyListener);
        readyListener = null;
      }
      close();
      host.remove();
      mounted = false;
    }
  };
}
export {
  buildPayload,
  collectMetadata,
  createQAlchemistWidget,
  submitReport,
  validateSubmission
};
//# sourceMappingURL=index.js.map